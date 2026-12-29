import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  BatteryCharging,
  Calendar,
  CarFront,
  Check,
  ChevronDown,
  ChevronRight,
  MapPin,
  Users,
} from 'lucide-react';
import type {
  Booking,
  CityId,
  Language,
  PaymentMethod,
  RouteId,
  Trip,
  UserProfile,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  findRouteBetweenCities,
  formatDistanceLabel,
  formatDurationLabel,
  getActiveCities,
  getCityDisplayName,
  getCityHubLabel,
  resolveRouteConfig,
  swapRouteId,
  validateCityPair,
} from '../data/routesConfig';
import {
  clampToMinPrebookDate,
  computeEtaTime,
  formatMmk,
  formatTimeDisplay,
  getDateChipInfo,
  getLowestTripFare,
  getMinPrebookDate,
  getPrebookDateChips,
  getRouteEndpoints,
  getTripSeatCounts,
  getUpcomingRouteTrips,
  toLocalDateString,
} from '../utils/availability';
import { REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';
import { CarSeatIcon } from './CarSeatIcon';
import { CorridorMapHero } from './CorridorMapHero';
import { DevicePermissionsPanel } from './DevicePermissionsPanel';
import { SeatBookingSheet } from './SeatBookingSheet';
import { VehicleCardImage } from './VehicleCardImage';
import { useDevicePermissions } from '../hooks/useDevicePermissions';

interface BookSeatViewProps {
  route: RouteId;
  date: string;
  trips: Trip[];
  vehicles: Vehicle[];
  bookings: Booking[];
  selectedTripId: string | null;
  currentUser: UserProfile | null;
  isOnline?: boolean;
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

type CityPickerTarget = 'from' | 'to' | null;

export const BookSeatView: React.FC<BookSeatViewProps> = ({
  route,
  date,
  trips,
  vehicles,
  bookings,
  selectedTripId,
  currentUser,
  isOnline = true,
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
  const minPrebookDate = useMemo(() => getMinPrebookDate(), []);
  const [swapSpinKey, setSwapSpinKey] = useState(0);
  const [pickerTarget, setPickerTarget] = useState<CityPickerTarget>(null);
  const [routeError, setRouteError] = useState<string>('');
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );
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

  // Pull-up bottom sheet & sticky map parallax state
  const heroSectionRef = useRef<HTMLDivElement>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const [liveDragPullPx, setLiveDragPullPx] = useState<number | null>(null);
  const [scrollParallax, setScrollParallax] = useState(0);
  const dragStateRef = useRef<{
    startY: number;
    startPullPx: number;
    currentPullPx: number;
    hasDragged: boolean;
    pointerId: number;
  } | null>(null);

  const maxPullPx = isDesktop ? 144 : 118;
  const activePullPx = liveDragPullPx ?? (sheetExpanded ? maxPullPx : 0);
  const sheetPullProgress = maxPullPx > 0 ? activePullPx / maxPullPx : 0;
  const combinedParallax = Math.min(1, Math.max(sheetPullProgress, scrollParallax * 0.85));

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Subtle passive scroll-linked parallax while the anchored map slides behind the sheet
  useEffect(() => {
    let rafId = 0;
    const updateParallax = () => {
      rafId = 0;
      const el = heroSectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      // Header top offset is ~76px; compute progress as hero scrolls upward past viewport top
      const scrolledPastTop = Math.max(0, 76 - rect.top);
      const next = Math.min(1, scrolledPastTop / 180);
      setScrollParallax((prev) => (Math.abs(prev - next) > 0.015 ? next : prev));
    };
    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateParallax);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const activeCities = useMemo(() => getActiveCities(), []);
  const routeConfig = useMemo(() => resolveRouteConfig(route), [route]);
  const { from, to, originCity, destinationCity } = getRouteEndpoints(routeConfig.id, lang);

  const dynamicDistanceLabel = formatDistanceLabel(routeConfig.distanceKm, lang);
  const dynamicDurationLabel = formatDurationLabel(routeConfig.durationMinutes, lang);

  const dateChips = useMemo(
    () => getPrebookDateChips(todayStr, 7),
    [todayStr]
  );

  const tripCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tr of trips) {
      const trRoute = resolveRouteConfig(tr.route, tr.originCityId, tr.destinationCityId).id;
      if (trRoute === routeConfig.id && tr.status !== 'cancelled' && tr.date >= minPrebookDate) {
        counts.set(tr.date, (counts.get(tr.date) ?? 0) + 1);
      }
    }
    return counts;
  }, [trips, routeConfig.id, minPrebookDate]);

  const filteredTrips = useMemo(
    () =>
      trips
        .filter((tr) => {
          const trRoute = resolveRouteConfig(tr.route, tr.originCityId, tr.destinationCityId).id;
          return trRoute === routeConfig.id && tr.date === date && tr.status !== 'cancelled';
        })
        .sort((a, b) => a.departureTime.localeCompare(b.departureTime)),
    [trips, routeConfig.id, date]
  );

  const upcomingOtherDayTrips = useMemo(
    () => getUpcomingRouteTrips(trips, routeConfig.id, date, minPrebookDate, 6),
    [trips, routeConfig.id, date, minPrebookDate]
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

  const handleSwapRoute = () => {
    setRouteError('');
    setPickerTarget(null);
    setSwapSpinKey((k) => k + 1);
    onChangeRoute(swapRouteId(routeConfig.id));
    onSelectTrip(null);
  };

  const handleSelectCity = (target: 'from' | 'to', chosenCityId: CityId) => {
    const nextFrom = target === 'from' ? chosenCityId : routeConfig.originCityId;
    const nextTo = target === 'to' ? chosenCityId : routeConfig.destinationCityId;

    const validation = validateCityPair(nextFrom, nextTo);
    if (!validation.ok) {
      setRouteError(
        lang === 'my'
          ? 'ထွက်ခွာမြို့နှင့် သွားမည့်မြို့ တူညီ၍ မရပါ။'
          : validation.reason ?? 'Origin and destination cities must be different.'
      );
      return;
    }

    const nextRoute = findRouteBetweenCities(nextFrom, nextTo);
    if (!nextRoute) return;

    setRouteError('');
    setPickerTarget(null);
    onChangeRoute(nextRoute.id);
    onSelectTrip(null);
  };

  // Drag handle pointer handlers
  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const startPullPx = sheetExpanded ? maxPullPx : 0;
    dragStateRef.current = {
      startY: e.clientY,
      startPullPx,
      currentPullPx: startPullPx,
      hasDragged: false,
      pointerId: e.pointerId,
    };
    setIsDraggingSheet(true);
    setLiveDragPullPx(startPullPx);
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const deltaY = drag.startY - e.clientY; // positive when pulling upward
    if (Math.abs(deltaY) > 5) {
      drag.hasDragged = true;
    }
    const nextPull = Math.max(0, Math.min(maxPullPx, drag.startPullPx + deltaY));
    drag.currentPullPx = nextPull;
    setLiveDragPullPx(nextPull);
  };

  const finishSheetDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current = null;
    setIsDraggingSheet(false);
    setLiveDragPullPx(null);

    if (!drag.hasDragged) {
      // Single tap / click toggles expanded state cleanly
      setSheetExpanded((prev) => !prev);
      return;
    }

    const deltaFromStart = drag.currentPullPx - drag.startPullPx;
    if (drag.startPullPx === 0) {
      setSheetExpanded(deltaFromStart > 30 || drag.currentPullPx > maxPullPx * 0.4);
    } else {
      setSheetExpanded(!(deltaFromStart < -30 || drag.currentPullPx < maxPullPx * 0.6));
    }
  };

  return (
    <div ref={heroSectionRef} className="relative animate-view-in">
      {/* Layer 1: Sticky Map Backdrop (stays pinned under the header as lower elements scroll over it) */}
      <div
        data-testid="sticky-route-map"
        className="sticky top-[74px] sm:top-[82px] z-0 rounded-t-3xl overflow-hidden shadow-[0_12px_32px_-12px_rgba(15,23,42,0.1)] border-x border-t border-slate-200/70 dark:border-slate-800 bg-[#EAEFF7] dark:bg-[#0F172A] transition-colors"
      >
        <CorridorMapHero
          route={routeConfig.id}
          originCityId={routeConfig.originCityId}
          destinationCityId={routeConfig.destinationCityId}
          lang={lang}
          durationLabel={dynamicDurationLabel}
          distanceLabel={dynamicDistanceLabel}
          parallaxProgress={combinedParallax}
          className="h-48 sm:h-56"
        />
      </div>

      {/* Layer 2: Slide-Over Content (From/To Booking Sheet + Departures List scroll cleanly over the sticky map) */}
      <div
        style={{
          marginTop: `${-26 - activePullPx}px`,
          transition: isDraggingSheet
            ? 'none'
            : 'margin-top 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative z-10 space-y-6"
      >
        {/* Opaque canvas curtain starting below the sheet's rounded top corners so the sticky map never peeks through gaps */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-[1px] top-6 bottom-0 -z-10 bg-[#F5F6FA] dark:bg-[#0B101B] transition-colors"
        />

        {/* Draggable / Pull-Up White Booking Sheet */}
        <div
          data-testid="booking-pullup-sheet"
          data-expanded={sheetExpanded ? 'true' : 'false'}
          className="relative rounded-3xl bg-white dark:bg-slate-900 shadow-[0_-10px_28px_-10px_rgba(15,23,42,0.16),0_12px_32px_-12px_rgba(15,23,42,0.1)] border border-slate-200/70 dark:border-slate-800/90"
        >
          {/* Dedicated Grab Handle Zone (touch-none only here so inner lists/page scroll natively) */}
          <div
            data-testid="booking-sheet-handle"
            role="button"
            tabIndex={0}
            aria-expanded={sheetExpanded}
            aria-label={
              sheetExpanded
                ? lang === 'my'
                  ? 'မြေပုံပြန်ကြည့်ရန် အောက်သို့ဆွဲချပါ'
                  : 'Pull down to reveal route map'
                : lang === 'my'
                  ? 'အပေါ်သို့ဆွဲတင်ပါ'
                  : 'Pull up booking sheet over map'
            }
            onPointerDown={handleSheetPointerDown}
            onPointerMove={handleSheetPointerMove}
            onPointerUp={finishSheetDrag}
            onPointerCancel={finishSheetDrag}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSheetExpanded((prev) => !prev);
              }
            }}
            className="touch-none select-none cursor-grab active:cursor-grabbing pt-3 pb-2.5 px-4 flex items-center justify-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFCE00] rounded-t-3xl"
          >
            <span className="h-1.5 w-11 rounded-full bg-slate-300 dark:bg-slate-600 group-hover:bg-[#FFCE00] transition-colors" />
          </div>

          <div className="px-5 pb-5 pt-1 sm:px-6 sm:pb-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] px-3 py-0.5 text-[11px] font-extrabold tracking-wide">
                  {t.corridor.evExpress} · {dynamicDistanceLabel} · {dynamicDurationLabel}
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
                className="hidden sm:block h-24 w-40 object-contain scale-[1.15] shrink-0 drop-shadow-[0_10px_14px_rgba(15,23,42,0.16)] transition-transform duration-300 hover:scale-[1.2]"
              />
            </div>

            {/* Multi-City From / To Card with Interactive City Pickers + Swap Button */}
            <div className="space-y-2.5">
              <div className="relative rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/75 border border-slate-200/70 dark:border-slate-700/80 p-3.5 sm:p-4 flex items-center gap-3.5">
                <div className="flex flex-col items-center shrink-0 py-1" aria-hidden="true">
                  <span className="h-3 w-3 rounded-full bg-[#FFCE00] ring-4 ring-[#FFCE00]/30" />
                  <span className="w-0.5 h-10 border-l-2 border-dashed border-slate-300 dark:border-slate-600 my-1" />
                  <span className="h-3 w-3 rounded-full bg-red-600 ring-4 ring-red-600/20" />
                </div>

                <div className="flex-1 min-w-0 divide-y divide-slate-200/90 dark:divide-slate-700">
                  <button
                    type="button"
                    data-testid="city-picker-from"
                    aria-expanded={pickerTarget === 'from'}
                    onClick={() =>
                      setPickerTarget((prev) => (prev === 'from' ? null : 'from'))
                    }
                    className="w-full min-h-[44px] text-left pb-2.5 cursor-pointer group flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="block text-[11px] font-semibold text-slate-400 dark:text-slate-400">
                        {lang === 'my' ? 'ထွက်ခွာမည့်မြို့ (From)' : 'From · Origin City'}
                      </span>
                      <span className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white group-hover:text-[#D97706] dark:group-hover:text-[#FFCE00] transition-colors block truncate">
                        {from}
                      </span>
                      {originCity && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                          {getCityHubLabel(originCity, lang)}
                        </span>
                      )}
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        pickerTarget === 'from' ? 'rotate-180 text-[#D97706]' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    data-testid="city-picker-to"
                    aria-expanded={pickerTarget === 'to'}
                    onClick={() =>
                      setPickerTarget((prev) => (prev === 'to' ? null : 'to'))
                    }
                    className="w-full min-h-[44px] text-left pt-2.5 cursor-pointer group flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="block text-[11px] font-semibold text-slate-400 dark:text-slate-400">
                        {lang === 'my' ? 'သွားမည့်မြို့ (To)' : 'To · Destination City'}
                      </span>
                      <span className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white group-hover:text-[#D97706] dark:group-hover:text-[#FFCE00] transition-colors block truncate">
                        {to}
                      </span>
                      {destinationCity && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                          {getCityHubLabel(destinationCity, lang)}
                        </span>
                      )}
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        pickerTarget === 'to' ? 'rotate-180 text-[#D97706]' : ''
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="swap-route-btn"
                  onClick={handleSwapRoute}
                  aria-label={lang === 'my' ? 'လမ်းကြောင်း ပြောင်းမည်' : 'Swap route'}
                  className="h-11 w-11 rounded-full bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] flex items-center justify-center shadow-sm interactive-press shrink-0 cursor-pointer"
                >
                  <ArrowDownUp
                    key={swapSpinKey}
                    className={`h-4 w-4 ${swapSpinKey > 0 ? 'animate-swap-spin' : ''}`}
                  />
                </button>
              </div>

              {/* Inline Multi-City Selection Grid */}
              {pickerTarget && (
                <div
                  data-testid="city-picker-panel"
                  role="listbox"
                  aria-label={
                    pickerTarget === 'from'
                      ? lang === 'my'
                        ? 'ထွက်ခွာမည့်မြို့ ရွေးချယ်ရန်'
                        : 'Select origin city'
                      : lang === 'my'
                        ? 'သွားမည့်မြို့ ရွေးချယ်ရန်'
                        : 'Select destination city'
                  }
                  className="rounded-2xl border border-[#FFCE00]/70 bg-[#FFFDF5] dark:bg-slate-800/90 p-3 space-y-2.5 animate-panel-in"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-extrabold text-[#1E2538] dark:text-[#FFCE00] inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {pickerTarget === 'from'
                        ? lang === 'my'
                          ? 'ထွက်ခွာမည့်မြို့ ရွေးချယ်ပါ'
                          : 'Choose Origin City'
                        : lang === 'my'
                          ? 'သွားမည့်မြို့ ရွေးချယ်ပါ'
                          : 'Choose Destination City'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPickerTarget(null)}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                    >
                      {t.common.close}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {activeCities.map((city) => {
                      const isCurrent =
                        pickerTarget === 'from'
                          ? city.id === routeConfig.originCityId
                          : city.id === routeConfig.destinationCityId;
                      const isOpposite =
                        pickerTarget === 'from'
                          ? city.id === routeConfig.destinationCityId
                          : city.id === routeConfig.originCityId;

                      return (
                        <button
                          key={city.id}
                          type="button"
                          role="option"
                          aria-selected={isCurrent}
                          disabled={isOpposite}
                          data-testid={`city-option-${city.id}`}
                          onClick={() => handleSelectCity(pickerTarget, city.id)}
                          className={`min-h-[48px] rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                            isCurrent
                              ? 'bg-[#FFCE00] border-[#E5B800] text-[#1E2538] shadow-xs cursor-pointer'
                              : isOpposite
                                ? 'bg-slate-100 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-700/60 text-slate-400 dark:text-slate-500 opacity-60 cursor-not-allowed'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-[#1E2538] dark:text-white hover:border-[#FFCE00] cursor-pointer interactive-press'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-display text-sm font-extrabold block truncate">
                              {getCityDisplayName(city, lang)}
                            </span>
                            <span
                              className={`text-[10px] block truncate ${
                                isCurrent
                                  ? 'text-[#1E2538]/75 font-semibold'
                                  : 'text-slate-400 dark:text-slate-400'
                              }`}
                            >
                              {getCityHubLabel(city, lang)}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                              isCurrent
                                ? 'bg-[#1E2538] text-[#FFCE00]'
                                : isOpposite
                                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                                  : 'bg-[#FFF6CC] dark:bg-slate-800 text-[#1E2538] dark:text-[#FFCE00]'
                            }`}
                          >
                            {isCurrent ? (
                              <Check className="h-3 w-3 inline" />
                            ) : isOpposite ? (
                              pickerTarget === 'from'
                                ? lang === 'my'
                                  ? 'ပန်းတိုင်'
                                  : 'Dest'
                                : lang === 'my'
                                  ? 'မူလ'
                                  : 'Origin'
                            ) : (
                              city.code
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {routeError && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400 px-1">
                  {routeError}
                </p>
              )}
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
                        {idx === 0 ? t.common.tomorrow : info.weekday}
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
                  data-testid="book-seat-date-input"
                  aria-label={t.bookSeat.selectDate}
                  min={minPrebookDate}
                  value={date}
                  onChange={(e) => {
                    if (e.target.value) {
                      onChangeDate(clampToMinPrebookDate(e.target.value, minPrebookDate));
                      onSelectTrip(null);
                    }
                  }}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Polite Non-Blocking Alerts & Location Prompt for Passengers */}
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
            onApplyNearestCity={(cityId) => {
              if (cityId === routeConfig.originCityId) return;
              const targetTo =
                cityId === routeConfig.destinationCityId
                  ? routeConfig.originCityId
                  : routeConfig.destinationCityId;
              const nextRoute = findRouteBetweenCities(cityId, targetTo);
              if (nextRoute) {
                setRouteError('');
                onChangeRoute(nextRoute.id);
                onSelectTrip(null);
              }
            }}
            onDismiss={dismissPrompt}
          />
        )}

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

          {/* Available Cars & Seats on Other Upcoming Pre-Book Days */}
          {upcomingOtherDayTrips.length > 0 && (
            <section
              data-testid="book-seat-other-days"
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.06)] p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white">
                    {lang === 'my'
                      ? 'အခြားရက်များတွင် ကြိုတင်မှာယူနိုင်သော ကားများ'
                      : 'Available on Other Days'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'my'
                      ? 'အခြားနေ့ရက်အတွက် ထိုင်ခုံနှင့် ကားစာရင်းကို ရွေးချယ်ပြီး ကြိုတင်ဘိုကင် တင်သွင်းနိုင်ပါသည်။'
                      : 'Pre-book seats from upcoming departures on another day.'}
                  </p>
                </div>
                <Calendar className="h-4 w-4 text-[#D97706] dark:text-[#FFCE00] shrink-0" />
              </div>

              <div className="space-y-2.5">
                {upcomingOtherDayTrips.map((tr) => {
                  const veh = vehicleMap.get(tr.vehicleId);
                  if (!veh) return null;
                  const counts = getTripSeatCounts(tr, veh.layout, bookings);
                  const chip = getDateChipInfo(tr.date, lang);
                  const lowestFare = getLowestTripFare(tr.pricing);
                  const soldOut = counts.available === 0;
                  return (
                    <div
                      key={tr.id}
                      className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 p-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex items-center gap-3">
                        <div className="min-w-[54px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 px-2 py-1.5 text-center shrink-0">
                          <span className="block text-[9px] font-bold uppercase text-slate-400 leading-none">
                            {chip.weekday}
                          </span>
                          <span className="block text-xs font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums mt-0.5 leading-none">
                            {chip.dayNum} {chip.monthShort}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-extrabold text-[#1E2538] dark:text-white truncate">
                            {veh.model} · {formatTimeDisplay(tr.departureTime)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {veh.name} ·{' '}
                            {soldOut
                              ? t.bookSeat.soldOutBtn
                              : `${counts.available} ${t.common.seatsLeft}`}{' '}
                            · {formatMmk(lowestFare)}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={soldOut}
                        onClick={() => {
                          onChangeDate(tr.date);
                          onSelectTrip(tr.id);
                        }}
                        className={`min-h-[36px] inline-flex items-center gap-1 rounded-xl px-3.5 text-xs font-extrabold shrink-0 cursor-pointer interactive-press ${
                          soldOut
                            ? 'bg-slate-200 dark:bg-slate-700 text-slate-400 cursor-not-allowed'
                            : 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538]'
                        }`}
                      >
                        {soldOut
                          ? t.bookSeat.soldOutBtn
                          : lang === 'my'
                            ? 'ရွေးမည်'
                            : 'View & Book'}
                        {!soldOut && <ChevronRight className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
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
              isOnline={isOnline}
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
                  : 'Tap any departure on the left to pick your preferred seat and submit a booking request.'}
              </p>
            </div>
          )}
        </div>
      </div>
      </div>

      {/* Mobile Bottom Sheet Drawer */}
      {activeTrip && vehicleMap.get(activeTrip.vehicleId) && !isDesktop && (
        <SeatBookingSheet
          trip={activeTrip}
          vehicle={vehicleMap.get(activeTrip.vehicleId)}
          bookings={bookings}
          currentUser={currentUser}
          isOnline={isOnline}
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
