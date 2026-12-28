import React, { lazy, Suspense, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  PhoneCall,
  Radio,
  UserCheck,
} from 'lucide-react';
import type {
  Booking,
  DispatchStatus,
  DriverLiveLocation,
  DriverProfile,
  Language,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  buildDriverOperationsSummary,
  resolveBookingRouteGeo,
} from '../utils/dispatchLifecycle';
import { formatTimeDisplay, getRouteLabel } from '../utils/availability';
import { formatTelHref } from '../utils/driverProfile';
import { ADMIN_PAGE_SIZE, paginateItems } from '../utils/pagination';
import { DriverContactButtons } from './DriverContactButtons';
import { TablePagination } from './TablePagination';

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
}

const DISPATCH_BADGE: Record<
  DispatchStatus,
  { en: string; my: string; classes: string }
> = {
  unassigned: {
    en: 'Unassigned',
    my: 'မသတ်မှတ်ရသေး',
    classes:
      'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  assigned: {
    en: 'Assigned · Waiting Driver',
    my: 'တာဝန်ပေးပြီး · စောင့်ဆိုင်း',
    classes:
      'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
  en_route_pickup: {
    en: 'Going to Pick Up',
    my: 'သွားကြိုနေသည်',
    classes:
      'bg-[#FFCE00] text-[#1E2538]',
  },
  picked_up: {
    en: 'Picked Up · On Trip',
    my: 'ကြိုပြီး · ခရီးသွားနေသည်',
    classes:
      'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300',
  },
  completed: {
    en: 'Completed',
    my: 'ခရီးစဉ်ပြီးဆုံး',
    classes:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
};

export const AdminOperationsPanel: React.FC<AdminOperationsPanelProps> = ({
  bookings,
  vehicles,
  drivers,
  driverLocations,
  lang,
  onInspectBooking,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | DispatchStatus>('all');
  const [expandedMapBookingId, setExpandedMapBookingId] = useState<string | null>(
    null
  );
  const [page, setPage] = useState(1);

  const summaryRows = useMemo(
    () =>
      buildDriverOperationsSummary({
        bookings,
        vehicles,
        drivers,
        locations: driverLocations,
      }),
    [bookings, vehicles, drivers, driverLocations]
  );

  const counts = useMemo(() => {
    let enRoute = 0;
    let pickedUp = 0;
    let assigned = 0;
    let completed = 0;
    for (const row of summaryRows) {
      if (row.dispatchStatus === 'en_route_pickup') enRoute += 1;
      else if (row.dispatchStatus === 'picked_up') pickedUp += 1;
      else if (row.dispatchStatus === 'assigned') assigned += 1;
      else if (row.dispatchStatus === 'completed') completed += 1;
    }
    return { enRoute, pickedUp, assigned, completed };
  }, [summaryRows]);

  const filteredRows = useMemo(
    () =>
      statusFilter === 'all'
        ? summaryRows
        : summaryRows.filter((r) => r.dispatchStatus === statusFilter),
    [summaryRows, statusFilter]
  );

  const paged = useMemo(
    () => paginateItems(filteredRows, page, ADMIN_PAGE_SIZE),
    [filteredRows, page]
  );

  return (
    <div className="space-y-4" data-testid="admin-operations-panel">
      {/* Live Status Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter(
              statusFilter === 'en_route_pickup' ? 'all' : 'en_route_pickup'
            );
            setPage(1);
          }}
          className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
            statusFilter === 'en_route_pickup'
              ? 'bg-[#FFCE00] text-[#1E2538] border-[#E5B800]'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
            {lang === 'my' ? 'သွားကြိုနေသည်' : 'Going to Pick Up'}
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
            {counts.enRoute}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter(statusFilter === 'picked_up' ? 'all' : 'picked_up');
            setPage(1);
          }}
          className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
            statusFilter === 'picked_up'
              ? 'bg-sky-600 text-white border-sky-700'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
            {lang === 'my' ? 'ကြိုပြီး · ခရီးသွားနေ' : 'Picked Up'}
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
            {counts.pickedUp}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter(statusFilter === 'assigned' ? 'all' : 'assigned');
            setPage(1);
          }}
          className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
            statusFilter === 'assigned'
              ? 'bg-amber-500 text-[#1E2538] border-amber-600'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
            {lang === 'my' ? 'တာဝန်ပေးပြီး' : 'Assigned Queue'}
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
            {counts.assigned}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter(statusFilter === 'completed' ? 'all' : 'completed');
            setPage(1);
          }}
          className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer ${
            statusFilter === 'completed'
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wider opacity-75">
            {lang === 'my' ? 'ပြီးစီးပြီး' : 'Completed'}
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
            {counts.completed}
          </p>
        </button>
      </div>

      {filteredRows.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center space-y-2">
          <Navigation className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-[#1E2538] dark:text-white">
            {lang === 'my'
              ? 'လက်ရှိ Driver Operations မှတ်တမ်း မရှိသေးပါ'
              : 'No dispatched driver trips matching this filter'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'my'
              ? 'ဘိုကင်များကို Confirm & Dispatch လုပ်ပြီးပါက ယာဉ်မောင်း၏ လက်ရှိအခြေအနေနှင့် GPS ကို ဤနေရာတွင် တိုက်ရိုက်မြင်ရပါမည်။'
              : 'Confirm & dispatch bookings from Orders to monitor drivers live from pickup to completion.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {paged.items.map((row) => {
            const { booking, vehicle, driver, dispatchStatus, location } = row;
            const badge = DISPATCH_BADGE[dispatchStatus];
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
            const mapOpen = expandedMapBookingId === booking.id;
            const passengerTel = formatTelHref(booking.passengerPhone);
            const routeGeo = resolveBookingRouteGeo(booking);
            const isGpsLive =
              location &&
              (dispatchStatus === 'en_route_pickup' ||
                dispatchStatus === 'picked_up');

            return (
              <article
                key={booking.id}
                data-testid={`ops-row-${booking.referenceCode}`}
                className="rounded-3xl bg-white dark:bg-[#131B2E] border border-slate-200/80 dark:border-slate-800 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${badge.classes}`}
                      >
                        {dispatchStatus === 'completed' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <UserCheck className="h-3 w-3" />
                        )}
                        {lang === 'my' ? badge.my : badge.en}
                      </span>

                      <button
                        type="button"
                        onClick={() => onInspectBooking?.(booking)}
                        className="font-mono text-xs font-extrabold text-red-600 dark:text-[#FFCE00] hover:underline cursor-pointer"
                      >
                        {booking.referenceCode}
                      </button>

                      <span className="text-xs font-bold text-[#1E2538] dark:text-white">
                        {getRouteLabel(booking.route, lang)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {booking.date} · {formatTimeDisplay(booking.time)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <span>
                        <strong className="text-[#1E2538] dark:text-white">
                          {vehicle ? `${vehicle.name} (${vehicle.plateNumber})` : booking.vehicleId}
                        </strong>{' '}
                        · {lang === 'my' ? 'ယာဉ်မောင်း:' : 'Driver:'}{' '}
                        <strong className="text-[#1E2538] dark:text-white">
                          {driverName}
                        </strong>
                      </span>

                      <span>
                        {lang === 'my' ? 'ခရီးသည်:' : 'Passenger:'}{' '}
                        <strong>{booking.passengerName}</strong>
                        {passengerTel && (
                          <a
                            href={passengerTel}
                            className="ml-1.5 inline-flex items-center gap-0.5 font-mono font-bold text-emerald-700 dark:text-emerald-300 hover:underline"
                          >
                            <PhoneCall className="h-3 w-3" />
                            {booking.passengerPhone}
                          </a>
                        )}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {booking.pickupPoint} → {booking.dropoffPoint}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <DriverContactButtons
                      phone={driverPhone}
                      viberNumber={driverViber}
                      driverName={driverName}
                      lang={lang}
                      compact
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMapBookingId(mapOpen ? null : booking.id)
                      }
                      className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold cursor-pointer interactive-press ${
                        mapOpen
                          ? 'bg-[#1E2538] text-[#FFCE00]'
                          : 'bg-[#FFF6CC] dark:bg-yellow-950/50 text-[#1E2538] dark:text-[#FFCE00] hover:bg-[#FFCE00]/80'
                      }`}
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      {mapOpen
                        ? lang === 'my'
                          ? 'မြေပုံပိတ်'
                          : 'Hide Map'
                        : lang === 'my'
                          ? 'Live Map'
                          : 'Live Map'}
                    </button>
                  </div>
                </div>

                {/* Live GPS Status & Timestamps Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-3 tabular-nums">
                    {booking.acceptedAt && (
                      <span>
                        Accepted:{' '}
                        {new Date(booking.acceptedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                    {booking.pickedUpAt && (
                      <span>
                        Picked Up:{' '}
                        {new Date(booking.pickedUpAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                    {booking.completedAt && (
                      <span>
                        Finished:{' '}
                        {new Date(booking.completedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </div>

                  <div className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    {location ? (
                      <>
                        <Radio
                          className={`h-3.5 w-3.5 ${
                            isGpsLive
                              ? 'text-emerald-500 animate-pulse'
                              : 'text-slate-400'
                          }`}
                        />
                        <span className="text-[#1E2538] dark:text-slate-200 font-bold">
                          {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
                        </span>
                        <span>
                          ·{' '}
                          {new Date(location.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          {lang === 'my'
                            ? 'GPS တည်နေရာ မရရှိသေးပါ'
                            : 'No live GPS ping yet'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {mapOpen && (
                  <Suspense
                    fallback={
                      <div className="h-56 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                    }
                  >
                    <LiveTrackingMap
                      origin={routeGeo.origin}
                      destination={routeGeo.destination}
                      liveLocation={location}
                      driverName={driverName}
                      plateNumber={vehicle?.plateNumber}
                      lang={lang}
                    />
                  </Suspense>
                )}
              </article>
            );
          })}
        </div>
      )}

      {filteredRows.length > 0 && (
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
      )}
    </div>
  );
};
