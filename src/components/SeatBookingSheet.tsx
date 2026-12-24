import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  Clock,
  X,
} from 'lucide-react';
import type {
  Booking,
  Language,
  PaymentMethod,
  Trip,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  calculateSeatsTotal,
  canBookSeats,
  computeEtaTime,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
} from '../utils/availability';
import { SeatMap } from './SeatMap';

interface SeatBookingSheetProps {
  trip: Trip | null;
  vehicle?: Vehicle;
  bookings: Booking[];
  lang: Language;
  t: TranslationStrings;
  inline?: boolean;
  onClose: () => void;
  onConfirmBooking: (payload: {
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

type MobileStep = 'seats' | 'details';

const PAYMENT_METHODS: PaymentMethod[] = ['KBZPay', 'WavePay', 'AYA Pay', 'Cash'];

export const SeatBookingSheet: React.FC<SeatBookingSheetProps> = ({
  trip,
  vehicle,
  bookings,
  lang,
  t,
  inline = false,
  onClose,
  onConfirmBooking,
}) => {
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [mobileStep, setMobileStep] = useState<MobileStep>('seats');
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('KBZPay');
  const [paymentNote, setPaymentNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setSelectedSeatIds([]);
    setMobileStep('seats');
    setErrorMsg('');
    if (trip) {
      setPickupPoint(
        trip.route === 'tgo-ygn'
          ? lang === 'my'
            ? 'တောင်ငူ ဘုရင့်နောင်ဂိတ်'
            : 'Taungoo Bayintnaung Gate'
          : lang === 'my'
            ? 'ရန်ကုန် အောင်မင်္ဂလာ / ၈ မိုင်'
            : 'Yangon Aung Mingalar / 8-Mile'
      );
      setDropoffPoint(
        trip.route === 'tgo-ygn'
          ? lang === 'my'
            ? 'ရန်ကုန် အောင်မင်္ဂလာ'
            : 'Yangon Aung Mingalar'
          : lang === 'my'
            ? 'တောင်ငူ မြို့တွင်း'
            : 'Taungoo Downtown'
      );
    }
  }, [trip?.id, lang]);

  if (!trip || !vehicle) return null;

  const layoutDefs = getSeatLayout(vehicle.layout);
  const totalFare = calculateSeatsTotal(
    selectedSeatIds,
    vehicle.layout,
    trip.pricing
  );
  const selectedCodesLabel = selectedSeatIds
    .map((id) => layoutDefs.find((d) => d.id === id)?.code ?? id)
    .join(', ');

  const handleToggleSeat = (seatId: string) => {
    setErrorMsg('');
    setSelectedSeatIds((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId]
    );
  };

  const handleContinueToDetails = () => {
    if (selectedSeatIds.length === 0) {
      setErrorMsg(t.bookSeat.noSeatSelected);
      return;
    }
    setErrorMsg('');
    setMobileStep('details');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (selectedSeatIds.length === 0) {
      setErrorMsg(t.bookSeat.noSeatSelected);
      if (!inline) setMobileStep('seats');
      return;
    }

    if (
      !passengerName.trim() ||
      !passengerPhone.trim() ||
      !pickupPoint.trim() ||
      !dropoffPoint.trim()
    ) {
      setErrorMsg(t.bookSeat.fillRequiredError);
      return;
    }

    const validation = canBookSeats(trip, selectedSeatIds, bookings, vehicle.layout);
    if (!validation.ok) {
      setErrorMsg(validation.reason ?? t.bookSeat.fillRequiredError);
      if (!inline) setMobileStep('seats');
      return;
    }

    const res = onConfirmBooking({
      trip,
      seatIds: selectedSeatIds,
      passengerName: passengerName.trim(),
      passengerPhone: passengerPhone.trim(),
      pickupPoint: pickupPoint.trim(),
      dropoffPoint: dropoffPoint.trim(),
      paymentMethod,
      paymentNote: paymentNote.trim(),
    });

    if (!res.ok) {
      setErrorMsg(res.error ?? t.bookSeat.fillRequiredError);
      return;
    }

    setSelectedSeatIds([]);
    setMobileStep('seats');
    setPassengerName('');
    setPassengerPhone('');
    setPaymentNote('');
  };

  const showSeats = inline || mobileStep === 'seats';
  const showDetails = inline || mobileStep === 'details';

  const summaryBlock = (
    <div className="rounded-2xl bg-[#0B0F17] text-white px-3.5 py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-400">
          {t.bookSeat.selectedSeats}
        </p>
        <p
          className={`${
            selectedSeatIds.length === 0
              ? 'text-xs leading-snug text-slate-200'
              : 'text-sm font-extrabold text-white'
          } mt-0.5`}
        >
          {selectedSeatIds.length === 0 ? t.bookSeat.noSeatSelected : selectedCodesLabel}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-[11px] font-medium text-slate-400">
          {t.bookSeat.totalFare}
        </p>
        <p className="font-mono text-base font-extrabold text-[#FFD302] tabular-nums whitespace-nowrap">
          {formatMmk(totalFare)}
        </p>
      </div>
    </div>
  );

  const formFields = (
    <div className="space-y-3">
      {!inline && (
        <div className="flex items-center justify-between rounded-xl bg-[#FFFBEB] border border-[#FFD302]/70 px-3 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-bold text-[#0B0F17]">{selectedCodesLabel}</span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="font-mono font-extrabold text-[#0B0F17] tabular-nums">
              {formatMmk(totalFare)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileStep('seats')}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0B0F17]/10 hover:bg-[#0B0F17]/15 px-2.5 py-1 font-bold text-[#0B0F17] shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {lang === 'my' ? 'ခုံပြင်ရန်' : 'Change'}
          </button>
        </div>
      )}

      <h4 className="font-display text-sm font-extrabold text-[#0B0F17]">
        {t.bookSeat.passengerFormTitle}
      </h4>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="seat-passenger-name"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            {t.bookSeat.passengerName} *
          </label>
          <input
            id="seat-passenger-name"
            type="text"
            value={passengerName}
            onChange={(e) => setPassengerName(e.target.value)}
            placeholder={lang === 'my' ? 'ဥပမာ - ကိုမင်းထက်' : 'e.g. Ko Min Htet'}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 text-[#0B0F17] focus:border-[#0B0F17] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFD302]/50 transition-colors"
          />
        </div>

        <div>
          <label
            htmlFor="seat-passenger-phone"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            {t.bookSeat.passengerPhone} *
          </label>
          <input
            id="seat-passenger-phone"
            type="tel"
            value={passengerPhone}
            onChange={(e) => setPassengerPhone(e.target.value)}
            placeholder="09-xxxxxxxxx"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 text-[#0B0F17] focus:border-[#0B0F17] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFD302]/50 tabular-nums transition-colors"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="seat-pickup"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            {t.bookSeat.pickupPoint} *
          </label>
          <input
            id="seat-pickup"
            type="text"
            value={pickupPoint}
            onChange={(e) => setPickupPoint(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 text-[#0B0F17] focus:border-[#0B0F17] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFD302]/50 transition-colors"
          />
        </div>
        <div>
          <label
            htmlFor="seat-dropoff"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            {t.bookSeat.dropoffPoint} *
          </label>
          <input
            id="seat-dropoff"
            type="text"
            value={dropoffPoint}
            onChange={(e) => setDropoffPoint(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 text-[#0B0F17] focus:border-[#0B0F17] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFD302]/50 transition-colors"
          />
        </div>
      </div>

      <div>
        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
          {t.bookSeat.paymentMethod}
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {PAYMENT_METHODS.map((pm) => (
            <button
              key={pm}
              type="button"
              onClick={() => setPaymentMethod(pm)}
              className={`min-h-[38px] rounded-xl border text-[11px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap px-1 ${
                paymentMethod === pm
                  ? 'bg-[#0B0F17] text-[#FFD302] border-[#0B0F17]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {pm}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label
          htmlFor="seat-pay-note"
          className="block text-xs font-semibold text-slate-700 mb-1"
        >
          {t.bookSeat.paymentNote}
        </label>
        <input
          id="seat-pay-note"
          type="text"
          value={paymentNote}
          onChange={(e) => setPaymentNote(e.target.value)}
          placeholder={lang === 'my' ? 'ငွေလွှဲနံပါတ် သို့မဟုတ် မှတ်ချက်' : 'Transaction ref or note'}
          className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 text-[#0B0F17] focus:border-[#0B0F17] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FFD302]/50 transition-colors"
        />
      </div>
    </div>
  );

  const headerBlock = (
    <div className="bg-[#0B0F17] text-white shrink-0">
      <div className="h-1 w-full ev-livery-stripe" />
      <div className="px-4 sm:px-5 py-3 sm:py-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-semibold text-[#FFD302] truncate">
            {getRouteLabel(trip.route, lang)} · {trip.date}
          </p>
          <h3 className="font-display text-base sm:text-lg font-extrabold mt-0.5 truncate">
            {vehicle.model}
          </h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Clock className="h-3.5 w-3.5 text-[#FFD302]" />
              {formatTimeDisplay(trip.departureTime)} →{' '}
              {formatTimeDisplay(computeEtaTime(trip.departureTime, trip.etaDurationMinutes))}
            </span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
              {vehicle.batteryRangeKm} km
            </span>
          </div>
        </div>
        {!inline && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Mobile 2-Step Progress Switch */}
      {!inline && (
        <div className="grid grid-cols-2 gap-1 px-4 pb-3">
          <button
            type="button"
            onClick={() => setMobileStep('seats')}
            className={`min-h-[34px] rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap px-2 ${
              mobileStep === 'seats'
                ? 'bg-[#FFD302] text-[#0B0F17]'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            1. {lang === 'my' ? 'ထိုင်ခုံရွေး' : 'Pick Seat'}
          </button>
          <button
            type="button"
            onClick={handleContinueToDetails}
            className={`min-h-[34px] rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap px-2 ${
              mobileStep === 'details'
                ? 'bg-[#FFD302] text-[#0B0F17]'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            2. {lang === 'my' ? 'အချက်အလက်' : 'Details'}
          </button>
        </div>
      )}
    </div>
  );

  const formBody = (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col flex-1 min-h-0 overflow-hidden"
    >
      {/* Scrollable Inner Area */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 sm:px-5 py-3.5 sm:py-4 space-y-4">
        {showSeats && (
          <div className="space-y-3.5">
            {inline && (
              <h4 className="font-display text-sm font-extrabold text-[#0B0F17]">
                {t.bookSeat.seatMapTitle}
              </h4>
            )}
            <SeatMap
              trip={trip}
              layout={vehicle.layout}
              bookings={bookings}
              selectedSeatIds={selectedSeatIds}
              lang={lang}
              t={t}
              onToggleSeat={handleToggleSeat}
            />
            {inline && summaryBlock}
          </div>
        )}

        {showDetails && formFields}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#CD0006]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Sticky Footer Action Bar */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-4 sm:px-5 py-3 pb-safe space-y-2.5">
        {!inline && mobileStep === 'seats' && (
          <>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 truncate">
                {selectedSeatIds.length === 0
                  ? t.bookSeat.noSeatSelected
                  : `${t.bookSeat.selectedSeats}: ${selectedCodesLabel}`}
              </span>
              <span className="font-mono text-sm font-extrabold text-[#0B0F17] tabular-nums whitespace-nowrap shrink-0">
                {formatMmk(totalFare)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleContinueToDetails}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD302] hover:bg-[#F2C600] text-[#0B0F17] text-sm font-extrabold transition-all active:scale-[0.99] shadow-sm cursor-pointer"
            >
              <span>
                {lang === 'my' ? 'ဆက်သွားမည်' : 'Continue to Details'}
                {totalFare > 0 ? ` · ${formatMmk(totalFare)}` : ''}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        )}

        {(inline || mobileStep === 'details') && (
          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-[#FFD302] hover:bg-[#F2C600] text-[#0B0F17] text-sm font-extrabold transition-all active:scale-[0.99] shadow-sm cursor-pointer"
          >
            {t.bookSeat.confirmBookingBtn}
            {totalFare > 0 ? ` · ${formatMmk(totalFare)}` : ''}
          </button>
        )}
      </div>
    </form>
  );

  if (inline) {
    return (
      <div className="rounded-3xl bg-white border border-slate-200/80 shadow-md shadow-slate-900/5 overflow-hidden flex flex-col">
        {headerBlock}
        {formBody}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B0F17]/70 backdrop-blur-xs animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.bookSeat.seatMapTitle}
    >
      <div className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl bg-white shadow-2xl overflow-hidden flex flex-col min-h-0 animate-sheet-up">
        <div className="mx-auto mt-2 mb-1.5 h-1.5 w-10 rounded-full bg-slate-300 shrink-0" />
        {headerBlock}
        {formBody}
      </div>
    </div>
  );
};
