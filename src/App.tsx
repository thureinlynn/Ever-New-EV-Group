import React, { useEffect, useState } from 'react';
import {
  Armchair,
  CarFront,
  Download,
  Globe,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import type {
  AdminSession,
  AppDatabase,
  AppTab,
  Booking,
  BookingStatus,
  Language,
  PaymentMethod,
  RouteId,
  Trip,
  Vehicle,
} from './types';
import { TRANSLATIONS } from './i18n/translations';
import { appRepository } from './services/repository';
import { cloudRepository } from './services/cloudRepository';
import {
  calculateSeatsTotal,
  canBookSeats,
  checkVehicleCharterAvailability,
  generateReferenceCode,
  toLocalDateString,
} from './utils/availability';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { BrandLogo } from './components/BrandLogo';
import { BookSeatView } from './components/BookSeatView';
import { CharterCarView } from './components/CharterCarView';
import { FleetView } from './components/FleetView';
import { AdminLoginView } from './components/AdminLoginView';
import { AdminDashboardView } from './components/AdminDashboardView';
import {
  OfflineBar,
  PWAInlineNotice,
  PWAInstallModal,
} from './components/PWAInstallBanner';
import { TicketModal } from './components/TicketModal';

export default function App() {
  const [lang, setLang] = useState<Language>(() => appRepository.loadLanguage());
  const [activeTab, setActiveTab] = useState<AppTab>('book');
  const [db, setDb] = useState<AppDatabase>(() => appRepository.loadDatabase());
  const [adminSession, setAdminSession] = useState<AdminSession | null>(() =>
    appRepository.loadAdminSession()
  );

  // Customer filters
  const [seatRoute, setSeatRoute] = useState<RouteId>('tgo-ygn');
  const [seatDate, setSeatDate] = useState<string>(() => toLocalDateString(new Date()));
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  const [charterRoute, setCharterRoute] = useState<RouteId>('tgo-ygn');
  const [charterDate, setCharterDate] = useState<string>(() => toLocalDateString(new Date()));
  const [charterTime, setCharterTime] = useState<string>('08:30');

  // Ticket confirmation modal
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);

  // PWA install & offline
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    appRepository.saveLanguage(lang);
  }, [lang]);

  useEffect(() => {
    appRepository.saveDatabase(db);
  }, [db]);

  // Optional Firebase Cloud hydration & Auth session listener (no-op in Local Demo Mode)
  useEffect(() => {
    if (!cloudRepository.isEnabled()) return;

    let cancelled = false;
    void cloudRepository.fetchPublicCatalog().then((catalog) => {
      if (cancelled || !catalog) return;
      if (catalog.vehicles.length > 0 || catalog.trips.length > 0) {
        setDb((prev) => ({
          ...prev,
          vehicles: catalog.vehicles.length > 0 ? catalog.vehicles : prev.vehicles,
          trips: catalog.trips.length > 0 ? catalog.trips : prev.trips,
          updatedAt: new Date().toISOString(),
        }));
      }
    });

    const unsubscribe = cloudRepository.subscribeAuth((user) => {
      if (user) {
        const session: AdminSession = {
          email: user.email ?? '',
          displayName: user.displayName ?? 'Ever New Dispatch Staff',
          loggedInAt: new Date().toISOString(),
        };
        appRepository.saveAdminSession(session);
        setAdminSession(session);

        void cloudRepository.fetchBookings().then((cloudBookings) => {
          if (cancelled || !cloudBookings) return;
          setDb((prev) => ({
            ...prev,
            bookings: cloudBookings,
            updatedAt: new Date().toISOString(),
          }));
        });
      } else {
        appRepository.clearAdminSession();
        setAdminSession(null);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleInstallAction = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setInstallModalOpen(false);
      }
      return;
    }
    setInstallModalOpen(true);
  };

  const handleConfirmSeatBooking = (payload: {
    trip: Trip;
    seatIds: string[];
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
  }): { ok: boolean; error?: string } => {
    const vehicle = db.vehicles.find((v) => v.id === payload.trip.vehicleId);
    if (!vehicle) return { ok: false, error: 'Vehicle not found.' };

    const check = canBookSeats(
      payload.trip,
      payload.seatIds,
      db.bookings,
      vehicle.layout
    );
    if (!check.ok) return { ok: false, error: check.reason };

    const totalFare = calculateSeatsTotal(
      payload.seatIds,
      vehicle.layout,
      payload.trip.pricing
    );

    const booking: Booking = {
      id: `bk-${Date.now()}`,
      referenceCode: generateReferenceCode('EVS'),
      type: 'seat',
      route: payload.trip.route,
      date: payload.trip.date,
      time: payload.trip.departureTime,
      tripId: payload.trip.id,
      vehicleId: vehicle.id,
      seatIds: payload.seatIds,
      passengerName: payload.passengerName,
      passengerPhone: payload.passengerPhone,
      pickupPoint: payload.pickupPoint,
      dropoffPoint: payload.dropoffPoint,
      paymentMethod: payload.paymentMethod,
      paymentNote: payload.paymentNote || undefined,
      totalFareMmk: totalFare,
      status: 'Confirmed',
      createdAt: new Date().toISOString(),
    };

    setDb((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
    }));
    if (cloudRepository.isEnabled()) {
      void cloudRepository.createBooking(booking).catch(() => {});
    }
    setSelectedTripId(null);
    setConfirmedBooking(booking);
    return { ok: true };
  };

  const handleConfirmCharterBooking = (payload: {
    vehicle: Vehicle;
    route: RouteId;
    date: string;
    time: string;
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
  }): { ok: boolean; error?: string } => {
    const availability = checkVehicleCharterAvailability(
      payload.vehicle.id,
      payload.date,
      payload.time,
      db.trips,
      db.bookings
    );
    if (!availability.available) {
      return {
        ok: false,
        error: `Conflict detected: ${availability.conflict?.label ?? 'Unavailable'}`,
      };
    }

    const booking: Booking = {
      id: `bk-${Date.now()}`,
      referenceCode: generateReferenceCode('EVC'),
      type: 'charter',
      route: payload.route,
      date: payload.date,
      time: payload.time,
      vehicleId: payload.vehicle.id,
      seatIds: [],
      passengerName: payload.passengerName,
      passengerPhone: payload.passengerPhone,
      pickupPoint: payload.pickupPoint,
      dropoffPoint: payload.dropoffPoint,
      paymentMethod: payload.paymentMethod,
      paymentNote: payload.paymentNote || undefined,
      totalFareMmk: payload.vehicle.charterPriceMmk,
      status: 'Confirmed',
      createdAt: new Date().toISOString(),
    };

    setDb((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
    }));
    if (cloudRepository.isEnabled()) {
      void cloudRepository.createBooking(booking).catch(() => {});
    }
    setConfirmedBooking(booking);
    return { ok: true };
  };

  const handleAdminLogin = (session: AdminSession) => {
    appRepository.saveAdminSession(session);
    setAdminSession(session);
  };

  const handleAdminLogout = () => {
    if (cloudRepository.isEnabled()) {
      void cloudRepository.signOutStaff();
    }
    appRepository.clearAdminSession();
    setAdminSession(null);
  };

  const handleUpdateBookingStatus = (bookingId: string, status: BookingStatus) => {
    setDb((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === bookingId ? { ...b, status } : b
      ),
    }));
    if (cloudRepository.isEnabled()) {
      void cloudRepository.updateBookingStatus(bookingId, status).catch(() => {});
    }
  };

  const handleAddVehicle = (vehicle: Vehicle) => {
    setDb((prev) => ({ ...prev, vehicles: [...prev.vehicles, vehicle] }));
    if (cloudRepository.isEnabled()) {
      void cloudRepository.saveVehicle(vehicle).catch(() => {});
    }
  };

  const handleUpdateVehicle = (vehicle: Vehicle) => {
    setDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) => (v.id === vehicle.id ? vehicle : v)),
    }));
    if (cloudRepository.isEnabled()) {
      void cloudRepository.saveVehicle(vehicle).catch(() => {});
    }
  };

  const handleDeleteVehicle = (vehicleId: string) => {
    setDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.filter((v) => v.id !== vehicleId),
    }));
    if (cloudRepository.isEnabled()) {
      void cloudRepository.deleteVehicle(vehicleId).catch(() => {});
    }
  };

  const handlePublishTrip = (trip: Trip) => {
    setDb((prev) => ({ ...prev, trips: [...prev.trips, trip] }));
    if (cloudRepository.isEnabled()) {
      void cloudRepository.saveTrip(trip).catch(() => {});
    }
  };

  const handleDeleteTrip = (tripId: string) => {
    setDb((prev) => ({
      ...prev,
      trips: prev.trips.filter((tr) => tr.id !== tripId),
    }));
    if (cloudRepository.isEnabled()) {
      void cloudRepository.deleteTrip(tripId).catch(() => {});
    }
  };

  const handleResetDemo = () => {
    const seed = appRepository.resetDemoData();
    setDb(seed);
    setSelectedTripId(null);
  };

  const navItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'book', label: t.nav.book, icon: <Armchair className="h-5 w-5" /> },
    { id: 'charter', label: t.nav.charter, icon: <KeyRound className="h-5 w-5" /> },
    { id: 'fleet', label: t.nav.fleet, icon: <CarFront className="h-5 w-5" /> },
    { id: 'admin', label: t.nav.admin, icon: <ShieldCheck className="h-5 w-5" /> },
  ];

  const ticketVehicle = confirmedBooking
    ? db.vehicles.find((v) => v.id === confirmedBooking.vehicleId)
    : undefined;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#0B0F17]">
      <OfflineBar isOnline={isOnline} t={t} />

      {/* Top Navigation Bar (Compact 52px mobile / sleek 3-zone desktop) */}
      <header className="sticky top-0 z-30 h-[52px] sm:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="h-[2px] w-full ev-livery-stripe" />
        <div className="max-w-7xl mx-auto h-[calc(100%-2px)] px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Official app icon + single-line Outfit wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('book')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD302] rounded-xl"
          >
            <BrandLogo size="sm" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#0B0F17] whitespace-nowrap">
              Ever New EV
            </span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1.5 bg-[#F6F7F9] p-1 rounded-2xl border border-slate-200/80 text-sm font-bold"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3.5 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0B0F17] text-[#FFD302] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B0F17]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Language Switcher + Subtle Outline Install button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'my' ? 'en' : 'my'))}
              aria-label="Toggle language between Myanmar and English"
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F6F7F9] hover:bg-slate-200/70 px-2.5 text-xs font-extrabold text-[#0B0F17] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-[#CD0006]" />
              <span>{lang === 'my' ? 'EN' : 'MM'}</span>
            </button>

            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallAction}
                className="min-h-[34px] hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#0B0F17]/20 bg-white hover:bg-[#FFFBEB] px-3 text-xs font-bold text-[#0B0F17] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{lang === 'my' ? 'Install' : 'Install App'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-5">
        <PWAInlineNotice
          visible={!isInstalled && !bannerDismissed && activeTab !== 'admin'}
          t={t}
          onInstallClick={handleInstallAction}
          onDismiss={() => setBannerDismissed(true)}
        />

        {activeTab === 'book' && (
          <BookSeatView
            route={seatRoute}
            date={seatDate}
            trips={db.trips}
            vehicles={db.vehicles}
            bookings={db.bookings}
            selectedTripId={selectedTripId}
            lang={lang}
            t={t}
            onChangeRoute={setSeatRoute}
            onChangeDate={setSeatDate}
            onSelectTrip={setSelectedTripId}
            onSwitchToCharter={() => setActiveTab('charter')}
            onConfirmSeatBooking={handleConfirmSeatBooking}
          />
        )}

        {activeTab === 'charter' && (
          <CharterCarView
            route={charterRoute}
            date={charterDate}
            time={charterTime}
            vehicles={db.vehicles}
            trips={db.trips}
            bookings={db.bookings}
            lang={lang}
            t={t}
            onChangeRoute={setCharterRoute}
            onChangeDate={setCharterDate}
            onChangeTime={setCharterTime}
            onConfirmCharterBooking={handleConfirmCharterBooking}
          />
        )}

        {activeTab === 'fleet' && (
          <FleetView
            vehicles={db.vehicles}
            lang={lang}
            t={t}
            onJumpToCharter={() => setActiveTab('charter')}
          />
        )}

        {activeTab === 'admin' &&
          (adminSession ? (
            <AdminDashboardView
              session={adminSession}
              db={db}
              lang={lang}
              t={t}
              onLogout={handleAdminLogout}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onAddVehicle={handleAddVehicle}
              onUpdateVehicle={handleUpdateVehicle}
              onDeleteVehicle={handleDeleteVehicle}
              onPublishTrip={handlePublishTrip}
              onDeleteTrip={handleDeleteTrip}
              onReplaceDatabase={setDb}
              onResetDemo={handleResetDemo}
            />
          ) : (
            <AdminLoginView t={t} onLoginSuccess={handleAdminLogin} />
          ))}
      </main>

      {/* Desktop Footer */}
      <footer className="hidden md:block bg-[#0B0F17] text-slate-300 border-t border-white/10">
        <div className="h-1 w-full ev-livery-stripe" />
        <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <span className="font-display font-extrabold text-white text-sm block">
                Ever New EV Group
              </span>
              <span className="text-slate-400">{t.brandTagline}</span>
            </div>
          </div>
          <span className="text-slate-400">© 2026 Ever New EV Group, Myanmar</span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (h-16 -> combined with 52px header = 116px <= 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#0B0F17] border-t border-white/10 grid grid-cols-4 items-center"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active ? 'text-[#FFD302]' : 'text-slate-400'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-8 rounded-b-full bg-[#FFD302]"
                />
              )}
              {item.icon}
              <span className="text-[10px] font-bold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <PWAInstallModal
        open={installModalOpen}
        isIOS={isIOS}
        isInstallable={isInstallable}
        t={t}
        onInstall={handleInstallAction}
        onClose={() => setInstallModalOpen(false)}
      />

      <TicketModal
        booking={confirmedBooking}
        vehicle={ticketVehicle}
        lang={lang}
        t={t}
        onClose={() => setConfirmedBooking(null)}
      />
    </div>
  );
}
