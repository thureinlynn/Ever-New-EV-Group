import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  Bell,
  CarFront,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Globe,
  Loader2,
  LocateFixed,
  LogOut,
  MapPin,
  Moon,
  Navigation,
  Pause,
  PhoneCall,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sun,
  UserRound,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import type {
  AppNotification,
  Booking,
  DispatchStatus,
  DriverCashSettlement,
  DriverLiveLocation,
  DriverProfile,
  Language,
  UserProfile,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
} from '../utils/availability';
import {
  type ActiveDispatchStep,
  DISPATCH_TASK_STEPS,
  formatGpsUpdatedLabel,
  formatSpeedKmh,
  getDispatchTaskProgress,
  isBookingAssignedToDriver,
  normalizeBookingDispatchStatus,
  resolveBookingRouteGeo,
  shouldPublishLocationUpdate,
} from '../utils/dispatchLifecycle';
import {
  buildDriverLedgerEntries,
  computeDriverCashBalance,
  getDriverSettlementsForScope,
  getDriverTransactions,
  isCashCollectedByDriver,
} from '../utils/driverFinance';
import {
  computeLicenseExpiryStatus,
  formatLicenseCountdownBannerText,
  formatTelHref,
} from '../utils/driverProfile';
import { paginateItems } from '../utils/pagination';
import { BrandLogo } from './BrandLogo';
import { DriverContactButtons } from './DriverContactButtons';
import type { AdminMutationResult } from './AdminFleetPanel';

const LiveTrackingMap = lazy(() =>
  import('./LiveTrackingMap').then((m) => ({ default: m.LiveTrackingMap }))
);

type DriverTab = 'orders' | 'payments' | 'notifications' | 'profile';
type OrdersPageTab = 'active' | 'finished';
type PaymentHistoryFilter = 'all' | 'cash' | 'digital' | 'clearance';
const DRIVER_FINISHED_PAGE_SIZE = 10;

interface DriverDashboardViewProps {
  currentUser: UserProfile;
  driverProfile: DriverProfile | null;
  vehicles: Vehicle[];
  bookings: Booking[];
  settlements?: DriverCashSettlement[];
  notifications: AppNotification[];
  liveLocation: DriverLiveLocation | null;
  lang: Language;
  t: TranslationStrings;
  theme: 'light' | 'dark';
  onToggleTheme: (next: 'light' | 'dark') => void;
  onToggleLang: () => void;
  onSignOut: () => void;
  onTransitionDispatch: (
    booking: Booking,
    nextStatus: Extract<DispatchStatus, 'en_route_pickup' | 'picked_up' | 'completed'>
  ) => Promise<AdminMutationResult>;
  onPublishLocation: (loc: DriverLiveLocation) => Promise<void>;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: (ids: string[]) => void;
}

const DISPATCH_BADGE: Record<
  DispatchStatus,
  { en: string; my: string; classes: string }
> = {
  unassigned: {
    en: 'Pending Dispatch',
    my: 'စောင့်ဆိုင်းနေသည်',
    classes:
      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  assigned: {
    en: 'New Order Assigned',
    my: 'အော်ဒါအသစ် ရောက်ရှိ',
    classes: 'bg-[#FFCE00] text-[#1E2538]',
  },
  en_route_pickup: {
    en: 'Going to Pick Up',
    my: 'သွားကြိုနေသည်',
    classes:
      'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200',
  },
  picked_up: {
    en: 'Picked Up · On Way',
    my: 'ကြိုပြီး · ခရီးသွားနေသည်',
    classes:
      'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200',
  },
  completed: {
    en: 'Trip Completed',
    my: 'ခရီးစဉ်ပြီးဆုံး',
    classes:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
};

function playDispatchChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Audio playback blocked before user gesture
  }
}

