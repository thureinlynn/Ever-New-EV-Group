import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowDownUp,
  Ban,
  CarFront,
  CheckCircle2,
  Loader2,
  PhoneCall,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Booking,
  BookingType,
  CityId,
  Language,
  PaymentMethod,
  RouteId,
  Trip,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  calculateSeatsTotal,
  checkVehicleCharterAvailability,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
  getTripSeatCounts,
  getVehicleBusySlots,
  timesOverlap,
  toLocalDateString,
  VEHICLE_TURNAROUND_MINUTES,
} from '../utils/availability';
import {
  DEFAULT_ROUTE_ID,
  findRouteBetweenCities,
  getActiveCities,
  getCityDisplayName,
  getDefaultRoutePoints,
  resolveRouteConfig,
  swapRouteId,
  validateCityPair,
} from '../data/routesConfig';
import { DEFAULT_PAYMENT_METHOD } from '../constants/payments';
import { CarSeatIcon } from './CarSeatIcon';
import { PaymentMethodSelector } from './PaymentMethodSelector';
import { SeatMap } from './SeatMap';
import type { AdminMutationResult } from './AdminFleetPanel';

interface AdminOnBehalfBookingModalProps {
  open: boolean;
  trips: Trip[];
  vehicles: Vehicle[];
  bookings: Booking[];
  lang: Language;
  t: TranslationStrings;
  onClose: () => void;
  onAdminSellSeats: (payload: {
    trip: Trip;
    seatIds: string[];
    passengerName: string;
    passengerPhone: string;
    pickupPoint: string;
    dropoffPoint: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
    markAsPaid: boolean;
  }) => Promise<AdminMutationResult>;
  onAdminCreateCharter: (payload: {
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
    markAsPaid: boolean;
  }) => Promise<AdminMutationResult>;
}

const INPUT_CLASS =
  'w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40';

