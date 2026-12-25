import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  BatteryCharging,
  Calendar,
  CarFront,
  ChevronRight,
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
import { CorridorMapHero } from './CorridorMapHero';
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
  }) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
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
      {/* Taxi UI Kit Map-Backed Hero + Floating White Bottom-Sheet Card */}
      <section className="rounded-3xl overflow-hidden shadow-[0_12px_32px_-12px_rgba(15,23,42,0.1)] border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 transition-colors">
        <CorridorMapHero
          route={route}
          lang={lang}
          durationLabel={t.corridor.duration}
          distanceLabel={t.corridor.distance}
          className="h-40 sm:h-48"
        />

        <div className="-mt-6 relative z-10 rounded-t-3xl bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.08)]">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <p className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] px-3 py-0.5 text-[11px] font-extrabold tracking-wide">
                {t.corridor.evExpress} · {t.corridor.distance}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E2538] dark:text-white leading-[1.35] tracking-tight">
                {lang === 'my' ? 'ဘယ်ကို သွားမလဲ?' : 'Where do you want to go?'}
              </h1>
            </div>
            <img
              src={REAL_BZ3X_PHOTO}
              alt="Ever New EV Toyota bZ3X"
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              className="hidden sm:block h-20 w-36 object-contain shrink-0 transition-transform duration-300 hover:scale-105"
            />
          </div>

          {/* UI Kit Pickup & Drop-off Card with Swap Button */}
          <div className="relative rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/75 border border-slate-200/70 dark:border-slate-700/80 p-3.5 sm:p-4 flex items-center gap-3.5">
            <div className="flex flex-col items-center shrink-0 py-1" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-[#FFCE00] ring-4 ring-[#FFCE00]/30" />
              <span className="w-0.5 h-9 border-l-2 border-dashed border-slate-300 dark:border-slate-600 my-1" />
              <span className="h-3 w-3 rounded-full bg-red-600 ring-4 ring-red-600/20" />
            </div>

            <div className="flex-1 min-w-0 divide-y divide-slate-200/90 dark:divide-slate-700">
              <button
                type="button"
                onClick={handleSwapRoute}
                className="w-full text-left pb-2.5 cursor-pointer group"
              >
                <span className="block text-[11px] font-semibold text-slate-400 dark:text-slate-400">
                  {lang === 'my' ? 'ထွက်ခွာမည့်နေရာ (Where are you?)' : 'Where are you? · Pickup'}
                </span>
                <span className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white group-hover:text-[#D97706] dark:group-hover:text-[#FFCE00] transition-colors block truncate">
                  {from}
                </span>
              </button>
              <button
                type="button"
                onClick={handleSwapRoute}
                className="w-full text-left pt-2.5 cursor-pointer group"
              >
                <span className="block text-[11px] font-semibold text-slate-400 dark:text-slate-400">
                  {lang === 'my' ? 'သွားမည့်နေရာ (Destination)' : 'Where do you want to go? · Drop-off'}
                </span>
                <span className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white group-hover:text-[#D97706] dark:group-hover:text-[#FFCE00] transition-colors block truncate">
                  {to}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleSwapRoute}
              aria-label={lang === 'my' ? 'လမ်းကြောင်း ပြောင်းမည်' : 'Swap route'}
              className="h-11 w-11 rounded-full bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] flex items-center justify-center shadow-sm interactive-press shrink-0 cursor-pointer"
            >
              <ArrowDownUp key={swapSpinKey} className={`h-4 w-4 ${swapSpinKey > 0 ? 'animate-swap-spin' : ''}`} />
            </button>
          </div>

          {/* 7-Day Horizontal UI Kit Calendar Strip */}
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
                    className={`min-h-[58px] min-w-[68px] shrink-0 rounded-2xl border px-2.5 py-1.5 flex flex-col items-center justify-center interactive-press cursor-pointer ${
                      active
                        ? 'bg-[#FFCE00] text-[#1E2538] border-[#FFCE00] shadow-xs'
                        : 'bg-white dark:bg-slate-800/80 text-[#1E2538] dark:text-slate-200 border-slate-200/80 dark:border-slate-700 hover:border-[#FFCE00]'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold leading-none ${
                        active ? 'text-[#1E2538]/80' : 'text-slate-400 dark:text-slate-400'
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
                    <span className="mt-1 h-1.5 flex items-center justify-center">
                      {count > 0 && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            active ? 'bg-[#1E2538]' : 'bg-[#FFCE00]'
                          }`}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <label
              className="relative min-h-[58px] min-w-[50px] shrink-0 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800/80 flex items-center justify-center text-[#1E2538] dark:text-slate-200 hover:border-[#FFCE00] interactive-press cursor-pointer"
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
        </div>
      </section>

      {/* Main Split Workspace: Departures List + Desktop Inline Cabin Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-lg font-extrabold text-[#1E2538] dark:text-white">
              {t.bookSeat.scheduledTripsTitle}
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredTrips.length} {lang === 'my' ? 'ခရီးစဉ်' : 'trips'} · {date}
            </span>
          </div>

          {filteredTrips.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] p-8 text-center animate-panel-in">
              <CarFront className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto mb-2.5" />
              <h3 className="font-display text-base font-bold text-[#1E2538] dark:text-white">
                {t.bookSeat.noTripsTitle}
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {t.bookSeat.noTripsDesc}
              </p>
              <button
                type="button"
                onClick={onSwitchToCharter}
                className="mt-4 min-h-[42px] rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-5 py-2 text-sm font-extrabold text-[#1E2538] interactive-press cursor-pointer"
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
                    className={`rounded-3xl bg-white dark:bg-slate-900 border interactive-card animate-card-in cv-auto overflow-hidden shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] ${
                      isSelected
                        ? 'border-[#FFCE00] ring-2 ring-[#FFCE00]/60 shadow-md'
                        : 'border-slate-200/70 dark:border-slate-800 hover:border-[#FFCE00]/70 dark:hover:border-slate-700 hover:shadow-md'
                    }`}
                  >
                    <div className="p-4 sm:p-5 flex flex-col gap-3">
                      <div className="flex items-start gap-3 sm:gap-3.5">
                        <div className="relative h-20 w-28 sm:h-24 sm:w-32 rounded-2xl overflow-hidden bg-[#F5F6FA] dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/80 shrink-0 shadow-2xs">
                          <VehicleCardImage
                            src={imgSrc}
                            alt={vehicle.model}
                            fallbackSrc={REAL_BZ3X_PHOTO}
                            priority={idx === 0}
                            className="h-full w-full"
                          />
                          <span className="absolute bottom-1 left-1 rounded-md bg-[#1E2538]/85 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#FFCE00] leading-none">
                            {vehicle.plateNumber}
                          </span>
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white leading-snug truncate">
                                {vehicle.model}
                              </h3>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {vehicle.name} · {vehicle.color}
                              </p>
                            </div>
                            <span
                              className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap shrink-0 tabular-nums ${
                                isSoldOut
                                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  : counts.available <= 2
                                    ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200/70 dark:border-red-800/70'
                                    : 'bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00]'
                              }`}
                            >
                              {isSoldOut
                                ? t.bookSeat.soldOutBtn
                                : `${counts.available} ${t.common.seatsLeft}`}
                            </span>
                          </div>

                          <div className="mt-2.5 flex items-center gap-2 tabular-nums">
                            <span className="font-mono text-sm font-extrabold text-[#1E2538] dark:text-white whitespace-nowrap">
                              {formatTimeDisplay(trip.departureTime)}
                            </span>
                            <div className="flex-1 flex items-center gap-1 min-w-[28px]">
                              <span className="h-2 w-2 rounded-full bg-[#FFCE00] ring-2 ring-[#FFCE00]/30" />
                              <span className="flex-1 border-t-2 border-dashed border-slate-200 dark:border-slate-700" />
                              <span className="h-2 w-2 rounded-full bg-red-600" />
                            </div>
                            <span className="font-mono text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatTimeDisplay(eta)}
                            </span>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <BatteryCharging className="h-3.5 w-3.5 text-[#F59E0B] dark:text-[#FFCE00]" />
                              {vehicle.batteryRangeKm} km
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-slate-400" />
                              {vehicle.layout}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                              {t.common.from}
                            </span>
                            <span className="font-mono text-lg font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                              {formatMmk(lowestFare)}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={isSoldOut}
                            onClick={() => onSelectTrip(trip.id)}
                            className={`min-h-[42px] inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold interactive-press cursor-pointer whitespace-nowrap ${
                              isSoldOut
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                : isSelected
                                  ? 'bg-[#1E2538] dark:bg-[#FFCE00]/15 text-[#FFCE00] border border-transparent dark:border-[#FFCE00]/80'
                                  : 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] shadow-xs'
                            }`}
                          >
                            {isSoldOut ? t.bookSeat.soldOutBtn : t.bookSeat.selectSeatsBtn}
                            {!isSoldOut && <ChevronRight className="h-4 w-4" />}
                          </button>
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
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.08)] p-8 text-center animate-panel-in">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center mb-3.5">
                <CarSeatIcon className="h-7 w-7" />
              </div>
              <h3 className="font-display text-lg font-extrabold text-[#1E2538] dark:text-white">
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
