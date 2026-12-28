import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowDownUp,
  Ban,
  BatteryCharging,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
  X,
  Zap,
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
  getDefaultRoutePoints,
  resolveRouteConfig,
  swapRouteId,
  validateCityPair,
} from '../data/routesConfig';
import {
  checkVehicleCharterAvailability,
  clampToMinPrebookDate,
  findNextAvailableCharterDate,
  formatMmk,
  formatTimeDisplay,
  getDateChipInfo,
  getMinPrebookDate,
  getPrebookDateChips,
  getRouteEndpoints,
  getRouteLabel,
  getVehicleBusySlots,
  timesOverlap,
  toLocalDateString,
  VEHICLE_TURNAROUND_MINUTES,
} from '../utils/availability';
import { REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';
import { DEFAULT_PAYMENT_METHOD } from '../constants/payments';
import { isFirebaseConfigured } from '../services/firebase';
import { CorridorMapHero } from './CorridorMapHero';
import { DriverContactButtons } from './DriverContactButtons';
import { PaymentMethodSelector } from './PaymentMethodSelector';
import { VehicleCardImage } from './VehicleCardImage';

interface CharterCarViewProps {
  route: RouteId;
  date: string;
  time: string;
  vehicles: Vehicle[];
  trips: Trip[];
  bookings: Booking[];
  currentUser?: UserProfile | null;
  isOnline?: boolean;
  lang: Language;
  t: TranslationStrings;
  onChangeRoute: (route: RouteId) => void;
  onChangeDate: (date: string) => void;
  onChangeTime: (time: string) => void;
  onRequireAuth?: (contextLabel?: string) => void;
  onConfirmCharterBooking: (payload: {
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
  }) => Promise<{ ok: boolean; error?: string }> | { ok: boolean; error?: string };
}

export const CharterCarView: React.FC<CharterCarViewProps> = ({
  route,
  date,
  time,
  vehicles,
  trips,
  bookings,
  currentUser,
  isOnline = true,
  lang,
  t,
  onChangeRoute,
  onChangeDate,
  onChangeTime,
  onRequireAuth,
  onConfirmCharterBooking,
}) => {
  const isOfflineCloudBlock =
    !isOnline && isFirebaseConfigured && currentUser?.provider !== 'demo';
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [passengerName, setPassengerName] = useState(currentUser?.displayName ?? '');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(DEFAULT_PAYMENT_METHOD);
  const [paymentNote, setPaymentNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);
  const [routeError, setRouteError] = useState('');
  const heroRef = useRef<HTMLDivElement>(null);
  const [scrollParallax, setScrollParallax] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const updateParallax = () => {
      rafId = 0;
      const el = heroRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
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

  const todayStr = toLocalDateString(new Date());
  const minPrebookDate = useMemo(() => getMinPrebookDate(), []);
  const dateChips = useMemo(() => getPrebookDateChips(todayStr, 7), [todayStr]);

  const activeCities = useMemo(() => getActiveCities(), []);
  const routeConfig = useMemo(() => resolveRouteConfig(route), [route]);
  const dynamicDistanceLabel = formatDistanceLabel(routeConfig.distanceKm, lang);
  const dynamicDurationLabel = formatDurationLabel(routeConfig.durationMinutes, lang);

  const activeVehicles = useMemo(
    () => vehicles.filter((v) => v.active),
    [vehicles]
  );

  const availableCarsCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of dateChips) {
      let free = 0;
      for (const vehicle of activeVehicles) {
        const base = checkVehicleCharterAvailability(vehicle.id, d, time, trips, bookings);
        if (!base.available) continue;
        const busySlots = getVehicleBusySlots(vehicle, trips, bookings, d);
        const slotConflict = busySlots.find((s) =>
          timesOverlap(s.time, time, VEHICLE_TURNAROUND_MINUTES)
        );
        if (!slotConflict) free += 1;
      }
      counts.set(d, free);
    }
    return counts;
  }, [dateChips, activeVehicles, time, trips, bookings]);

  const availabilityRows = useMemo(() => {
    return activeVehicles.map((vehicle) => {
      const busySlotsToday = getVehicleBusySlots(vehicle, trips, bookings, date);
      const base = checkVehicleCharterAvailability(
        vehicle.id,
        date,
        time,
        trips,
        bookings
      );
      if (!base.available) {
        const nextAvailableDate = findNextAvailableCharterDate(
          vehicle,
          trips,
          bookings,
          date,
          time
        );
        return { vehicle, availability: base, busySlotsToday, nextAvailableDate };
      }
      // Also honor Spark-plan public conflict slots stored on cars/{carId}
      const slotConflict = busySlotsToday.find((s) =>
        timesOverlap(s.time, time, VEHICLE_TURNAROUND_MINUTES)
      );
      if (slotConflict) {
        const nextAvailableDate = findNextAvailableCharterDate(
          vehicle,
          trips,
          bookings,
          date,
          time
        );
        return {
          vehicle,
          busySlotsToday,
          nextAvailableDate,
          availability: {
            available: false,
            conflict: {
              kind: slotConflict.type,
              referenceId: slotConflict.bookingId,
              label: slotConflict.label,
              date: slotConflict.date,
              time: slotConflict.time,
              route: slotConflict.route,
            },
          },
        };
      }
      return { vehicle, availability: base, busySlotsToday, nextAvailableDate: null };
    });
  }, [activeVehicles, date, time, trips, bookings]);

  const availableCount = availabilityRows.filter((r) => r.availability.available).length;
  const { from, to } = getRouteEndpoints(routeConfig.id, lang);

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
  };

  const openModal = (vehicle: Vehicle) => {
    if (!currentUser && onRequireAuth) {
      onRequireAuth(`${vehicle.model} (${t.ticket.wholeCar})`);
      return;
    }
    setErrorMsg('');
    setSelectedVehicle(vehicle);
    if (currentUser?.displayName && !passengerName) {
      setPassengerName(currentUser.displayName);
    }
    const defaults = getDefaultRoutePoints(routeConfig.id, lang, 'charter');
    setPickupPoint(defaults.pickup);
    setDropoffPoint(defaults.dropoff);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle || submitting) return;
    setErrorMsg('');

    if (
      !passengerName.trim() ||
      !passengerPhone.trim() ||
      !pickupPoint.trim() ||
      !dropoffPoint.trim()
    ) {
      setErrorMsg(t.bookSeat.fillRequiredError);
      return;
    }

    if (passengerPhone.trim().length < 6) {
      setErrorMsg(
        lang === 'my'
          ? 'ဖုန်းနံပါတ် အနည်းဆုံး ၆ လုံး ထည့်သွင်းပါ။'
          : 'Please enter a valid phone number (at least 6 digits).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await onConfirmCharterBooking({
        vehicle: selectedVehicle,
        route,
        date,
        time,
        passengerName: passengerName.trim(),
        passengerPhone: passengerPhone.trim(),
        pickupPoint: pickupPoint.trim(),
        dropoffPoint: dropoffPoint.trim(),
        paymentMethod,
        paymentNote: paymentNote.trim(),
      });

      if (!res.ok) {
        setErrorMsg(res.error ?? 'Vehicle is no longer available for this slot.');
        return;
      }

      setSelectedVehicle(null);
      setPassengerName('');
      setPassengerPhone('');
      setPaymentNote('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={heroRef} className="relative animate-view-in">
      {/* Layer 1: Sticky Map Backdrop (stays pinned under the header as lower elements scroll over it) */}
      <div
        data-testid="charter-sticky-route-map"
        className="sticky top-[74px] sm:top-[82px] z-0 rounded-t-3xl overflow-hidden shadow-[0_12px_32px_-12px_rgba(15,23,42,0.1)] border-x border-t border-slate-200/70 dark:border-slate-800 bg-[#EAEFF7] dark:bg-[#0F172A] transition-colors"
      >
        <CorridorMapHero
          route={routeConfig.id}
          originCityId={routeConfig.originCityId}
          destinationCityId={routeConfig.destinationCityId}
          lang={lang}
          durationLabel={dynamicDurationLabel}
          distanceLabel={dynamicDistanceLabel}
          parallaxProgress={Math.min(1, scrollParallax * 0.85)}
          className="h-44 sm:h-52"
        />
      </div>

      {/* Layer 2: Slide-Over Content (Charter Controls + Fleet Grid scroll cleanly over the sticky map) */}
      <div className="relative z-10 -mt-6 space-y-6">
        {/* Opaque canvas curtain starting below the sheet's rounded top corners so the sticky map never peeks through gaps */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-[1px] top-6 bottom-0 -z-10 bg-[#F5F6FA] dark:bg-[#0B101B] transition-colors"
        />

        <div
          data-testid="charter-slide-sheet"
          className="relative rounded-3xl bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5 shadow-[0_-10px_28px_-10px_rgba(15,23,42,0.16),0_12px_32px_-12px_rgba(15,23,42,0.1)] border border-slate-200/70 dark:border-slate-800/90 transition-colors"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] px-3 py-0.5 text-[11px] font-extrabold tracking-wide">
                {t.corridor.evExpress} · {t.ticket.wholeCar} · {dynamicDistanceLabel}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E2538] dark:text-white mt-1 leading-[1.35]">
                {t.charter.heroTitle}
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
                {t.charter.heroSubtitle}
              </p>
            </div>
            <span className="self-start sm:self-center font-mono text-xs font-extrabold text-[#1E2538] bg-[#FFCE00] px-3.5 py-1.5 rounded-xl whitespace-nowrap shrink-0 tabular-nums shadow-2xs">
              {availableCount}/{activeVehicles.length} {t.common.available}
            </span>
          </div>

          {/* Multi-City Route + Date + Time Picker */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 flex items-center gap-2 rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2">
              <div className="min-w-0 flex-1 flex items-center gap-2">
                <button
                  type="button"
                  data-testid="charter-city-from"
                  onClick={() => setPickerTarget((p) => (p === 'from' ? null : 'from'))}
                  className="min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'my' ? 'မှ (From)' : 'From'}
                  </span>
                  <span className="font-display text-sm font-extrabold text-[#1E2538] dark:text-white group-hover:text-[#D97706] dark:group-hover:text-[#FFCE00] inline-flex items-center gap-1 truncate max-w-full">
                    <span className="truncate">{from}</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </span>
                </button>

                <span className="text-slate-400 font-bold shrink-0">→</span>

                <button
                  type="button"
                  data-testid="charter-city-to"
                  onClick={() => setPickerTarget((p) => (p === 'to' ? null : 'to'))}
                  className="min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'my' ? 'သို့ (To)' : 'To'}
                  </span>
                  <span className="font-display text-sm font-extrabold text-[#1E2538] dark:text-white group-hover:text-[#D97706] dark:group-hover:text-[#FFCE00] inline-flex items-center gap-1 truncate max-w-full">
                    <span className="truncate">{to}</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </span>
                </button>
              </div>
              <button
                type="button"
                data-testid="charter-swap-route-btn"
                onClick={() => {
                  setRouteError('');
                  setPickerTarget(null);
                  onChangeRoute(swapRouteId(routeConfig.id));
                }}
                aria-label="Swap route"
                className="h-9 w-9 rounded-full bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] flex items-center justify-center shrink-0 interactive-press cursor-pointer shadow-xs"
              >
                <ArrowDownUp className="h-4 w-4" />
              </button>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="charter-date"
                className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
              >
                {t.charter.dateLabel}
              </label>
              <input
                id="charter-date"
                data-testid="charter-date-input"
                type="date"
                min={minPrebookDate}
                value={date}
                onChange={(e) => {
                  if (e.target.value) {
                    onChangeDate(clampToMinPrebookDate(e.target.value, minPrebookDate));
                  }
                }}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F5F6FA] dark:bg-slate-800 px-3.5 font-semibold text-[#1E2538] dark:text-slate-100 tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30 transition-colors"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="charter-time"
                className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
              >
                {t.charter.timeLabel}
              </label>
              <input
                id="charter-time"
                type="time"
                value={time}
                onChange={(e) => e.target.value && onChangeTime(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#F5F6FA] dark:bg-slate-800 px-3.5 font-semibold text-[#1E2538] dark:text-slate-100 tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30 transition-colors"
              />
            </div>
          </div>

          {/* 7-Day Pre-Book Date Strip (Starts from Tomorrow) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {dateChips.map((d, idx) => {
              const info = getDateChipInfo(d, lang);
              const active = d === date;
              const freeCount = availableCarsCountByDate.get(d) ?? 0;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChangeDate(d)}
                  className={`min-h-[54px] min-w-[72px] shrink-0 rounded-2xl border px-2.5 py-1.5 flex flex-col items-center justify-center interactive-press cursor-pointer ${
                    active
                      ? 'bg-[#FFCE00] text-[#1E2538] border-[#FFCE00] shadow-xs'
                      : 'bg-white dark:bg-slate-800/80 text-[#1E2538] dark:text-slate-200 border-slate-200/80 dark:border-slate-700 hover:border-[#FFCE00]'
                  }`}
                >
                  <span
                    className={`text-[10px] font-bold leading-none ${
                      active ? 'text-[#1E2538]/80' : 'text-slate-400'
                    }`}
                  >
                    {idx === 0 ? t.common.tomorrow : info.weekday}
                  </span>
                  <span className="text-xs font-extrabold tabular-nums mt-1 leading-none">
                    {info.dayNum} {info.monthShort}
                  </span>
                  <span className="mt-1 text-[9px] font-bold leading-none tabular-nums">
                    {freeCount > 0 ? (
                      <span
                        className={
                          active
                            ? 'text-[#1E2538]/80'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {freeCount} {lang === 'my' ? 'စီးအား' : 'free'}
                      </span>
                    ) : (
                      <span className="text-red-500">
                        {lang === 'my' ? 'ပြည့်' : 'Full'}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {pickerTarget && (
            <div
              data-testid="charter-city-picker-panel"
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
                      disabled={isOpposite}
                      data-testid={`charter-city-option-${city.id}`}
                      onClick={() => handleSelectCity(pickerTarget, city.id)}
                      className={`min-h-[46px] rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                        isCurrent
                          ? 'bg-[#FFCE00] border-[#E5B800] text-[#1E2538] shadow-xs cursor-pointer'
                          : isOpposite
                            ? 'bg-slate-100 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-700/60 text-slate-400 opacity-60 cursor-not-allowed'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-[#1E2538] dark:text-white hover:border-[#FFCE00] cursor-pointer interactive-press'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-display text-sm font-extrabold block truncate">
                          {getCityDisplayName(city, lang)}
                        </span>
                        <span className="text-[10px] opacity-75 block truncate">
                          {getCityHubLabel(city, lang)}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] font-extrabold shrink-0">
                        {isCurrent ? <Check className="h-3.5 w-3.5 inline" /> : city.code}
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

          <div className="flex items-start sm:items-center gap-2 rounded-2xl bg-[#FFF6CC]/75 dark:bg-yellow-950/30 border border-[#FFCE00]/50 dark:border-yellow-800/60 px-3.5 py-2.5 text-xs text-[#1E2538] dark:text-yellow-100">
            <ShieldCheck className="h-4 w-4 text-[#D97706] dark:text-[#FFCE00] shrink-0 mt-0.5 sm:mt-0" />
            <span>{t.charter.conflictNotice}</span>
          </div>
        </div>

        {/* Merged EV Fleet & Charter Availability Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {availabilityRows.map(({ vehicle, availability, busySlotsToday, nextAvailableDate }, idx) => {
          const isAvail = availability.available;
          const conflict = availability.conflict;
          const imgSrc = vehicle.photoUrl || vehicle.photoDataUrl || '';

          return (
            <article
              key={vehicle.id}
              style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
              className={`rounded-3xl bg-white dark:bg-slate-900 border overflow-hidden flex flex-col interactive-card animate-card-in cv-auto shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] ${
                isAvail
                  ? 'border-slate-200/70 dark:border-slate-800 hover:border-[#FFCE00] dark:hover:border-slate-700 hover:shadow-md'
                  : 'border-red-200/80 dark:border-red-900/70 bg-slate-50/60 dark:bg-slate-900/60'
              }`}
            >
              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
                <div className="space-y-3">
                  <div className="flex items-start gap-3.5">
                    <div className="relative h-20 w-28 sm:h-24 sm:w-32 rounded-2xl overflow-hidden bg-[#F5F6FA] dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/80 shrink-0 shadow-2xs">
                      <VehicleCardImage
                        src={imgSrc}
                        alt={vehicle.model}
                        fallbackSrc={REAL_BZ3X_PHOTO}
                        priority={idx < 2}
                        className={`h-full w-full ${!isAvail ? 'grayscale-[40%] opacity-75' : ''}`}
                      />
                      <span className="absolute bottom-1 left-1 rounded-md bg-[#1E2538]/85 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#FFCE00] leading-none">
                        {vehicle.plateNumber}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                          isAvail
                            ? 'bg-[#FFCE00] text-[#1E2538]'
                            : 'bg-[#1E2538] text-white dark:bg-red-950/90 dark:text-red-200 dark:border dark:border-red-700/70'
                        }`}
                      >
                        {isAvail ? (
                          <>
                            <CheckCircle2 className="h-3 w-3 text-[#1E2538]" />
                            {t.common.available}
                          </>
                        ) : (
                          <>
                            <Ban className="h-3 w-3 text-red-400" />
                            {lang === 'my' ? 'အော်ဒါရှိ' : 'In Order'}
                          </>
                        )}
                      </span>
                      <h2 className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white leading-snug">
                        {vehicle.model}
                      </h2>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                        {vehicle.name} · {vehicle.color}
                      </p>
                    </div>
                  </div>

                  {/* Merged EV Fleet Specs Strip */}
                  <dl className="grid grid-cols-3 gap-2.5 text-xs border-y border-slate-100 dark:border-slate-800 py-2.5">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <BatteryCharging className="h-3.5 w-3.5 text-[#F59E0B] dark:text-[#FFCE00]" />
                        {t.common.range}
                      </dt>
                      <dd className="font-bold text-[#1E2538] dark:text-white mt-0.5 tabular-nums">
                        {vehicle.batteryRangeKm} km
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {t.fleet.capacity}
                      </dt>
                      <dd className="font-bold text-[#1E2538] dark:text-white mt-0.5">
                        {vehicle.layout}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Zap className="h-3.5 w-3.5 text-[#F59E0B] dark:text-[#FFCE00]" />
                        EV
                      </dt>
                      <dd className="font-bold text-[#1E2538] dark:text-white mt-0.5 truncate">
                        {lang === 'my' ? 'လျှပ်စစ်' : '100% BEV'}
                      </dd>
                    </div>
                  </dl>

                  {/* Battery note & features */}
                  <div className="space-y-1 text-xs">
                    <p className="font-medium text-slate-700 dark:text-slate-300">
                      {vehicle.batteryNote}
                    </p>
                    {vehicle.features.length > 0 && (
                      <p className="text-slate-500 dark:text-slate-400">
                        {vehicle.features.join(' · ')}
                      </p>
                    )}
                  </div>

                  {/* Realistic Day Slot Schedule (Free vs In Order / Trip) */}
                  <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 px-3 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {date} · {lang === 'my' ? 'ကားအချိန်ဇယား' : 'Slot Status'}
                      </span>
                      <span
                        className={
                          busySlotsToday.length === 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#D97706] dark:text-[#FFCE00]'
                        }
                      >
                        {busySlotsToday.length === 0
                          ? lang === 'my'
                            ? 'တစ်နေ့လုံး အားသည်'
                            : 'Free all day'
                          : `${busySlotsToday.length} ${lang === 'my' ? 'အချိန်ရှိ' : 'slot(s) booked'}`}
                      </span>
                    </div>

                    {busySlotsToday.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {busySlotsToday.map((slot) => (
                          <span
                            key={`${slot.bookingId}-${slot.time}`}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold tabular-nums ${
                              slot.type === 'charter'
                                ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            }`}
                          >
                            {slot.type === 'charter'
                              ? lang === 'my'
                                ? 'ငှားပြီး'
                                : 'Charter'
                              : lang === 'my'
                                ? 'ခရီးစဉ်'
                                : 'Trip'}{' '}
                            {formatTimeDisplay(slot.time)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {!isAvail && conflict && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-semibold">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>
                          {conflict.kind === 'charter'
                            ? t.charter.blockedReasonCharter
                            : t.charter.blockedReasonTrip}{' '}
                          · {formatTimeDisplay(conflict.time)} ({conflict.referenceId})
                        </span>
                      </span>
                      {nextAvailableDate && (
                        <button
                          type="button"
                          onClick={() => onChangeDate(nextAvailableDate)}
                          className="min-h-[28px] rounded-lg bg-white dark:bg-slate-900 border border-red-200 dark:border-red-700 px-2.5 text-[11px] font-extrabold text-[#1E2538] dark:text-[#FFCE00] hover:bg-[#FFF6CC] cursor-pointer"
                        >
                          {lang === 'my'
                            ? `${nextAvailableDate} အားသည် →`
                            : `Free ${nextAvailableDate} →`}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Driver info + direct Call / Viber */}
                  <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-400 dark:text-slate-500">{t.common.driver}</span>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-semibold text-[#1E2538] dark:text-white inline-flex items-center gap-1 truncate">
                        {vehicle.assignedDriverName || vehicle.driverName}
                        {vehicle.driverPhone && (
                          <>
                            {' · '}
                            <Phone className="h-3 w-3 text-slate-400" />
                            <span className="tabular-nums">{vehicle.driverPhone}</span>
                          </>
                        )}
                      </span>
                      {vehicle.driverPhone && (
                        <DriverContactButtons
                          compact
                          phone={vehicle.driverPhone}
                          viberNumber={vehicle.driverViber}
                          driverName={vehicle.assignedDriverName || vehicle.driverName}
                          lang={lang}
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t.charter.flatRateLabel}
                    </span>
                    <span className="font-mono text-lg font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                      {formatMmk(vehicle.charterPriceMmk)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!isAvail}
                    onClick={() => openModal(vehicle)}
                    className={`min-h-[44px] rounded-xl px-5 py-2 text-sm font-extrabold interactive-press whitespace-nowrap ${
                      isAvail
                        ? 'bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] cursor-pointer shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 dark:border dark:border-slate-700 cursor-not-allowed'
                    }`}
                  >
                    {isAvail ? t.charter.bookCharterBtn : t.common.unavailable}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      </div>

      {/* Charter Booking Drawer / Modal (portaled to body so transforms never clip it on mobile) */}
      {selectedVehicle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/55 dark:bg-slate-950/75 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="charter-modal-title"
          >
            <div className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col min-h-0 animate-sheet-up sm:animate-panel-in pb-safe">
              <div className="mx-auto mt-2 mb-1 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden shrink-0" />
              <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 px-5 py-4 shrink-0">
                <div>
                  <h3 id="charter-modal-title" className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
                    {t.charter.modalTitle}
                  </h3>
                  <p className="text-xs text-[#D97706] dark:text-[#FFCE00] font-semibold mt-0.5 tabular-nums">
                    {selectedVehicle.model} · {getRouteLabel(route, lang)} · {date}{' '}
                    {formatTimeDisplay(time)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedVehicle(null)}
                  aria-label={t.common.close}
                  className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                onSubmit={handleSubmit}
                className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="charter-name"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {t.bookSeat.passengerName} *
                    </label>
                    <input
                      id="charter-name"
                      type="text"
                      value={passengerName}
                      onChange={(e) => setPassengerName(e.target.value)}
                      placeholder={lang === 'my' ? 'အမည် သို့မဟုတ် ကုမ္ပဏီ' : 'Full name or company'}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="charter-phone"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {t.bookSeat.passengerPhone} *
                    </label>
                    <input
                      id="charter-phone"
                      type="tel"
                      value={passengerPhone}
                      onChange={(e) => setPassengerPhone(e.target.value)}
                      placeholder="09-xxxxxxxxx"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="charter-pickup"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t.bookSeat.pickupPoint} *
                  </label>
                  <input
                    id="charter-pickup"
                    type="text"
                    value={pickupPoint}
                    onChange={(e) => setPickupPoint(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="charter-dropoff"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t.bookSeat.dropoffPoint} *
                  </label>
                  <input
                    id="charter-dropoff"
                    type="text"
                    value={dropoffPoint}
                    onChange={(e) => setDropoffPoint(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30"
                  />
                </div>

                <PaymentMethodSelector
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  label={t.bookSeat.paymentMethod}
                  lang={lang}
                />

                <div>
                  <label
                    htmlFor="charter-note"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t.bookSeat.paymentNote}
                  </label>
                  <input
                    id="charter-note"
                    type="text"
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30"
                  />
                </div>

                <div className="rounded-2xl bg-[#1E2538] dark:bg-slate-800/90 text-white border border-transparent dark:border-slate-700 px-4 py-3 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">
                    {t.charter.flatRateLabel}
                  </span>
                  <span className="font-mono text-base font-extrabold text-[#FFCE00] tabular-nums">
                    {formatMmk(selectedVehicle.charterPriceMmk)}
                  </span>
                </div>

                {isOfflineCloudBlock && (
                  <div
                    role="alert"
                    data-testid="charter-offline-warning"
                    className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      {lang === 'my'
                        ? 'အင်တာနက် ပြတ်တောက်နေပါသည် — Cloud ဘိုကင်တင်ရန် အွန်လိုင်းပြန်ချိတ်ပါ။'
                        : 'You are offline — reconnect to submit your charter booking to Cloud dispatch.'}
                    </span>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || isOfflineCloudBlock}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-65 text-[#1E2538] text-sm font-extrabold interactive-press cursor-pointer disabled:cursor-not-allowed shadow-sm"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {submitting
                      ? lang === 'my'
                        ? 'သိမ်းဆည်းနေသည်...'
                        : 'Booking...'
                      : t.charter.confirmCharterBtn}
                  </span>
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