export const AdminOnBehalfBookingModal: React.FC<AdminOnBehalfBookingModalProps> = ({
  open,
  trips,
  vehicles,
  bookings,
  lang,
  t,
  onClose,
  onAdminSellSeats,
  onAdminCreateCharter,
}) => {
  const activeCities = useMemo(() => getActiveCities(), []);
  const activeVehicles = useMemo(() => vehicles.filter((v) => v.active), [vehicles]);
  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const activeTrips = useMemo(
    () =>
      [...trips]
        .filter((tr) => tr.status !== 'cancelled')
        .sort((a, b) =>
          `${a.date} ${a.departureTime}`.localeCompare(`${b.date} ${b.departureTime}`)
        ),
    [trips]
  );

  const [mode, setMode] = useState<BookingType>('seat');

  // Seat mode state
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);

  // Charter mode state
  const [charterRoute, setCharterRoute] = useState<RouteId>(DEFAULT_ROUTE_ID);
  const [charterDate, setCharterDate] = useState<string>(() => toLocalDateString(new Date()));
  const [charterTime, setCharterTime] = useState<string>('08:30');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  // Shared customer details
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(DEFAULT_PAYMENT_METHOD);
  const [paymentNote, setPaymentNote] = useState('');
  const [markAsPaid, setMarkAsPaid] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const selectedTrip = useMemo(
    () => activeTrips.find((tr) => tr.id === selectedTripId) ?? activeTrips[0] ?? null,
    [activeTrips, selectedTripId]
  );
  const seatVehicle = selectedTrip ? vehicleMap.get(selectedTrip.vehicleId) : undefined;
  const charterRouteConfig = useMemo(() => resolveRouteConfig(charterRoute), [charterRoute]);

  // Reset transient feedback whenever modal opens
  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setSuccessMsg('');
    setSelectedSeatIds([]);
    setPaymentMethod(DEFAULT_PAYMENT_METHOD);
    if (!selectedTripId && activeTrips[0]) {
      setSelectedTripId(activeTrips[0].id);
    }
    if (!selectedVehicleId && activeVehicles[0]) {
      setSelectedVehicleId(activeVehicles[0].id);
    }
  }, [open, activeTrips, activeVehicles, selectedTripId, selectedVehicleId]);

  // Auto-populate default pickup & dropoff when trip/route/mode changes
  useEffect(() => {
    if (!open) return;
    const routeToUse = mode === 'seat' ? selectedTrip?.route ?? DEFAULT_ROUTE_ID : charterRoute;
    const defaults = getDefaultRoutePoints(routeToUse, lang, mode);
    setPickupPoint(defaults.pickup);
    setDropoffPoint(defaults.dropoff);
    if (mode === 'seat') {
      setSelectedSeatIds([]);
    }
  }, [open, mode, selectedTrip?.id, selectedTrip?.route, charterRoute, lang]);

  const charterAvailabilityRows = useMemo(() => {
    return activeVehicles.map((vehicle) => {
      const busySlotsToday = getVehicleBusySlots(vehicle, trips, bookings, charterDate);
      const base = checkVehicleCharterAvailability(
        vehicle.id,
        charterDate,
        charterTime,
        trips,
        bookings
      );
      if (!base.available) return { vehicle, available: false, reason: base.conflict?.label ?? 'Busy' };
      const slotConflict = busySlotsToday.find((s) =>
        timesOverlap(s.time, charterTime, VEHICLE_TURNAROUND_MINUTES)
      );
      if (slotConflict) {
        return {
          vehicle,
          available: false,
          reason: `${slotConflict.label} (${formatTimeDisplay(slotConflict.time)})`,
        };
      }
      return { vehicle, available: true, reason: '' };
    });
  }, [activeVehicles, trips, bookings, charterDate, charterTime]);

  const selectedSeatTotal =
    selectedTrip && seatVehicle
      ? calculateSeatsTotal(selectedSeatIds, seatVehicle.layout, selectedTrip.pricing)
      : 0;
  const selectedSeatCodes =
    seatVehicle && selectedSeatIds.length > 0
      ? selectedSeatIds
          .map((id) => getSeatLayout(seatVehicle.layout).find((s) => s.id === id)?.code ?? id)
          .join(', ')
      : '';
  const selectedCharterRow =
    charterAvailabilityRows.find((r) => r.vehicle.id === selectedVehicleId) ??
    charterAvailabilityRows.find((r) => r.available) ??
    null;

  if (!open || typeof document === 'undefined') return null;

  const handleToggleSeat = (seatId: string) => {
    setErrorMsg('');
    setSelectedSeatIds((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId]
    );
  };

  const handleCityChange = (target: 'from' | 'to', cityId: CityId) => {
    const nextFrom = target === 'from' ? cityId : charterRouteConfig.originCityId;
    const nextTo = target === 'to' ? cityId : charterRouteConfig.destinationCityId;
    const check = validateCityPair(nextFrom, nextTo);
    if (!check.ok) {
      setErrorMsg(
        lang === 'my'
          ? 'ထွက်ခွာမြို့နှင့် သွားမည့်မြို့ တူညီ၍ မရပါ။'
          : check.reason ?? 'Origin and destination cities must be different.'
      );
      return;
    }
    const found = findRouteBetweenCities(nextFrom, nextTo);
    if (found) {
      setErrorMsg('');
      setCharterRoute(found.id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    setSuccessMsg('');

    if (!passengerName.trim() || passengerPhone.trim().length < 6) {
      setErrorMsg(
        lang === 'my'
          ? 'ဖောက်သည်အမည်နှင့် ဖုန်းနံပါတ် (အနည်းဆုံး ၆ လုံး) ဖြည့်စွက်ပါ။'
          : 'Please enter the customer name and a valid phone number (6+ digits).'
      );
      return;
    }
    if (!pickupPoint.trim() || !dropoffPoint.trim()) {
      setErrorMsg(t.bookSeat.fillRequiredError);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'seat') {
        if (!selectedTrip || !seatVehicle) {
          setErrorMsg(lang === 'my' ? 'ခရီးစဉ်တစ်ခု ရွေးချယ်ပါ။' : 'Please select a trip.');
          return;
        }
        if (selectedSeatIds.length === 0) {
          setErrorMsg(t.bookSeat.noSeatSelected);
          return;
        }
        const res = await onAdminSellSeats({
          trip: selectedTrip,
          seatIds: selectedSeatIds,
          passengerName: passengerName.trim(),
          passengerPhone: passengerPhone.trim(),
          pickupPoint: pickupPoint.trim(),
          dropoffPoint: dropoffPoint.trim(),
          paymentMethod: DEFAULT_PAYMENT_METHOD,
          paymentNote:
            paymentNote.trim() || (lang === 'my' ? 'ဖုန်း/ရုံး ဘိုကင်' : 'Direct phone/walk-in booking'),
          markAsPaid,
        });
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Could not create seat booking.');
          return;
        }
        setSelectedSeatIds([]);
        setPassengerName('');
        setPassengerPhone('');
        setPaymentNote('');
        setSuccessMsg(
          lang === 'my'
            ? 'ဖောက်သည်ကိုယ်စား ထိုင်ခုံဘိုကင် တင်ပြီးပါပြီ။'
            : 'Seat booking created on behalf of customer.'
        );
      } else {
        if (!selectedCharterRow || !selectedCharterRow.available) {
          setErrorMsg(
            lang === 'my'
              ? 'ရွေးချယ်ထားသော အချိန်တွင် အားလပ်သည့် ကားတစ်စီး ရွေးချယ်ပါ။'
              : 'Please pick an available EV vehicle for the selected date and time.'
          );
          return;
        }
        const res = await onAdminCreateCharter({
          vehicle: selectedCharterRow.vehicle,
          route: charterRouteConfig.id,
          date: charterDate,
          time: charterTime,
          passengerName: passengerName.trim(),
          passengerPhone: passengerPhone.trim(),
          pickupPoint: pickupPoint.trim(),
          dropoffPoint: dropoffPoint.trim(),
          paymentMethod: DEFAULT_PAYMENT_METHOD,
          paymentNote:
            paymentNote.trim() || (lang === 'my' ? 'ဖုန်း/ရုံး စင်းလုံးငှား' : 'Direct phone/walk-in charter'),
          markAsPaid,
        });
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Could not create charter booking.');
          return;
        }
        setPassengerName('');
        setPassengerPhone('');
        setPaymentNote('');
        setSuccessMsg(
          lang === 'my'
            ? 'ဖောက်သည်ကိုယ်စား ကားအပြည့် ဘိုကင် တင်ပြီးပါပြီ။'
            : 'Charter booking created on behalf of customer.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-onbehalf-title"
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col min-h-0 animate-sheet-up sm:animate-panel-in">
        {/* Header */}
        <div className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="h-10 w-10 rounded-2xl bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
              <PhoneCall className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="admin-onbehalf-title"
                className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white leading-snug"
              >
                {lang === 'my'
                  ? 'ဖောက်သည်ကိုယ်စား ဘိုကင်တင်ရန်'
                  : 'Book on Behalf of Customer'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'my'
                  ? 'ဖုန်းဆက် / ရုံးလာမှာသော ဖောက်သည်အတွက် ထိုင်ခုံ သို့မဟုတ် ကားအပြည့် ကြိုတင်မှတ်သားပါ။'
                  : 'For direct call or walk-in customers — reserve seats or a full EV charter.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="h-9 w-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="shrink-0 px-5 pt-3.5 pb-2 bg-slate-50/70 dark:bg-slate-900/80 border-b border-slate-100 dark:border-slate-800">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="onbehalf-mode-seat"
              onClick={() => {
                setMode('seat');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 border cursor-pointer interactive-press ${
                mode === 'seat'
                  ? 'bg-[#1E2538] dark:bg-[#FFCE00] text-[#FFCE00] dark:text-[#1E2538] border-[#1E2538] dark:border-[#FFCE00]'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <CarSeatIcon className="h-4 w-4" />
              {lang === 'my' ? 'ထိုင်ခုံ ဘိုကင်' : 'Seat Booking'}
            </button>
            <button
              type="button"
              data-testid="onbehalf-mode-charter"
              onClick={() => {
                setMode('charter');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 border cursor-pointer interactive-press ${
                mode === 'charter'
                  ? 'bg-[#1E2538] dark:bg-[#FFCE00] text-[#FFCE00] dark:text-[#1E2538] border-[#1E2538] dark:border-[#FFCE00]'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              <CarFront className="h-4 w-4" />
              {lang === 'my' ? 'ကားအပြည့် (Charter)' : 'Whole-Car Charter'}
            </button>
          </div>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
            {mode === 'seat' ? (
              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor="onbehalf-trip"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {lang === 'my' ? 'ခရီးစဉ် ရွေးချယ်ပါ' : 'Select Scheduled Trip'} *
                  </label>
                  {activeTrips.length === 0 ? (
                    <p className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                      {lang === 'my'
                        ? 'ခရီးစဉ် မရှိသေးပါ။ Trips tab မှ ခရီးစဉ်တစ်ခု အရင်ဖန်တီးပါ။'
                        : 'No scheduled trips available. Publish a trip first in the Trips tab.'}
                    </p>
                  ) : (
                    <select
                      id="onbehalf-trip"
                      value={selectedTrip?.id ?? ''}
                      onChange={(e) => {
                        setSelectedTripId(e.target.value);
                        setSelectedSeatIds([]);
                        setErrorMsg('');
                      }}
                      className={INPUT_CLASS}
                    >
                      {activeTrips.map((tr) => {
                        const v = vehicleMap.get(tr.vehicleId);
                        const counts = v ? getTripSeatCounts(tr, v.layout, bookings) : null;
                        return (
                          <option key={tr.id} value={tr.id}>
                            {tr.date} · {formatTimeDisplay(tr.departureTime)} ·{' '}
                            {getRouteLabel(tr.route, lang)} · {v?.model ?? tr.vehicleId}
                            {counts ? ` (${counts.available} left)` : ''}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>

                {selectedTrip && seatVehicle && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2">
                    <SeatMap
                      trip={selectedTrip}
                      layout={seatVehicle.layout}
                      bookings={bookings}
                      selectedSeatIds={selectedSeatIds}
                      lang={lang}
                      t={t}
                      onToggleSeat={handleToggleSeat}
                    />
                    <div className="flex items-center justify-between text-xs px-1 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">
                        {selectedSeatIds.length === 0
                          ? t.bookSeat.noSeatSelected
                          : `${t.bookSeat.selectedSeats}: ${selectedSeatCodes}`}
                      </span>
                      <span className="font-mono font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums">
                        {formatMmk(selectedSeatTotal)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="onbehalf-from"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'ထွက်ခွာမြို့ (From)' : 'From'}
                    </label>
                    <select
                      id="onbehalf-from"
                      value={charterRouteConfig.originCityId}
                      onChange={(e) => handleCityChange('from', e.target.value as CityId)}
                      className={INPUT_CLASS}
                    >
                      {activeCities.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          disabled={c.id === charterRouteConfig.destinationCityId}
                        >
                          {getCityDisplayName(c, lang)} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setCharterRoute(swapRouteId(charterRouteConfig.id))}
                      aria-label="Swap route"
                      className="h-[42px] w-[42px] rounded-xl bg-[#FFCE00] text-[#1E2538] flex items-center justify-center cursor-pointer interactive-press"
                    >
                      <ArrowDownUp className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="onbehalf-to"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {lang === 'my' ? 'သွားမည့်မြို့ (To)' : 'To'}
                    </label>
                    <select
                      id="onbehalf-to"
                      value={charterRouteConfig.destinationCityId}
                      onChange={(e) => handleCityChange('to', e.target.value as CityId)}
                      className={INPUT_CLASS}
                    >
                      {activeCities.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          disabled={c.id === charterRouteConfig.originCityId}
                        >
                          {getCityDisplayName(c, lang)} ({c.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="onbehalf-date"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {t.charter.dateLabel}
                    </label>
                    <input
                      id="onbehalf-date"
                      type="date"
                      value={charterDate}
                      onChange={(e) => e.target.value && setCharterDate(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="onbehalf-time"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      {t.charter.timeLabel}
                    </label>
                    <input
                      id="onbehalf-time"
                      type="time"
                      value={charterTime}
                      onChange={(e) => e.target.value && setCharterTime(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'my' ? 'EV ကား ရွေးချယ်ပါ' : 'Select EV Vehicle'} *
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {charterAvailabilityRows.map(({ vehicle, available, reason }) => {
                      const active = selectedCharterRow?.vehicle.id === vehicle.id && available;
                      return (
                        <button
                          key={vehicle.id}
                          type="button"
                          disabled={!available}
                          onClick={() => {
                            setSelectedVehicleId(vehicle.id);
                            setErrorMsg('');
                          }}
                          className={`rounded-2xl border p-3 text-left transition-colors ${
                            !available
                              ? 'bg-slate-100/80 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed opacity-75'
                              : active
                                ? 'bg-[#FFF9E0] dark:bg-yellow-950/35 border-[#FFCE00] ring-2 ring-[#FFCE00]/60 cursor-pointer'
                                : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-[#FFCE00] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-display text-sm font-extrabold text-[#1E2538] dark:text-white truncate">
                                {vehicle.model}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {vehicle.plateNumber} · {vehicle.layout}
                              </p>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold shrink-0 ${
                                available
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                  : 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                              }`}
                            >
                              {available ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <Ban className="h-3 w-3" />
                              )}
                              {available
                                ? t.common.available
                                : lang === 'my'
                                  ? 'အော်ဒါရှိ'
                                  : 'Busy'}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-xs">
                            <span className="font-mono font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums">
                              {formatMmk(vehicle.charterPriceMmk)}
                            </span>
                            {!available && reason && (
                              <span className="text-[10px] text-red-600 dark:text-red-300 truncate max-w-[140px]">
                                {reason}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Shared Customer Details */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="onbehalf-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t.bookSeat.passengerName} *
                  </label>
                  <input
                    id="onbehalf-name"
                    type="text"
                    value={passengerName}
                    onChange={(e) => setPassengerName(e.target.value)}
                    placeholder={lang === 'my' ? 'ဥပမာ - ဦးအောင်' : 'Customer full name'}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="onbehalf-phone"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t.bookSeat.passengerPhone} *
                  </label>
                  <input
                    id="onbehalf-phone"
                    type="tel"
                    value={passengerPhone}
                    onChange={(e) => setPassengerPhone(e.target.value)}
                    placeholder="09-xxxxxxxxx"
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="onbehalf-pickup"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t.bookSeat.pickupPoint} *
                  </label>
                  <input
                    id="onbehalf-pickup"
                    type="text"
                    value={pickupPoint}
                    onChange={(e) => setPickupPoint(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="onbehalf-dropoff"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {t.bookSeat.dropoffPoint} *
                  </label>
                  <input
                    id="onbehalf-dropoff"
                    type="text"
                    value={dropoffPoint}
                    onChange={(e) => setDropoffPoint(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <PaymentMethodSelector
                value={paymentMethod}
                onChange={setPaymentMethod}
                label={t.bookSeat.paymentMethod}
                lang={lang}
              />

              <div>
                <label
                  htmlFor="onbehalf-note"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {lang === 'my' ? 'မှတ်ချက် (ရွေးချယ်)' : 'Booking Note (optional)'}
                </label>
                <input
                  id="onbehalf-note"
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder={lang === 'my' ? 'ဖုန်းဆက်ဘိုကင် / အထူးမှတ်ချက်' : 'Direct call / pickup instructions'}
                  className={INPUT_CLASS}
                />
              </div>

              <label className="flex items-center gap-2.5 rounded-2xl bg-[#FFF9E0] dark:bg-yellow-950/30 border border-[#FFCE00]/60 px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markAsPaid}
                  onChange={(e) => setMarkAsPaid(e.target.checked)}
                  className="h-4 w-4 accent-[#1E2538]"
                />
                <span className="text-xs font-bold text-[#1E2538] dark:text-[#FFCE00]">
                  {lang === 'my'
                    ? 'ငွေသား လက်ခံပြီး (Paid Receipt ချက်ချင်းထုတ်ပေးမည်)'
                    : 'Cash already collected (mark as Paid immediately)'}
                </span>
              </label>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 pb-safe space-y-2.5">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            {successMsg && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {t.common.close}
              </button>
              <button
                type="submit"
                disabled={
                  submitting ||
                  (mode === 'seat' && (!selectedTrip || selectedSeatIds.length === 0)) ||
                  (mode === 'charter' && !selectedCharterRow?.available)
                }
                data-testid="onbehalf-submit-btn"
                className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-45 text-[#1E2538] text-sm font-extrabold shadow-xs cursor-pointer interactive-press"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                <span>
                  {mode === 'seat'
                    ? lang === 'my'
                      ? 'ထိုင်ခုံ ဘိုကင် အတည်ပြုမည်'
                      : 'Confirm Seat Booking'
                    : lang === 'my'
                      ? 'ကားအပြည့် ဘိုကင် အတည်ပြုမည်'
                      : 'Confirm Charter Booking'}
                  {mode === 'seat' && selectedSeatTotal > 0
                    ? ` · ${formatMmk(selectedSeatTotal)}`
                    : mode === 'charter' && selectedCharterRow?.available
                      ? ` · ${formatMmk(selectedCharterRow.vehicle.charterPriceMmk)}`
                      : ''}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
