import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  FileText,
  History,
  Navigation,
  ReceiptText,
  Ticket,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AppNotification,
  Booking,
  BookingStatus,
  DispatchStatus,
  DriverLiveLocation,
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
  normalizeBookingDispatchStatus,
  resolveBookingRouteGeo,
} from '../utils/dispatchLifecycle';
import { CarSeatIcon } from './CarSeatIcon';
import { DevicePermissionsPanel } from './DevicePermissionsPanel';
import { DriverContactButtons } from './DriverContactButtons';
import { VehicleCardImage } from './VehicleCardImage';
import { useDevicePermissions } from '../hooks/useDevicePermissions';
import { useProgressiveList } from '../hooks/useProgressiveList';
import { PROGRESSIVE_LIST_BATCH } from '../utils/pagination';
import { ProgressiveLoadFooter } from './ProgressiveLoadFooter';
import { REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';

const LiveTrackingMap = lazy(() =>
  import('./LiveTrackingMap').then((m) => ({ default: m.LiveTrackingMap }))
);

type BookingFilterTab = 'all' | 'active' | 'history';

interface OrdersViewProps {
  currentUser: UserProfile | null;
  bookings: Booking[];
  vehicles: Vehicle[];
  driverLocations?: DriverLiveLocation[];
  onSubscribeDriverLocation?: (
    driverId: string,
    onUpdate: (loc: DriverLiveLocation | null) => void
  ) => () => void;
  notifications?: AppNotification[];
  lang: Language;
  t: TranslationStrings;
  onSelectBooking: (booking: Booking) => void;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: (ids: string[]) => void;
  onDismissNotification?: (id: string) => void;
  onGoToSignIn: () => void;
}

const STATUS_BADGE: Record<BookingStatus, string> = {
  Pending:
    'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  Confirmed:
    'bg-yellow-50 dark:bg-yellow-950/50 text-amber-900 dark:text-[#FFCE00] border-yellow-300 dark:border-yellow-700/70',
  'Picked Up':
    'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  Completed:
    'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  Cancelled:
    'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70',
};

const PROGRESS_STEPS: { key: BookingStatus; labelEn: string; labelMy: string }[] = [
  { key: 'Pending', labelEn: 'Pending', labelMy: 'စောင့်ဆိုင်း' },
  { key: 'Confirmed', labelEn: 'Confirmed', labelMy: 'အတည်ပြုပြီး' },
  { key: 'Picked Up', labelEn: 'Picked Up', labelMy: 'ကြိုပြီး' },
  { key: 'Completed', labelEn: 'Completed', labelMy: 'ပြီးဆုံး' },
];

function formatPassengerBookingStatus(status: BookingStatus, lang: Language): string {
  switch (status) {
    case 'Pending':
      return lang === 'my'
        ? 'Admin အတည်ပြုရန် စောင့်ဆိုင်းဆဲ (Pending)'
        : 'Pending Admin Approval';
    case 'Confirmed':
      return lang === 'my' ? 'အတည်ပြုပြီး (Confirmed)' : 'Confirmed';
    case 'Picked Up':
      return lang === 'my' ? 'ကြိုပြီး (Picked Up)' : 'Picked Up';
    case 'Completed':
      return lang === 'my' ? 'ပြီးဆုံး (Completed)' : 'Completed';
    case 'Cancelled':
      return lang === 'my' ? 'ပယ်ဖျက်ပြီး (Cancelled)' : 'Cancelled';
  }
}

const DISPATCH_CHIP: Record<
  DispatchStatus,
  { en: string; my: string; classes: string }
> = {
  unassigned: {
    en: 'Awaiting Driver Dispatch',
    my: 'ယာဉ်မောင်း သတ်မှတ်ရန် စောင့်ဆိုင်း',
    classes: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
  assigned: {
    en: 'Driver Assigned',
    my: 'ယာဉ်မောင်း သတ်မှတ်ပြီး',
    classes: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
  en_route_pickup: {
    en: 'Driver Going to Pick Up',
    my: 'ယာဉ်မောင်း သွားကြိုနေသည်',
    classes: 'bg-[#FFCE00] text-[#1E2538]',
  },
  picked_up: {
    en: 'Picked Up · En Route',
    my: 'ကြိုပြီး · လမ်းခရီးသွားနေသည်',
    classes: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200',
  },
  completed: {
    en: 'Completed',
    my: 'ပြီးဆုံး',
    classes: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
};

export const OrdersView: React.FC<OrdersViewProps> = ({
  currentUser,
  bookings,
  vehicles,
  driverLocations = [],
  onSubscribeDriverLocation,
  notifications = [],
  lang,
  t,
  onSelectBooking,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDismissNotification,
  onGoToSignIn,
}) => {
  const [bookingTab, setBookingTab] = useState<BookingFilterTab>('all');
  const [copiedRefCode, setCopiedRefCode] = useState<string | null>(null);
  const [trackingBookingId, setTrackingBookingId] = useState<string | null>(null);
  const [liveTrackedLocation, setLiveTrackedLocation] =
    useState<DriverLiveLocation | null>(null);
  const {
    notifPerm,
    locationPerm,
    nearestCity,
    notifNote,
    locationError,
    requestingNotif,
    requestingLocation,
    showPromptBanner,
    requestNotifications,
    requestLocation,
    dismissPrompt,
  } = useDevicePermissions(lang);

  const unreadNotifIds = useMemo(
    () => notifications.filter((n) => !n.read).map((n) => n.id),
    [notifications]
  );

  const notifList = useProgressiveList(
    notifications,
    'passenger-notifications',
    PROGRESSIVE_LIST_BATCH
  );

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const myBookings = useMemo(() => {
    if (!currentUser) return [];
    const emailLower = currentUser.email.toLowerCase();
    return bookings
      .filter(
        (b) =>
          b.userId === currentUser.uid ||
          (b.userEmail && b.userEmail.toLowerCase() === emailLower)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [bookings, currentUser]);

  const activeBookingsList = useMemo(
    () =>
      myBookings.filter(
        (b) => b.status === 'Pending' || b.status === 'Confirmed' || b.status === 'Picked Up'
      ),
    [myBookings]
  );

  const rideHistoryList = useMemo(
    () =>
      myBookings.filter(
        (b) =>
          b.status === 'Completed' ||
          b.status === 'Cancelled' ||
          b.paymentStatus === 'paid'
      ),
    [myBookings]
  );

  const paidBookingsCount = useMemo(
    () => myBookings.filter((b) => b.paymentStatus === 'paid').length,
    [myBookings]
  );

  const visibleBookings = useMemo(() => {
    if (bookingTab === 'active') return activeBookingsList;
    if (bookingTab === 'history') return rideHistoryList;
    return myBookings;
  }, [bookingTab, activeBookingsList, rideHistoryList, myBookings]);

  const bookingsList = useProgressiveList(
    visibleBookings,
    bookingTab,
    PROGRESSIVE_LIST_BATCH
  );

  const trackedBooking = useMemo(
    () =>
      activeBookingsList.find(
        (b) =>
          b.id === trackingBookingId &&
          b.status !== 'Pending' &&
          b.status !== 'Cancelled' &&
          b.status !== 'Completed'
      ) ?? null,
    [activeBookingsList, trackingBookingId]
  );

  // Scoped real-time location subscription ONLY for the single tracked active trip
  useEffect(() => {
    if (!trackedBooking || !onSubscribeDriverLocation) {
      setLiveTrackedLocation(null);
      return;
    }
    const veh = vehicleMap.get(trackedBooking.vehicleId);
    const driverId =
      trackedBooking.assignedDriverId || veh?.assignedDriverId || '';
    if (!driverId) return;

    const unsub = onSubscribeDriverLocation(driverId, (loc) => {
      setLiveTrackedLocation(loc);
    });
    return () => {
      unsub();
    };
  }, [trackedBooking?.id, trackedBooking?.assignedDriverId, onSubscribeDriverLocation, vehicleMap]);

  const copyBookingRef = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRefCode(code);
      setTimeout(() => {
        setCopiedRefCode((prev) => (prev === code ? null : prev));
      }, 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto py-4 space-y-5 animate-view-in">
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.1)] overflow-hidden text-center">
          <div className="h-2 w-full bg-[#FFCE00]" />
          <div className="p-7 sm:p-9 space-y-4">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center">
              <ClipboardList className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-extrabold text-[#1E2538] dark:text-white">
                {lang === 'my' ? 'ကျွန်ုပ်၏ အော်ဒါနှင့် မှတ်တမ်းများ' : 'My Orders & Ride History'}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                {lang === 'my'
                  ? 'လက်ရှိ ဘိုကင်အခြေအနေ၊ Invoice နှင့် Paid ပြေစာများကို ကြည့်ရှုရန် အကောင့်ဝင်ရောက်ပါ။'
                  : 'Sign in to track your live trip status, open booking invoices, and view paid receipts.'}
              </p>
            </div>
            <div className="flex items-center justify-center pt-1">
              <button
                type="button"
                onClick={onGoToSignIn}
                className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-6 text-sm font-extrabold text-[#1E2538] interactive-press cursor-pointer shadow-xs"
              >
                <UserRound className="h-4 w-4" />
                {lang === 'my' ? 'အကောင့်ဝင် / ဖွင့်ရန်' : 'Sign In to View Orders'}
              </button>
            </div>
          </div>
        </section>

        {showPromptBanner && (
          <DevicePermissionsPanel
            variant="banner"
            lang={lang}
            notifPerm={notifPerm}
            locationPerm={locationPerm}
            nearestCity={nearestCity}
            notifNote={notifNote}
            locationError={locationError}
            requestingNotif={requestingNotif}
            requestingLocation={requestingLocation}
            onRequestNotifications={() => void requestNotifications()}
            onRequestLocation={() => void requestLocation()}
            onDismiss={dismissPrompt}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-view-in">
      {/* Golden Hero Summary Banner */}
      <section className="rounded-3xl bg-[#FFCE00] text-[#1E2538] dark:bg-gradient-to-br dark:from-[#1E2538] dark:to-[#111827] dark:text-white border border-[#E5B800]/40 dark:border-slate-800 shadow-[0_14px_34px_-12px_rgba(30,37,56,0.18)] p-5 sm:p-6 space-y-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#1E2538]/75 dark:text-[#FFCE00]">
            <ClipboardList className="h-3.5 w-3.5" />
            {lang === 'my' ? 'အော်ဒါနှင့် ခရီးစဉ်များ' : 'Orders & Trips'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 leading-tight">
            {lang === 'my' ? 'ကျွန်ုပ်၏ ဘိုကင်အခြေအနေ' : 'My Orders'}
          </h1>
        </div>

        {/* 3 Quick Order Metrics */}
        <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-[#1E2538]/15 dark:border-white/10">
          <div className="rounded-2xl bg-white/50 dark:bg-white/5 px-3 py-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
              {lang === 'my' ? 'စုစုပေါင်း' : 'Total Orders'}
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
              {myBookings.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white/50 dark:bg-white/5 px-3 py-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
              {lang === 'my' ? 'လက်ရှိခရီး' : 'Active'}
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
              {activeBookingsList.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white/50 dark:bg-white/5 px-3 py-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
              {lang === 'my' ? 'Paid ပြေစာ' : 'Paid'}
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
              {paidBookingsCount}
            </p>
          </div>
        </div>
      </section>

      {/* Permission Prompt for Notifications & Location */}
      {showPromptBanner && (
        <DevicePermissionsPanel
          variant="banner"
          lang={lang}
          notifPerm={notifPerm}
          locationPerm={locationPerm}
          nearestCity={nearestCity}
          notifNote={notifNote}
          locationError={locationError}
          requestingNotif={requestingNotif}
          requestingLocation={requestingLocation}
          onRequestNotifications={() => void requestNotifications()}
          onRequestLocation={() => void requestLocation()}
          onDismiss={dismissPrompt}
        />
      )}

      {/* Booking Confirm / Cancel Notifications directly under Orders & Trips - My Orders */}
      <section
        data-testid="user-notifications-section"
        aria-label={lang === 'my' ? 'အကြောင်းကြားချက်များ' : 'Notifications'}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2">
            <span className="h-8 w-8 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
              <Bell className="h-4 w-4" />
            </span>
            <span>{lang === 'my' ? 'ဘိုကင် အကြောင်းကြားချက်များ' : 'Notifications'}</span>
            {unreadNotifIds.length > 0 && (
              <span className="inline-flex items-center justify-center rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white tabular-nums">
                {unreadNotifIds.length} {lang === 'my' ? 'အသစ်' : 'new'}
              </span>
            )}
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={requestingNotif || notifPerm === 'unsupported'}
              onClick={() => void requestNotifications()}
              data-testid="orders-header-notif-btn"
              className={`min-h-[32px] inline-flex items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold cursor-pointer interactive-press disabled:opacity-50 ${
                notifPerm === 'granted'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : notifPerm === 'denied'
                    ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538]'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              {notifPerm === 'granted'
                ? lang === 'my'
                  ? 'အသိပေးချက် ဖွင့်ပြီး'
                  : 'Alerts On'
                : notifPerm === 'denied'
                  ? lang === 'my'
                    ? 'ပိတ်ထားသည်'
                    : 'Blocked'
                  : lang === 'my'
                    ? 'အသိပေးချက် ဖွင့်မည်'
                    : 'Enable Alerts'}
            </button>

            <button
              type="button"
              disabled={requestingLocation || locationPerm === 'unsupported'}
              onClick={() => void requestLocation()}
              data-testid="orders-header-location-btn"
              className={`min-h-[32px] inline-flex items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold cursor-pointer interactive-press disabled:opacity-50 ${
                locationPerm === 'granted'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : locationPerm === 'denied'
                    ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-[#FFF6CC] dark:bg-[#FFCE00]/15 hover:bg-[#FFCE00] text-[#1E2538] dark:text-[#FFCE00] dark:hover:text-[#1E2538]'
              }`}
            >
              <Navigation className="h-3.5 w-3.5" />
              {locationPerm === 'granted'
                ? lang === 'my'
                  ? 'တည်နေရာ ဖွင့်ပြီး'
                  : 'Location On'
                : locationPerm === 'denied'
                  ? lang === 'my'
                    ? 'တည်နေရာ ပိတ်ထား'
                    : 'Location Blocked'
                  : lang === 'my'
                    ? 'တည်နေရာ ခွင့်ပြုမည်'
                    : 'Allow Location'}
            </button>

            {unreadNotifIds.length > 0 && onMarkAllNotificationsRead && (
              <button
                type="button"
                onClick={() => onMarkAllNotificationsRead(unreadNotifIds)}
                className="min-h-[32px] inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 text-[11px] font-bold text-[#1E2538] dark:text-slate-200 cursor-pointer interactive-press"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {lang === 'my' ? 'အားလုံးဖတ်ပြီး' : 'Mark all read'}
              </button>
            )}
          </div>
        </div>

        {notifications.length === 0 ? (
          <p className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/50 px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'my'
              ? 'အကြောင်းကြားချက် မရှိသေးပါ — Admin မှ သင့်ဘိုကင်ကို လက်ခံအတည်ပြုပြီးမှ ဤနေရာတွင် အကြောင်းကြားချက် ပေါ်လာပါမည်။'
              : 'No notifications yet — you will be notified here only after Admin accepts or updates your booking.'}
          </p>
        ) : (
          <div className="space-y-2" data-testid="passenger-notifications-list">
            {notifList.items.map((notif) => {
              const isCancelled = notif.kind === 'booking_cancelled';
              const isDriverProgress =
                notif.kind === 'driver_en_route' || notif.kind === 'driver_picked_up';
              const targetBooking = myBookings.find((b) => b.id === notif.bookingId);
              const timeLabel = new Date(notif.createdAt).toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <div
                  key={notif.id}
                  className={`rounded-2xl border px-3.5 py-3 flex items-start justify-between gap-2.5 transition-colors ${
                    isCancelled
                      ? 'bg-red-50/70 dark:bg-red-950/30 border-red-200/90 dark:border-red-900/70'
                      : notif.read
                        ? 'bg-[#F5F6FA]/80 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800'
                        : 'bg-[#FFFDF2] dark:bg-yellow-950/20 border-[#FFCE00]/80 dark:border-yellow-700/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onMarkNotificationRead?.(notif.id);
                      if (targetBooking) onSelectBooking(targetBooking);
                    }}
                    className="flex-1 min-w-0 text-left flex items-start gap-2.5 cursor-pointer"
                  >
                    <span
                      className={`mt-0.5 h-7 w-7 rounded-xl flex items-center justify-center shrink-0 ${
                        isCancelled
                          ? 'bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300'
                          : isDriverProgress
                            ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {isCancelled ? (
                        <XCircle className="h-4 w-4" />
                      ) : isDriverProgress ? (
                        <Navigation className="h-4 w-4" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {!notif.read && (
                          <span
                            aria-label="Unread"
                            className="h-2 w-2 rounded-full bg-red-600 shrink-0"
                          />
                        )}
                        <p className="text-xs font-extrabold text-[#1E2538] dark:text-white truncate">
                          {lang === 'my' ? notif.titleMy : notif.titleEn}
                        </p>
                        <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                          {timeLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                        {lang === 'my' ? notif.messageMy : notif.messageEn}
                      </p>
                    </div>
                  </button>

                  {onDismissNotification && (
                    <button
                      type="button"
                      onClick={() => onDismissNotification(notif.id)}
                      aria-label={lang === 'my' ? 'အကြောင်းကြားချက် ပိတ်မည်' : `Dismiss ${notif.referenceCode}`}
                      className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}

            <ProgressiveLoadFooter
              shownCount={notifList.shownCount}
              totalCount={notifList.totalCount}
              hasMore={notifList.hasMore}
              nextBatchCount={notifList.nextBatchCount}
              batchSize={notifList.batchSize}
              lang={lang}
              sentinelRef={notifList.sentinelRef}
              onLoadMore={notifList.loadMore}
              testId="passenger-notifications-load"
            />
          </div>
        )}
      </section>

      {/* Current Active Booking Status Cards (supports multiple active orders) */}
      {activeBookingsList.length > 0 ? (
        <div className="space-y-4" data-testid="active-orders-list">
          {activeBookingsList.map((activeBooking, activeIdx) => {
            const activeVehicle = vehicleMap.get(activeBooking.vehicleId);
            const activeStepIdx = PROGRESS_STEPS.findIndex((s) => s.key === activeBooking.status);
            const activeSeatsLabel =
              activeBooking.type === 'charter'
                ? t.ticket.wholeCar
                : activeBooking.seatIds
                    .map((id) =>
                      activeVehicle
                        ? getSeatLayout(activeVehicle.layout).find((s) => s.id === id)?.code ?? id
                        : id
                    )
                    .join(', ');
            const isCopied = copiedRefCode === activeBooking.referenceCode;

            return (
              <section
                key={activeBooking.id}
                data-testid="current-order-status-card"
                className="rounded-3xl bg-white dark:bg-slate-900 border border-[#FFCE00]/70 dark:border-slate-800 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.1)] p-5 sm:p-6 space-y-4 animate-card-in"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative h-16 w-24 sm:h-20 sm:w-28 rounded-2xl overflow-hidden bg-[#F5F6FA] dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0 shadow-xs">
                      <VehicleCardImage
                        src={activeVehicle?.photoUrl || activeVehicle?.photoDataUrl || ''}
                        alt={activeVehicle?.model ?? 'EV Taxi'}
                        fallbackSrc={REAL_BZ3X_PHOTO}
                        className="h-full w-full"
                      />
                      {activeVehicle?.plateNumber && (
                        <span className="absolute bottom-1 inset-x-1 text-center truncate font-mono text-[8px] sm:text-[9px] font-extrabold bg-[#1E2538]/85 text-[#FFCE00] rounded-md px-1 py-0.5 leading-none">
                          {activeVehicle.plateNumber}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#D97706] dark:text-[#FFCE00]">
                          {lang === 'my' ? 'လက်ရှိ ခရီးစဉ် အခြေအနေ' : 'Current Order Status'}
                          {activeBookingsList.length > 1
                            ? ` · ${activeIdx + 1}/${activeBookingsList.length}`
                            : ''}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            activeBooking.paymentStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          }`}
                        >
                          {activeBooking.paymentStatus === 'paid' ? (
                            <>
                              <BadgeCheck className="h-3 w-3" />
                              {t.ticket.statusPaid}
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" />
                              {t.ticket.statusUnpaid}
                            </>
                          )}
                        </span>
                      </div>
                      <h2 className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white mt-0.5 leading-snug">
                        {getRouteLabel(activeBooking.route, lang)}
                      </h2>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
                        {activeBooking.date} · {formatTimeDisplay(activeBooking.time)} ·{' '}
                        {activeVehicle?.model ?? activeBooking.vehicleId}
                      </p>
                      <p className="text-[11px] font-bold text-[#1E2538] dark:text-slate-200 mt-0.5 truncate">
                        {activeSeatsLabel}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void copyBookingRef(activeBooking.referenceCode)}
                    className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#F5F6FA] dark:bg-slate-800 hover:bg-[#FFF6CC] dark:hover:bg-slate-700 px-3 py-1.5 font-mono text-xs font-extrabold text-[#1E2538] dark:text-white shrink-0 interactive-press cursor-pointer"
                  >
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {activeBooking.referenceCode}
                  </button>
                </div>
                <div className="sm:hidden flex items-center justify-between gap-2 -mt-1">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {t.ticket.referenceCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyBookingRef(activeBooking.referenceCode)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F5F6FA] dark:bg-slate-800 px-2.5 py-1 font-mono text-[11px] font-extrabold text-[#1E2538] dark:text-white cursor-pointer"
                  >
                    {isCopied ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {activeBooking.referenceCode}
                  </button>
                </div>

                {/* 4-Step Live Status Progress */}
                <div className="grid grid-cols-4 gap-2 pt-1">
                  {PROGRESS_STEPS.map((st, idx) => {
                    const done = idx <= activeStepIdx;
                    return (
                      <div key={st.key} className="space-y-1.5">
                        <div
                          className={`h-2 rounded-full transition-colors ${
                            done ? 'bg-[#FFCE00]' : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                        <p
                          className={`text-[10px] sm:text-[11px] font-bold leading-tight ${
                            done
                              ? 'text-[#1E2538] dark:text-white'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {lang === 'my' ? st.labelMy : st.labelEn}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                      {activeBooking.status === 'Pending' ? (
                        <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      ) : activeBooking.status === 'Cancelled' ? (
                        <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      )}
                      {formatPassengerBookingStatus(activeBooking.status, lang)} ·{' '}
                      {activeBooking.paymentMethod}
                    </span>
                    {activeBooking.status !== 'Pending' && (() => {
                      const ds = normalizeBookingDispatchStatus(activeBooking);
                      const chip = DISPATCH_CHIP[ds];
                      return (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${chip.classes}`}
                        >
                          {lang === 'my' ? chip.my : chip.en}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-base font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                      {formatMmk(activeBooking.totalFareMmk)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectBooking(activeBooking)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-3.5 py-2 text-xs font-extrabold text-[#1E2538] interactive-press cursor-pointer shadow-2xs"
                    >
                      {activeBooking.paymentStatus === 'paid' ? (
                        <>
                          <ReceiptText className="h-3.5 w-3.5" />
                          {lang === 'my' ? 'ပြေစာကြည့်ရန်' : 'View Receipt'}
                        </>
                      ) : activeBooking.status === 'Pending' ? (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          {lang === 'my' ? 'ဘိုကင်အသေးစိတ်' : 'View Request'}
                        </>
                      ) : (
                        <>
                          <FileText className="h-3.5 w-3.5" />
                          {lang === 'my' ? 'Invoice ကြည့်ရန်' : 'View Invoice'}
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Call-ahead confirmation reminder for Pending bookings */}
                {activeBooking.status === 'Pending' && (() => {
                  const driverName =
                    activeBooking.assignedDriverName || activeVehicle?.driverName;
                  const driverPhone =
                    activeBooking.assignedDriverPhone || activeVehicle?.driverPhone;
                  const driverViber =
                    activeBooking.assignedDriverViber || activeVehicle?.driverViber;
                  return (
                    <div
                      data-testid="orders-pending-call-ahead"
                      className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-100"
                    >
                      <p className="min-w-0 leading-relaxed">
                        <strong className="text-amber-900 dark:text-[#FFCE00]">
                          {lang === 'my' ? 'ကြိုတင်ဖုန်းဆက်အတည်ပြုပါ:' : 'Call ahead to confirm:'}
                        </strong>{' '}
                        {lang === 'my'
                          ? `ဘိုကင်ကုဒ် ${activeBooking.referenceCode} ကို ပြောပြ၍ အမြန်အတည်ပြုနိုင်ပါသည်။`
                          : `Quote ${activeBooking.referenceCode} to confirm your trip faster.`}
                      </p>
                      {driverPhone && (
                        <DriverContactButtons
                          phone={driverPhone}
                          viberNumber={driverViber}
                          driverName={driverName}
                          lang={lang}
                          compact
                        />
                      )}
                    </div>
                  );
                })()}

                {/* Assigned Driver Contact & Live Map Toggle (for Confirmed / Picked Up trips) */}
                {activeBooking.status !== 'Pending' && (() => {
                  const driverName =
                    activeBooking.assignedDriverName || activeVehicle?.driverName;
                  const driverPhone =
                    activeBooking.assignedDriverPhone || activeVehicle?.driverPhone;
                  const driverViber =
                    activeBooking.assignedDriverViber || activeVehicle?.driverViber;
                  const driverId =
                    activeBooking.assignedDriverId || activeVehicle?.assignedDriverId;
                  const driverEmail = (
                    activeBooking.assignedDriverEmail ||
                    activeVehicle?.assignedDriverEmail ||
                    ''
                  ).toLowerCase();
                  const isMapOpen = trackingBookingId === activeBooking.id;
                  const localMatchedLoc = driverLocations.find(
                    (l) =>
                      (driverId && l.driverId === driverId) ||
                      (driverEmail && l.driverEmail.toLowerCase() === driverEmail)
                  );
                  const resolvedLoc =
                    (isMapOpen && liveTrackedLocation) || localMatchedLoc || null;
                  const routeGeo = resolveBookingRouteGeo(activeBooking);

                  return (
                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-slate-500 dark:text-slate-400">
                            {t.common.driver}:
                          </span>
                          <span className="font-bold text-[#1E2538] dark:text-white">
                            {driverName || '—'}
                          </span>
                          <DriverContactButtons
                            phone={driverPhone}
                            viberNumber={driverViber}
                            driverName={driverName}
                            lang={lang}
                            compact
                          />
                        </div>

                        {(driverId || driverEmail) && (
                          <button
                            type="button"
                            data-testid={`track-ev-btn-${activeBooking.referenceCode}`}
                            onClick={() =>
                              setTrackingBookingId(isMapOpen ? null : activeBooking.id)
                            }
                            className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold cursor-pointer interactive-press ${
                              isMapOpen
                                ? 'bg-[#1E2538] text-[#FFCE00]'
                                : 'bg-[#FFF6CC] dark:bg-yellow-950/50 text-[#1E2538] dark:text-[#FFCE00]'
                            }`}
                          >
                            <Navigation className="h-3.5 w-3.5" />
                            {isMapOpen
                              ? lang === 'my'
                                ? 'Live Map ပိတ်မည်'
                                : 'Hide Live Map'
                              : lang === 'my'
                                ? 'EV တည်နေရာ တိုက်ရိုက်ကြည့်'
                                : 'Track EV Live'}
                          </button>
                        )}
                      </div>

                      {isMapOpen && (
                        <Suspense
                          fallback={
                            <div className="h-56 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                          }
                        >
                          <LiveTrackingMap
                            origin={routeGeo.origin}
                            destination={routeGeo.destination}
                            liveLocation={resolvedLoc}
                            userLocation={
                              nearestCity
                                ? { lat: nearestCity.lat, lng: nearestCity.lng }
                                : null
                            }
                            driverName={driverName}
                            plateNumber={activeVehicle?.plateNumber}
                            lang={lang}
                          />
                        </Suspense>
                      )}
                    </div>
                  );
                })()}
              </section>
            );
          })}
        </div>
      ) : (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center">
            <CarSeatIcon className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
              {lang === 'my' ? 'လက်ရှိ အော်ဒါ မရှိသေးပါ' : 'No active order right now'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {lang === 'my'
                ? 'ထိုင်ခုံ သို့မဟုတ် ကားအပြည့် စင်းလုံးငှား မှာယူပြီး ဤနေရာတွင် အချိန်နှင့်တပြေးညီ ခြေရာခံပါ။'
                : 'Book a seat or private charter to track pickup status live right here.'}
            </p>
          </div>
        </section>
      )}

      {/* My Bookings & Ride History (Mini Shortcut + Full Filterable List) */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
              <Ticket className="h-4 w-4" />
            </span>
            {lang === 'my' ? 'ကျွန်ုပ်၏ ဘိုကင်နှင့် ပြေစာများ' : 'My Bookings & Ride History'}
          </h2>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'my'
              ? 'Invoice / ပြေစာ ကြည့်ရန် နှိပ်ပါ'
              : 'Tap any booking for Invoice or Receipt'}
          </p>
        </div>

        {/* All / Active / Ride History Filter Pills */}
        <div
          role="tablist"
          aria-label="Booking history filter"
          className="grid grid-cols-3 gap-1 bg-[#F5F6FA] dark:bg-slate-800 p-1 rounded-xl"
        >
          {(
            [
              ['all', lang === 'my' ? 'အားလုံး' : 'All', myBookings.length],
              ['active', lang === 'my' ? 'လက်ရှိ' : 'Active', activeBookingsList.length],
              ['history', lang === 'my' ? 'မှတ်တမ်း' : 'Ride History', rideHistoryList.length],
            ] as [BookingFilterTab, string, number][]
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={bookingTab === key}
              onClick={() => setBookingTab(key)}
              className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-extrabold interactive-press cursor-pointer ${
                bookingTab === key
                  ? key === 'history'
                    ? 'bg-[#FFCE00] text-[#1E2538] shadow-xs'
                    : 'bg-[#1E2538] dark:bg-[#FFCE00] text-white dark:text-[#1E2538] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#1E2538] dark:hover:text-white'
              }`}
            >
              {key === 'history' && <History className="h-3.5 w-3.5 hidden sm:inline" />}
              <span>{label}</span>
              <span className="tabular-nums opacity-80">({count})</span>
            </button>
          ))}
        </div>

        {visibleBookings.length === 0 ? (
          <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center">
            <Calendar className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {bookingTab === 'history'
                ? lang === 'my'
                  ? 'ပြီးစီးပြီးသား သို့မဟုတ် ငွေရှင်းပြီးသား ခရီးစဉ် မရှိသေးပါ'
                  : 'No completed or paid rides in history yet'
                : lang === 'my'
                  ? 'လက်ရှိ ဘိုကင်မှတ်တမ်း မရှိသေးပါ'
                  : 'No bookings linked to this account yet'}
            </p>
          </div>
        ) : (
          <div className="space-y-3" data-testid="passenger-bookings-list">
            {bookingsList.items.map((booking) => {
              const veh = vehicleMap.get(booking.vehicleId);
              const isPaid = booking.paymentStatus === 'paid';
              const seatsLabel =
                booking.type === 'charter'
                  ? t.ticket.wholeCar
                  : booking.seatIds
                      .map((id) =>
                        veh
                          ? getSeatLayout(veh.layout).find((s) => s.id === id)?.code ?? id
                          : id
                      )
                      .join(', ');

              return (
                <button
                  key={booking.id}
                  type="button"
                  onClick={() => onSelectBooking(booking)}
                  aria-label={`${booking.referenceCode} ${getRouteLabel(booking.route, lang)} — ${
                    isPaid ? t.ticket.receiptTitle : t.ticket.invoiceTitle
                  }`}
                  className={`w-full text-left rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-card cursor-pointer transition-colors ${
                    isPaid
                      ? 'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/35 dark:bg-emerald-950/20 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/35'
                      : 'border-slate-200/80 dark:border-slate-800 bg-[#F5F6FA]/70 dark:bg-slate-800/40 hover:border-[#FFCE00]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#1E2538] dark:text-white">
                        {booking.referenceCode}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[booking.status]}`}
                      >
                        {formatPassengerBookingStatus(booking.status, lang)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          isPaid
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                        }`}
                      >
                        {isPaid ? (
                          <>
                            <BadgeCheck className="h-3 w-3" />
                            {lang === 'my' ? 'Paid ပြေစာ' : 'Paid Receipt'}
                          </>
                        ) : booking.status === 'Pending' ? (
                          <>
                            <Clock className="h-3 w-3" />
                            {lang === 'my' ? 'အတည်ပြုရန် စောင့်ဆိုင်းဆဲ' : 'Pending Approval'}
                          </>
                        ) : (
                          <>
                            <FileText className="h-3 w-3" />
                            {lang === 'my' ? 'Invoice · ငွေရှင်းရန်' : 'Invoice · Pay Pending'}
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-[#1E2538] dark:text-slate-100">
                      {getRouteLabel(booking.route, lang)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {booking.date} · {formatTimeDisplay(booking.time)} ·{' '}
                      {veh?.model ?? booking.vehicleId} · {seatsLabel}
                    </p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="sm:text-right">
                      <span className="font-mono text-sm font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums block">
                        {formatMmk(booking.totalFareMmk)}
                      </span>
                      <span className="block text-[11px] text-slate-400 dark:text-slate-500">
                        {booking.paymentMethod}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1E2538] dark:text-[#FFCE00]">
                      {isPaid
                        ? lang === 'my'
                          ? 'ပြေစာဖွင့်မည်'
                          : 'View Receipt'
                        : booking.status === 'Pending'
                          ? lang === 'my'
                            ? 'အသေးစိတ်ကြည့်မည်'
                            : 'View Request'
                          : lang === 'my'
                            ? 'Invoice ဖွင့်မည်'
                            : 'View Invoice'}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
            <ProgressiveLoadFooter
              shownCount={bookingsList.shownCount}
              totalCount={bookingsList.totalCount}
              hasMore={bookingsList.hasMore}
              nextBatchCount={bookingsList.nextBatchCount}
              batchSize={bookingsList.batchSize}
              lang={lang}
              sentinelRef={bookingsList.sentinelRef}
              onLoadMore={bookingsList.loadMore}
              testId="passenger-bookings-load"
            />
          </div>
        )}
      </section>
    </div>
  );
};
