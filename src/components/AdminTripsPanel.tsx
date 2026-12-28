import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CarFront,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Plus,
  SlidersHorizontal,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { Booking, CityId, Language, Trip, Vehicle } from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  DEFAULT_DESTINATION_CITY_ID,
  DEFAULT_ORIGIN_CITY_ID,
  findRouteBetweenCities,
  formatDistanceLabel,
  formatDurationLabel,
  getActiveCities,
  getCityDisplayName,
  validateCityPair,
} from '../data/routesConfig';
import {
  addDays,
  checkTripScheduleConflict,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getTripSeatCounts,
  toLocalDateString,
} from '../utils/availability';
import {
  buildFleetDailyAllocation,
  formatScheduleConflictMessage,
} from '../utils/dispatchOverview';
import { ADMIN_PAGE_SIZE, paginateItems } from '../utils/pagination';
import { TablePagination } from './TablePagination';
import type { AdminMutationResult } from './AdminFleetPanel';

interface AdminTripsPanelProps {
  vehicles: Vehicle[];
  trips: Trip[];
  bookings: Booking[];
  lang: Language;
  t: TranslationStrings;
  onPublishTrip: (trip: Trip) => Promise<AdminMutationResult>;
  onDeleteTrip: (tripId: string) => Promise<AdminMutationResult>;
  onManageSeats?: (tripId: string) => void;
  onInspectBooking?: (booking: Booking) => void;
}

const INPUT_CLASS =
  'w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40';

