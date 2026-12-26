import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Loader2, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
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
  checkTripScheduleConflict,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getTripSeatCounts,
  toLocalDateString,
} from '../utils/availability';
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
}) => {
  const activeCities = useMemo(() => getActiveCities(), []);
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? '');
  const [originCityId, setOriginCityId] = useState<CityId>(DEFAULT_ORIGIN_CITY_ID);
  const [destinationCityId, setDestinationCityId] = useState<CityId>(DEFAULT_DESTINATION_CITY_ID);
  const [date, setDate] = useState(toLocalDateString(new Date()));
  const [departureTime, setDepartureTime] = useState('11:00');
  const [frontPrice, setFrontPrice] = useState(38000);
  const [windowPrice, setWindowPrice] = useState(33000);
  const [middlePrice, setMiddlePrice] = useState(27000);
  const [notes, setNotes] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [tripError, setTripError] = useState('');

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

  const sortedTrips = useMemo(
    () =>
      [...trips].sort((a, b) =>
        `${a.date} ${a.departureTime}`.localeCompare(`${b.date} ${b.departureTime}`)
      ),
    [trips]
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
      <form
        onSubmit={handlePublish}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-4"
      >
        <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
          {t.admin.addTripBtn}
        </h2>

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
            <span>
              {t.admin.conflictWarning} ({conflictCheck.conflict.kind.toUpperCase()} ·{' '}
              {formatTimeDisplay(conflictCheck.conflict.time)} ·{' '}
              {conflictCheck.conflict.referenceId})
            </span>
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
              {sortedTrips.map((trip) => {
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
      </div>
    </div>
  );
};
