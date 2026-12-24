import React, { useEffect, useMemo, useState } from 'react';
import {
  CarFront,
  Download,
  Globe,
  KeyRound,
  UserRound,
} from 'lucide-react';
import type {
  AdminAccount,
  AppDatabase,
  AppTab,
  Booking,
  BookingStatus,
  Language,
  PaymentMethod,
  RouteId,
  Trip,
  UserProfile,
  Vehicle,
} from './types';
import { TRANSLATIONS } from './i18n/translations';
import { buildSeedDatabase } from './data/seedData';
import {
  appRepository,
  DEMO_ADMIN_EMAIL,
  DEMO_ADMIN_PASS,
} from './services/repository';
import {
  cloudRepository,
  DEFAULT_USER_AVATAR_URL,
  PRIMARY_OWNER_EMAIL,
} from './services/cloudRepository';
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
import { ProfileView } from './components/ProfileView';
import { AdminDashboardView } from './components/AdminDashboardView';
import {
  OfflineBar,
  PWAInlineNotice,
  PWAInstallModal,
} from './components/PWAInstallBanner';
import { TicketModal } from './components/TicketModal';
import { CarSeatIcon } from './components/CarSeatIcon';
import { OnboardingModal } from './components/OnboardingModal';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { AuthRequiredModal } from './components/AuthRequiredModal';