export const AdminTripsPanel: React.FC<AdminTripsPanelProps> = ({
  vehicles,
  trips,
  bookings,
  lang,
  t,
  onPublishTrip,
  onDeleteTrip,
  onManageSeats,
  onInspectBooking,
}) => {
  const activeCities = useMemo(() => getActiveCities(), []);
  const todayStr = useMemo(() => toLocalDateString(new Date()), []);
  const tomorrowStr = useMemo(() => addDays(todayStr, 1), [todayStr]);
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? '');
  const [originCityId, setOriginCityId] = useState<CityId>(DEFAULT_ORIGIN_CITY_ID);
  const [destinationCityId, setDestinationCityId] = useState<CityId>(DEFAULT_DESTINATION_CITY_ID);
  const [date, setDate] = useState(todayStr);
  const [departureTime, setDepartureTime] = useState('11:00');
  const [frontPrice, setFrontPrice] = useState(38000);
  const [windowPrice, setWindowPrice] = useState(33000);
  const [middlePrice, setMiddlePrice] = useState(27000);
  const [notes, setNotes] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [releasingTripId, setReleasingTripId] = useState<string | null>(null);
  const [tripError, setTripError] = useState('');
  const [allocPage, setAllocPage] = useState(1);
  const [tripsPage, setTripsPage] = useState(1);

  const routeValidation = useMemo(
    () => validateCityPair(originCityId, destinationCityId),
    [originCityId, destinationCityId]
  );

  const selectedRouteConfig = useMemo(
    () =>
      routeValidation.ok ? findRouteBetweenCities(originCityId, destinationCityId) : null,
    [originCityId, destinationCityId, routeValidation.ok]
  );

  const applyCityChange = (nextOrigin: CityId, nextDest: CityId) => {
    setTripError('');
    setOriginCityId(nextOrigin);
    setDestinationCityId(nextDest);
    const cfg = findRouteBetweenCities(nextOrigin, nextDest);
    if (cfg) {
      setFrontPrice(cfg.defaultPricing.front);
      setWindowPrice(cfg.defaultPricing.window);
      setMiddlePrice(cfg.defaultPricing.middle);
    }
  };

  const effectiveVehicleId =
    vehicles.some((v) => v.id === vehicleId) ? vehicleId : (vehicles[0]?.id ?? '');

  const conflictCheck = useMemo(() => {
    if (!effectiveVehicleId || !date || !departureTime) return { available: true };
    return checkTripScheduleConflict(
      effectiveVehicleId,
      date,
      departureTime,
      trips,
      bookings
    );
  }, [effectiveVehicleId, date, departureTime, trips, bookings]);

  const dailyAllocations = useMemo(
    () => buildFleetDailyAllocation(vehicles, trips, bookings, date),
    [vehicles, trips, bookings, date]
  );

  const handleReleaseEmptyTrip = async (tripId: string) => {
    setReleasingTripId(tripId);
    setTripError('');
    try {
      const res = await onDeleteTrip(tripId);
      if (!res.ok) {
        setTripError(res.error ?? 'Could not release empty seat trip.');
      }
    } finally {
      setReleasingTripId(null);
    }
  };

  const sortedTrips = useMemo(
    () =>
      [...trips].sort((a, b) =>
        `${a.date} ${a.departureTime}`.localeCompare(`${b.date} ${b.departureTime}`)
      ),
    [trips]
  );

  const pagedAllocations = useMemo(
    () => paginateItems(dailyAllocations, allocPage, ADMIN_PAGE_SIZE),
    [dailyAllocations, allocPage]
  );

  const pagedTrips = useMemo(
    () => paginateItems(sortedTrips, tripsPage, ADMIN_PAGE_SIZE),
    [sortedTrips, tripsPage]
  );

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setTripError('');
    if (!effectiveVehicleId || !date || !departureTime) return;
    if (!routeValidation.ok || !selectedRouteConfig) {
      setTripError(
        lang === 'my'
          ? 'ထွက်ခွာမြို့နှင့် သွားမည့်မြို့ တူညီ၍ မရပါ။'
          : routeValidation.reason ?? 'Please choose distinct origin and destination cities.'
      );
      return;
    }

    const newTrip: Trip = {
      id: `trip-${Date.now()}`,
      vehicleId: effectiveVehicleId,
      route: selectedRouteConfig.id,
      originCityId: selectedRouteConfig.originCityId,
      destinationCityId: selectedRouteConfig.destinationCityId,
      date,
      departureTime,
      etaDurationMinutes: selectedRouteConfig.durationMinutes,
      pricing: {
        front: Number(frontPrice) || selectedRouteConfig.defaultPricing.front,
        window: Number(windowPrice) || selectedRouteConfig.defaultPricing.window,
        middle: Number(middlePrice) || selectedRouteConfig.defaultPricing.middle,
      },
      lockedSeatIds: [],
      bookedSeatIds: [],
      status: 'active',
      notes: notes.trim() || undefined,
    };

    setPublishing(true);
    try {
      const res = await onPublishTrip(newTrip);
      if (!res.ok) {
        setTripError(res.error ?? 'Could not publish trip to Firestore.');
        return;
      }
      setNotes('');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Clear 2-Mode Explanation: Seat-Planned Trips vs Private Charters */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
              {lang === 'my'
                ? 'ကားတစ်စီးချင်းစီ ခွဲဝေမှု (ထိုင်ခုံခရီးစဉ် vs စင်းလုံးငှား)'
                : 'Fleet Allocation: Seat-Planned Trips vs. Private Charters'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'my'
                ? 'ကားတစ်စီးသည် တစ်ချိန်တည်းတွင် "ထိုင်ခုံခွဲရောင်း ခရီးစဉ်" သို့မဟုတ် "စင်းလုံးငှား" တစ်ခုတည်းသာ ပြေးဆွဲနိုင်ပါသည် (၅ နာရီခြား စည်းမျဉ်း)။'
                : 'Each EV runs one mode per 5-hour window: either shared per-seat sales OR a private whole-car charter.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDate(todayStr);
                setAllocPage(1);
              }}
              className={`min-h-[34px] rounded-xl px-3 text-xs font-extrabold cursor-pointer transition-colors ${
                date === todayStr
                  ? 'bg-[#FFCE00] text-[#1E2538]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.common.today}
            </button>
            <button
              type="button"
              onClick={() => {
                setDate(tomorrowStr);
                setAllocPage(1);
              }}
              className={`min-h-[34px] rounded-xl px-3 text-xs font-extrabold cursor-pointer transition-colors ${
                date === tomorrowStr
                  ? 'bg-[#FFCE00] text-[#1E2538]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.common.tomorrow}
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 min-h-[34px]">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <input
                aria-label={lang === 'my' ? 'ရက်စွဲရွေးရန်' : 'Allocation date'}
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setAllocPage(1);
                }}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Side-by-side 2-mode rule legend */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[#FFFDF2] dark:bg-yellow-950/20 border border-[#FFCE00]/55 px-3.5 py-2.5 flex items-start gap-2.5">
            <span className="h-8 w-8 rounded-xl bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0 mt-0.5">
              <CarFront className="h-4 w-4" />
            </span>
            <div className="text-xs leading-relaxed">
              <p className="font-extrabold text-[#1E2538] dark:text-[#FFCE00]">
                {lang === 'my' ? '၁။ ထိုင်ခုံခွဲရောင်း ခရီးစဉ် (Seat-Planned Trip)' : '1. Seat-Planned Trip (Per-Seat)'}
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                {lang === 'my'
                  ? 'Admin မှ ထွက်ချိန်သတ်မှတ်ပြီး ခရီးသည် ၁–၄ ဦးအထိ ခုံခွဲဝယ်နိုင်သည်။ ခုံမရောင်းရသေး (0 sold) ပါက ဖျက်၍ စင်းလုံးငှားအဖြစ် ပြန်ဖွင့်ပေးနိုင်သည်။'
                  : 'Admin schedules a fixed time so passengers book individual seats. If 0 seats are sold, you can release it to allow Private Charter.'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 px-3.5 py-2.5 flex items-start gap-2.5">
            <span className="h-8 w-8 rounded-xl bg-[#1E2538] text-[#FFCE00] flex items-center justify-center shrink-0 mt-0.5">
              <KeyRound className="h-4 w-4" />
            </span>
            <div className="text-xs leading-relaxed">
              <p className="font-extrabold text-[#1E2538] dark:text-white">
                {lang === 'my' ? '၂။ စင်းလုံးငှား (Private Charter)' : '2. Private Charter (Whole Car)'}
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                {lang === 'my'
                  ? 'ခရီးသည်မှ ကားတစ်စီးလုံး ငှားရမ်းထားခြင်းဖြစ်၍ ယင်းအချိန် ±၅ နာရီအတွင်း ထိုင်ခုံခရီးစဉ် ထပ်ထည့်၍ မရပါ။'
                  : 'Customer rents the entire EV privately. Automatically blocks Seat-Planned Trips on this car within ±5 hours.'}
              </p>
            </div>
          </div>
        </div>

        {/* Per-Vehicle Daily Allocation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {pagedAllocations.items.map((alloc) => {
            const isSelectedCar = alloc.vehicle.id === effectiveVehicleId;
            return (
              <div
                key={alloc.vehicle.id}
                className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
                  isSelectedCar
                    ? 'border-[#FFCE00] bg-[#FFFDF7] dark:bg-slate-800/80'
                    : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#1E2538] dark:text-white truncate">
                      {alloc.vehicle.name} · {alloc.vehicle.model}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {alloc.vehicle.plateNumber} · {alloc.vehicle.layout}
                    </p>
                  </div>
                  <span
                    className={`rounded-lg px-2 py-1 text-[10px] font-extrabold shrink-0 ${
                      alloc.mode === 'free'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : alloc.mode === 'charter'
                          ? 'bg-[#1E2538] text-[#FFCE00]'
                          : alloc.mode === 'mixed'
                            ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200'
                            : 'bg-[#FFF6CC] dark:bg-yellow-950/60 text-[#1E2538] dark:text-[#FFCE00]'
                    }`}
                  >
                    {alloc.mode === 'free'
                      ? lang === 'my'
                        ? 'ကားအား (Free)'
                        : 'Free All Day'
                      : alloc.mode === 'charter'
                        ? lang === 'my'
                          ? 'စင်းလုံးငှား'
                          : 'Private Charter'
                        : alloc.mode === 'mixed'
                          ? lang === 'my'
                            ? 'ခုံခွဲ + စင်းလုံးငှား'
                            : 'Seat + Charter'
                          : lang === 'my'
                            ? 'ထိုင်ခုံခရီးစဉ်'
                            : 'Seat Trip'}
                  </span>
                </div>

                {alloc.slots.length === 0 ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-slate-900/70 border border-dashed border-emerald-200 dark:border-emerald-800/70 px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      {lang === 'my'
                        ? 'ထိုင်ခုံခရီးစဉ် (သို့) စင်းလုံးငှား နှစ်မျိုးလုံး ရနိုင်သည်'
                        : 'Open for Seat Trip or Private Charter'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVehicleId(alloc.vehicle.id)}
                      className="text-[11px] font-extrabold text-[#1E2538] dark:text-[#FFCE00] hover:underline shrink-0 cursor-pointer"
                    >
                      {lang === 'my' ? 'ရွေးမည်' : 'Schedule'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {alloc.slots.map((slot) =>
                      slot.kind === 'seat-trip' ? (
                        <div
                          key={slot.id}
                          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-bold text-[#1E2538] dark:text-white tabular-nums">
                              <span className="rounded bg-[#FFCE00] text-[#1E2538] px-1.5 py-0.5 text-[10px] font-extrabold">
                                {lang === 'my' ? 'ခုံခွဲ' : 'SEAT'}
                              </span>
                              <span>{formatTimeDisplay(slot.time)}</span>
                              <span className="text-slate-400">·</span>
                              <span className="truncate">{getRouteLabel(slot.route, lang)}</span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {slot.bookedSeats}/{slot.totalSeats}{' '}
                              {lang === 'my' ? 'ခုံရောင်းပြီး' : 'sold'}
                              {slot.canReleaseForCharter && (
                                <span className="text-amber-700 dark:text-amber-300 font-semibold">
                                  {' · '}
                                  {lang === 'my'
                                    ? 'မရောင်းရသေး (စင်းလုံးငှား ပိတ်နေသည်)'
                                    : '0 sold (blocks Charter ±5h)'}
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {slot.canReleaseForCharter && (
                              <button
                                type="button"
                                disabled={releasingTripId === slot.id}
                                onClick={() => void handleReleaseEmptyTrip(slot.id)}
                                className="min-h-[28px] inline-flex items-center gap-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 text-amber-900 dark:text-amber-200 px-2 py-1 text-[10px] font-extrabold cursor-pointer"
                              >
                                <Unlock className="h-3 w-3" />
                                {lang === 'my' ? 'စင်းလုံးငှားအတွက် ဖျက်' : 'Release for Charter'}
                              </button>
                            )}
                            {onManageSeats && (
                              <button
                                type="button"
                                onClick={() => onManageSeats(slot.id)}
                                className="min-h-[28px] inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 px-2 py-1 text-[10px] font-bold cursor-pointer"
                              >
                                <SlidersHorizontal className="h-3 w-3" />
                                {lang === 'my' ? 'ခုံစီမံ' : 'Seats'}
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div
                          key={slot.id}
                          className="rounded-xl bg-[#1E2538] text-white px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-bold tabular-nums">
                              <span className="rounded bg-[#FFCE00] text-[#1E2538] px-1.5 py-0.5 text-[10px] font-extrabold">
                                {lang === 'my' ? 'စင်းလုံး' : 'CHARTER'}
                              </span>
                              <span>{formatTimeDisplay(slot.time)}</span>
                              <span className="text-slate-400">·</span>
                              <span className="truncate">{getRouteLabel(slot.route, lang)}</span>
                            </div>
                            <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                              {slot.passengerName} · <span className="font-mono">{slot.referenceCode}</span>
                            </p>
                          </div>
                          {slot.booking && onInspectBooking && (
                            <button
                              type="button"
                              onClick={() => onInspectBooking(slot.booking!)}
                              className="min-h-[28px] rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[10px] font-bold text-[#FFCE00] cursor-pointer shrink-0"
                            >
                              {lang === 'my' ? 'ဘိုကင်ကြည့်' : 'View'}
                            </button>
                          )}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <TablePagination
          page={pagedAllocations.page}
          totalPages={pagedAllocations.totalPages}
          totalItems={pagedAllocations.totalItems}
          startIndex={pagedAllocations.startIndex}
          endIndex={pagedAllocations.endIndex}
          pageSize={ADMIN_PAGE_SIZE}
          lang={lang}
          onPageChange={setAllocPage}
          className="-mx-4 sm:-mx-5 -mb-4 sm:-mb-5 rounded-b-3xl"
        />
      </section>

      <form
        onSubmit={handlePublish}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
            {t.admin.addTripBtn}
          </h2>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {lang === 'my'
              ? 'ထိုင်ခုံခွဲရောင်းမည့် ခရီးစဉ်သာ ဤနေရာမှ ထုတ်ပြန်ပါ'
              : 'Publishes a shared seat-sale departure'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="trip-veh" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t.ticket.vehicle}
            </label>
            <select
              id="trip-veh"
              value={effectiveVehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-2.5 text-sm font-medium focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.model}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="trip-origin-city" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {lang === 'my' ? 'ထွက်ခွာမြို့ (From)' : 'Origin City'}
            </label>
            <select
              id="trip-origin-city"
              value={originCityId}
              onChange={(e) => applyCityChange(e.target.value, destinationCityId)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-2.5 text-sm font-medium focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40"
            >
              {activeCities.map((c) => (
                <option key={c.id} value={c.id}>
                  {getCityDisplayName(c, lang)} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="trip-dest-city" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {lang === 'my' ? 'သွားမည့်မြို့ (To)' : 'Destination City'}
            </label>
            <select
              id="trip-dest-city"
              value={destinationCityId}
              onChange={(e) => applyCityChange(originCityId, e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-2.5 text-sm font-medium focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40"
            >
              {activeCities.map((c) => (
                <option key={c.id} value={c.id} disabled={c.id === originCityId}>
                  {getCityDisplayName(c, lang)} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="trip-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t.charter.dateLabel}
            </label>
            <input
              id="trip-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="trip-time" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t.common.dep}
            </label>
            <input
              id="trip-time"
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>

        {selectedRouteConfig && (
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {getRouteLabel(selectedRouteConfig.id, lang)} ·{' '}
            {formatDistanceLabel(selectedRouteConfig.distanceKm, lang)} ·{' '}
            {formatDurationLabel(selectedRouteConfig.durationMinutes, lang)}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="price-front" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t.common.frontRow} (MMK)
            </label>
            <input
              id="price-front"
              type="number"
              min={10000}
              step={1000}
              value={frontPrice}
              onChange={(e) => setFrontPrice(Number(e.target.value))}
              className={`${INPUT_CLASS} min-h-[40px] tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="price-window" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t.common.windowSeat} (MMK)
            </label>
            <input
              id="price-window"
              type="number"
              min={10000}
              step={1000}
              value={windowPrice}
              onChange={(e) => setWindowPrice(Number(e.target.value))}
              className={`${INPUT_CLASS} min-h-[40px] tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="price-middle" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {t.common.middleSeat} (MMK)
            </label>
            <input
              id="price-middle"
              type="number"
              min={10000}
              step={1000}
              value={middlePrice}
              onChange={(e) => setMiddlePrice(Number(e.target.value))}
              className={`${INPUT_CLASS} min-h-[40px] tabular-nums`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="trip-notes" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {lang === 'my' ? 'ခရီးစဉ် မှတ်ချက်' : 'Trip Notes'}
          </label>
          <input
            id="trip-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={lang === 'my' ? 'ဥပမာ - အဝေးပြေးဂိတ်မှ တိုက်ရိုက်ထွက်မည်' : 'e.g. Direct Highway Express'}
            className={`${INPUT_CLASS} min-h-[40px]`}
          />
        </div>

        {!conflictCheck.available && conflictCheck.conflict && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-red-700 dark:text-red-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formatScheduleConflictMessage(conflictCheck.conflict, lang)}</span>
          </div>
        )}

        {tripError && (
          <p
            role="alert"
            className="text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 rounded-xl px-3 py-2"
          >
            {tripError}
          </p>
        )}

        <button
          type="submit"
          disabled={publishing || !effectiveVehicleId}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-2xl bg-[#FFCE00] hover:bg-yellow-300 disabled:opacity-60 px-5 py-2 text-sm font-extrabold text-[#1E2538] transition-colors cursor-pointer interactive-press"
        >
          {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {t.admin.addTripBtn}
        </button>
      </form>

      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">{t.ticket.schedule}</th>
                <th className="px-4 py-3">{t.ticket.route}</th>
                <th className="px-4 py-3">{t.ticket.vehicle}</th>
                <th className="px-4 py-3">{t.ticket.seats}</th>
                <th className="px-4 py-3 text-right">{t.common.from}</th>
                <th className="px-4 py-3 text-right">{t.admin.manageSeatsBtn}</th>
                <th className="px-4 py-3 text-right">{t.common.delete}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pagedTrips.items.map((trip) => {
                const veh = vehicles.find((v) => v.id === trip.vehicleId);
                const counts = veh
                  ? getTripSeatCounts(trip, veh.layout, bookings)
                  : { total: 4, booked: 0, locked: 0, available: 4 };
                return (
                  <tr key={trip.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-amber-500 dark:text-[#FFCE00]" />
                        {trip.date} · {formatTimeDisplay(trip.departureTime)}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {getRouteLabel(trip.route, lang)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                      {veh ? `${veh.name} (${veh.model})` : trip.vehicleId}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {counts.booked}/{counts.total} sold
                      </span>
                      <span className="text-slate-400 dark:text-slate-500"> · {counts.available} free</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMmk(Math.min(trip.pricing.front, trip.pricing.window, trip.pricing.middle))}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {onManageSeats && (
                        <button
                          type="button"
                          onClick={() => onManageSeats(trip.id)}
                          className="min-h-[32px] inline-flex items-center gap-1 rounded-lg bg-[#FFF6CC] dark:bg-yellow-950/40 hover:bg-[#FFCE00] px-2.5 py-1 text-xs font-bold text-[#1E2538] dark:text-[#FFCE00] dark:hover:text-[#1E2538] cursor-pointer interactive-press"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          {t.admin.manageSeatsBtn}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteTrip(trip.id)}
                        aria-label={`Delete trip ${trip.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={pagedTrips.page}
          totalPages={pagedTrips.totalPages}
          totalItems={pagedTrips.totalItems}
          startIndex={pagedTrips.startIndex}
          endIndex={pagedTrips.endIndex}
          pageSize={ADMIN_PAGE_SIZE}
          lang={lang}
          onPageChange={setTripsPage}
        />
      </div>
    </div>
  );
};