export const DriverDashboardView: React.FC<DriverDashboardViewProps> = ({
  currentUser,
  driverProfile,
  vehicles,
  bookings,
  settlements = [],
  notifications,
  liveLocation,
  lang,
  t,
  theme,
  onToggleTheme,
  onToggleLang,
  onSignOut,
  onTransitionDispatch,
  onPublishLocation,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}) => {
  const [tab, setTab] = useState<DriverTab>('orders');
  const [ordersPageTab, setOrdersPageTab] = useState<OrdersPageTab>('active');
  const [finishedPage, setFinishedPage] = useState(1);
  const [paymentFilter, setPaymentFilter] = useState<PaymentHistoryFilter>('all');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsPaused, setGpsPaused] = useState(false);
  const [gpsUpdating, setGpsUpdating] = useState(false);
  const [gpsRetryNonce, setGpsRetryNonce] = useState(0);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [barFeedback, setBarFeedback] = useState<{
    kind: 'gps' | 'task';
    text: string;
  } | null>(null);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedMapBookingId, setSelectedMapBookingId] = useState<string | null>(
    null
  );

  const lastSentRef = useRef<{ lat: number; lng: number; timestampMs: number } | null>(
    null
  );
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevUnreadCountRef = useRef<number>(0);

  const vehicleMap = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const driverScopeProfile = useMemo(
    () =>
      driverProfile ?? {
        id: currentUser.email.toLowerCase(),
        authUid: currentUser.uid,
        email: currentUser.email.toLowerCase(),
        assignedVehicleId: undefined,
      },
    [driverProfile, currentUser]
  );

  const assignedBookings = useMemo(() => {
    return bookings
      .filter(
        (b) =>
          b.status !== 'Cancelled' &&
          b.status !== 'Pending' &&
          isBookingAssignedToDriver(b, driverScopeProfile, vehicles)
      )
      .sort((a, b) => {
        const rank = (bk: Booking) => {
          const ds = normalizeBookingDispatchStatus(bk);
          if (ds === 'en_route_pickup') return 0;
          if (ds === 'picked_up') return 1;
          if (ds === 'assigned') return 2;
          return 3;
        };
        const r = rank(a) - rank(b);
        return r !== 0 ? r : b.createdAt.localeCompare(a.createdAt);
      });
  }, [bookings, driverScopeProfile, vehicles]);

  const unfinishedBookings = useMemo(
    () =>
      assignedBookings.filter(
        (b) => normalizeBookingDispatchStatus(b) !== 'completed'
      ),
    [assignedBookings]
  );

  const finishedBookings = useMemo(
    () =>
      assignedBookings
        .filter((b) => normalizeBookingDispatchStatus(b) === 'completed')
        .sort((a, b) =>
          (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt)
        ),
    [assignedBookings]
  );

  const paginatedFinished = useMemo(
    () => paginateItems(finishedBookings, finishedPage, DRIVER_FINISHED_PAGE_SIZE),
    [finishedBookings, finishedPage]
  );

  const activeTripBookings = useMemo(
    () =>
      unfinishedBookings.filter((b) => {
        const ds = normalizeBookingDispatchStatus(b);
        return ds === 'en_route_pickup' || ds === 'picked_up';
      }),
    [unfinishedBookings]
  );

  const primaryActiveTrip = activeTripBookings[0] ?? unfinishedBookings[0] ?? null;

  const assignedVehicle = useMemo(() => {
    if (driverProfile?.assignedVehicleId) {
      const byId = vehicleMap.get(driverProfile.assignedVehicleId);
      if (byId) return byId;
    }
    const emailLower = currentUser.email.toLowerCase();
    return vehicles.find(
      (v) =>
        v.driverSource === 'account' &&
        (v.assignedDriverId === currentUser.uid ||
          v.assignedDriverEmail?.toLowerCase() === emailLower)
    );
  }, [driverProfile, vehicles, vehicleMap, currentUser]);

  const unreadNotifs = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  const driverTransactions = useMemo(
    () => getDriverTransactions(bookings, driverScopeProfile, vehicles),
    [bookings, driverScopeProfile, vehicles]
  );

  const driverSettlements = useMemo(
    () => getDriverSettlementsForScope(settlements, driverScopeProfile),
    [settlements, driverScopeProfile]
  );

  const cashBalanceSummary = useMemo(
    () =>
      computeDriverCashBalance(
        bookings,
        settlements,
        driverScopeProfile,
        vehicles
      ),
    [bookings, settlements, driverScopeProfile, vehicles]
  );

  const filteredLedgerEntries = useMemo(() => {
    const all = buildDriverLedgerEntries(driverTransactions, driverSettlements);
    if (paymentFilter === 'all') return all;
    if (paymentFilter === 'clearance') {
      return all.filter((item) => item.kind === 'clearance');
    }
    if (paymentFilter === 'cash') {
      return all.filter(
        (item) => item.kind === 'trip' && item.booking?.paymentMethod === 'Cash'
      );
    }
    return all.filter(
      (item) => item.kind === 'trip' && item.booking?.paymentMethod !== 'Cash'
    );
  }, [driverTransactions, driverSettlements, paymentFilter]);

  // Subtle audio chime + optional browser Notification when a new dispatch arrives
  useEffect(() => {
    if (unreadNotifs.length > prevUnreadCountRef.current) {
      if (soundEnabled) playDispatchChime();
      const newest = unreadNotifs[0];
      if (
        newest &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(lang === 'my' ? newest.titleMy : newest.titleEn, {
            body: lang === 'my' ? newest.messageMy : newest.messageEn,
          });
        } catch {
          // Notification constructor unsupported in current context
        }
      }
    }
    prevUnreadCountRef.current = unreadNotifs.length;
  }, [unreadNotifs, soundEnabled, lang]);

  useEffect(() => {
    if (!liveLocation) return;
    setNowTickMs(Date.now());
    const id = setInterval(() => setNowTickMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, [liveLocation]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showBarFeedback = (kind: 'gps' | 'task', text: string) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setBarFeedback({ kind, text });
    feedbackTimerRef.current = setTimeout(() => {
      setBarFeedback(null);
    }, 4000);
  };

  // Throttled live geolocation streaming while Driver UI has an active en_route_pickup / picked_up trip & page visible
  useEffect(() => {
    const activeDispatch = activeTripBookings[0];
    if (!activeDispatch || gpsPaused) {
      setGpsActive(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(
        lang === 'my'
          ? 'ဤစက်တွင် GPS Geolocation မရရှိနိုင်ပါ။'
          : 'GPS geolocation is not available on this device.'
      );
      return;
    }

    let watchId: number | null = null;
    const dispatchVeh = vehicleMap.get(activeDispatch.vehicleId);
    const activeStatus = normalizeBookingDispatchStatus(activeDispatch);

    const startWatch = () => {
      if (watchId !== null || document.visibilityState !== 'visible') return;
      setGpsError(null);
      setGpsActive(true);
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const nowMs = Date.now();
          const { latitude, longitude, heading, speed } = pos.coords;
          if (
            !shouldPublishLocationUpdate({
              lastSent: lastSentRef.current,
              nextLat: latitude,
              nextLng: longitude,
              nowMs,
            })
          ) {
            return;
          }
          lastSentRef.current = {
            lat: latitude,
            lng: longitude,
            timestampMs: nowMs,
          };
          void onPublishLocation({
            driverId: currentUser.uid,
            driverEmail: currentUser.email.toLowerCase(),
            driverName: driverProfile?.fullName ?? currentUser.displayName,
            vehicleId: dispatchVeh?.id ?? activeDispatch.vehicleId,
            plateNumber: dispatchVeh?.plateNumber,
            bookingId: activeDispatch.id,
            dispatchStatus: activeStatus,
            lat: latitude,
            lng: longitude,
            heading: heading ?? null,
            speed: speed ?? null,
            updatedAt: new Date(nowMs).toISOString(),
          });
        },
        (err) => {
          setGpsActive(false);
          setGpsError(err.message || 'Location permission required for live tracking.');
        },
        {
          enableHighAccuracy: true,
          maximumAge: 3000,
          timeout: 12000,
        }
      );
    };

    const stopWatch = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      setGpsActive(false);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') startWatch();
      else stopWatch();
    };

    startWatch();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopWatch();
    };
  }, [
    activeTripBookings[0]?.id,
    activeTripBookings[0]?.dispatchStatus,
    gpsPaused,
    gpsRetryNonce,
    currentUser.uid,
    currentUser.email,
    currentUser.displayName,
    driverProfile?.fullName,
    vehicleMap,
    onPublishLocation,
    lang,
  ]);

  const handleManualGpsUpdate = () => {
    if (gpsUpdating) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(
        lang === 'my'
          ? 'ဤစက်တွင် GPS Geolocation မရရှိနိုင်ပါ။'
          : 'GPS geolocation is not available on this device.'
      );
      return;
    }
    const targetBooking =
      unfinishedBookings.find((b) => b.id === selectedMapBookingId) ??
      primaryActiveTrip ??
      null;
    const targetVehicle = targetBooking
      ? vehicleMap.get(targetBooking.vehicleId)
      : assignedVehicle;

    setGpsUpdating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nowMs = Date.now();
        const { latitude, longitude, heading, speed } = pos.coords;
        lastSentRef.current = {
          lat: latitude,
          lng: longitude,
          timestampMs: nowMs,
        };
        void onPublishLocation({
          driverId: currentUser.uid,
          driverEmail: currentUser.email.toLowerCase(),
          driverName: driverProfile?.fullName ?? currentUser.displayName,
          vehicleId: targetVehicle?.id ?? targetBooking?.vehicleId,
          plateNumber: targetVehicle?.plateNumber,
          bookingId: targetBooking?.id,
          dispatchStatus: targetBooking
            ? normalizeBookingDispatchStatus(targetBooking)
            : undefined,
          lat: latitude,
          lng: longitude,
          heading: heading ?? null,
          speed: speed ?? null,
          updatedAt: new Date(nowMs).toISOString(),
        })
          .then(() => {
            setNowTickMs(nowMs);
            showBarFeedback(
              'gps',
              lang === 'my'
                ? `GPS တည်နေရာ ပေးပို့ပြီး (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
                : `GPS synced (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
            );
          })
          .catch((err) => {
            setGpsError(
              err instanceof Error
                ? err.message
                : lang === 'my'
                  ? 'GPS တည်နေရာ သိမ်းဆည်းမရပါ။'
                  : 'Failed to publish GPS update.'
            );
          })
          .finally(() => {
            setGpsUpdating(false);
          });
      },
      (err) => {
        setGpsUpdating(false);
        setGpsError(
          err.message ||
            (lang === 'my'
              ? 'GPS တည်နေရာ ရယူရန် Location Permission ခွင့်ပြုပေးပါ။'
              : 'Location permission required to update GPS.')
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 10000,
      }
    );
  };

  const handleToggleGpsStream = () => {
    if (gpsError) {
      setGpsError(null);
      setGpsPaused(false);
      setGpsRetryNonce((n) => n + 1);
      handleManualGpsUpdate();
      return;
    }
    setGpsPaused((prev) => !prev);
  };

  const handleDispatchAction = async (
    booking: Booking,
    nextStatus: ActiveDispatchStep
  ) => {
    setBusyBookingId(booking.id);
    setActionError(null);
    try {
      const res = await onTransitionDispatch(booking, nextStatus);
      if (!res.ok) {
        setActionError(res.error ?? 'Could not update dispatch status.');
        return;
      }
      const stepLabel =
        nextStatus === 'en_route_pickup'
          ? lang === 'my'
            ? 'သွားကြိုနေကြောင်း အတည်ပြုပြီး'
            : 'En route to pickup'
          : nextStatus === 'picked_up'
            ? lang === 'my'
              ? 'ခရီးသည် ကြိုပြီးကြောင်း မှတ်တမ်းတင်ပြီး'
              : 'Passenger picked up'
            : lang === 'my'
              ? 'ခရီးစဉ် ပြီးဆုံးကြောင်း မှတ်တမ်းတင်ပြီး'
              : 'Task completed';
      showBarFeedback('task', `${booking.referenceCode} · ${stepLabel}`);
    } finally {
      setBusyBookingId(null);
    }
  };

  const licenseExpiry = driverProfile
    ? computeLicenseExpiryStatus(driverProfile.licenseExpiryDate)
    : null;

  const mapBooking =
    ordersPageTab === 'finished'
      ? null
      : unfinishedBookings.find((b) => b.id === selectedMapBookingId) ??
        primaryActiveTrip;
  const mapGeo = mapBooking ? resolveBookingRouteGeo(mapBooking) : null;

  return (
    <div
      data-testid="driver-portal-shell"
      className="min-h-screen flex flex-col bg-[#F5F6FA] text-[#1E2538] dark:bg-[#0B101B] dark:text-slate-100 transition-colors duration-200"
    >
      {/* Isolated Driver Header */}
      <div className="sticky top-0 z-30 px-2.5 sm:px-4 pt-2.5 pointer-events-none">
        <header className="pointer-events-auto max-w-5xl mx-auto h-14 sm:h-16 rounded-2xl liquid-glass-yellow px-3.5 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-[#1E2538] block truncate">
                <span className="hidden sm:inline">Ever New EV · </span>
                {lang === 'my' ? 'ယာဉ်မောင်း' : 'Driver Portal'}
              </span>
              <span className="text-[10px] font-bold text-[#1E2538]/75 block truncate">
                {driverProfile?.fullName ?? currentUser.displayName}
                {assignedVehicle ? ` · ${assignedVehicle.plateNumber}` : ''}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              aria-label={soundEnabled ? 'Mute dispatch sound' : 'Enable dispatch sound'}
              className="h-9 w-9 rounded-xl bg-white/60 hover:bg-white text-[#1E2538] flex items-center justify-center cursor-pointer"
              title={soundEnabled ? 'Sound On' : 'Muted'}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-500" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-white/60 hover:bg-white px-2.5 text-xs font-extrabold text-[#1E2538] cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5" />
              {lang === 'my' ? 'EN' : 'MY'}
            </button>

            <button
              type="button"
              onClick={() => onToggleTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
              className="h-9 w-9 rounded-xl bg-white/60 hover:bg-white text-[#1E2538] flex items-center justify-center cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              data-testid="driver-signout-btn"
              onClick={onSignOut}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 px-3 text-xs font-extrabold text-[#FFCE00] cursor-pointer interactive-press"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {lang === 'my' ? 'ထွက်မည်' : 'Sign Out'}
              </span>
            </button>
          </div>
        </header>
      </div>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-4 pb-28">
        {/* License Expiry Warning Banner */}
        {licenseExpiry &&
          (licenseExpiry.severity === 'expired' ||
            licenseExpiry.severity === 'expiring_soon') && (
            <div
              role="alert"
              className={`rounded-2xl border p-3.5 flex items-center gap-3 text-xs font-bold ${
                licenseExpiry.severity === 'expired'
                  ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
                  : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
              }`}
            >
              {licenseExpiry.severity === 'expired' ? (
                <ShieldAlert className="h-5 w-5 shrink-0" />
              ) : (
                <AlertTriangle className="h-5 w-5 shrink-0" />
              )}
              <div>
                <span className="block">
                  {lang === 'my' ? 'ယာဉ်မောင်းလိုင်စင် သတိပေးချက်:' : 'Driver License Alert:'}{' '}
                  {formatLicenseCountdownBannerText(licenseExpiry, lang)}
                </span>
                <span className="text-[11px] font-medium opacity-85">
                  {lang === 'my'
                    ? 'Admin ထံ သက်တမ်းတိုးပြီးကြောင်း အကြောင်းကြားပေးပါ။'
                    : 'Please renew your license and update Admin Dispatch.'}
                </span>
              </div>
            </div>
          )}

        {/* Incoming Unread Dispatch Alert Banner */}
        {unreadNotifs.length > 0 && (
          <div
            data-testid="driver-incoming-banner"
            className="rounded-3xl bg-[#1E2538] text-white p-4 border-2 border-[#FFCE00] shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-10 w-10 rounded-2xl bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
                <Bell className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFCE00]">
                  {unreadNotifs.length}{' '}
                  {lang === 'my' ? 'ခရီးစဉ်အသစ် ရောက်ရှိနေသည်' : 'New Dispatch Alert'}
                </p>
                <p className="text-sm font-bold truncate mt-0.5">
                  {lang === 'my' ? unreadNotifs[0].titleMy : unreadNotifs[0].titleEn}
                </p>
                <p className="text-xs text-slate-300 truncate">
                  {lang === 'my' ? unreadNotifs[0].messageMy : unreadNotifs[0].messageEn}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onMarkAllNotificationsRead(unreadNotifs.map((n) => n.id))}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-4 text-xs font-extrabold text-[#1E2538] cursor-pointer shrink-0"
            >
              <CheckCheck className="h-4 w-4" />
              {lang === 'my' ? 'လက်ခံကြည့်ရှုပြီး' : 'Acknowledge'}
            </button>
          </div>
        )}

        {/* Driver Floating Bottom Navigation Capsule */}
        <nav
          aria-label="Driver navigation"
          className="fixed bottom-3 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[calc(100%-2rem)] sm:max-w-lg z-40 h-16 px-1.5 sm:px-2 rounded-full liquid-glass-yellow grid grid-cols-4 items-center transition-[background-color,box-shadow,border-color] duration-200"
        >
          {(
            [
              {
                key: 'orders',
                shortLabel: lang === 'my' ? 'ခရီးစဉ်' : 'Dispatches',
                label: lang === 'my' ? 'ခရီးစဉ်များ' : 'Dispatches',
                icon: <ClipboardList className="h-[18px] w-[18px] shrink-0" />,
                badge:
                  activeTripBookings.length ||
                  unfinishedBookings.filter(
                    (b) => normalizeBookingDispatchStatus(b) === 'assigned'
                  ).length,
              },
              {
                key: 'payments',
                shortLabel: lang === 'my' ? 'ငွေစာရင်း' : 'Payments',
                label: lang === 'my' ? 'ငွေစာရင်း' : 'Payments',
                icon: <Wallet className="h-[18px] w-[18px] shrink-0" />,
                badge: cashBalanceSummary.cashBalanceOwedMmk > 0 ? 1 : 0,
                dotOnlyBadge: true,
              },
              {
                key: 'notifications',
                shortLabel: lang === 'my' ? 'သတိပေး' : 'Alerts',
                label: lang === 'my' ? 'သတိပေးချက်' : 'Alerts',
                icon: <Bell className="h-[18px] w-[18px] shrink-0" />,
                badge: unreadNotifs.length,
              },
              {
                key: 'profile',
                shortLabel: lang === 'my' ? 'ပရိုဖိုင်' : 'Profile',
                label: lang === 'my' ? 'ပရိုဖိုင်' : 'Profile',
                icon: <UserRound className="h-[18px] w-[18px] shrink-0" />,
              },
            ] as {
              key: DriverTab;
              shortLabel: string;
              label: string;
              icon: React.ReactNode;
              badge?: number;
              dotOnlyBadge?: boolean;
            }[]
          ).map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                data-testid={`driver-nav-${item.key}`}
                onClick={() => setTab(item.key)}
                aria-current={active ? 'page' : undefined}
                className={`relative h-12 mx-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all interactive-press cursor-pointer ${
                  active
                    ? 'bg-[#1E2538] text-[#FFCE00] shadow-sm'
                    : 'text-[#111827] hover:bg-white/25'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  {item.icon}
                  {item.badge && item.badge > 0 ? (
                    item.dotOnlyBadge ? (
                      <span
                        className={`absolute -top-0.5 -right-1.5 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ${
                          active ? 'ring-[#1E2538]' : 'ring-[#FFCE00]'
                        }`}
                      />
                    ) : (
                      <span className="absolute -top-1 -right-2.5 h-4 min-w-[16px] rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white flex items-center justify-center tabular-nums">
                        {item.badge}
                      </span>
                    )
                  ) : null}
                </span>
                <span className="sm:hidden text-[10px] font-extrabold tracking-tight whitespace-nowrap leading-none">
                  {item.shortLabel}
                </span>
                <span className="hidden sm:inline text-[11px] font-extrabold tracking-tight whitespace-nowrap leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1: DISPATCH ORDERS & LIVE GPS */}
        {tab === 'orders' && (
          <div className="relative">
            {/* Layer 1: Sticky Sub-Page Switcher + Live Route Map (both stay pinned while orders scroll over) */}
            <div
              data-testid="driver-sticky-route-map"
              className={`sticky top-[74px] sm:top-[82px] ${
                mapBooking && mapGeo ? 'z-0' : 'z-20'
              } space-y-3`}
            >
              {/* Active (Unfinished) vs Finished Sub-Page Switcher */}
              <div
                role="tablist"
                aria-label={lang === 'my' ? 'ခရီးစဉ် အမျိုးအစားများ' : 'Dispatch pages'}
                className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 shadow-2xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={ordersPageTab === 'active'}
                  data-testid="driver-orders-tab-active"
                  onClick={() => {
                    setOrdersPageTab('active');
                    setSelectedMapBookingId(null);
                  }}
                  className={`min-h-[42px] rounded-xl px-3 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    ordersPageTab === 'active'
                      ? 'bg-[#1E2538] text-[#FFCE00] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{lang === 'my' ? 'မပြီးသေးသော ခရီးစဉ်' : 'Active'}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                      ordersPageTab === 'active'
                        ? 'bg-[#FFCE00] text-[#1E2538]'
                        : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {unfinishedBookings.length}
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={ordersPageTab === 'finished'}
                  data-testid="driver-orders-tab-finished"
                  onClick={() => {
                    setOrdersPageTab('finished');
                    setSelectedMapBookingId(null);
                  }}
                  className={`min-h-[42px] rounded-xl px-3 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    ordersPageTab === 'finished'
                      ? 'bg-[#1E2538] text-[#FFCE00] shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{lang === 'my' ? 'ပြီးဆုံးပြီး ခရီးစဉ်' : 'Finished'}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums ${
                      ordersPageTab === 'finished'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {finishedBookings.length}
                  </span>
                </button>
              </div>

              {mapBooking && mapGeo && (
                <div className="rounded-t-3xl overflow-hidden shadow-[0_12px_32px_-12px_rgba(15,23,42,0.14)]">
                  <Suspense
                    fallback={
                      <div className="h-60 sm:h-72 rounded-t-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
                    }
                  >
                    <LiveTrackingMap
                      origin={mapGeo.origin}
                      destination={mapGeo.destination}
                      liveLocation={liveLocation}
                      driverName={driverProfile?.fullName ?? currentUser.displayName}
                      plateNumber={
                        vehicleMap.get(mapBooking.vehicleId)?.plateNumber ??
                        assignedVehicle?.plateNumber
                      }
                      lang={lang}
                      heightClass="h-56 sm:h-64"
                      badgeBottomClass="bottom-7"
                    />
                  </Suspense>
                </div>
              )}
            </div>

            {/* Layer 2: Slide-Over Orders Sheet (glides over the sticky switcher & map when scrolling) */}
            <div
              data-testid="driver-orders-sheet"
              className={
                mapBooking && mapGeo
                  ? 'relative z-10 -mt-5 rounded-t-3xl bg-[#F5F6FA] dark:bg-[#0B101B] pt-3 pb-4 shadow-[0_-12px_30px_-12px_rgba(15,23,42,0.28)] border-t border-slate-200/80 dark:border-slate-800 space-y-3.5'
                  : 'relative z-10 mt-3 space-y-3.5'
              }
            >
              {mapBooking && mapGeo && (
                <>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-[1px] top-6 bottom-0 -z-10 bg-[#F5F6FA] dark:bg-[#0B101B] transition-colors"
                  />
                  <div
                    aria-hidden="true"
                    className="mx-auto h-1.5 w-11 rounded-full bg-slate-300 dark:bg-slate-700"
                  />
                </>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-bold text-red-700 dark:text-red-300"
                >
                  {actionError}
                </div>
              )}

                {/* Interactive GPS Update & Active Task Progress Bar (shown on Active page) */}
                {ordersPageTab === 'active' && (() => {
                  const taskBooking = mapBooking;
                  const taskProgress = taskBooking
                    ? getDispatchTaskProgress(taskBooking)
                    : null;
                  const taskBusy = taskBooking
                    ? busyBookingId === taskBooking.id
                    : false;
                  const gpsAgeLabel = formatGpsUpdatedLabel(
                    liveLocation?.updatedAt,
                    nowTickMs,
                    lang
                  );
                  const speedKmh = formatSpeedKmh(liveLocation?.speed);
                  const activeIndex = taskBooking
                    ? unfinishedBookings.findIndex((b) => b.id === taskBooking.id)
                    : -1;
                  const hasActiveTripStream = activeTripBookings.length > 0;

                  const stepMeta: Record<
                    ActiveDispatchStep,
                    { en: string; my: string; ctaEn: string; ctaMy: string }
                  > = {
                    en_route_pickup: {
                      en: 'Accept',
                      my: 'သွားကြို',
                      ctaEn: 'Accept · En Route',
                      ctaMy: 'Accept · သွားကြိုမည်',
                    },
                    picked_up: {
                      en: 'Pick Up',
                      my: 'ကြိုပြီး',
                      ctaEn: 'Pick Up Passenger',
                      ctaMy: 'ခရီးသည် ကြိုပြီး',
                    },
                    completed: {
                      en: 'Complete',
                      my: 'ပြီးဆုံး',
                      ctaEn: 'Complete Task',
                      ctaMy: 'ခရီးစဉ် ပြီးဆုံး',
                    },
                  };

                  return (
                    <div
                      data-testid="driver-gps-task-bar"
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3.5 sm:px-4 py-3 space-y-3 text-xs shadow-2xs"
                    >
                      {/* Row 1: Interactive GPS Telemetry & Sync Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                          <span
                            className={`mt-0.5 sm:mt-0 h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                              gpsUpdating
                                ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300'
                                : gpsActive
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300'
                                  : gpsPaused
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {gpsUpdating ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Radio
                                className={`h-4 w-4 ${gpsActive ? 'animate-pulse' : ''}`}
                              />
                            )}
                          </span>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-extrabold text-[#1E2538] dark:text-white">
                                {gpsUpdating
                                  ? lang === 'my'
                                    ? 'GPS တည်နေရာ ရယူနေသည်...'
                                    : 'Updating GPS location...'
                                  : gpsActive
                                    ? lang === 'my'
                                      ? 'Live GPS တည်နေရာ ပေးပို့နေသည်'
                                      : 'Live GPS Tracking Active'
                                    : gpsPaused && hasActiveTripStream
                                      ? lang === 'my'
                                        ? 'Live GPS ခေတ္တရပ်ထားသည်'
                                        : 'Live GPS Paused'
                                      : lang === 'my'
                                        ? 'GPS တည်နေရာ အသင့်ရှိ'
                                        : 'GPS Standby · Ready'}
                              </span>
                              {gpsAgeLabel && (
                                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                                  {gpsAgeLabel}
                                </span>
                              )}
                              {speedKmh !== null && (
                                <span className="rounded-md bg-sky-50 dark:bg-sky-950/50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                                  {speedKmh} km/h
                                </span>
                              )}
                            </div>

                            {liveLocation ? (
                              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate mt-0.5">
                                {liveLocation.lat.toFixed(4)}, {liveLocation.lng.toFixed(4)}
                                {liveLocation.plateNumber ? ` · ${liveLocation.plateNumber}` : ''}
                              </p>
                            ) : (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {lang === 'my'
                                  ? 'Accept နှိပ်ပါက Auto GPS ပွင့်မည် (သို့) Update GPS ဖြင့် ချက်ချင်းပို့နိုင်သည်'
                                  : 'Auto-streams on Accept, or tap Update GPS anytime'}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid="driver-gps-update-btn"
                            disabled={gpsUpdating}
                            onClick={handleManualGpsUpdate}
                            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-[#FFCE00] dark:hover:bg-[#FFD93B] disabled:opacity-60 px-3 text-[11px] font-extrabold text-[#FFCE00] dark:text-[#1E2538] cursor-pointer interactive-press whitespace-nowrap"
                          >
                            {gpsUpdating ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <LocateFixed className="h-3.5 w-3.5" />
                            )}
                            <span>{lang === 'my' ? 'GPS အသစ်တင်' : 'Update GPS'}</span>
                          </button>

                          {(hasActiveTripStream || gpsError) && (
                            <button
                              type="button"
                              data-testid="driver-gps-toggle-btn"
                              onClick={handleToggleGpsStream}
                              aria-label={
                                gpsError
                                  ? lang === 'my'
                                    ? 'GPS ပြန်စမ်းမည်'
                                    : 'Retry GPS'
                                  : gpsPaused
                                    ? lang === 'my'
                                      ? 'Live GPS ပြန်ဖွင့်မည်'
                                      : 'Resume Live GPS'
                                    : lang === 'my'
                                      ? 'Live GPS ခေတ္တရပ်မည်'
                                      : 'Pause Live GPS'
                              }
                              className={`min-h-[36px] inline-flex items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold cursor-pointer interactive-press whitespace-nowrap ${
                                gpsError
                                  ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                              }`}
                            >
                              {gpsError ? (
                                <>
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>{lang === 'my' ? 'ပြန်စမ်း' : 'Retry'}</span>
                                </>
                              ) : gpsPaused ? (
                                <>
                                  <Play className="h-3.5 w-3.5" />
                                  <span>{lang === 'my' ? 'ပြန်ဖွင့်' : 'Resume'}</span>
                                </>
                              ) : (
                                <>
                                  <Pause className="h-3.5 w-3.5" />
                                  <span>{lang === 'my' ? 'ခေတ္တရပ်' : 'Pause'}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {gpsError && (
                        <div
                          role="status"
                          className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/70 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2"
                        >
                          <span>{gpsError}</span>
                        </div>
                      )}

                      {barFeedback && (
                        <div
                          role="status"
                          data-testid="driver-gps-task-feedback"
                          className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 px-3 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{barFeedback.text}</span>
                        </div>
                      )}

                      {/* Row 2: Interactive Complete Task Progress Bar */}
                      {taskBooking && taskProgress && (
                        <div
                          data-testid="driver-complete-task-bar"
                          className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {unfinishedBookings.length > 1 && activeIndex >= 0 && (
                                <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
                                  <button
                                    type="button"
                                    aria-label={
                                      lang === 'my' ? 'ရှေ့ခရီးစဉ်' : 'Previous active task'
                                    }
                                    onClick={() => {
                                      const prevIdx =
                                        (activeIndex - 1 + unfinishedBookings.length) %
                                        unfinishedBookings.length;
                                      setSelectedMapBookingId(unfinishedBookings[prevIdx].id);
                                    }}
                                    className="h-6 w-6 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                                  >
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="px-1 text-[10px] font-extrabold text-slate-500 dark:text-slate-400 tabular-nums">
                                    {activeIndex + 1}/{unfinishedBookings.length}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={
                                      lang === 'my' ? 'နောက်ခရီးစဉ်' : 'Next active task'
                                    }
                                    onClick={() => {
                                      const nextIdx =
                                        (activeIndex + 1) % unfinishedBookings.length;
                                      setSelectedMapBookingId(unfinishedBookings[nextIdx].id);
                                    }}
                                    className="h-6 w-6 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                                  >
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  const card = document.querySelector(
                                    `[data-testid="driver-order-${taskBooking.referenceCode}"]`
                                  );
                                  card?.scrollIntoView({
                                    behavior: 'smooth',
                                    block: 'center',
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 min-w-0 rounded-lg bg-[#FFF6CC] dark:bg-[#FFCE00]/15 hover:bg-[#FFCE00]/50 px-2 py-1 text-left cursor-pointer transition-colors"
                                title={
                                  lang === 'my'
                                    ? 'ခရီးစဉ်ကတ်သို့ ဆင်းကြည့်မည်'
                                    : 'Jump to order card'
                                }
                              >
                                <span className="font-mono text-[11px] font-extrabold text-red-600 dark:text-[#FFCE00] shrink-0">
                                  {taskBooking.referenceCode}
                                </span>
                                <span className="text-[11px] font-bold text-[#1E2538] dark:text-slate-200 truncate">
                                  {getRouteLabel(taskBooking.route, lang)}
                                </span>
                              </button>
                            </div>

                            <span className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 tabular-nums">
                              {lang === 'my'
                                ? `အဆင့် ${taskProgress.completedSteps}/${taskProgress.totalSteps}`
                                : `Task ${taskProgress.completedSteps}/${taskProgress.totalSteps}`}{' '}
                              · {taskProgress.percent}%
                            </span>
                          </div>

                          {/* Progress Fill Track */}
                          <div
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={taskProgress.percent}
                            aria-label={
                              lang === 'my'
                                ? 'ခရီးစဉ် ပြီးမြောက်မှု အခြေအနေ'
                                : 'Active trip task progress'
                            }
                            className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                          >
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                taskProgress.completedSteps === 2
                                  ? 'bg-emerald-500'
                                  : taskProgress.completedSteps === 1
                                    ? 'bg-sky-500'
                                    : 'bg-[#FFCE00]'
                              }`}
                              style={{ width: `${Math.max(8, taskProgress.percent)}%` }}
                            />
                          </div>

                          {/* Interactive 3-Step Task Checkpoints + Quick Complete CTA */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {DISPATCH_TASK_STEPS.map((step, idx) => {
                                const done = taskProgress.completedSteps > idx;
                                const isNext = taskProgress.nextStep === step;
                                const meta = stepMeta[step];
                                const label = lang === 'my' ? meta.my : meta.en;

                                if (done) {
                                  return (
                                    <span
                                      key={step}
                                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      <span>{label}</span>
                                    </span>
                                  );
                                }

                                return (
                                  <button
                                    key={step}
                                    type="button"
                                    disabled={!isNext || taskBusy}
                                    data-testid={`driver-taskbar-step-${step}`}
                                    onClick={() => {
                                      if (isNext) {
                                        void handleDispatchAction(taskBooking, step);
                                      }
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                                      isNext
                                        ? step === 'en_route_pickup'
                                          ? 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] cursor-pointer interactive-press shadow-2xs'
                                          : step === 'picked_up'
                                            ? 'bg-sky-600 hover:bg-sky-700 text-white cursor-pointer interactive-press shadow-2xs'
                                            : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer interactive-press shadow-2xs'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-75'
                                    }`}
                                  >
                                    <span className="h-4 w-4 rounded-full bg-black/10 dark:bg-white/10 inline-flex items-center justify-center text-[10px] font-extrabold tabular-nums">
                                      {idx + 1}
                                    </span>
                                    <span>{label}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {taskProgress.nextStep && (
                              <button
                                type="button"
                                disabled={taskBusy}
                                data-testid="driver-taskbar-next-btn"
                                onClick={() => {
                                  if (taskProgress.nextStep) {
                                    void handleDispatchAction(
                                      taskBooking,
                                      taskProgress.nextStep
                                    );
                                  }
                                }}
                                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-extrabold shadow-xs cursor-pointer interactive-press disabled:opacity-60 whitespace-nowrap ${
                                  taskProgress.nextStep === 'completed'
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : taskProgress.nextStep === 'picked_up'
                                      ? 'bg-sky-600 hover:bg-sky-700 text-white'
                                      : 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538]'
                                }`}
                              >
                                {taskBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : taskProgress.nextStep === 'completed' ? (
                                  <BadgeCheck className="h-3.5 w-3.5" />
                                ) : taskProgress.nextStep === 'picked_up' ? (
                                  <UserRound className="h-3.5 w-3.5" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {lang === 'my'
                                    ? stepMeta[taskProgress.nextStep].ctaMy
                                    : stepMeta[taskProgress.nextStep].ctaEn}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {(ordersPageTab === 'active'
                  ? unfinishedBookings.length === 0
                  : finishedBookings.length === 0) ? (
                  <div className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-2.5">
                    {ordersPageTab === 'active' ? (
                      <>
                        <CarFront className="h-9 w-9 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p className="text-sm font-extrabold text-[#1E2538] dark:text-white">
                          {lang === 'my'
                            ? finishedBookings.length > 0
                              ? 'လက်ရှိ မပြီးသေးသော ခရီးစဉ် မရှိပါ'
                              : 'တာဝန်ပေးထားသော ခရီးစဉ် မရှိသေးပါ'
                            : finishedBookings.length > 0
                              ? 'No unfinished orders right now'
                              : 'No assigned orders in your queue yet'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {lang === 'my'
                            ? 'Admin မှ ဘိုကင်အတည်ပြုပြီး သင့်ထံ တာဝန်ပေးသည့်အခါ ဤနေရာတွင် ချက်ချင်းပေါ်လာပါမည်။'
                            : 'New confirmed dispatches assigned to you by Admin will appear here immediately.'}
                        </p>
                        {finishedBookings.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setOrdersPageTab('finished');
                              setSelectedMapBookingId(null);
                            }}
                            className="mt-1 min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-4 text-xs font-extrabold text-[#1E2538] dark:text-[#FFCE00] cursor-pointer"
                          >
                            <BadgeCheck className="h-3.5 w-3.5" />
                            {lang === 'my'
                              ? `ပြီးဆုံးပြီး ခရီးစဉ် (${finishedBookings.length}) ကြည့်ရန်`
                              : `View Finished Trips (${finishedBookings.length})`}
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <BadgeCheck className="h-9 w-9 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p className="text-sm font-extrabold text-[#1E2538] dark:text-white">
                          {lang === 'my'
                            ? 'ပြီးဆုံးပြီး ခရီးစဉ် မရှိသေးပါ'
                            : 'No finished trips yet'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {lang === 'my'
                            ? 'ခရီးစဉ် Finish နှိပ်ပြီးပါက ဤစာမျက်နှာတွင် သိမ်းဆည်းပြသပါမည်။'
                            : 'Completed trips will move to this page automatically after you tap Finish.'}
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <div
                    className="space-y-3.5"
                    data-testid={
                      ordersPageTab === 'active'
                        ? 'driver-orders-list'
                        : 'driver-finished-orders-list'
                    }
                  >
                    {(ordersPageTab === 'active'
                      ? unfinishedBookings
                      : paginatedFinished.items
                    ).map((booking) => {
                      const veh = vehicleMap.get(booking.vehicleId);
                      const ds = normalizeBookingDispatchStatus(booking);
                      const badge = DISPATCH_BADGE[ds];
                      const isBusy = busyBookingId === booking.id;
                      const isFinished = ds === 'completed' || booking.status === 'Completed';
                      const passengerTel = isFinished ? null : formatTelHref(booking.passengerPhone);
                      const seatCodes =
                        booking.type === 'charter'
                          ? t.ticket.wholeCar
                          : booking.seatIds
                              .map((id) =>
                                veh
                                  ? getSeatLayout(veh.layout).find((s) => s.id === id)
                                      ?.code ?? id
                                  : id
                              )
                              .join(', ');

                      return (
                        <article
                          key={booking.id}
                          data-testid={`driver-order-${booking.referenceCode}`}
                          className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200/80 dark:border-slate-800 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.09)] p-4 sm:p-5 space-y-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-extrabold text-red-600 dark:text-[#FFCE00]">
                                  {booking.referenceCode}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${badge.classes}`}
                                >
                                  {lang === 'my' ? badge.my : badge.en}
                                </span>
                                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                  {seatCodes}
                                </span>
                              </div>
                              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white">
                                {getRouteLabel(booking.route, lang)}
                              </h2>
                              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {booking.date} · {formatTimeDisplay(booking.time)}
                                {veh ? ` · ${veh.name} (${veh.plateNumber})` : ''}
                              </p>
                            </div>

                            <div className="text-right">
                              <span className="font-mono text-base font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums block">
                                {formatMmk(booking.totalFareMmk)}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                {booking.paymentMethod} ·{' '}
                                {booking.paymentStatus === 'paid'
                                  ? t.ticket.statusPaid
                                  : t.ticket.statusUnpaid}
                              </span>
                            </div>
                          </div>

                          {/* Passenger & Pickup/Dropoff Box */}
                          <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 p-3.5 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                  {t.ticket.passenger}
                                </span>
                                <span className="text-sm font-extrabold text-[#1E2538] dark:text-white">
                                  {booking.passengerName}
                                </span>
                              </div>
                              {!isFinished && passengerTel && (
                                <a
                                  href={passengerTel}
                                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 text-xs font-extrabold text-white interactive-press"
                                >
                                  <PhoneCall className="h-3.5 w-3.5" />
                                  {booking.passengerPhone}
                                </a>
                              )}
                            </div>

                            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <p className="flex items-start gap-1.5 text-slate-700 dark:text-slate-200">
                                <MapPin className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                                <span>
                                  <strong className="block text-[10px] uppercase text-slate-400">
                                    {lang === 'my' ? 'ကြိုရမည့်နေရာ' : 'Pickup'}
                                  </strong>
                                  {booking.pickupPoint}
                                </span>
                              </p>
                              <p className="flex items-start gap-1.5 text-slate-700 dark:text-slate-200">
                                <Navigation className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                                <span>
                                  <strong className="block text-[10px] uppercase text-slate-400">
                                    {lang === 'my' ? 'ပို့ရမည့်နေရာ' : 'Dropoff'}
                                  </strong>
                                  {booking.dropoffPoint}
                                </span>
                              </p>
                            </div>
                          </div>

                          {/* Timestamps */}
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {booking.assignedAt && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                Assigned {new Date(booking.assignedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                            {booking.acceptedAt && (
                              <span>
                                Accepted {new Date(booking.acceptedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                            {booking.pickedUpAt && (
                              <span>
                                Picked Up {new Date(booking.pickedUpAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                            {booking.completedAt && (
                              <span>
                                Finished {new Date(booking.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>

                          {/* Action Buttons (>= 46px tall mobile touch targets) — hidden for finished trips */}
                          {!isFinished && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMapBookingId(booking.id);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3.5 text-xs font-bold text-[#1E2538] dark:text-slate-200 cursor-pointer"
                              >
                                <Navigation className="h-3.5 w-3.5" />
                                {lang === 'my' ? 'မြေပုံကြည့်' : 'Show Route Map'}
                              </button>

                              {(ds === 'assigned' || ds === 'unassigned') && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  data-testid={`driver-accept-${booking.referenceCode}`}
                                  onClick={() =>
                                    void handleDispatchAction(booking, 'en_route_pickup')
                                  }
                                  className="flex-1 sm:flex-none min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-60 px-5 text-sm font-extrabold text-[#1E2538] shadow-xs cursor-pointer interactive-press"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                  {lang === 'my'
                                    ? 'Accept · သွားကြိုမည်'
                                    : 'Accept · Going to Pick Up'}
                                </button>
                              )}

                              {ds === 'en_route_pickup' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  data-testid={`driver-pickup-${booking.referenceCode}`}
                                  onClick={() =>
                                    void handleDispatchAction(booking, 'picked_up')
                                  }
                                  className="flex-1 sm:flex-none min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 px-5 text-sm font-extrabold text-white shadow-xs cursor-pointer interactive-press"
                                >
                                  <UserRound className="h-4 w-4" />
                                  {lang === 'my'
                                    ? 'Pick Up · ခရီးသည်ကြိုပြီး'
                                    : 'Pick Up Passenger'}
                                </button>
                              )}

                              {ds === 'picked_up' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  data-testid={`driver-finish-${booking.referenceCode}`}
                                  onClick={() =>
                                    void handleDispatchAction(booking, 'completed')
                                  }
                                  className="flex-1 sm:flex-none min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-5 text-sm font-extrabold text-white shadow-xs cursor-pointer interactive-press"
                                >
                                  <BadgeCheck className="h-4 w-4" />
                                  {lang === 'my' ? 'Finish · ခရီးစဉ်ပြီးဆုံး' : 'Finish Trip'}
                                </button>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}

                    {ordersPageTab === 'finished' && paginatedFinished.totalPages > 1 && (
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          disabled={!paginatedFinished.hasPrev}
                          onClick={() => setFinishedPage((p) => Math.max(1, p - 1))}
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-45 px-3 text-xs font-extrabold text-[#1E2538] dark:text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          {lang === 'my' ? 'ရှေ့သို့' : 'Prev'}
                        </button>
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                          {paginatedFinished.startIndex}–{paginatedFinished.endIndex} /{' '}
                          {paginatedFinished.totalItems} ·{' '}
                          {lang === 'my'
                            ? `စာမျက်နှာ ${paginatedFinished.page}/${paginatedFinished.totalPages}`
                            : `Page ${paginatedFinished.page}/${paginatedFinished.totalPages}`}
                        </span>
                        <button
                          type="button"
                          disabled={!paginatedFinished.hasNext}
                          onClick={() =>
                            setFinishedPage((p) =>
                              Math.min(paginatedFinished.totalPages, p + 1)
                            )
                          }
                          className="min-h-[38px] inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-45 px-3 text-xs font-extrabold text-[#1E2538] dark:text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {lang === 'my' ? 'နောက်သို့' : 'Next'}
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
        )}

        {/* TAB 2: PAYMENTS & CASH BALANCE CREDIT */}
        {tab === 'payments' && (
          <div data-testid="driver-payments-section" className="space-y-4">
            {/* Cash Balance Credit Owed to Company Hero Card */}
            <section className="rounded-3xl bg-[#1E2538] text-white p-5 sm:p-6 shadow-lg border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FFCE00]">
                    <Banknote className="h-4 w-4" />
                    {lang === 'my'
                      ? 'ကုမ္ပဏီသို့ ပြန်ပေးရန်ကျန် Cash လက်ကျန်'
                      : 'Cash Balance Owed to Company'}
                  </span>
                  <p
                    data-testid="driver-payments-owed-amount"
                    className="font-mono text-2xl sm:text-3xl font-extrabold mt-1 tabular-nums text-white"
                  >
                    {formatMmk(cashBalanceSummary.cashBalanceOwedMmk)}
                  </p>
                  <p className="text-xs text-slate-300 mt-1">
                    {cashBalanceSummary.cashBalanceOwedMmk > 0
                      ? lang === 'my'
                        ? 'Cash ငွေသားဖြင့် ကောက်ခံထားပြီး ကုမ္ပဏီသို့ မရှင်းရသေးသော လက်ကျန်ငွေ ဖြစ်ပါသည်။'
                        : 'Collected from Cash bookings and awaiting clearance with Company Admin.'
                      : cashBalanceSummary.cashCreditOverpaidMmk > 0
                        ? lang === 'my'
                          ? `ကုမ္ပဏီဘက်မှ ပြန်အမ်းရန် / Credit လက်ကျန်: ${formatMmk(cashBalanceSummary.cashCreditOverpaidMmk)}`
                          : `Credit over-remitted: ${formatMmk(cashBalanceSummary.cashCreditOverpaidMmk)}`
                        : lang === 'my'
                          ? 'လက်ရှိ Cash လက်ကျန် အားလုံး ရှင်းလင်းပြီး ဖြစ်ပါသည်။'
                          : 'All collected cash trips are cleared with Company Admin.'}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold shrink-0 ${
                    cashBalanceSummary.cashBalanceOwedMmk > 0
                      ? 'bg-[#FFCE00] text-[#1E2538]'
                      : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {cashBalanceSummary.cashBalanceOwedMmk > 0
                    ? lang === 'my'
                      ? 'ရှင်းရန်ကျန်ရှိ'
                      : 'Balance Due'
                    : lang === 'my'
                      ? 'ရှင်းပြီး'
                      : 'All Clear'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-2.5 pt-3 border-t border-white/10">
                <div className="rounded-2xl bg-white/5 p-2.5 sm:p-3 flex flex-col justify-between gap-1">
                  <span className="block text-[10px] font-bold uppercase text-slate-400 leading-tight">
                    <span className="sm:hidden">{lang === 'my' ? 'ကောက်ခံ' : 'Collected'}</span>
                    <span className="hidden sm:inline">{lang === 'my' ? 'Cash ကောက်ခံ' : 'Cash Collected'}</span>
                  </span>
                  <div>
                    <span className="font-mono text-sm sm:text-base font-extrabold text-[#FFCE00] tabular-nums block leading-none">
                      {cashBalanceSummary.cashCollectedMmk.toLocaleString('en-US')}
                    </span>
                    <span className="text-[10px] font-bold text-[#FFCE00]/70">MMK</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/5 p-2.5 sm:p-3 flex flex-col justify-between gap-1">
                  <span className="block text-[10px] font-bold uppercase text-slate-400 leading-tight">
                    <span className="sm:hidden">{lang === 'my' ? 'ရှင်းပြီး' : 'Cleared'}</span>
                    <span className="hidden sm:inline">{lang === 'my' ? 'ရှင်းပြီးငွေ' : 'Cleared'}</span>
                  </span>
                  <div>
                    <span className="font-mono text-sm sm:text-base font-extrabold text-emerald-300 tabular-nums block leading-none">
                      {cashBalanceSummary.cashClearedMmk.toLocaleString('en-US')}
                    </span>
                    <span className="text-[10px] font-bold text-emerald-300/70">MMK</span>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/5 p-2.5 sm:p-3 flex flex-col justify-between gap-1">
                  <span className="block text-[10px] font-bold uppercase text-slate-400 leading-tight">
                    <span className="sm:hidden">{lang === 'my' ? 'Digital' : 'Digital'}</span>
                    <span className="hidden sm:inline">{lang === 'my' ? 'Digital ပေးချေ' : 'Digital Trips'}</span>
                  </span>
                  <div>
                    <span className="font-mono text-sm sm:text-base font-extrabold text-sky-300 tabular-nums block leading-none">
                      {cashBalanceSummary.digitalTotalMmk.toLocaleString('en-US')}
                    </span>
                    <span className="text-[10px] font-bold text-sky-300/70">MMK</span>
                  </div>
                </div>
              </div>

              {cashBalanceSummary.cashPendingMmk > 0 && (
                <p className="text-[11px] font-semibold text-amber-200 bg-amber-500/15 border border-amber-400/25 rounded-xl px-3 py-2 tabular-nums">
                  {lang === 'my'
                    ? `မကောက်ခံရသေးသော Cash ခရီးစဉ်များ: ${formatMmk(cashBalanceSummary.cashPendingMmk)} (ခရီးသည်ကြိုပြီးပါက လက်ကျန်ထဲသို့ ထည့်သွင်းပါမည်)`
                    : `Upcoming Cash bookings not yet picked up: ${formatMmk(cashBalanceSummary.cashPendingMmk)} (added to owed balance once picked up, completed, or marked Paid).`}
                </p>
              )}
            </section>

            {/* Unified Transaction History */}
            <section className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
                  {lang === 'my' ? 'ငွေပေးချေမှု မှတ်တမ်း' : 'Transaction History'}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', en: 'All', my: 'အားလုံး' },
                      { id: 'cash', en: 'Cash', my: 'Cash' },
                      { id: 'digital', en: 'Digital', my: 'Digital' },
                      { id: 'clearance', en: 'Clearances', my: 'ငွေရှင်း' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPaymentFilter(f.id)}
                      className={`min-h-[32px] rounded-xl px-3 text-xs font-extrabold cursor-pointer transition-colors ${
                        paymentFilter === f.id
                          ? 'bg-[#1E2538] text-[#FFCE00]'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {lang === 'my' ? f.my : f.en}
                    </button>
                  ))}
                </div>
              </div>

              {filteredLedgerEntries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-1.5">
                  <Wallet className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {lang === 'my'
                      ? 'ငွေစာရင်းမှတ်တမ်း မရှိသေးပါ။'
                      : 'No transactions match this filter yet.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5" data-testid="driver-transactions-list">
                  {filteredLedgerEntries.map((entry) => {
                    if (entry.kind === 'clearance' && entry.settlement) {
                      const s = entry.settlement;
                      return (
                        <article
                          key={entry.id}
                          className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                <BadgeCheck className="h-3 w-3" />
                                {lang === 'my' ? 'ငွေရှင်းပြီး' : 'Cash Cleared'}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {s.date}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-[#1E2538] dark:text-slate-100">
                              {s.note ||
                                (lang === 'my'
                                  ? 'Admin မှ Cash လက်ခံရှင်းလင်းပြီး'
                                  : 'Cash handed over & cleared by Admin')}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                            -{formatMmk(s.amountMmk)}
                          </span>
                        </article>
                      );
                    }

                    if (!entry.booking) return null;
                    const bk = entry.booking;
                    const isCash = bk.paymentMethod === 'Cash';
                    const cashHeld = isCashCollectedByDriver(bk);
                    const isPaid = bk.paymentStatus === 'paid';
                    return (
                      <article
                        key={entry.id}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#F5F6FA]/70 dark:bg-slate-800/40 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-extrabold text-red-600 dark:text-[#FFCE00]">
                              {bk.referenceCode}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                isCash
                                  ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200'
                                  : 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200'
                              }`}
                            >
                              {bk.paymentMethod}
                            </span>
                            {isPaid && (
                              <span className="rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                                {lang === 'my' ? 'Paid' : 'Paid'}
                              </span>
                            )}
                            {isCash && cashHeld && (
                              <span className="rounded-full bg-slate-200 dark:bg-slate-700 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                                {lang === 'my' ? 'လက်ဝယ်ရှိ' : 'Cash Collected'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-[#1E2538] dark:text-white truncate">
                            {getRouteLabel(bk.route, lang)} · {bk.passengerName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {bk.date} · {formatTimeDisplay(bk.time)} · {bk.status}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono text-sm font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums block">
                            {formatMmk(bk.totalFareMmk)}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {isCash
                              ? cashHeld
                                ? lang === 'my'
                                  ? 'ကုမ္ပဏီသို့ပေးရန်'
                                  : 'Owed to Company'
                                : lang === 'my'
                                  ? 'မကောက်ခံရသေး'
                                  : 'Pending Pickup'
                              : lang === 'my'
                                ? 'ကုမ္ပဏီတိုက်ရိုက်'
                                : 'Direct to Company'}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: NOTIFICATIONS */}
        {tab === 'notifications' && (
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
                {lang === 'my' ? 'ယာဉ်မောင်း အကြောင်းကြားချက်များ' : 'Dispatch Notifications'}
              </h2>
              {unreadNotifs.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onMarkAllNotificationsRead(unreadNotifs.map((n) => n.id))
                  }
                  className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 text-xs font-bold text-[#1E2538] dark:text-slate-200 cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {lang === 'my' ? 'အားလုံးဖတ်ပြီး' : 'Mark all read'}
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                {lang === 'my'
                  ? 'အကြောင်းကြားချက်အသစ် မရှိသေးပါ။'
                  : 'No dispatch notifications yet.'}
              </p>
            ) : (
              <div className="space-y-2">
                {notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      onMarkNotificationRead(notif.id);
                      setTab('orders');
                    }}
                    className={`w-full text-left rounded-2xl border p-3.5 space-y-1 cursor-pointer transition-colors ${
                      notif.read
                        ? 'bg-[#F5F6FA]/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800'
                        : 'bg-[#FFFDF2] dark:bg-yellow-950/20 border-[#FFCE00]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1E2538] dark:text-white">
                        {lang === 'my' ? notif.titleMy : notif.titleEn}
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {new Date(notif.createdAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {lang === 'my' ? notif.messageMy : notif.messageEn}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: DRIVER PROFILE & CREDENTIALS */}
        {tab === 'profile' && (
          <section
            data-testid="driver-profile-section"
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {driverProfile?.photoDataUrl || driverProfile?.photoUrl ? (
                  <img
                    src={driverProfile.photoDataUrl || driverProfile.photoUrl}
                    alt={driverProfile.fullName}
                    className="h-16 w-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-2xl bg-[#1E2538] text-[#FFCE00] font-display text-xl font-extrabold flex items-center justify-center shrink-0">
                    {(driverProfile?.fullName ?? currentUser.displayName)
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                )}
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#1E2538] dark:text-white">
                    {driverProfile?.fullName ?? currentUser.displayName}
                  </h2>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {currentUser.email}
                  </p>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                    <BadgeCheck className="h-3 w-3" />
                    Ever New EV Driver
                  </span>
                </div>
              </div>

              {driverProfile && (
                <DriverContactButtons
                  phone={driverProfile.phone}
                  viberNumber={driverProfile.viberNumber}
                  driverName={driverProfile.fullName}
                  lang={lang}
                />
              )}
            </div>

            {driverProfile ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 p-3.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      NRC / National ID
                    </span>
                    <span className="font-mono font-extrabold text-[#1E2538] dark:text-white mt-0.5 block">
                      {driverProfile.nrc}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 p-3.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      {lang === 'my' ? 'လိုင်စင်နံပါတ်' : 'License Number'}
                    </span>
                    <span className="font-mono font-extrabold text-[#1E2538] dark:text-white mt-0.5 block">
                      {driverProfile.licenseNumber}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 p-3.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      {lang === 'my' ? 'လိုင်စင်သက်တမ်းကုန်ရက်' : 'License Expiry'}
                    </span>
                    <span className="font-mono font-extrabold text-[#1E2538] dark:text-white mt-0.5 block tabular-nums">
                      {driverProfile.licenseExpiryDate}
                    </span>
                    {licenseExpiry && (
                      <span
                        className={`mt-1 inline-block text-[11px] font-extrabold ${
                          licenseExpiry.severity === 'expired'
                            ? 'text-red-600 dark:text-red-300'
                            : licenseExpiry.severity === 'expiring_soon'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {formatLicenseCountdownBannerText(licenseExpiry, lang)}
                      </span>
                    )}
                  </div>
                  <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 p-3.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      {lang === 'my' ? 'ဖုန်း / Viber' : 'Phone & Viber'}
                    </span>
                    <span className="font-mono font-bold text-[#1E2538] dark:text-white mt-0.5 block tabular-nums">
                      {driverProfile.phone} / {driverProfile.viberNumber}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 p-3.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      {lang === 'my' ? 'နေရပ်လိပ်စာ' : 'Address'}
                    </span>
                    <span className="font-semibold text-[#1E2538] dark:text-slate-100 mt-0.5 block">
                      {driverProfile.address}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 p-3.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      {lang === 'my' ? 'တာဝန်ကျ EV ကား' : 'Assigned EV Vehicle'}
                    </span>
                    <span className="font-bold text-[#1E2538] dark:text-[#FFCE00] mt-0.5 block">
                      {assignedVehicle
                        ? `${assignedVehicle.name} (${assignedVehicle.plateNumber})`
                        : lang === 'my'
                          ? 'မသတ်မှတ်ရသေး'
                          : 'Unassigned'}
                    </span>
                  </div>
                </div>

                {(driverProfile.hireDate ||
                  driverProfile.bloodGroup ||
                  driverProfile.languageShiftNotes ||
                  driverProfile.bankPayoutRef) && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {driverProfile.hireDate && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Hire Date
                        </span>
                        <span className="font-mono font-bold tabular-nums">
                          {driverProfile.hireDate}
                        </span>
                      </div>
                    )}
                    {driverProfile.bloodGroup && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Blood Group
                        </span>
                        <span className="font-bold">{driverProfile.bloodGroup}</span>
                      </div>
                    )}
                    {driverProfile.languageShiftNotes && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Shift / Languages
                        </span>
                        <span className="font-semibold">
                          {driverProfile.languageShiftNotes}
                        </span>
                      </div>
                    )}
                    {driverProfile.bankPayoutRef && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Payout Ref
                        </span>
                        <span className="font-mono font-semibold">
                          {driverProfile.bankPayoutRef}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {driverProfile.emergencyContacts.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {lang === 'my' ? 'အရေးပေါ် ဆက်သွယ်ရန်' : 'Emergency Contacts'}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {driverProfile.emergencyContacts.map((ec, idx) => {
                        const ecTel = formatTelHref(ec.phone);
                        return (
                          <div
                            key={`${ec.name}-${idx}`}
                            className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 flex items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <p className="font-bold text-[#1E2538] dark:text-white">
                                {ec.name}
                              </p>
                              <p className="text-slate-500 dark:text-slate-400">
                                {ec.relation}
                              </p>
                            </div>
                            {ecTel ? (
                              <a
                                href={ecTel}
                                className="min-h-[36px] inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 font-mono font-bold text-white tabular-nums"
                              >
                                <PhoneCall className="h-3.5 w-3.5" />
                                {ec.phone}
                              </a>
                            ) : (
                              <span className="font-mono font-bold">{ec.phone}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'my'
                  ? 'ယာဉ်မောင်းကိုယ်ရေးအချက်အလက်ကို Admin မှ ဖြည့်သွင်းပြီးပါက ဤနေရာတွင် ပေါ်လာပါမည်။'
                  : 'Driver profile details managed by Dispatch Admin will appear here.'}
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
