import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BatteryCharging,
  Calendar,
  CarFront,
  ChevronRight,
  Clock,
  KeyRound,
  Users,
  Zap,
} from 'lucide-react';
import type {
  Booking,
  Language,
  PaymentMethod,
  RouteId,
  Trip,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  addDays,
  computeEtaTime,
  formatMmk,
  formatTimeDisplay,
  getDateChipInfo,
  getLowestTripFare,
  getRouteEndpoints,
  getTripSeatCounts,
  toLocalDateString,
} from '../utils/availability';
import { REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';
import { SeatBookingSheet } from './SeatBookingSheet';
import { VehicleCardImage } from './VehicleCardImage';

interface BookSeatViewProps {
  route: RouteId;
  date: string;
  trips: Trip[];
  vehicles: Vehicle[];
  bookings: Booking[];
  selectedTripId: string | null;
  lang: Language;
  t: TranslationStrings;
  onChangeRoute: (route: RouteId) => void;
  onChangeDate: (date: string) => void;
  onSelectTrip: (tripId: string | null) => void;
  onSwitchToCharter: () => void;
  onConfirmSeatBooking: (payload: {
    trip: Trip;
    seatIds: string[];
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
  }) => { ok: boolean; error?: string };
}

export const BookSeatView: React.FC<BookSeatViewProps> = ({
  route,
  date,
  trips,
  vehicles,
  bookings,
  selectedTripId,
  lang,
  t,
  onChangeRoute,
  onChangeDate,
  onSelectTrip,
  onSwitchToCharter,
  onConfirmSeatBooking,
}) => {
  const todayStr = toLocalDateString(new Date());
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const dateChips = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(todayStr, i)),
    [todayStr]
  );

  const tripCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tr of trips) {
      if (tr.route === route) {
        counts.set(tr.date, (counts.get(tr.date) ?? 0) + 1);
      }
    }
    return counts;
  }, [trips, route]);

  const filteredTrips = useMemo(
    () =>
      trips
        .filter((tr) => tr.route === route && tr.date === date)
        .sort((a, b) => a.departureTime.localeCompare(b.departureTime)),
    [trips, route, date]
  );

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const activeTrip = useMemo(() => {
    if (!selectedTripId) return null;
    return filteredTrips.find((tr) => tr.id === selectedTripId) ?? null;
  }, [filteredTrips, selectedTripId]);

  const { from, to } = getRouteEndpoints(route, lang);

  const lowestDayFare = useMemo(() => {
    if (filteredTrips.length > 0) {
      return Math.min(...filteredTrips.map((tr) => getLowestTripFare(tr.pricing)));
    }
    return 27000;
  }, [filteredTrips]);

  const nextAvailableTrip = useMemo(() => {
    return (
      filteredTrips.find((tr) => {
        const veh = vehicleMap.get(tr.vehicleId);
        if (!veh) return false;
        return getTripSeatCounts(tr, veh.layout, bookings).available > 0;
      }) ?? null
    );
  }, [filteredTrips, vehicleMap, bookings]);

  const handleSwapRoute = () => {
    onChangeRoute(route === 'tgo-ygn' ? 'ygn-tgo' : 'tgo-ygn');
    onSelectTrip(null);
  };

  return (
    <div className="space-y-6">
      {/* Unified Flagship Express Hero + Overlapping Search Dock */}
      <section className="relative">
        <div className="relative rounded-3xl bg-[#0B0F17] text-white overflow-hidden shadow-xl shadow-slate-900/15">
          {/* Official Brand Livery Stripe */}
          <div className="h-1.5 w-full ev-livery-stripe" />

          {/* Ambient Studio Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#FFD302]/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-[#CD0006]/12 blur-3xl"
          />

          <div className="relative grid grid-cols-1 md:grid-cols-12 items-center gap-4 px-5 pt-5 pb-12 sm:px-8 sm:pt-7 sm:pb-16 md:pb-16">
            {/* Left Copy & Quick Mode Switcher */}
            <div className="md:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFD302]/15 border border-[#FFD302]/30 px-2.5 py-1 text-[11px] font-bold text-[#FFD302]">
                  <Zap className="h-3.5 w-3.5 fill-[#FFD302] text-[#FFD302]" />
                  {t.corridor.title}
                </span>
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                  {t.corridor.distance} · {t.corridor.duration}
                </span>
              </div>

              <div className="space-y-1.5">
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight leading-[1.4] sm:leading-[1.25] [text-wrap:balance]">
                  {lang === 'my' ? (
                    <>
                      <span className="text-[#FFD302]">{from}</span> ⇄ {to}{' '}
                      <span className="block sm:inline text-white">အဆင့်မြင့် EV ခရီးစဉ်</span>
                    </>
                  ) : (
                    <>
                      Silent Electric Express:{' '}
                      <span className="text-[#FFD302]">{from}</span> to {to}
                    </>
                  )}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
                  {t.bookSeat.heroSubtitle}
                </p>
              </div>

              {/* Dual Service Mode Switch */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <div className="inline-flex items-center rounded-2xl bg-white/10 p-1 border border-white/10">
                  <span className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFD302] px-3.5 text-xs font-extrabold text-[#0B0F17] whitespace-nowrap">
                    <Users className="h-3.5 w-3.5" />
                    {t.nav.book}
                  </span>
                  <button
                    type="button"
                    onClick={onSwitchToCharter}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {t.nav.charter}
                  </button>
                </div>

                <span className="text-xs font-semibold text-slate-300 tabular-nums">
                  {t.common.from}{' '}
                  <strong className="font-mono text-white">
                    {formatMmk(lowestDayFare)}
                  </strong>
                </span>
              </div>
            </div>

            {/* Right: Real Toyota bZ3X EV Spotlight (Visible on BOTH Mobile & Desktop!) */}
            <div className="md:col-span-5">
              <div className="relative rounded-2xl bg-gradient-to-br from-white via-[#FFFDF2] to-[#FFD302]/25 p-3 sm:p-4 overflow-hidden shadow-inner">
                <img
                  src={REAL_BZ3X_PHOTO}
                  alt="Ever New EV Toyota bZ3X"
                  referrerPolicy="no-referrer"
                  className="relative z-10 h-36 sm:h-48 w-full object-contain mix-blend-multiply"
                />
                <div className="relative z-10 mt-1 flex items-center justify-between text-[11px] font-bold text-[#0B0F17] border-t border-[#0B0F17]/10 pt-2">
                  <span>Toyota bZ3X EV SUV</span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <BatteryCharging className="h-3.5 w-3.5 text-emerald-700" />
                    520 km
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Floating Boarding-Pass Route & Schedule Dock (Single Source of Truth) */}
        <div className="relative z-20 mx-3 sm:mx-6 -mt-8 sm:-mt-10 rounded-3xl bg-white border border-slate-200/90 shadow-lg shadow-slate-900/10 p-3.5 sm:p-5 space-y-3.5">
          {/* Interactive From ⇄ To Bar */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                onChangeRoute('tgo-ygn');
                onSelectTrip(null);
              }}
              className={`min-w-0 rounded-2xl border px-3 sm:px-4 py-2.5 text-left transition-all cursor-pointer ${
                route === 'tgo-ygn'
                  ? 'bg-[#0B0F17] border-[#0B0F17] text-white'
                  : 'bg-[#F6F7F9] border-slate-200 text-[#0B0F17] hover:border-slate-300'
              }`}
            >
              <span
                className={`block text-[10px] font-bold ${
                  route === 'tgo-ygn' ? 'text-[#FFD302]' : 'text-slate-500'
                }`}
              >
                {lang === 'my' ? 'ထွက်ခွာ' : 'FROM'}
              </span>
              <span className="font-display text-sm sm:text-base font-extrabold block truncate">
                {from}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSwapRoute}
              aria-label={lang === 'my' ? 'လမ်းကြောင်း ပြောင်းမည်' : 'Swap route direction'}
              className="h-11 w-11 rounded-2xl bg-[#FFD302] hover:bg-[#F2C600] text-[#0B0F17] flex items-center justify-center shadow-sm transition-transform active:scale-95 cursor-pointer shrink-0"
            >
              <ArrowLeftRight className="h-4 w-4 stroke-[2.5]" />
            </button>

            <button
              type="button"
              onClick={() => {
                onChangeRoute('ygn-tgo');
                onSelectTrip(null);
              }}
              className={`min-w-0 rounded-2xl border px-3 sm:px-4 py-2.5 text-right transition-all cursor-pointer ${
                route === 'ygn-tgo'
                  ? 'bg-[#0B0F17] border-[#0B0F17] text-white'
                  : 'bg-[#F6F7F9] border-slate-200 text-[#0B0F17] hover:border-slate-300'
              }`}
            >
              <span
                className={`block text-[10px] font-bold ${
                  route === 'ygn-tgo' ? 'text-[#FFD302]' : 'text-slate-500'
                }`}
              >
                {lang === 'my' ? 'ဆိုက်ရောက်' : 'TO'}
              </span>
              <span className="font-display text-sm sm:text-base font-extrabold block truncate">
                {to}
              </span>
            </button>
          </div>

          {/* 7-Day Schedule Strip with Availability Indicators */}
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {dateChips.map((d, idx) => {
                const info = getDateChipInfo(d, lang);
                const active = d === date;
                const count = tripCountByDate.get(d) ?? 0;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      onChangeDate(d);
                      onSelectTrip(null);
                    }}
                    className={`min-h-[58px] min-w-[66px] sm:min-w-[74px] shrink-0 rounded-2xl border px-2.5 py-1.5 flex flex-col items-center justify-center transition-all cursor-pointer ${
                      active
                        ? 'bg-[#FFD302] text-[#0B0F17] border-[#0B0F17]/20 shadow-xs'
                        : 'bg-[#F6F7F9] text-slate-700 border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold leading-none ${
                        active ? 'text-[#0B0F17]/75' : 'text-slate-500'
                      }`}
                    >
                      {idx === 0
                        ? t.common.today
                        : idx === 1
                          ? t.common.tomorrow
                          : info.weekday}
                    </span>
                    <span className="text-xs sm:text-sm font-extrabold tabular-nums mt-1 leading-none">
                      {info.dayNum} {info.monthShort}
                    </span>
                    <span className="mt-1 flex items-center justify-center gap-1 h-1.5">
                      {count > 0 && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            active ? 'bg-[#0B0F17]' : 'bg-emerald-600'
                          }`}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <label
              className="relative min-h-[58px] min-w-[50px] shrink-0 rounded-2xl border border-slate-200 bg-[#F6F7F9] flex items-center justify-center text-[#0B0F17] hover:border-[#0B0F17] transition-colors cursor-pointer"
              title={t.bookSeat.selectDate}
            >
              <Calendar className="h-5 w-5" />
              <input
                type="date"
                aria-label={t.bookSeat.selectDate}
                value={date}
                onChange={(e) => {
                  if (e.target.value) {
                    onChangeDate(e.target.value);
                    onSelectTrip(null);
                  }
                }}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>
          </div>

          {/* Instant Next-Departure Action Strip */}
          {nextAvailableTrip && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
              <div className="flex items-center gap-2 text-slate-600 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-[#CD0006] shrink-0" />
                <span>
                  {lang === 'my' ? 'အမြန်ဆုံး ထွက်ချိန်' : 'Next departure'}:{' '}
                  <strong className="font-mono text-[#0B0F17]">
                    {formatTimeDisplay(nextAvailableTrip.departureTime)}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectTrip(nextAvailableTrip.id)}
                className="inline-flex items-center gap-1 font-extrabold text-[#0B0F17] hover:text-[#CD0006] transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang === 'my' ? 'ချက်ချင်း ထိုင်ခုံရွေး' : 'Quick select'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Main Split Workspace: Departures List + Desktop Inline Cabin Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-lg font-extrabold text-[#0B0F17]">
              {t.bookSeat.scheduledTripsTitle}
            </h2>
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              {filteredTrips.length} {lang === 'my' ? 'ခရီးစဉ်' : 'trips'} · {date}
            </span>
          </div>

          {filteredTrips.length === 0 ? (
            <div className="rounded-3xl bg-white border border-dashed border-slate-300 p-8 text-center">
              <CarFront className="h-10 w-10 text-slate-400 mx-auto mb-2.5" />
              <h3 className="font-display text-base font-bold text-[#0B0F17]">
                {t.bookSeat.noTripsTitle}
              </h3>
              <p className="mt-1 text-sm text-slate-500 max-w-sm mx-auto">
                {t.bookSeat.noTripsDesc}
              </p>
              <button
                type="button"
                onClick={onSwitchToCharter}
                className="mt-4 min-h-[42px] rounded-xl bg-[#FFD302] hover:bg-[#F2C600] px-5 py-2 text-sm font-extrabold text-[#0B0F17] transition-colors cursor-pointer"
              >
                {t.nav.charter}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTrips.map((trip) => {
                const vehicle = vehicleMap.get(trip.vehicleId);
                if (!vehicle) return null;
                const counts = getTripSeatCounts(trip, vehicle.layout, bookings);
                const eta = computeEtaTime(trip.departureTime, trip.etaDurationMinutes);
                const lowestFare = getLowestTripFare(trip.pricing);
                const isSelected = activeTrip?.id === trip.id;
                const isSoldOut = counts.available === 0;
                const occupancyPct = Math.round(((counts.total - counts.available) / counts.total) * 100);

                return (
                  <article
                    key={trip.id}
                    className={`group rounded-3xl bg-white border transition-all overflow-hidden ${
                      isSelected
                        ? 'border-[#0B0F17] ring-2 ring-[#FFD302]'
                        : 'border-slate-200/90 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch">
                      <div className="sm:col-span-4 bg-white border-b sm:border-b-0 sm:border-r border-slate-100">
                        <VehicleCardImage
                          src={vehicle.photoUrl}
                          alt={vehicle.model}
                          className="h-40 sm:h-full w-full"
                        />
                      </div>

                      <div className="sm:col-span-8 p-4 sm:p-5 flex flex-col justify-between gap-3.5">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-slate-500 font-mono truncate">
                                {vehicle.name} · {vehicle.plateNumber}
                              </p>
                              <h3 className="font-display text-lg font-extrabold text-[#0B0F17] mt-0.5 leading-snug">
                                {vehicle.model}
                              </h3>
                            </div>
                            <span
                              className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold whitespace-nowrap shrink-0 tabular-nums ${
                                isSoldOut
                                  ? 'bg-red-50 text-[#CD0006]'
                                  : counts.available <= 2
                                    ? 'bg-[#FFD302]/25 text-[#0B0F17]'
                                    : 'bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {isSoldOut
                                ? t.bookSeat.soldOutBtn
                                : `${counts.available} ${t.common.seatsLeft}`}
                            </span>
                          </div>

                          <div className="mt-3 flex items-center gap-2.5 tabular-nums">
                            <span className="font-mono text-sm font-bold text-[#0B0F17] whitespace-nowrap">
                              {formatTimeDisplay(trip.departureTime)}
                            </span>
                            <div className="flex-1 flex items-center gap-1 min-w-[40px]">
                              <span className="h-2 w-2 rounded-full bg-[#FFD302] ring-2 ring-[#FFD302]/30" />
                              <span className="flex-1 border-t-2 border-dashed border-slate-200" />
                              <span className="h-2 w-2 rounded-full bg-[#CD0006]" />
                            </div>
                            <span className="font-mono text-sm font-bold text-slate-600 whitespace-nowrap">
                              {formatTimeDisplay(eta)}
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <BatteryCharging className="h-3.5 w-3.5 text-emerald-600" />
                              {vehicle.batteryRangeKm} km
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-slate-400" />
                              {vehicle.layout}
                            </span>
                          </div>

                          <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0B0F17] transition-all duration-300"
                              style={{ width: `${occupancyPct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                          <div>
                            <span className="text-[11px] text-slate-500 block">
                              {t.common.from}
                            </span>
                            <span className="font-mono text-lg font-bold text-[#0B0F17] tabular-nums">
                              {formatMmk(lowestFare)}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={isSoldOut}
                            onClick={() => onSelectTrip(trip.id)}
                            className={`min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                              isSoldOut
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-[#FFD302] text-[#0B0F17] hover:bg-[#F2C600]'
                                  : 'bg-[#0B0F17] text-white hover:bg-slate-800'
                            }`}
                          >
                            {isSoldOut ? t.bookSeat.soldOutBtn : t.bookSeat.selectSeatsBtn}
                            {!isSoldOut && <ChevronRight className="h-4 w-4" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right column (Desktop Inline Cabin Booking Studio) */}
        <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
          {isDesktop && activeTrip && vehicleMap.get(activeTrip.vehicleId) ? (
            <SeatBookingSheet
              inline
              trip={activeTrip}
              vehicle={vehicleMap.get(activeTrip.vehicleId)}
              bookings={bookings}
              lang={lang}
              t={t}
              onClose={() => onSelectTrip(null)}
              onConfirmBooking={onConfirmSeatBooking}
            />
          ) : (
            <div className="rounded-3xl bg-white border border-slate-200/80 shadow-sm p-8 text-center">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-[#FFD302]/20 text-[#0B0F17] flex items-center justify-center mb-3.5">
                <Users className="h-7 w-7" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#0B0F17]">
                {t.bookSeat.seatMapTitle}
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 max-w-xs mx-auto leading-relaxed">
                {lang === 'my'
                  ? 'ဘယ်ဘက်မှ ခရီးစဉ်တစ်ခုကို ရွေးချယ်ပြီး ထိုင်ခုံနေရာနှင့် ဈေးနှုန်းများကို ကြည့်ရှုနိုင်ပါသည်။'
                  : 'Select a departure on the left to inspect live cabin seating and reserve your preferred seat.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Sheet Drawer */}
      {activeTrip && vehicleMap.get(activeTrip.vehicleId) && !isDesktop && (
        <SeatBookingSheet
          trip={activeTrip}
          vehicle={vehicleMap.get(activeTrip.vehicleId)}
          bookings={bookings}
          lang={lang}
          t={t}
          onClose={() => onSelectTrip(null)}
          onConfirmBooking={onConfirmSeatBooking}
        />
      )}
    </div>
  );
};
