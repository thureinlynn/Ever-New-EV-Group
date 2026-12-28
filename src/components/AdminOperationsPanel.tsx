import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  Navigation,
  PhoneCall,
  Radio,
  Search,
  Send,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import type {
  Booking,
  BookingStatus,
  DispatchStatus,
  DriverLiveLocation,
  DriverProfile,
  Language,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  normalizeBookingDispatchStatus,
  resolveBookingRouteGeo,
} from '../utils/dispatchLifecycle';
import { formatMmk, formatTimeDisplay, getRouteLabel } from '../utils/availability';
import { formatTelHref } from '../utils/driverProfile';
import { ADMIN_PAGE_SIZE, paginateItems } from '../utils/pagination';
import { DriverContactButtons } from './DriverContactButtons';
import { TablePagination } from './TablePagination';
import type { AdminMutationResult } from './AdminFleetPanel';

const LiveTrackingMap = lazy(() =>
  import('./LiveTrackingMap').then((m) => ({ default: m.LiveTrackingMap }))
);

interface AdminOperationsPanelProps {
  bookings: Booking[];
  vehicles: Vehicle[];
  drivers: DriverProfile[];
  driverLocations: DriverLiveLocation[];
  lang: Language;
  t: TranslationStrings;
  onInspectBooking?: (booking: Booking) => void;
  onUpdateBookingStatus?: (
    booking: Booking,
    status: BookingStatus
  ) => Promise<AdminMutationResult>;
  onApproveDispatchBooking?: (
    booking: Booking,
    driver: DriverProfile | null
  ) => Promise<AdminMutationResult>;
  onConfirmPayment?: (booking: Booking) => Promise<AdminMutationResult>;
}

type OpsFilterKey = 'all' | 'en_route_pickup' | 'picked_up' | 'assigned' | 'unassigned';

interface OpsRow {
  booking: Booking;
  vehicle?: Vehicle;
  driver?: DriverProfile;
  dispatchStatus: DispatchStatus;
  location?: DriverLiveLocation;
  isLivePingFresh: boolean;
}

const DISPATCH_BADGE: Record<
  DispatchStatus,
  { en: string; my: string; classes: string }
