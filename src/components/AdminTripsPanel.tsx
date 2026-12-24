import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Plus, Trash2 } from 'lucide-react';
import type { Booking, Language, RouteId, Trip, Vehicle } from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  checkTripScheduleConflict,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getTripSeatCounts,
  toLocalDateString,
} from '../utils/availability';

interface AdminTripsPanelProps {
  vehicles: Vehicle[];
  trips: Trip[];
  bookings: Booking[];
  lang: Language;
  t: TranslationStrings;
  onPublishTrip: (trip: Trip) => void;
  onDeleteTrip: (tripId: string) => void;
}

export const AdminTripsPanel: React.FC<AdminTripsPanelProps> = ({
  vehicles,
  trips,
  bookings,
  lang,
  t,
  onPublishTrip,
  onDeleteTrip,
}) => {
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? '');
  const [route, setRoute] = useState<RouteId>('tgo-ygn');
  const [date, setDate] = useState(toLocalDateString(new Date()));
  const [departureTime, setDepartureTime] = useState('11:00');
  const [frontPrice, setFrontPrice] = useState(40000);
  const [windowPrice, setWindowPrice] = useState(35000);
  const [middlePrice, setMiddlePrice] = useState(28000);
  const [notes, setNotes] = useState('');

  const conflictCheck = useMemo(() => {
    if (!vehicleId || !date || !departureTime) return { available: true };
    return checkTripScheduleConflict(
      vehicleId,
      date,
      departureTime,
      trips,
      bookings
    );
  }, [vehicleId, date, departureTime, trips, bookings]);

  const sortedTrips = useMemo(
    () =>
      [...trips].sort((a, b) =>
        `${a.date} ${a.departureTime}`.localeCompare(`${b.date} ${b.departureTime}`)
      ),
    [trips]
  );

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleId || !date || !departureTime) return;

    const newTrip: Trip = {
      id: `trip-${Date.now()}`,
      vehicleId,
      route,
      date,
      departureTime,
      etaDurationMinutes: 270,
      pricing: {
        front: Number(frontPrice) || 40000,
        window: Number(windowPrice) || 35000,
        middle: Number(middlePrice) || 28000,
      },
      lockedSeatIds: [],
      notes: notes.trim() || undefined,
    };

    onPublishTrip(newTrip);
    setNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Publish Trip Form */}
      <form
        onSubmit={handlePublish}
        className="rounded-3xl bg-white border border-slate-200/90 p-4 sm:p-5 space-y-4"
      >
        <h2 className="font-display text-base font-extrabold text-[#0B0F17]">
          {t.admin.addTripBtn}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="trip-veh" className="block text-xs font-bold text-slate-700 mb-1">
              {t.ticket.vehicle}
            </label>
            <select
              id="trip-veh"
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-2.5 text-sm font-medium focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.model}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="trip-route" className="block text-xs font-bold text-slate-700 mb-1">
              {t.charter.routeLabel}
            </label>
            <select
              id="trip-route"
              value={route}
              onChange={(e) => setRoute(e.target.value as RouteId)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-2.5 text-sm font-medium focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
            >
              <option value="tgo-ygn">{getRouteLabel('tgo-ygn', lang)}</option>
              <option value="ygn-tgo">{getRouteLabel('ygn-tgo', lang)}</option>
            </select>
          </div>

          <div>
            <label htmlFor="trip-date" className="block text-xs font-bold text-slate-700 mb-1">
              {t.charter.dateLabel}
            </label>
            <input
              id="trip-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
            />
          </div>

          <div>
            <label htmlFor="trip-time" className="block text-xs font-bold text-slate-700 mb-1">
              {t.common.dep}
            </label>
            <input
              id="trip-time"
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="price-front" className="block text-xs font-bold text-slate-700 mb-1">
              {t.common.frontRow} (MMK)
            </label>
            <input
              id="price-front"
              type="number"
              min={10000}
              step={1000}
              value={frontPrice}
              onChange={(e) => setFrontPrice(Number(e.target.value))}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
            />
          </div>
          <div>
            <label htmlFor="price-window" className="block text-xs font-bold text-slate-700 mb-1">
              {t.common.windowSeat} (MMK)
            </label>
            <input
              id="price-window"
              type="number"
              min={10000}
              step={1000}
              value={windowPrice}
              onChange={(e) => setWindowPrice(Number(e.target.value))}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
            />
          </div>
          <div>
            <label htmlFor="price-middle" className="block text-xs font-bold text-slate-700 mb-1">
              {t.common.middleSeat} (MMK)
            </label>
            <input
              id="price-middle"
              type="number"
              min={10000}
              step={1000}
              value={middlePrice}
              onChange={(e) => setMiddlePrice(Number(e.target.value))}
              className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
            />
          </div>
        </div>

        <div>
          <label htmlFor="trip-notes" className="block text-xs font-bold text-slate-700 mb-1">
            {lang === 'my' ? 'ခရီးစဉ် မှတ်ချက်' : 'Trip Notes'}
          </label>
          <input
            id="trip-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={lang === 'my' ? 'ဥပမာ - အဝေးပြေးဂိတ်မှ တိုက်ရိုက်ထွက်မည်' : 'e.g. Direct Highway Express'}
            className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
          />
        </div>

        {!conflictCheck.available && conflictCheck.conflict && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-start gap-2 text-xs font-semibold text-[#CD0006]">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {t.admin.conflictWarning} ({conflictCheck.conflict.kind.toUpperCase()} ·{' '}
              {formatTimeDisplay(conflictCheck.conflict.time)} ·{' '}
              {conflictCheck.conflict.referenceId})
            </span>
          </div>
        )}

        <button
          type="submit"
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFD302] hover:bg-[#F2C600] px-5 py-2 text-sm font-extrabold text-[#0B0F17] transition-colors cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {t.admin.addTripBtn}
        </button>
      </form>

      {/* Published Trips Table */}
      <div className="rounded-3xl bg-white border border-slate-200/90 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-bold text-slate-600">
              <tr>
                <th className="px-4 py-3">{t.ticket.schedule}</th>
                <th className="px-4 py-3">{t.ticket.route}</th>
                <th className="px-4 py-3">{t.ticket.vehicle}</th>
                <th className="px-4 py-3">{t.ticket.seats}</th>
                <th className="px-4 py-3 text-right">{t.common.from}</th>
                <th className="px-4 py-3 text-right">{t.common.delete}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedTrips.map((trip) => {
                const veh = vehicles.find((v) => v.id === trip.vehicleId);
                const counts = veh
                  ? getTripSeatCounts(trip, veh.layout, bookings)
                  : { total: 4, booked: 0, locked: 0, available: 4 };
                return (
                  <tr key={trip.id} className="hover:bg-[#F6F7F9]/70">
                    <td className="px-4 py-3 font-semibold text-[#0B0F17] whitespace-nowrap tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#CD0006]" />
                        {trip.date} · {formatTimeDisplay(trip.departureTime)}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {getRouteLabel(trip.route, lang)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                      {veh ? `${veh.name} (${veh.model})` : trip.vehicleId}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-xs">
                      <span className="font-bold text-[#0B0F17]">
                        {counts.booked}/{counts.total} booked
                      </span>
                      <span className="text-slate-400"> · {counts.available} free</span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-mono text-xs font-bold tabular-nums text-[#0B0F17]">
                      {formatMmk(Math.min(trip.pricing.front, trip.pricing.window, trip.pricing.middle))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteTrip(trip.id)}
                        aria-label={`Delete trip ${trip.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#CD0006] hover:bg-red-50 cursor-pointer"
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
