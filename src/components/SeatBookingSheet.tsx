import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  Clock,
  Loader2,
  X,
} from 'lucide-react';
import type {
  Booking,
  Language,
  PaymentMethod,
  Trip,
  UserProfile,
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
import { getDefaultRoutePoints } from '../data/routesConfig';
import { DEFAULT_PAYMENT_METHOD } from '../constants/payments';
import { isFirebaseConfigured } from '../services/firebase';
import { PaymentMethodSelector } from './PaymentMethodSelector';
import { SeatMap } from './SeatMap';

interface SeatBookingSheetProps {
  trip: Trip | null;
  vehicle?: Vehicle;
  bookings: Booking[];
  currentUser?: UserProfile | null;
  isOnline?: boolean;
  lang: Language;
  t: TranslationStrings;
  inline?: boolean;
  onClose: () => void;
  onRequireAuth?: (contextLabel?: string) => void;
  onConfirmBooking: (payload: {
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

type MobileStep = 'seats' | 'details';

export const SeatBookingSheet: React.FC<SeatBookingSheetProps> = ({
  trip,
  vehicle,
  bookings,
  currentUser,
  isOnline = true,
  lang,
  t,
  inline = false,
  onClose,
  onRequireAuth,
  onConfirmBooking,
}) => {
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [mobileStep, setMobileStep] = useState<MobileStep>('seats');
  const [passengerName, setPassengerName] = useState(currentUser?.displayName ?? '');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(DEFAULT_PAYMENT_METHOD);
  const [paymentNote, setPaymentNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setSelectedSeatIds([]);
    setMobileStep('seats');
    setErrorMsg('');
    if (currentUser?.displayName && !passengerName) {
      setPassengerName(currentUser.displayName);
    }
    if (trip) {
      const defaults = getDefaultRoutePoints(trip.route, lang, 'seat');
      setPickupPoint(defaults.pickup);
      setDropoffPoint(defaults.dropoff);
    }
  }, [trip?.id, lang]);

  if (!trip || !vehicle) return null;

  const isOfflineCloudBlock =
    !isOnline && isFirebaseConfigured && currentUser?.provider !== 'demo';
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
    if (!currentUser && onRequireAuth) {
      onRequireAuth(`${vehicle.model} · ${selectedCodesLabel}`);
      return;
    }
    setErrorMsg('');
    setMobileStep('details');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    if (!currentUser && onRequireAuth) {
      onRequireAuth(`${vehicle.model} · ${selectedCodesLabel || t.nav.book}`);
      return;
    }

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

    if (passengerPhone.trim().length < 6) {
      setErrorMsg(
        lang === 'my'
          ? 'ဖုန်းနံပါတ် အနည်းဆုံး ၆ လုံး ထည့်သွင်းပါ။'
          : 'Please enter a valid phone number (at least 6 digits).'
      );
      return;
    }

    const validation = canBookSeats(trip, selectedSeatIds, bookings, vehicle.layout);
    if (!validation.ok) {
      setErrorMsg(validation.reason ?? t.bookSeat.fillRequiredError);
      if (!inline) setMobileStep('seats');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onConfirmBooking({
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
    } finally {
      setSubmitting(false);
    }
  };

  const showSeats = inline || mobileStep === 'seats';
  const showDetails = inline || mobileStep === 'details';

  const summaryBlock = (
    <div className="rounded-2xl bg-[#1E2538] dark:bg-slate-800 border border-transparent dark:border-slate-700 text-white px-3.5 py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-400">
          {t.bookSeat.selectedSeats}
        </p>
        <p
          className={`${
            selectedSeatIds.length === 0
              ? 'text-xs leading-snug text-slate-200'
              : 'text-sm font-bold text-white'
          } mt-0.5`}
        >
          {selectedSeatIds.length === 0 ? t.bookSeat.noSeatSelected : selectedCodesLabel}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-[11px] font-medium text-slate-400">
          {t.bookSeat.totalFare}
        </p>
        <p className="font-mono text-base font-extrabold text-[#FFCE00] tabular-nums whitespace-nowrap">
          {formatMmk(totalFare)}
        </p>
      </div>
    </div>
  );

  const formFields = (
    <div className="space-y-3">
      {!inline && (
        <div className="flex items-center justify-between rounded-xl bg-[#FFF6CC] dark:bg-yellow-950/30 border border-[#FFCE00] dark:border-yellow-700/70 px-3 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-extrabold text-[#1E2538] dark:text-[#FFCE00]">{selectedCodesLabel}</span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="font-mono font-extrabold text-[#1E2538] dark:text-white tabular-nums">
              {formatMmk(totalFare)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileStep('seats')}
            className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-bold text-[#1E2538] dark:text-[#FFCE00] shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {lang === 'my' ? 'ခုံပြင်ရန်' : 'Change'}
          </button>
        </div>
      )}

      <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
        {t.bookSeat.passengerFormTitle}
      </h4>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="seat-passenger-name"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            {t.bookSeat.passengerName} *
          </label>
          <input
            id="seat-passenger-name"
            type="text"
            value={passengerName}
            onChange={(e) => setPassengerName(e.target.value)}
            placeholder={lang === 'my' ? 'ဥပမာ - ကိုမင်းထက်' : 'e.g. Ko Min Htet'}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:border-[#FFCE00] focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30 transition-colors"
          />
        </div>

        <div>
          <label
            htmlFor="seat-passenger-phone"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            {t.bookSeat.passengerPhone} *
          </label>
          <input
            id="seat-passenger-phone"
            type="tel"
            value={passengerPhone}
            onChange={(e) => setPassengerPhone(e.target.value)}
            placeholder="09-xxxxxxxxx"
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:border-[#FFCE00] focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30 tabular-nums transition-colors"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="seat-pickup"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            {t.bookSeat.pickupPoint} *
          </label>
          <input
            id="seat-pickup"
            type="text"
            value={pickupPoint}
            onChange={(e) => setPickupPoint(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:border-[#FFCE00] focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30 transition-colors"
          />
        </div>
        <div>
          <label
            htmlFor="seat-dropoff"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            {t.bookSeat.dropoffPoint} *
          </label>
          <input
            id="seat-dropoff"
            type="text"
            value={dropoffPoint}
            onChange={(e) => setDropoffPoint(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:border-[#FFCE00] focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30 transition-colors"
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
          htmlFor="seat-pay-note"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
        >
          {t.bookSeat.paymentNote}
        </label>
        <input
          id="seat-pay-note"
          type="text"
          value={paymentNote}
          onChange={(e) => setPaymentNote(e.target.value)}
          placeholder={lang === 'my' ? 'ငွေလွှဲနံပါတ် သို့မဟုတ် မှတ်ချက်' : 'Transaction ref or note'}
          className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:border-[#FFCE00] focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/30 transition-colors"
        />
      </div>
    </div>
  );

  const headerBlock = (
    <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
      <div className="px-4 sm:px-5 py-3 sm:py-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-bold text-[#D97706] dark:text-[#FFCE00] truncate">
            {getRouteLabel(trip.route, lang)} · {trip.date}
          </p>
          <h3 className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white mt-0.5 truncate">
            {vehicle.model}
          </h3>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Clock className="h-3.5 w-3.5 text-[#F59E0B] dark:text-[#FFCE00]" />
              {formatTimeDisplay(trip.departureTime)} →{' '}
              {formatTimeDisplay(computeEtaTime(trip.departureTime, trip.etaDurationMinutes))}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <BatteryCharging className="h-3.5 w-3.5 text-[#F59E0B] dark:text-[#FFCE00]" />
              {vehicle.batteryRangeKm} km
            </span>
          </div>
        </div>
        {!inline && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {!inline && (
        <div className="grid grid-cols-2 gap-1.5 px-4 pb-3">
          <button
            type="button"
            onClick={() => setMobileStep('seats')}
            className={`min-h-[34px] rounded-xl text-xs font-extrabold interactive-press cursor-pointer whitespace-nowrap px-2 ${
              mobileStep === 'seats'
                ? 'bg-[#FFCE00] text-[#1E2538]'
                : 'bg-[#F5F6FA] dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            1. {lang === 'my' ? 'ထိုင်ခုံရွေး' : 'Pick Seat'}
          </button>
          <button
            type="button"
            onClick={handleContinueToDetails}
            className={`min-h-[34px] rounded-xl text-xs font-extrabold interactive-press cursor-pointer whitespace-nowrap px-2 ${
              mobileStep === 'details'
                ? 'bg-[#FFCE00] text-[#1E2538]'
                : 'bg-[#F5F6FA] dark:bg-slate-800 text-slate-600 dark:text-slate-300'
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
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-4 sm:px-5 py-3.5 sm:py-4 space-y-4">
        {showSeats && (
          <div className="space-y-3.5">
            {inline && (
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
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
      </div>

      <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 py-3 pb-safe space-y-2.5">
        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!inline && mobileStep === 'seats' && (
          <>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300 truncate">
                {selectedSeatIds.length === 0
                  ? t.bookSeat.noSeatSelected
                  : `${t.bookSeat.selectedSeats}: ${selectedCodesLabel}`}
              </span>
              <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums whitespace-nowrap shrink-0">
                {formatMmk(totalFare)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleContinueToDetails}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] text-sm font-extrabold interactive-press shadow-sm cursor-pointer"
            >
              <span>
                {lang === 'my' ? 'ဆက်သွားမည်' : 'Continue to Details'}
                {totalFare > 0 ? ` · ${formatMmk(totalFare)}` : ''}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </>
        )}

        {isOfflineCloudBlock && (
          <div
            role="alert"
            data-testid="seat-offline-warning"
            className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {lang === 'my'
                ? 'အင်တာနက် ပြတ်တောက်နေပါသည် — Cloud ဘိုကင်တင်ရန် အွန်လိုင်းပြန်ချိတ်ပါ။'
                : 'You are offline — reconnect to submit your booking to Cloud dispatch.'}
            </span>
          </div>
        )}

        {(inline || mobileStep === 'details') && (
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center">
              {lang === 'my'
                ? 'Admin မှ လက်ခံအတည်ပြုပြီးမှသာ ဘိုကင်အတည်ဖြစ်ပါမည် (မတိုင်မီ Pending ဖြစ်နေပါမည်)။'
                : 'Your order stays Pending until Dispatch Admin accepts it.'}
            </p>
            <button
              type="submit"
              disabled={submitting || isOfflineCloudBlock}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] disabled:opacity-65 text-[#1E2538] text-sm font-extrabold interactive-press shadow-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {submitting
                  ? lang === 'my'
                    ? 'တင်သွင်းနေသည်...'
                    : 'Submitting...'
                  : `${t.bookSeat.confirmBookingBtn}${totalFare > 0 ? ` · ${formatMmk(totalFare)}` : ''}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </form>
  );

  if (inline) {
    return (
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col animate-panel-in">
        {headerBlock}
        {formBody}
      </div>
    );
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/55 dark:bg-slate-950/75 backdrop-blur-xs animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.bookSeat.seatMapTitle}
    >
      <div className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col min-h-0 animate-sheet-up">
        <div className="mx-auto mt-2 mb-1.5 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700 shrink-0" />
        {headerBlock}
        {formBody}
      </div>
    </div>,
    document.body
  );
};
