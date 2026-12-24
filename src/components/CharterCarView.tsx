import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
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
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  checkVehicleCharterAvailability,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
} from '../utils/availability';
import { RouteCorridorBar } from './RouteCorridorBar';
import { VehicleCardImage } from './VehicleCardImage';

interface CharterCarViewProps {
  route: RouteId;
  date: string;
  time: string;
  vehicles: Vehicle[];
  trips: Trip[];
  bookings: Booking[];
  lang: Language;
  t: TranslationStrings;
  onChangeRoute: (route: RouteId) => void;
  onChangeDate: (date: string) => void;
  onChangeTime: (time: string) => void;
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
  lang,
  t,
  onChangeRoute,
  onChangeDate,
  onChangeTime,
  onConfirmCharterBooking,
}) => {
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [passengerName, setPassengerName] = useState('');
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
    return activeVehicles.map((vehicle) => ({
      vehicle,
      availability: checkVehicleCharterAvailability(
        vehicle.id,
        date,
        time,
        trips,
        bookings
      ),
    }));
  }, [activeVehicles, date, time, trips, bookings]);

  const availableCount = availabilityRows.filter((r) => r.availability.available).length;

  const openModal = (vehicle: Vehicle) => {
    setErrorMsg('');
    setSelectedVehicle(vehicle);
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
    <div className="space-y-6">
      <RouteCorridorBar
        route={route}
        lang={lang}
        t={t}
        showHeroCar={false}
        onSwapRoute={() =>
          onChangeRoute(route === 'tgo-ygn' ? 'ygn-tgo' : 'tgo-ygn')
        }
      />

      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B0F17] [text-wrap:balance]">
          {t.charter.heroTitle}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-2xl leading-relaxed">
          {t.charter.heroSubtitle}
        </p>
      </div>

      {/* Charter Filter Dock */}
      <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label
            htmlFor="charter-route"
            className="block text-xs font-bold text-slate-600 mb-1.5"
          >
            {t.charter.routeLabel}
          </label>
          <select
            id="charter-route"
            value={route}
            onChange={(e) => onChangeRoute(e.target.value as RouteId)}
            className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3.5 font-bold text-[#0B0F17] focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60 transition-colors"
          >
            <option value="tgo-ygn">{getRouteLabel('tgo-ygn', lang)}</option>
            <option value="ygn-tgo">{getRouteLabel('ygn-tgo', lang)}</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="charter-date"
            className="block text-xs font-bold text-slate-600 mb-1.5"
          >
            {t.charter.dateLabel}
          </label>
          <input
            id="charter-date"
            type="date"
            value={date}
            onChange={(e) => e.target.value && onChangeDate(e.target.value)}
            className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3.5 font-bold text-[#0B0F17] tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60 transition-colors"
          />
        </div>

        <div>
          <label
            htmlFor="charter-time"
            className="block text-xs font-bold text-slate-600 mb-1.5"
          >
            {t.charter.timeLabel}
          </label>
          <input
            id="charter-time"
            type="time"
            value={time}
            onChange={(e) => e.target.value && onChangeTime(e.target.value)}
            className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3.5 font-bold text-[#0B0F17] tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60 transition-colors"
          />
        </div>
      </div>

      {/* Conflict Guard Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl bg-[#0B0F17] text-white px-4 py-3 text-xs">
        <div className="flex items-start sm:items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 text-[#FFD302] shrink-0 mt-0.5 sm:mt-0" />
          <span className="text-slate-200">{t.charter.conflictNotice}</span>
        </div>
        <span className="font-mono font-extrabold text-[#0B0F17] bg-[#FFD302] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 tabular-nums self-start sm:self-auto">
          {availableCount}/{activeVehicles.length} {t.common.available}
        </span>
      </div>

      {/* Vehicle Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {availabilityRows.map(({ vehicle, availability }) => {
          const isAvail = availability.available;
          const conflict = availability.conflict;

          return (
            <article
              key={vehicle.id}
              className={`rounded-3xl bg-white border overflow-hidden flex flex-col transition-all duration-200 ${
                isAvail
                  ? 'border-slate-200/90 hover:border-[#0B0F17]/40 hover:shadow-md'
                  : 'border-red-200 bg-slate-50/60'
              }`}
            >
              <div className="relative aspect-[16/9] bg-white border-b border-slate-100 overflow-hidden">
                <VehicleCardImage
                  src={vehicle.photoUrl}
                  alt={vehicle.model}
                  className={`h-full w-full ${!isAvail ? 'grayscale-[50%] opacity-75' : ''}`}
                />
                <div className="absolute top-3 left-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold shadow-xs ${
                      isAvail
                        ? 'bg-[#0B0F17] text-[#FFD302]'
                        : 'bg-[#CD0006] text-white'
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
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500 font-semibold">
                        {vehicle.name} · {vehicle.plateNumber}
                      </p>
                      <h2 className="font-display text-lg font-extrabold text-[#0B0F17] mt-0.5">
                        {vehicle.model}
                      </h2>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 font-medium tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <BatteryCharging className="h-3.5 w-3.5 text-[#0B0F17]" />
                      {vehicle.batteryRangeKm} km
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {vehicle.layout}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span>{vehicle.color}</span>
                  </div>

                  {!isAvail && conflict && (
                    <div className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-[#990005] flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 text-[#CD0006] shrink-0" />
                      <span className="font-semibold">
                        {conflict.kind === 'charter'
                          ? t.charter.blockedReasonCharter
                          : t.charter.blockedReasonTrip}{' '}
                        · {formatTimeDisplay(conflict.time)} ({conflict.referenceId})
                      </span>
                    </div>
                  )}

                  {isAvail && (
                    <p className="mt-3 text-xs text-slate-500 leading-relaxed">
                      {vehicle.features.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-[11px] font-medium text-slate-500">
                      {t.charter.flatRateLabel}
                    </span>
                    <span className="font-mono text-lg font-extrabold text-[#0B0F17] tabular-nums">
                      {formatMmk(vehicle.charterPriceMmk)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!isAvail}
                    onClick={() => openModal(vehicle)}
                    className={`min-h-[44px] rounded-xl px-5 py-2 text-sm font-extrabold transition-all whitespace-nowrap active:scale-[0.98] ${
                      isAvail
                        ? 'bg-[#FFD302] hover:bg-[#F2C600] text-[#0B0F17] cursor-pointer shadow-xs'
                        : 'bg-slate-200 text-slate-500 cursor-not-allowed'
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B0F17]/65 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="charter-modal-title"
        >
          <div className="w-full max-w-lg max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-sheet-up sm:animate-panel-in pb-safe">
            <div className="h-1.5 w-full ev-livery-stripe shrink-0" />
            <div className="bg-[#0B0F17] text-white flex items-start justify-between gap-3 px-5 py-4">
              <div>
                <h3 id="charter-modal-title" className="font-display text-base font-extrabold">
                  {t.charter.modalTitle}
                </h3>
                <p className="text-xs text-[#FFD302] font-semibold mt-0.5 tabular-nums">
                  {selectedVehicle.model} · {getRouteLabel(route, lang)} · {date}{' '}
                  {formatTimeDisplay(time)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVehicle(null)}
                aria-label={t.common.close}
                className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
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
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    {t.bookSeat.passengerName} *
                  </label>
                  <input
                    id="charter-name"
                    type="text"
                    value={passengerName}
                    onChange={(e) => setPassengerName(e.target.value)}
                    placeholder={lang === 'my' ? 'အမည် သို့မဟုတ် ကုမ္ပဏီ' : 'Full name or company'}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  />
                </div>
                <div>
                  <label
                    htmlFor="charter-phone"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    {t.bookSeat.passengerPhone} *
                  </label>
                  <input
                    id="charter-phone"
                    type="tel"
                    value={passengerPhone}
                    onChange={(e) => setPassengerPhone(e.target.value)}
                    placeholder="09-xxxxxxxxx"
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 tabular-nums focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="charter-pickup"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  {t.bookSeat.pickupPoint} *
                </label>
                <input
                  id="charter-pickup"
                  type="text"
                  value={pickupPoint}
                  onChange={(e) => setPickupPoint(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
              </div>

              <div>
                <label
                  htmlFor="charter-dropoff"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  {t.bookSeat.dropoffPoint} *
                </label>
                <input
                  id="charter-dropoff"
                  type="text"
                  value={dropoffPoint}
                  onChange={(e) => setDropoffPoint(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t.bookSeat.paymentMethod}
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPaymentMethod(pm)}
                      className={`min-h-[38px] rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        paymentMethod === pm
                          ? 'bg-[#0B0F17] text-[#FFD302] border-[#0B0F17]'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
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
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  {t.bookSeat.paymentNote}
                </label>
                <input
                  id="charter-note"
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F6F7F9] px-3 focus:bg-white focus:border-[#0B0F17] focus:outline-none focus:ring-2 focus:ring-[#FFD302]/60"
                />
              </div>

              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FFD302]/70 px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B0F17]">
                  {t.charter.flatRateLabel}
                </span>
                <span className="font-mono text-base font-extrabold text-[#0B0F17] tabular-nums">
                  {formatMmk(selectedVehicle.charterPriceMmk)}
                </span>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-[#CD0006]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#FFD302] hover:bg-[#F2C600] text-[#0B0F17] text-sm font-extrabold transition-all active:scale-[0.99] cursor-pointer shadow-sm"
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