> = {
  unassigned: {
    en: 'Needs Dispatch',
    my: 'တာဝန်ပေးရန်လို',
    classes:
      'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300',
  },
  assigned: {
    en: 'Waiting Driver',
    my: 'ယာဉ်မောင်း စောင့်ဆိုင်း',
    classes:
      'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
  en_route_pickup: {
    en: 'Going to Pick Up',
    my: 'သွားကြိုနေသည်',
    classes: 'bg-[#FFCE00] text-[#1E2538]',
  },
  picked_up: {
    en: 'Picked Up · On Trip',
    my: 'ကြိုပြီး · ခရီးသွားနေသည်',
    classes:
      'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200',
  },
  completed: {
    en: 'Completed',
    my: 'ခရီးစဉ်ပြီးဆုံး',
    classes:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
};

const GPS_FRESH_THRESHOLD_MS = 2 * 60 * 1000;

function formatRelativeAge(iso: string | undefined, nowMs: number, lang: Language): string {
  if (!iso) return lang === 'my' ? 'GPS မရှိသေးပါ' : 'No GPS ping yet';
  const dt = new Date(iso).getTime();
  if (Number.isNaN(dt)) return iso;
  const sec = Math.max(0, Math.floor((nowMs - dt) / 1000));
  if (sec < 10) return lang === 'my' ? 'ယခုလေးတင်' : 'Just now';
  if (sec < 60) return lang === 'my' ? `${sec} စက္ကန့်အကြာ` : `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return lang === 'my' ? `${min} မိနစ်အကြာ` : `${min}m ago`;
  const hr = Math.floor(min / 60);
  return lang === 'my' ? `${hr} နာရီအကြာ` : `${hr}h ago`;
}

function getStepIndex(ds: DispatchStatus): number {
  if (ds === 'picked_up') return 3;
  if (ds === 'en_route_pickup') return 2;
  if (ds === 'assigned') return 1;
  return 0;
}

export const AdminOperationsPanel: React.FC<AdminOperationsPanelProps> = ({
  bookings,
  vehicles,
  drivers,
  driverLocations,
  lang,
  onInspectBooking,
  onUpdateBookingStatus,
  onApproveDispatchBooking,
  onConfirmPayment,
}) => {
  const [statusFilter, setStatusFilter] = useState<OpsFilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [gpsOnly, setGpsOnly] = useState(false);
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [selectedDriverDraft, setSelectedDriverDraft] = useState<Record<string, string>>({});
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tick every 15s so live GPS age & freshness badges update automatically
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const activeDrivers = useMemo(
    () => drivers.filter((d) => d.active),
    [drivers]
  );

  // Strictly ongoing / unfinished rides & orders only (never Completed or Cancelled)
  const { ongoingRows, hiddenCompletedCount } = useMemo(() => {
    const vehMap = new Map(vehicles.map((v) => [v.id, v]));
    const locByDriverKey = new Map<string, DriverLiveLocation>();
    for (const loc of driverLocations) {
      locByDriverKey.set(loc.driverId, loc);
      if (loc.driverEmail) locByDriverKey.set(loc.driverEmail.toLowerCase(), loc);
    }

    let completedCount = 0;
    const rows: OpsRow[] = [];

    for (const b of bookings) {
      if (b.status === 'Cancelled') continue;
      const ds = normalizeBookingDispatchStatus(b);
      if (b.status === 'Completed' || ds === 'completed') {
        completedCount += 1;
        continue;
      }

      const vehicle = vehMap.get(b.vehicleId);
      const emailLower = b.assignedDriverEmail?.trim().toLowerCase();
      const driver = drivers.find(
        (d) =>
          (b.assignedDriverId &&
            (d.authUid === b.assignedDriverId || d.id === b.assignedDriverId)) ||
          (emailLower && d.email.trim().toLowerCase() === emailLower) ||
          (vehicle?.driverSource === 'account' &&
            (d.authUid === vehicle.assignedDriverId ||
              d.id === vehicle.assignedDriverId ||
              (vehicle.assignedDriverEmail &&
                d.email.trim().toLowerCase() ===
                  vehicle.assignedDriverEmail.trim().toLowerCase())))
      );
      const location =
        (b.assignedDriverId && locByDriverKey.get(b.assignedDriverId)) ||
        (emailLower && locByDriverKey.get(emailLower)) ||
        (driver &&
          (locByDriverKey.get(driver.authUid) ||
            locByDriverKey.get(driver.email.toLowerCase()))) ||
        undefined;

      const updatedMs = location ? new Date(location.updatedAt).getTime() : NaN;
      const isLivePingFresh =
        Boolean(location) &&
        !Number.isNaN(updatedMs) &&
        nowMs - updatedMs <= GPS_FRESH_THRESHOLD_MS;

      rows.push({
        booking: b,
        vehicle,
        driver,
        dispatchStatus: ds,
        location,
        isLivePingFresh,
      });
    }

    rows.sort((a, b) => {
      const rank = (ds: DispatchStatus) =>
        ds === 'en_route_pickup'
          ? 0
          : ds === 'picked_up'
            ? 1
            : ds === 'assigned'
              ? 2
              : 3;
      const diff = rank(a.dispatchStatus) - rank(b.dispatchStatus);
      if (diff !== 0) return diff;
      // Earlier departure / newest created first inside same stage
      const dateCmp = a.booking.date.localeCompare(b.booking.date);
      if (dateCmp !== 0) return dateCmp;
      return b.booking.createdAt.localeCompare(a.booking.createdAt);
    });

    return { ongoingRows: rows, hiddenCompletedCount: completedCount };
  }, [bookings, vehicles, drivers, driverLocations, nowMs]);

  const counts = useMemo(() => {
    let enRoute = 0;
    let pickedUp = 0;
    let assigned = 0;
    let unassigned = 0;
    let liveGps = 0;
    let unpaid = 0;
    for (const row of ongoingRows) {
      if (row.dispatchStatus === 'en_route_pickup') enRoute += 1;
      else if (row.dispatchStatus === 'picked_up') pickedUp += 1;
      else if (row.dispatchStatus === 'assigned') assigned += 1;
      else unassigned += 1;
      if (row.isLivePingFresh) liveGps += 1;
      if (row.booking.paymentStatus !== 'paid') unpaid += 1;
    }
    return {
      all: ongoingRows.length,
      enRoute,
      pickedUp,
      assigned,
      unassigned,
      liveGps,
      unpaid,
    };
  }, [ongoingRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ongoingRows.filter((row) => {
      if (statusFilter !== 'all' && row.dispatchStatus !== statusFilter) {
        return false;
      }
      if (gpsOnly && !row.location) return false;
      if (unpaidOnly && row.booking.paymentStatus === 'paid') return false;
      if (!q) return true;
      const { booking, vehicle, driver } = row;
      const haystack = [
        booking.referenceCode,
        booking.passengerName,
        booking.passengerPhone,
        booking.pickupPoint,
        booking.dropoffPoint,
        booking.assignedDriverName,
        driver?.fullName,
        vehicle?.name,
        vehicle?.plateNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [ongoingRows, statusFilter, gpsOnly, unpaidOnly, searchQuery]);

  const paged = useMemo(
    () => paginateItems(filteredRows, page, ADMIN_PAGE_SIZE),
    [filteredRows, page]
  );

  // Keep live map pinned to the selected ongoing ride (or first matching ongoing ride)
  const selectedRow = useMemo(() => {
    if (selectedBookingId) {
      const hit = filteredRows.find((r) => r.booking.id === selectedBookingId);
      if (hit) return hit;
    }
    return filteredRows[0] ?? null;
  }, [filteredRows, selectedBookingId]);

  const selectedRouteGeo = useMemo(
    () => (selectedRow ? resolveBookingRouteGeo(selectedRow.booking) : null),
    [selectedRow]
  );

  const runAction = async (
    bookingId: string,
    fn: () => Promise<AdminMutationResult>
  ) => {
    setBusyBookingId(bookingId);
    setActionError(null);
    try {
      const res = await fn();
      if (!res.ok) {
        setActionError(res.error ?? 'Action could not be completed.');
      }
    } finally {
      setBusyBookingId(null);
    }
  };

  const getDriverForDispatch = (row: OpsRow): DriverProfile | null => {
    const draftId = selectedDriverDraft[row.booking.id];
    if (draftId) {
      return activeDrivers.find((d) => d.authUid === draftId || d.id === draftId) ?? null;
    }
    return row.driver ?? null;
  };

  const resetFilters = () => {
    setStatusFilter('all');
    setSearchQuery('');
    setGpsOnly(false);
    setUnpaidOnly(false);
    setPage(1);
  };

  const hasActiveFilters =
    statusFilter !== 'all' || searchQuery.trim().length > 0 || gpsOnly || unpaidOnly;

  return (
    <div className="space-y-4" data-testid="admin-operations-panel">
      {/* Live Status Counters (Unfinished / Ongoing Only) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {(
          [
            {
              key: 'all',
              labelEn: 'All Ongoing',
              labelMy: 'မပြီးသေးအားလုံး',
              count: counts.all,
              activeClass: 'bg-[#1E2538] text-[#FFCE00] border-[#1E2538]',
            },
            {
              key: 'en_route_pickup',
              labelEn: 'Going to Pick Up',
              labelMy: 'သွားကြိုနေသည်',
              count: counts.enRoute,
              activeClass: 'bg-[#FFCE00] text-[#1E2538] border-[#E5B800]',
            },
            {
              key: 'picked_up',
              labelEn: 'On Trip',
              labelMy: 'ခရီးသွားနေ',
              count: counts.pickedUp,
              activeClass: 'bg-sky-600 text-white border-sky-700',
            },
            {
              key: 'assigned',
              labelEn: 'Waiting Driver',
              labelMy: 'တာဝန်ပေးပြီး',
              count: counts.assigned,
              activeClass: 'bg-amber-500 text-[#1E2538] border-amber-600',
            },
            {
              key: 'unassigned',
              labelEn: 'Needs Dispatch',
              labelMy: 'တာဝန်ပေးရန်လို',
              count: counts.unassigned,
              activeClass: 'bg-orange-500 text-white border-orange-600',
            },
          ] as const
        ).map((card) => {
          const active = statusFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setStatusFilter(
                  active && card.key !== 'all' ? 'all' : card.key
                );
                setPage(1);
              }}
              className={`text-left rounded-2xl p-3.5 border transition-all cursor-pointer interactive-press ${
                active
                  ? `${card.activeClass} shadow-sm`
                  : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-[#FFCE00]'
              }`}
            >
              <p className="text-[10px] font-bold uppercase tracking-wider opacity-75 truncate">
                {lang === 'my' ? card.labelMy : card.labelEn}
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                {card.count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Interactive Search & Quick Filter Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder={
              lang === 'my'
                ? 'Ref, ခရီးသည်, ယာဉ်မောင်း, နံပါတ်ပြား ရှာရန်...'
                : 'Search ref, passenger, driver, plate, pickup...'
            }
            className="w-full min-h-[38px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-9 pr-3 text-xs font-semibold text-[#1E2538] dark:text-slate-100 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setGpsOnly((v) => !v);
            setPage(1);
          }}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold border transition-colors cursor-pointer ${
            gpsOnly
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
          }`}
        >
          <Radio className={`h-3.5 w-3.5 ${counts.liveGps > 0 ? 'animate-pulse' : ''}`} />
          {lang === 'my' ? 'GPS ရှိ' : 'Live GPS'} ({counts.liveGps})
        </button>

        <button
          type="button"
          onClick={() => {
            setUnpaidOnly((v) => !v);
            setPage(1);
          }}
          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold border transition-colors cursor-pointer ${
            unpaidOnly
              ? 'bg-amber-500 text-[#1E2538] border-amber-600'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          {lang === 'my' ? 'မပေးချေရသေး' : 'Unpaid'} ({counts.unpaid})
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[38px] inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-slate-500 hover:text-red-600 dark:text-slate-400 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            {lang === 'my' ? 'ရှင်းမည်' : 'Clear'}
          </button>
        )}

        {hiddenCompletedCount > 0 && (
          <span className="ml-auto text-[11px] font-semibold text-slate-400 dark:text-slate-500 whitespace-nowrap">
            {lang === 'my'
              ? `ပြီးဆုံးပြီး ${hiddenCompletedCount} ခုကို ဖျောက်ထားသည်`
              : `${hiddenCompletedCount} completed hidden`}
          </span>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-bold text-red-700 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {filteredRows.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700 p-10 text-center space-y-2.5">
          <BadgeCheck className="h-9 w-9 text-emerald-400 mx-auto" />
          <p className="text-sm font-extrabold text-[#1E2538] dark:text-white">
            {ongoingRows.length === 0
              ? lang === 'my'
                ? 'လက်ရှိ မပြီးသေးသော ခရီးစဉ်/အော်ဒါ မရှိပါ'
                : 'All clear — no ongoing or unfinished orders'
              : lang === 'my'
                ? 'ရွေးချယ်ထားသော Filter နှင့် ကိုက်ညီသည့် အော်ဒါ မရှိပါ'
                : 'No ongoing orders match your current filters'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {ongoingRows.length === 0
              ? lang === 'my'
                ? 'အော်ဒါအသစ်ဝင်လာပါက ဤနေရာတွင် ချက်ချင်းပြသပြီး တိုက်ရိုက် Dispatch နှင့် GPS ခြေရာခံနိုင်ပါမည်။'
                : 'New bookings and active dispatches appear here automatically in real time.'
              : lang === 'my'
                ? 'Filter များကို ရှင်းလင်းပြီး ပြန်လည်ရှာဖွေနိုင်ပါသည်။'
                : 'Clear filters to view all unfinished orders.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] px-4 text-xs font-extrabold text-[#1E2538] cursor-pointer"
            >
              {lang === 'my' ? 'Filter ရှင်းမည်' : 'Reset Filters'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Interactive Ongoing Orders Queue */}
          <div className="lg:col-span-7 space-y-3 order-2 lg:order-1">
            {paged.items.map((row) => {
              const { booking, vehicle, driver, dispatchStatus, location, isLivePingFresh } = row;
              const badge = DISPATCH_BADGE[dispatchStatus];
              const isSelected = selectedRow?.booking.id === booking.id;
              const isBusy = busyBookingId === booking.id;
              const stepIdx = getStepIndex(dispatchStatus);
              const driverName =
                booking.assignedDriverName ||
                driver?.fullName ||
                vehicle?.driverName ||
                '—';
              const driverPhone =
                booking.assignedDriverPhone ||
                driver?.phone ||
                vehicle?.driverPhone;
              const driverViber =
                booking.assignedDriverViber ||
                driver?.viberNumber ||
                vehicle?.driverViber;
              const passengerTel = formatTelHref(booking.passengerPhone);
              const chosenDriverId =
                selectedDriverDraft[booking.id] ??
                driver?.authUid ??
                driver?.id ??
                '';

              return (
                <article
                  key={booking.id}
                  data-testid={`ops-row-${booking.referenceCode}`}
                  onClick={() => setSelectedBookingId(booking.id)}
                  className={`rounded-3xl bg-white dark:bg-[#131B2E] border transition-all p-4 space-y-3 cursor-pointer ${
                    isSelected
                      ? 'border-[#FFCE00] ring-2 ring-[#FFCE00]/45 shadow-[0_12px_28px_-12px_rgba(255,206,0,0.35)]'
                      : 'border-slate-200/80 dark:border-slate-800 hover:border-[#FFCE00]/70 shadow-[0_8px_24px_-14px_rgba(15,23,42,0.1)]'
                  }`}
                >
                  {/* Header Row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge.classes}`}
                        >
                          {dispatchStatus === 'en_route_pickup' ||
                          dispatchStatus === 'picked_up' ? (
                            <Radio className="h-3 w-3 animate-pulse" />
                          ) : (
                            <UserCheck className="h-3 w-3" />
                          )}
                          {lang === 'my' ? badge.my : badge.en}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectBooking?.(booking);
                          }}
                          className="font-mono text-xs font-extrabold text-red-600 dark:text-[#FFCE00] hover:underline cursor-pointer"
                        >
                          {booking.referenceCode}
                        </button>

                        <span className="text-xs font-bold text-[#1E2538] dark:text-white">
                          {getRouteLabel(booking.route, lang)}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {booking.date} · {formatTimeDisplay(booking.time)}
                        {vehicle ? ` · ${vehicle.name} (${vehicle.plateNumber})` : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-mono text-sm font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums block">
                        {formatMmk(booking.totalFareMmk)}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold ${
                          booking.paymentStatus === 'paid'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {booking.paymentMethod} ·{' '}
                        {booking.paymentStatus === 'paid'
                          ? lang === 'my'
                            ? 'ပေးပြီး'
                            : 'Paid'
                          : lang === 'my'
                            ? 'မပေးရသေး'
                            : 'Unpaid'}
                      </span>
                    </div>
                  </div>

                  {/* Interactive 4-Step Live Progress Bar */}
                  <div className="grid grid-cols-4 gap-1.5 text-[9px] font-bold uppercase tracking-wide">
                    {[
                      { en: 'Order', my: 'အော်ဒါ', done: stepIdx >= 0 },
                      { en: 'Assigned', my: 'တာဝန်ပေး', done: stepIdx >= 1 },
                      { en: 'En Route', my: 'သွားကြို', done: stepIdx >= 2 },
                      { en: 'Picked Up', my: 'ကြိုပြီး', done: stepIdx >= 3 },
                    ].map((step, i) => (
                      <div key={step.en} className="space-y-1">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            step.done
                              ? i === stepIdx
                                ? 'bg-[#FFCE00]'
                                : 'bg-emerald-500'
                              : 'bg-slate-200 dark:bg-slate-800'
                          }`}
                        />
                        <span
                          className={
                            step.done
                              ? 'text-[#1E2538] dark:text-slate-100'
                              : 'text-slate-400 dark:text-slate-500'
                          }
                        >
                          {lang === 'my' ? step.my : step.en}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* People + Route Details */}
                  <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/60 px-3 py-2.5 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-slate-300">
                        {lang === 'my' ? 'ခရီးသည်:' : 'Passenger:'}{' '}
                        <strong className="text-[#1E2538] dark:text-white">
                          {booking.passengerName}
                        </strong>
                      </span>
                      {passengerTel && (
                        <a
                          href={passengerTel}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300"
                        >
                          <PhoneCall className="h-3 w-3" />
                          {booking.passengerPhone}
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-slate-300 truncate">
                        {lang === 'my' ? 'ယာဉ်မောင်း:' : 'Driver:'}{' '}
                        <strong className="text-[#1E2538] dark:text-white">
                          {driverName}
                        </strong>
                      </span>
                      <div onClick={(e) => e.stopPropagation()}>
                        <DriverContactButtons
                          phone={driverPhone}
                          viberNumber={driverViber}
                          driverName={driverName}
                          lang={lang}
                          compact
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="truncate">
                        {booking.pickupPoint} → {booking.dropoffPoint}
                      </span>
                    </p>
                  </div>

                  {/* Quick Interactive Actions */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {location ? (
                        <>
                          <Radio
                            className={`h-3.5 w-3.5 ${
                              isLivePingFresh
                                ? 'text-emerald-500 animate-pulse'
                                : 'text-amber-500'
                            }`}
                          />
                          <span
                            className={
                              isLivePingFresh
                                ? 'text-emerald-700 dark:text-emerald-300 font-bold'
                                : 'text-amber-700 dark:text-amber-300 font-bold'
                            }
                          >
                            {formatRelativeAge(location.updatedAt, nowMs, lang)}
                          </span>
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            {lang === 'my' ? 'GPS စောင့်နေ' : 'Awaiting GPS'}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {booking.paymentStatus !== 'paid' && onConfirmPayment && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(booking.id, () =>
                              onConfirmPayment(booking)
                            )
                          }
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 border border-emerald-200 dark:border-emerald-800 px-2.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          {lang === 'my' ? 'ငွေရပြီ' : 'Mark Paid'}
                        </button>
                      )}

                      {dispatchStatus === 'unassigned' && onApproveDispatchBooking && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label="Select driver"
                            value={chosenDriverId}
                            onChange={(e) =>
                              setSelectedDriverDraft((prev) => ({
                                ...prev,
                                [booking.id]: e.target.value,
                              }))
                            }
                            className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 text-[11px] font-bold text-[#1E2538] dark:text-slate-100 max-w-[140px]"
                          >
                            <option value="">
                              {lang === 'my' ? 'ကား/ယာဉ်မောင်း' : 'Auto / Vehicle'}
                            </option>
                            {activeDrivers.map((d) => (
                              <option key={d.authUid || d.id} value={d.authUid || d.id}>
                                {d.fullName}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void runAction(booking.id, () =>
                                onApproveDispatchBooking(
                                  booking,
                                  getDriverForDispatch(row)
                                )
                              )
                            }
                            className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-3 text-[11px] font-extrabold text-[#1E2538] cursor-pointer disabled:opacity-50 interactive-press"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            {lang === 'my' ? 'Confirm & Dispatch' : 'Dispatch'}
                          </button>
                        </div>
                      )}

                      {(dispatchStatus === 'assigned' ||
                        dispatchStatus === 'en_route_pickup') &&
                        onUpdateBookingStatus && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void runAction(booking.id, () =>
                                onUpdateBookingStatus(booking, 'Picked Up')
                              )
                            }
                            className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-700 px-3 text-[11px] font-extrabold text-white cursor-pointer disabled:opacity-50 interactive-press"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <UserRound className="h-3.5 w-3.5" />
                            )}
                            {lang === 'my' ? 'ကြိုပြီး' : 'Mark Picked Up'}
                          </button>
                        )}

                      {dispatchStatus === 'picked_up' && onUpdateBookingStatus && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(booking.id, () =>
                              onUpdateBookingStatus(booking, 'Completed')
                            )
                          }
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 text-[11px] font-extrabold text-white cursor-pointer disabled:opacity-50 interactive-press"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {lang === 'my' ? 'ပြီးဆုံးပြီ' : 'Complete Ride'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}

            <div className="rounded-2xl bg-white dark:bg-[#131B2E] border border-slate-100 dark:border-slate-800 overflow-hidden shadow-xs">
              <TablePagination
                page={paged.page}
                totalPages={paged.totalPages}
                totalItems={paged.totalItems}
                startIndex={paged.startIndex}
                endIndex={paged.endIndex}
                pageSize={ADMIN_PAGE_SIZE}
                lang={lang}
                onPageChange={setPage}
                className="border-t-0"
              />
            </div>
          </div>

          {/* RIGHT: Sticky Interactive Live Map Focus Card */}
          {selectedRow && selectedRouteGeo && (
            <div
              data-testid="ops-live-map-panel"
              className="lg:col-span-5 lg:sticky lg:top-[86px] order-1 lg:order-2 rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200/80 dark:border-slate-800 shadow-[0_12px_32px_-14px_rgba(15,23,42,0.14)] overflow-hidden"
            >
              <div className="px-4 py-3 bg-[#F5F6FA] dark:bg-slate-800/70 border-b border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Navigation className="h-3.5 w-3.5 text-[#D97706] dark:text-[#FFCE00] shrink-0" />
                    <span className="font-mono text-xs font-extrabold text-[#1E2538] dark:text-[#FFCE00]">
                      {selectedRow.booking.referenceCode}
                    </span>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                      · {getRouteLabel(selectedRow.booking.route, lang)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {selectedRow.booking.passengerName} ·{' '}
                    {selectedRow.vehicle?.plateNumber ??
                      selectedRow.booking.vehicleId}
                  </p>
                </div>

                {onInspectBooking && (
                  <button
                    type="button"
                    onClick={() => onInspectBooking(selectedRow.booking)}
                    className="shrink-0 min-h-[32px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 text-[11px] font-extrabold text-[#1E2538] dark:text-slate-100 hover:border-[#FFCE00] cursor-pointer"
                  >
                    {lang === 'my' ? 'အသေးစိတ်' : 'Details'}
                  </button>
                )}
              </div>

              <div className="p-3">
                <Suspense
                  fallback={
                    <div className="h-64 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  }
                >
                  <LiveTrackingMap
                    origin={selectedRouteGeo.origin}
                    destination={selectedRouteGeo.destination}
                    liveLocation={selectedRow.location}
                    driverName={
                      selectedRow.booking.assignedDriverName ||
                      selectedRow.driver?.fullName ||
                      selectedRow.vehicle?.driverName
                    }
                    plateNumber={selectedRow.vehicle?.plateNumber}
                    lang={lang}
                    heightClass="h-64 sm:h-72"
                  />
                </Suspense>

                {/* Live telemetry summary strip */}
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl bg-[#F5F6FA] dark:bg-slate-800/70 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {lang === 'my' ? 'GPS နောက်ဆုံးရချိန်' : 'Last GPS Ping'}
                    </span>
                    <span
                      className={`font-extrabold ${
                        selectedRow.isLivePingFresh
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {formatRelativeAge(
                        selectedRow.location?.updatedAt,
                        nowMs,
                        lang
                      )}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#F5F6FA] dark:bg-slate-800/70 px-3 py-2">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      {lang === 'my' ? 'ထွက်ခွာချိန်' : 'Departure'}
                    </span>
                    <span className="font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                      {selectedRow.booking.date} ·{' '}
                      {formatTimeDisplay(selectedRow.booking.time)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