export default function App() {
  const [lang, setLang] = useState<Language>(() => appRepository.loadLanguage());
  const [activeTab, setActiveTab] = useState<AppTab>('book');
  const [adminOpen, setAdminOpen] = useState(false);

  const [db, setDb] = useState<AppDatabase>(() => appRepository.loadDatabase());
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() =>
    appRepository.loadUserSession()
  );
  const [admins, setAdmins] = useState<AdminAccount[]>(() =>
    appRepository.loadAdmins()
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

  // Theme, cookie consent, onboarding & auth-required booking gate
  const [theme, setTheme] = useState<'light' | 'dark'>(() => appRepository.loadTheme());
  const [cookieAccepted, setCookieAccepted] = useState<boolean>(() =>
    appRepository.hasAcceptedCookies()
  );
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    }
    return !appRepository.hasSeenOnboarding();
  });
  const [authRequiredState, setAuthRequiredState] = useState<{
    open: boolean;
    context?: string;
  }>({ open: false });
  const [profileAuthMode, setProfileAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authPromptMessage, setAuthPromptMessage] = useState<string>('');

  const t = TRANSLATIONS[lang];

  const isAdminUser = useMemo(() => {
    if (!currentUser) return false;
    const emailLower = currentUser.email.trim().toLowerCase();
    if (emailLower === PRIMARY_OWNER_EMAIL) return true;
    return admins.some((a) => a.active && a.email.toLowerCase() === emailLower);
  }, [currentUser, admins]);

  useEffect(() => {
    document.documentElement.lang = lang;
    appRepository.saveLanguage(lang);
  }, [lang]);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    appRepository.saveTheme(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0F172A' : '#059669');
    }
  }, [theme]);

  useEffect(() => {
    appRepository.saveDatabase(db);
  }, [db]);

  useEffect(() => {
    appRepository.saveAdmins(admins);
  }, [admins]);

  // Firebase Spark Cloud hydration & Auth session listener
  useEffect(() => {
    if (!cloudRepository.isEnabled()) return;

    let cancelled = false;
    void cloudRepository.fetchPublicCatalog().then((catalog) => {
      if (cancelled || !catalog) return;
      if (catalog.vehicles.length > 0 || catalog.trips.length > 0) {
        setDb((prev) => ({
          ...prev,
          vehicles: catalog.vehicles,
          trips: catalog.trips,
          updatedAt: new Date().toISOString(),
        }));
      }
    });

    const unsubscribe = cloudRepository.subscribeAuth((fbUser) => {
      if (!fbUser) {
        // Keep local demo session if user explicitly signed in via offline demo fallback
        setCurrentUser((prev) => (prev?.provider === 'demo' ? prev : null));
        return;
      }

      void cloudRepository
        .syncFirebaseUser(
          fbUser,
          fbUser.providerData.some((p) => p.providerId === 'google.com')
            ? 'google'
            : 'password'
        )
        .then(async (profile) => {
          if (cancelled) return;
          appRepository.saveUserSession(profile);
          setCurrentUser(profile);

          const isPrivileged =
            profile.role === 'owner' ||
            profile.role === 'admin' ||
            profile.email.toLowerCase() === PRIMARY_OWNER_EMAIL;

          if (isPrivileged) {
            const [allBookings, cloudAdmins] = await Promise.all([
              cloudRepository.fetchAllBookings(),
              cloudRepository.fetchAdmins(),
            ]);
            if (cancelled) return;
            if (allBookings) {
              setDb((prev) => ({
                ...prev,
                bookings: allBookings,
                updatedAt: new Date().toISOString(),
              }));
            }
            if (cloudAdmins && cloudAdmins.length > 0) {
              setAdmins(cloudAdmins);
            }
          } else {
            const myBookings = await cloudRepository.fetchUserBookings(profile.uid);
            if (!cancelled && myBookings) {
              setDb((prev) => {
                const map = new Map<string, Booking>();
                for (const b of prev.bookings) map.set(b.id, b);
                for (const b of myBookings) map.set(b.id, b);
                return {
                  ...prev,
                  bookings: Array.from(map.values()),
                  updatedAt: new Date().toISOString(),
                };
              });
            }
          }
        });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleInstallAction = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') setInstallModalOpen(false);
      return;
    }
    setInstallModalOpen(true);
  };

  // --- Auth handlers (Firebase Auth + safe Local Demo fallback) ---

  const handleEmailSignIn = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    if (cloudRepository.isEnabled()) {
      try {
        const profile = await cloudRepository.signInWithEmail(cleanEmail, password);
        appRepository.saveUserSession(profile);
        setCurrentUser(profile);
        setAuthPromptMessage('');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        // Allow local demo owner login only if Firebase Auth isn't configured with user yet
        if (cleanEmail === DEMO_ADMIN_EMAIL && password === DEMO_ADMIN_PASS) {
          const demoOwner: UserProfile = {
            uid: 'demo-owner',
            email: DEMO_ADMIN_EMAIL,
            displayName: 'Ever New EV Owner',
            photoUrl: DEFAULT_USER_AVATAR_URL,
            role: 'owner',
            provider: 'demo',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          appRepository.saveUserSession(demoOwner);
          setCurrentUser(demoOwner);
          setAuthPromptMessage('');
          return { ok: true };
        }
        return { ok: false, error: msg };
      }
    }

    // Local Demo Mode
    if (cleanEmail === DEMO_ADMIN_EMAIL && password === DEMO_ADMIN_PASS) {
      const demoOwner: UserProfile = {
        uid: 'demo-owner',
        email: DEMO_ADMIN_EMAIL,
        displayName: 'Ever New EV Owner',
        photoUrl: DEFAULT_USER_AVATAR_URL,
        role: 'owner',
        provider: 'demo',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      appRepository.saveUserSession(demoOwner);
      setCurrentUser(demoOwner);
      setAuthPromptMessage('');
      return { ok: true };
    }

    const found = appRepository
      .loadLocalUsers()
      .find((u) => u.email.toLowerCase() === cleanEmail && u.password === password);
    if (!found) {
      return { ok: false, error: t.admin.invalidCreds };
    }
    const { password: _pw, ...profile } = found;
    const role: UserProfile['role'] =
      cleanEmail === PRIMARY_OWNER_EMAIL
        ? 'owner'
        : admins.some((a) => a.active && a.email.toLowerCase() === cleanEmail)
          ? 'admin'
          : 'user';
    const synced = { ...profile, role };
    appRepository.saveUserSession(synced);
    setCurrentUser(synced);
    setAuthPromptMessage('');
    return { ok: true };
  };

  const handleEmailRegister = async (
    email: string,
    password: string,
    displayName: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    if (cloudRepository.isEnabled()) {
      try {
        const profile = await cloudRepository.registerWithEmail(
          cleanEmail,
          password,
          displayName
        );
        appRepository.saveUserSession(profile);
        setCurrentUser(profile);
        setAuthPromptMessage('');
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }

    const now = new Date().toISOString();
    const role: UserProfile['role'] =
      cleanEmail === PRIMARY_OWNER_EMAIL
        ? 'owner'
        : admins.some((a) => a.active && a.email.toLowerCase() === cleanEmail)
          ? 'admin'
          : 'user';
    const profile: UserProfile = {
      uid: `usr-${Date.now()}`,
      email: cleanEmail,
      displayName: displayName.trim() || cleanEmail.split('@')[0],
      photoUrl: DEFAULT_USER_AVATAR_URL,
      role,
      provider: 'demo',
      createdAt: now,
      updatedAt: now,
    };
    appRepository.saveLocalUser(profile, password);
    appRepository.saveUserSession(profile);
    setCurrentUser(profile);
    setAuthPromptMessage('');
    return { ok: true };
  };

  const handleGoogleSignIn = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!cloudRepository.isEnabled()) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'Google Sign-In သုံးရန် Vercel တွင် VITE_FIREBASE_* keys ထည့်သွင်းပါ။'
            : 'Configure VITE_FIREBASE_* env vars in Vercel to enable Google Sign-In.',
      };
    }
    try {
      const profile = await cloudRepository.signInWithGoogle();
      appRepository.saveUserSession(profile);
      setCurrentUser(profile);
      setAuthPromptMessage('');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Google Sign-In failed.',
      };
    }
  };

  const handleSignOut = () => {
    if (cloudRepository.isEnabled()) {
      void cloudRepository.signOutUser().catch(() => {});
    }
    appRepository.clearUserSession();
    setCurrentUser(null);
    setAdminOpen(false);
  };

  const handleRequireAuth = (contextLabel?: string) => {
    setAuthRequiredState({ open: true, context: contextLabel });
  };

  const handleGoToAuth = (mode: 'signin' | 'signup') => {
    const context = authRequiredState.context;
    setAuthRequiredState({ open: false });
    setSelectedTripId(null);
    setProfileAuthMode(mode);
    setAuthPromptMessage(
      lang === 'my'
        ? context
          ? `${context} မှာယူရန် အကောင့်ဖွင့်ပြီး သို့မဟုတ် ဝင်ရောက်ပါ။`
          : 'ဘိုကင်မှာယူရန် အကောင့်ဖွင့်ပြီး သို့မဟုတ် ဝင်ရောက်ပါ။'
        : context
          ? `Sign in or create an account to book ${context}.`
          : 'Sign in or create an account to complete your booking.'
    );
    setAdminOpen(false);
    setActiveTab('profile');
  };

  const handleUpdateDisplayName = async (
    nextName: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in first.' };
    const clean = nextName.trim();
    if (!clean) {
      return {
        ok: false,
        error: lang === 'my' ? 'အမည် ထည့်သွင်းပါ။' : 'Display name cannot be empty.',
      };
    }

    if (cloudRepository.isEnabled() && currentUser.provider !== 'demo') {
      try {
        const updated = await cloudRepository.updateUserDisplayName(currentUser, clean);
        appRepository.saveUserSession(updated);
        setCurrentUser(updated);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update display name.',
        };
      }
    }

    const updated: UserProfile = {
      ...currentUser,
      displayName: clean,
      updatedAt: new Date().toISOString(),
    };
    const localList = appRepository.loadLocalUsers();
    const existingLocal = localList.find(
      (u) => u.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    if (existingLocal) {
      appRepository.saveLocalUser(updated, existingLocal.password);
    }
    appRepository.saveUserSession(updated);
    setCurrentUser(updated);
    return { ok: true };
  };

  const handleChangePassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUser) return { ok: false, error: 'Please sign in first.' };
    if (newPassword.length < 6) {
      return {
        ok: false,
        error:
          lang === 'my'
            ? 'စကားဝှက်အသစ်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
            : 'New password must be at least 6 characters.',
      };
    }

    if (cloudRepository.isEnabled() && currentUser.provider === 'password') {
      try {
        await cloudRepository.changeUserPassword(currentPassword, newPassword);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Could not update password.',
        };
      }
    }

    return appRepository.updateLocalUserPassword(
      currentUser.email,
      currentPassword,
      newPassword
    );
  };

  // --- Booking handlers (transactional on Firestore Spark) ---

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
    if (!currentUser) {
      handleRequireAuth(
        lang === 'my' ? 'ထိုင်ခုံလက်မှတ်' : `${payload.seatIds.length} seat(s)`
      );
      return { ok: false, error: 'Please sign in or create an account to book.' };
    }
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
      userId: currentUser?.uid,
      userEmail: currentUser?.email,
      createdAt: new Date().toISOString(),
    };

    setDb((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
      trips: prev.trips.map((tr) =>
        tr.id === payload.trip.id
          ? {
              ...tr,
              bookedSeatIds: Array.from(
                new Set([...(tr.bookedSeatIds ?? []), ...payload.seatIds])
              ),
            }
          : tr
      ),
    }));

    if (cloudRepository.isEnabled()) {
      void cloudRepository
        .createSeatBookingTx(booking, payload.trip.id)
        .catch(() => {});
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
    if (!currentUser) {
      handleRequireAuth(payload.vehicle.model);
      return { ok: false, error: 'Please sign in or create an account to book.' };
    }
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
      userId: currentUser?.uid,
      userEmail: currentUser?.email,
      createdAt: new Date().toISOString(),
    };

    setDb((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
      vehicles: prev.vehicles.map((v) =>
        v.id === payload.vehicle.id
          ? {
              ...v,
              activeSlots: [
                ...(v.activeSlots ?? []),
                {
                  bookingId: booking.id,
                  type: 'charter',
                  date: booking.date,
                  time: booking.time,
                  route: booking.route,
                  label: `Charter ${booking.time}`,
                },
              ],
            }
          : v
      ),
    }));

    if (cloudRepository.isEnabled()) {
      void cloudRepository
        .createCharterBookingTx(booking, payload.vehicle.id)
        .catch(() => {});
    }

    setConfirmedBooking(booking);
    return { ok: true };
  };

  // --- Admin handlers ---

  const handleUpdateBookingStatus = (booking: Booking, status: BookingStatus) => {
    const isCancelling = status === 'Cancelled' && booking.status !== 'Cancelled';
    setDb((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) =>
        b.id === booking.id ? { ...b, status } : b
      ),
      trips:
        isCancelling && booking.type === 'seat' && booking.tripId
          ? prev.trips.map((tr) =>
              tr.id === booking.tripId
                ? {
                    ...tr,
                    bookedSeatIds: (tr.bookedSeatIds ?? []).filter(
                      (s) => !booking.seatIds.includes(s)
                    ),
                  }
                : tr
            )
          : prev.trips,
      vehicles:
        isCancelling && booking.type === 'charter'
          ? prev.vehicles.map((v) =>
              v.id === booking.vehicleId
                ? {
                    ...v,
                    activeSlots: (v.activeSlots ?? []).filter(
                      (s) => s.bookingId !== booking.id
                    ),
                  }
                : v
            )
          : prev.vehicles,
    }));

    if (cloudRepository.isEnabled()) {
      void cloudRepository.updateBookingStatusTx(booking, status).catch(() => {});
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

  const handleAddAdmin = async (
    admin: AdminAccount
  ): Promise<{ ok: boolean; error?: string }> => {
    const emailLower = admin.email.toLowerCase();
    setAdmins((prev) => {
      const rest = prev.filter((a) => a.email.toLowerCase() !== emailLower);
      return [...rest, { ...admin, email: emailLower }];
    });
    if (cloudRepository.isEnabled()) {
      try {
        await cloudRepository.saveAdmin(admin);
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to save admin.',
        };
      }
    }
    return { ok: true };
  };

  const handleDeleteAdmin = async (
    email: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const emailLower = email.toLowerCase();
    if (emailLower === PRIMARY_OWNER_EMAIL) {
      return { ok: false, error: 'Primary owner cannot be removed.' };
    }
    setAdmins((prev) => prev.filter((a) => a.email.toLowerCase() !== emailLower));
    if (cloudRepository.isEnabled()) {
      try {
        await cloudRepository.deleteAdmin(emailLower);
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to remove admin.',
        };
      }
    }
    return { ok: true };
  };

  const handleSeedInitialData = async (): Promise<{ ok: boolean; error?: string }> => {
    const seed = buildSeedDatabase();
    if (cloudRepository.isEnabled()) {
      try {
        await cloudRepository.seedInitialData(seed);
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Seed failed.',
        };
      }
    }
    setDb(seed);
    return { ok: true };
  };

  const handleResetDemo = () => {
    const seed = appRepository.resetDemoData();
    setDb(seed);
    setSelectedTripId(null);
  };

  const handleSelectNav = (tab: AppTab) => {
    setAdminOpen(false);
    setActiveTab(tab);
  };

  const navItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'book', label: t.nav.book, icon: <CarSeatIcon className="h-5 w-5" /> },
    { id: 'charter', label: t.nav.charter, icon: <KeyRound className="h-5 w-5" /> },
    { id: 'fleet', label: t.nav.fleet, icon: <CarFront className="h-5 w-5" /> },
    { id: 'profile', label: t.nav.profile, icon: <UserRound className="h-5 w-5" /> },
  ];

  const ticketVehicle = confirmedBooking
    ? db.vehicles.find((v) => v.id === confirmedBooking.vehicleId)
    : undefined;

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A] dark:bg-slate-950 dark:text-slate-100 transition-colors duration-200">
      <OfflineBar isOnline={isOnline} t={t} />

      {/* Clean Minimal Header */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 transition-colors duration-200">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => handleSelectNav('book')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-xl"
          >
            <BrandLogo size="sm" />
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Ever New EV
            </span>
          </button>

          {/* Desktop Nav (NO Staff Admin tab — Profile replaces it!) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl text-sm font-bold"
          >
            {navItems.map((item) => {
              const active = !adminOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer interactive-press ${
                    active || (adminOpen && item.id === 'profile')
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="inline-flex h-4 w-4 items-center justify-center [&>svg]:h-4 [&>svg]:w-4">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'my' ? 'en' : 'my'))}
              aria-label="Toggle language between Myanmar and English"
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors interactive-press whitespace-nowrap cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{lang === 'my' ? 'EN' : 'MM'}</span>
            </button>

            {!isInstalled && (
              <button
                type="button"
                onClick={handleInstallAction}
                className="min-h-[36px] hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 border border-emerald-200 dark:border-emerald-800/70 px-3 text-xs font-bold text-emerald-800 dark:text-emerald-300 transition-colors interactive-press whitespace-nowrap cursor-pointer"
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
          visible={!isInstalled && !bannerDismissed && !adminOpen && activeTab !== 'profile'}
          t={t}
          onInstallClick={handleInstallAction}
          onDismiss={() => setBannerDismissed(true)}
        />

        {adminOpen && isAdminUser && currentUser ? (
          <div key="admin-view" className="animate-view-in">
            <AdminDashboardView
              currentUser={currentUser}
              db={db}
              admins={admins}
              lang={lang}
              t={t}
              onBackToProfile={() => {
                setAdminOpen(false);
                setActiveTab('profile');
              }}
              onLogout={handleSignOut}
              onUpdateBookingStatus={handleUpdateBookingStatus}
              onAddVehicle={handleAddVehicle}
              onUpdateVehicle={handleUpdateVehicle}
              onDeleteVehicle={handleDeleteVehicle}
              onPublishTrip={handlePublishTrip}
              onDeleteTrip={handleDeleteTrip}
              onAddAdmin={handleAddAdmin}
              onDeleteAdmin={handleDeleteAdmin}
              onSeedInitialData={handleSeedInitialData}
              onReplaceDatabase={setDb}
              onResetDemo={handleResetDemo}
            />
          </div>
        ) : (
          <div key={activeTab} className="animate-view-in">
            {activeTab === 'book' && (
              <BookSeatView
                route={seatRoute}
                date={seatDate}
                trips={db.trips}
                vehicles={db.vehicles}
                bookings={db.bookings}
                selectedTripId={selectedTripId}
                currentUser={currentUser}
                lang={lang}
                t={t}
                onChangeRoute={setSeatRoute}
                onChangeDate={setSeatDate}
                onSelectTrip={setSelectedTripId}
                onSwitchToCharter={() => setActiveTab('charter')}
                onRequireAuth={handleRequireAuth}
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
                currentUser={currentUser}
                lang={lang}
                t={t}
                onChangeRoute={setCharterRoute}
                onChangeDate={setCharterDate}
                onChangeTime={setCharterTime}
                onRequireAuth={handleRequireAuth}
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

            {activeTab === 'profile' && (
              <ProfileView
                currentUser={currentUser}
                isAdminUser={isAdminUser}
                bookings={db.bookings}
                vehicles={db.vehicles}
                lang={lang}
                t={t}
                theme={theme}
                initialAuthMode={profileAuthMode}
                authPromptMessage={authPromptMessage}
                onToggleTheme={setTheme}
                onOpenIntro={() => setOnboardingOpen(true)}
                onEmailSignIn={handleEmailSignIn}
                onEmailRegister={handleEmailRegister}
                onGoogleSignIn={handleGoogleSignIn}
                onUpdateDisplayName={handleUpdateDisplayName}
                onChangePassword={handleChangePassword}
                onSignOut={handleSignOut}
                onOpenAdminConsole={() => setAdminOpen(true)}
              />
            )}
          </div>
        )}
      </main>

      {/* Clean Minimal Desktop Footer */}
      <footer className="hidden md:block bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" className="h-7 w-7 rounded-lg" />
            <span className="font-display font-bold text-slate-900 dark:text-white">Ever New EV Group</span>
            <span>· {t.brandTagline}</span>
          </div>
          <span>© 2026 Ever New EV Group, Myanmar</span>
        </div>
      </footer>

      {/* Clean Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 grid grid-cols-4 items-center transition-colors duration-200"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id || (adminOpen && item.id === 'profile');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition-colors interactive-press cursor-pointer ${
                active
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-8 rounded-b-full bg-emerald-600 dark:bg-emerald-400"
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

      {/* Modals & Notices */}
      <CookieConsentBanner
        visible={!cookieAccepted && !onboardingOpen}
        lang={lang}
        onAccept={() => {
          appRepository.acceptCookies();
          setCookieAccepted(true);
        }}
      />

      <OnboardingModal
        open={onboardingOpen}
        lang={lang}
        onFinish={() => {
          appRepository.markOnboardingSeen();
          setOnboardingOpen(false);
        }}
      />

      <AuthRequiredModal
        open={authRequiredState.open}
        lang={lang}
        contextLabel={authRequiredState.context}
        onCreateAccount={() => handleGoToAuth('signup')}
        onSignIn={() => handleGoToAuth('signin')}
        onClose={() => setAuthRequiredState({ open: false })}
      />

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
