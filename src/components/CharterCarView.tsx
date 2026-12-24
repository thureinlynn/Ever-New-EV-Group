import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  Ban,
  BatteryCharging,
  CheckCircle2,
  ShieldCheck,
  Users,
  X,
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
  checkVehicleCharterAvailability,
  formatMmk,
  formatTimeDisplay,
  getRouteEndpoints,
  getRouteLabel,
  timesOverlap,
  VEHICLE_TURNAROUND_MINUTES,
} from '../utils/availability';
import { REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';
import { VehicleCardImage } from './VehicleCardImage';

interface CharterCarViewProps {
  route: RouteId;
  date: string;
  time: string;
  vehicles: Vehicle[];
  trips: Trip[];
  bookings: Booking[];
  currentUser?: UserProfile | null;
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
  }) => { ok: boolean; error?: string };
}

const PAYMENT_METHODS: PaymentMethod[] = ['KBZPay', 'WavePay', 'AYA Pay', 'Cash'];

export const CharterCarView: React.FC<CharterCarViewProps> = ({
  route,
  date,
  time,
  vehicles,
  trips,
  bookings,
  currentUser,
  lang,
  t,
  onChangeRoute,
  onChangeDate,
  onChangeTime,
  onRequireAuth,
  onConfirmCharterBooking,
}) => {
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [passengerName, setPassengerName] = useState(currentUser?.displayName ?? '');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('KBZPay');
  const [paymentNote, setPaymentNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const activeVehicles = useMemo(
    () => vehicles.filter((v) => v.active),
    [vehicles]
  );

  const availabilityRows = useMemo(() => {
    return activeVehicles.map((vehicle) => {
      const base = checkVehicleCharterAvailability(
        vehicle.id,
        date,
        time,
        trips,
        bookings
      );
      if (!base.available) return { vehicle, availability: base };
      // Also honor Spark-plan public conflict slots stored on cars/{carId}
      const slotConflict = (vehicle.activeSlots ?? []).find(
        (s) => s.date === date && timesOverlap(s.time, time, VEHICLE_TURNAROUND_MINUTES)
      );
      if (slotConflict) {
        return {
          vehicle,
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
      return { vehicle, availability: base };
    });
  }, [activeVehicles, date, time, trips, bookings]);

  const availableCount = availabilityRows.filter((r) => r.availability.available).length;
  const { from, to } = getRouteEndpoints(route, lang);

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
    setPickupPoint(
      route === 'tgo-ygn'
        ? lang === 'my'
          ? 'တောင်ငူ မြို့တွင်း / ဟိုတယ်'
          : 'Taungoo Door-to-Door Pickup'
        : lang === 'my'
          ? 'ရန်ကုန် လေဆိပ် / မြို့တွင်း'
          : 'Yangon Airport / City Address'
    );
    setDropoffPoint(
      route === 'tgo-ygn'
        ? lang === 'my'
          ? 'ရန်ကုန် လေဆိပ် / မြို့တွင်း'
          : 'Yangon Airport / City Address'
        : lang === 'my'
          ? 'တောင်ငူ မြို့တွင်း'
          : 'Taungoo City Address'
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;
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

    const res = onConfirmCharterBooking({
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
  };

  return (
    <div className="space-y-6 animate-view-in">
      {/* Clean Grab-Style Charter Header Card */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-5 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tracking-wide">
              {t.corridor.evExpress} · {t.ticket.wholeCar}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5 leading-[1.35]">
              {t.charter.heroTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
              {t.charter.heroSubtitle}
            </p>
          </div>
          <span className="self-start sm:self-center font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0 tabular-nums">
            {availableCount}/{activeVehicles.length} {t.common.available}
          </span>
        </div>

        {/* Simple Route + Date + Time Picker */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 flex items-center gap-2 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {t.charter.routeLabel}
              </span>
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate block">
                {from} → {to}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onChangeRoute(route === 'tgo-ygn' ? 'ygn-tgo' : 'tgo-ygn')}
              aria-label="Swap route"
              className="h-9 w-9 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 hover:border-emerald-300 flex items-center justify-center shrink-0 interactive-press cursor-pointer"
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
              type="date"
              value={date}
              onChange={(e) => e.target.value && onChangeDate(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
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
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50 transition-colors"
            />
          </div>
        </div>

        <div className="flex items-start sm:items-center gap-2 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
          <span>{t.charter.conflictNotice}</span>
        </div>
      </section>

      {/* Vehicle Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {availabilityRows.map(({ vehicle, availability }, idx) => {
          const isAvail = availability.available;
          const conflict = availability.conflict;
          const imgSrc = vehicle.photoUrl || vehicle.photoDataUrl || '';

          return (
            <article
              key={vehicle.id}
              style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
              className={`rounded-3xl bg-white dark:bg-slate-900 border overflow-hidden flex flex-col interactive-card animate-card-in ${
                isAvail
                  ? 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md'
                  : 'border-red-200/80 dark:border-red-900/70 bg-slate-50/60 dark:bg-slate-900/60'
              }`}
            >
              <div className="relative aspect-[16/9] bg-white dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 overflow-hidden">
                <VehicleCardImage
                  src={imgSrc}
                  alt={vehicle.model}
                  fallbackSrc={REAL_BZ3X_PHOTO}
                  className={`h-full w-full ${!isAvail ? 'grayscale-[40%] opacity-75' : ''}`}
                />
                <div className="absolute top-3 left-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold shadow-xs ${
                      isAvail
                        ? 'bg-emerald-600 text-white'
                        : 'bg-red-600 text-white'
                    }`}
                  >
                    {isAvail ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t.common.available}
                      </>
                    ) : (
                      <>
                        <Ban className="h-3.5 w-3.5" />
                        {t.common.unavailable}
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {vehicle.name} · {vehicle.plateNumber}
                  </p>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {vehicle.model}
                  </h2>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <BatteryCharging className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      {vehicle.batteryRangeKm} km
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {vehicle.layout}
                    </span>
                  </div>

                  {!isAvail && conflict && (
                    <div className="mt-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span className="font-semibold">
                        {conflict.kind === 'charter'
                          ? t.charter.blockedReasonCharter
                          : t.charter.blockedReasonTrip}{' '}
                        · {formatTimeDisplay(conflict.time)} ({conflict.referenceId})
                      </span>
                    </div>
                  )}

                  {isAvail && vehicle.features.length > 0 && (
                    <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                      {vehicle.features.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t.charter.flatRateLabel}
                    </span>
                    <span className="font-mono text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {formatMmk(vehicle.charterPriceMmk)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!isAvail}
                    onClick={() => openModal(vehicle)}
                    className={`min-h-[44px] rounded-xl px-5 py-2 text-sm font-bold interactive-press whitespace-nowrap ${
                      isAvail
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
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

      {/* Charter Booking Drawer / Modal */}
      {selectedVehicle && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="charter-modal-title"
        >
          <div className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col animate-sheet-up sm:animate-panel-in pb-safe">
            <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 px-5 py-4 shrink-0">
              <div>
                <h3 id="charter-modal-title" className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {t.charter.modalTitle}
                </h3>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5 tabular-nums">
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
              className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5"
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
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50"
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
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 tabular-nums focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50"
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
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50"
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
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t.bookSeat.paymentMethod}
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPaymentMethod(pm)}
                      className={`min-h-[38px] rounded-xl border text-xs font-bold interactive-press cursor-pointer ${
                        paymentMethod === pm
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
              </div>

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
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 dark:focus:ring-emerald-900/50"
                />
              </div>

              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  {t.charter.flatRateLabel}
                </span>
                <span className="font-mono text-base font-extrabold text-emerald-900 dark:text-emerald-200 tabular-nums">
                  {formatMmk(selectedVehicle.charterPriceMmk)}
                </span>
              </div>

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
                className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold interactive-press cursor-pointer shadow-sm"
              >
                {t.charter.confirmCharterBtn}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
