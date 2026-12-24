import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  BatteryCharging,
  Calendar,
  CarFront,
  ChevronRight,
  KeyRound,
  Users,
} from 'lucide-react';
import type {
  Booking,
  Language,
  PaymentMethod,
  RouteId,
  Trip,
  UserProfile,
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
import { CarSeatIcon } from './CarSeatIcon';
import { SeatBookingSheet } from './SeatBookingSheet';
import { VehicleCardImage } from './VehicleCardImage';

interface BookSeatViewProps {
  route: RouteId;
  date: string;
  trips: Trip[];
  vehicles: Vehicle[];
  bookings: Booking[];
  selectedTripId: string | null;
  currentUser: UserProfile | null;
  lang: Language;
  t: TranslationStrings;
  onChangeRoute: (route: RouteId) => void;
  onChangeDate: (date: string) => void;
  onSelectTrip: (tripId: string | null) => void;
  onSwitchToCharter: () => void;
  onRequireAuth: (contextLabel?: string) => void;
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
  currentUser,
  lang,
  t,
  onChangeRoute,
  onChangeDate,
  onSelectTrip,
  onSwitchToCharter,
  onRequireAuth,
  onConfirmSeatBooking,
}) => {
  const todayStr = toLocalDateString(new Date());
  const [swapSpinKey, setSwapSpinKey] = useState(0);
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
      if (tr.route === route && tr.status !== 'cancelled') {
        counts.set(tr.date, (counts.get(tr.date) ?? 0) + 1);
      }
    }
    return counts;
  }, [trips, route]);

  const filteredTrips = useMemo(
    () =>
      trips
        .filter((tr) => tr.route === route && tr.date === date && tr.status !== 'cancelled')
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

  const handleSwapRoute = () => {
    setSwapSpinKey((k) => k + 1);
    onChangeRoute(route === 'tgo-ygn' ? 'ygn-tgo' : 'tgo-ygn');
    onSelectTrip(null);
  };

  return (
    <div className="space-y-6 animate-view-in">
      {/* Simple Grab / Uber Style Ride Booking Card */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-5 transition-colors">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tracking-wide">
              {t.corridor.evExpress} · {t.corridor.distance}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-[1.35] tracking-tight">
              {lang === 'my' ? 'ဘယ်ကို သွားမလဲ?' : 'Where are you going?'}
            </h1>
          </div>
          <img
            src={REAL_BZ3X_PHOTO}
            alt="Ever New EV Toyota bZ3X"
            referrerPolicy="no-referrer"
            className="hidden sm:block h-20 w-36 object-contain shrink-0 transition-transform duration-300 hover:scale-105"
          />
        </div>

        {/* 2-Tile Simple Service Switch */}
        <div className="grid grid-cols-2 gap-2.5 max-w-md">
          <div className="flex items-center justify-center gap-2 min-h-[44px] rounded-2xl bg-emerald-600 text-white font-bold text-sm px-3 shadow-xs">
            <CarSeatIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">{t.nav.book}</span>
          </div>
          <button
            type="button"
            onClick={onSwitchToCharter}
            className="flex items-center justify-center gap-2 min-h-[44px] rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-sm px-3 interactive-press cursor-pointer"
          >
            <KeyRound className="h-4 w-4 shrink-0" />
            <span className="truncate">{t.nav.charter}</span>
          </button>
        </div>

        {/* Stacked From -> To Selector with Swap Button */}
        <div className="relative rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 p-3.5 sm:p-4 flex items-center gap-3">
          <div className="flex flex-col items-center shrink-0 py-1" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 ring-4 ring-emerald-100 dark:ring-emerald-950" />
            <span className="w-0.5 h-8 bg-slate-300 dark:bg-slate-600 my-1" />
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-900 dark:bg-white" />
          </div>

          <div className="flex-1 min-w-0 divide-y divide-slate-200 dark:divide-slate-700">
            <button
              type="button"
              onClick={handleSwapRoute}
              className="w-full text-left pb-2.5 cursor-pointer group"
            >
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'my' ? 'ထွက်ခွာမည့်နေရာ' : 'Pickup city'}
              </span>
              <span className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors block truncate">
                {from}
              </span>
            </button>
            <button
              type="button"
              onClick={handleSwapRoute}
              className="w-full text-left pt-2.5 cursor-pointer group"
            >
              <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'my' ? 'သွားမည့်နေရာ' : 'Destination'}
              </span>
              <span className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors block truncate">
                {to}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleSwapRoute}
            aria-label={lang === 'my' ? 'လမ်းကြောင်း ပြောင်းမည်' : 'Swap route'}
            className="h-11 w-11 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 hover:border-emerald-300 dark:hover:border-emerald-600 flex items-center justify-center shadow-xs interactive-press shrink-0 cursor-pointer"
          >
            <ArrowDownUp key={swapSpinKey} className={`h-4 w-4 ${swapSpinKey > 0 ? 'animate-swap-spin' : ''}`} />
          </button>
        </div>

        {/* Clean 7-Day Date Strip */}
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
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
                  className={`min-h-[56px] min-w-[68px] shrink-0 rounded-2xl border px-2.5 py-1.5 flex flex-col items-center justify-center interactive-press cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500'
                  }`}
                >
                  <span
                    className={`text-[10px] font-semibold leading-none ${
                      active ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {idx === 0
                      ? t.common.today
                      : idx === 1
                        ? t.common.tomorrow
                        : info.weekday}
                  </span>
                  <span className="text-xs sm:text-sm font-bold tabular-nums mt-1 leading-none">
                    {info.dayNum} {info.monthShort}
                  </span>
                  <span className="mt-1 h-1.5 flex items-center justify-center">
                    {count > 0 && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          active ? 'bg-white' : 'bg-emerald-500'
                        }`}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <label
            className="relative min-h-[56px] min-w-[50px] shrink-0 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-emerald-400 dark:hover:border-emerald-500 interactive-press cursor-pointer"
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
      </section>

      {/* Main Split Workspace: Departures List + Desktop Inline Cabin Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              {t.bookSeat.scheduledTripsTitle}
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredTrips.length} {lang === 'my' ? 'ခရီးစဉ်' : 'trips'} · {date}
            </span>
          </div>

          {filteredTrips.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center animate-panel-in">
              <CarFront className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t.bookSeat.noTripsTitle}
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {t.bookSeat.noTripsDesc}
              </p>
              <button
                type="button"
                onClick={onSwitchToCharter}
                className="mt-4 min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2 text-sm font-bold text-white interactive-press cursor-pointer"
              >
                {t.nav.charter}
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredTrips.map((trip, idx) => {
                const vehicle = vehicleMap.get(trip.vehicleId);
                if (!vehicle) return null;
                const counts = getTripSeatCounts(trip, vehicle.layout, bookings);
                const eta = computeEtaTime(trip.departureTime, trip.etaDurationMinutes);
                const lowestFare = getLowestTripFare(trip.pricing);
                const isSelected = activeTrip?.id === trip.id;
                const isSoldOut = counts.available === 0;
                const imgSrc = vehicle.photoUrl || vehicle.photoDataUrl || '';

                return (
                  <article
                    key={trip.id}
                    style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
                    className={`rounded-3xl bg-white dark:bg-slate-900 border interactive-card animate-card-in overflow-hidden ${
                      isSelected
                        ? 'border-emerald-600 ring-2 ring-emerald-100 dark:ring-emerald-900/60 shadow-sm'
                        : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch">
                      <div className="sm:col-span-4 bg-white dark:bg-slate-800/50 border-b sm:border-b-0 sm:border-r border-slate-100 dark:border-slate-800">
                        <VehicleCardImage
                          src={imgSrc}
                          alt={vehicle.model}
                          fallbackSrc={REAL_BZ3X_PHOTO}
                          className="h-36 sm:h-full w-full"
                        />
                      </div>

                      <div className="sm:col-span-8 p-4 sm:p-5 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                                {vehicle.model}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                                {vehicle.name} · {vehicle.plateNumber}
                              </p>
                            </div>
                            <span
                              className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-bold whitespace-nowrap shrink-0 tabular-nums ${
                                isSoldOut
                                  ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                  : counts.available <= 2
                                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {isSoldOut
                                ? t.bookSeat.soldOutBtn
                                : `${counts.available} ${t.common.seatsLeft}`}
                            </span>
                          </div>

                          <div className="mt-3 flex items-center gap-2.5 tabular-nums">
                            <span className="font-mono text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              {formatTimeDisplay(trip.departureTime)}
                            </span>
                            <div className="flex-1 flex items-center gap-1 min-w-[36px]">
                              <span className="h-2 w-2 rounded-full bg-emerald-600" />
                              <span className="flex-1 border-t border-dashed border-slate-300 dark:border-slate-600" />
                              <span className="h-2 w-2 rounded-full bg-slate-900 dark:bg-slate-200" />
                            </div>
                            <span className="font-mono text-sm font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatTimeDisplay(eta)}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <BatteryCharging className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              {vehicle.batteryRangeKm} km
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-slate-400" />
                              {vehicle.layout}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                              {t.common.from}
                            </span>
                            <span className="font-mono text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                              {formatMmk(lowestFare)}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={isSoldOut}
                            onClick={() => onSelectTrip(trip.id)}
                            className={`min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold interactive-press cursor-pointer whitespace-nowrap ${
                              isSoldOut
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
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
              currentUser={currentUser}
              lang={lang}
              t={t}
              onClose={() => onSelectTrip(null)}
              onRequireAuth={onRequireAuth}
              onConfirmBooking={onConfirmSeatBooking}
            />
          ) : (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center animate-panel-in">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mb-3.5">
                <CarSeatIcon className="h-7 w-7" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t.bookSeat.seatMapTitle}
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                {lang === 'my'
                  ? 'ဘယ်ဘက်မှ ခရီးစဉ်တစ်ခုကို ရွေးချယ်ပြီး ထိုင်ခုံနေရာနှင့် ဈေးနှုန်းများကို ကြည့်ရှုနိုင်ပါသည်။'
                  : 'Tap any departure on the left to pick your preferred seat and confirm your ride.'}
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
          currentUser={currentUser}
          lang={lang}
          t={t}
          onClose={() => onSelectTrip(null)}
          onRequireAuth={onRequireAuth}
          onConfirmBooking={onConfirmSeatBooking}
        />
      )}
    </div>
  );
};
