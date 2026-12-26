import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FileText,
  Lock,
  ReceiptText,
  Tag,
  Unlock,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type {
  Booking,
  BookingStatus,
  Language,
  PaymentMethod,
  Trip,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  calculateSeatsTotal,
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getTripSeatCounts,
  getTripSeatManifest,
  toggleSeatLockIds,
} from '../utils/availability';
import { CarSeatIcon } from './CarSeatIcon';
import { SeatMap } from './SeatMap';
import type { AdminMutationResult } from './AdminFleetPanel';

interface AdminSeatSalesPanelProps {
  trips: Trip[];
  vehicles: Vehicle[];
  bookings: Booking[];
  initialTripId?: string | null;
  lang: Language;
  t: TranslationStrings;
  onUpdateTrip: (trip: Trip) => Promise<AdminMutationResult>;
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
  onConfirmPayment: (booking: Booking) => Promise<AdminMutationResult>;
  onUpdateBookingStatus: (booking: Booking, status: BookingStatus) => Promise<AdminMutationResult>;
  onInspectBooking?: (booking: Booking) => void;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'KBZPay', 'WavePay', 'AYA Pay'];

const INPUT_CLASS =
  'w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 text-sm focus:bg-white dark:focus:bg-slate-900 focus:border-[#FFCE00] focus:outline-none focus:ring-2 focus:ring-[#FFCE00]/40';

export const AdminSeatSalesPanel: React.FC<AdminSeatSalesPanelProps> = ({
  trips,
  vehicles,
  bookings,
  initialTripId,
  lang,
  t,
  onUpdateTrip,
  onAdminSellSeats,
  onConfirmPayment,
  onUpdateBookingStatus,
  onInspectBooking,
}) => {
  const sortedTrips = useMemo(
    () =>
      [...trips].sort((a, b) =>
        `${a.date} ${a.departureTime}`.localeCompare(`${b.date} ${b.departureTime}`)
      ),
    [trips]
  );

  const [selectedTripId, setSelectedTripId] = useState<string>(
    () => initialTripId || sortedTrips[0]?.id || ''
  );
  const [selectedAvailableIds, setSelectedAvailableIds] = useState<string[]>([]);
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);

  // Counter / Walk-in sale form state
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [pickupPoint, setPickupPoint] = useState('');
  const [dropoffPoint, setDropoffPoint] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paymentNote, setPaymentNote] = useState('');
  const [markAsPaid, setMarkAsPaid] = useState(true);

  // Trip pricing & status editor state
  const [frontPrice, setFrontPrice] = useState(38000);
  const [windowPrice, setWindowPrice] = useState(33000);
  const [middlePrice, setMiddlePrice] = useState(27000);
  const [tripActive, setTripActive] = useState(true);
  const [enableSeatLocking, setEnableSeatLocking] = useState(false);

  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (initialTripId && sortedTrips.some((tr) => tr.id === initialTripId)) {
      setSelectedTripId(initialTripId);
    }
  }, [initialTripId, sortedTrips]);

  const activeTrip = useMemo(
    () => sortedTrips.find((tr) => tr.id === selectedTripId) ?? sortedTrips[0] ?? null,
    [sortedTrips, selectedTripId]
  );

  const activeVehicle = useMemo(
    () => (activeTrip ? vehicles.find((v) => v.id === activeTrip.vehicleId) : undefined),
    [vehicles, activeTrip]
  );

  // Reset form defaults when switching trips
  useEffect(() => {
    setSelectedAvailableIds([]);
    setInspectedSeatId(null);
    setFeedback(null);
    if (!activeTrip) return;
    setFrontPrice(activeTrip.pricing.front);
    setWindowPrice(activeTrip.pricing.window);
    setMiddlePrice(activeTrip.pricing.middle);
    setTripActive(activeTrip.status !== 'cancelled');
    setPickupPoint(
      activeTrip.route === 'tgo-ygn'
        ? lang === 'my'
          ? 'တောင်ငူ ဘုရင့်နောင်ဂိတ်'
          : 'Taungoo Gate'
        : lang === 'my'
          ? 'ရန်ကုန် အောင်မင်္ဂလာ'
          : 'Yangon Aung Mingalar'
    );
    setDropoffPoint(
      activeTrip.route === 'tgo-ygn'
        ? lang === 'my'
          ? 'ရန်ကုန် အောင်မင်္ဂလာ'
          : 'Yangon Aung Mingalar'
        : lang === 'my'
          ? 'တောင်ငူ ဘုရင့်နောင်ဂိတ်'
          : 'Taungoo Gate'
    );
  }, [activeTrip?.id, lang]);

  const manifest = useMemo(() => {
    if (!activeTrip || !activeVehicle) return [];
    return getTripSeatManifest(activeTrip, activeVehicle.layout, bookings);
  }, [activeTrip, activeVehicle, bookings]);

  const counts = useMemo(() => {
    if (!activeTrip || !activeVehicle) {
      return { total: 0, booked: 0, locked: 0, available: 0 };
    }
    return getTripSeatCounts(activeTrip, activeVehicle.layout, bookings);
  }, [activeTrip, activeVehicle, bookings]);

  const inspectedEntry = useMemo(
    () => manifest.find((m) => m.seat.id === inspectedSeatId) ?? null,
    [manifest, inspectedSeatId]
  );

  const selectedTotalMmk = useMemo(() => {
    if (!activeTrip || !activeVehicle) return 0;
    return calculateSeatsTotal(selectedAvailableIds, activeVehicle.layout, activeTrip.pricing);
  }, [selectedAvailableIds, activeTrip, activeVehicle]);

  const handleToggleAvailableSeat = (seatId: string) => {
    setFeedback(null);
    setInspectedSeatId(seatId);
    setSelectedAvailableIds((prev) =>
      prev.includes(seatId) ? prev.filter((id) => id !== seatId) : [...prev, seatId]
    );
  };

  const handleLockOrUnlock = async (seatIds: string[], action: 'lock' | 'unlock') => {
    if (!activeTrip || seatIds.length === 0) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const nextLocked = toggleSeatLockIds(activeTrip.lockedSeatIds, seatIds, action);
      const res = await onUpdateTrip({
        ...activeTrip,
        lockedSeatIds: nextLocked,
      });
      if (!res.ok) {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not update seat lock.' });
        return;
      }
      setSelectedAvailableIds((prev) => prev.filter((id) => !seatIds.includes(id)));
      setFeedback({
        kind: 'ok',
        text:
          action === 'lock'
            ? lang === 'my'
              ? 'ရွေးထားသော ခုံများကို Lock (Hold) ပိတ်လိုက်ပါပြီ။'
              : `Locked ${seatIds.length} seat(s) for dispatch hold.`
            : lang === 'my'
              ? 'ထိုင်ခုံ Lock ကို ဖွင့်ပေးလိုက်ပါပြီ။'
              : `Unlocked ${seatIds.length} seat(s) for public sale.`,
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await onUpdateTrip({
        ...activeTrip,
        pricing: {
          front: Math.max(5000, Number(frontPrice) || activeTrip.pricing.front),
          window: Math.max(5000, Number(windowPrice) || activeTrip.pricing.window),
          middle: Math.max(5000, Number(middlePrice) || activeTrip.pricing.middle),
        },
        status: tripActive ? 'active' : 'cancelled',
      });
      setFeedback(
        res.ok
          ? {
              kind: 'ok',
              text:
                lang === 'my'
                  ? 'ထိုင်ခုံဈေးနှုန်းနှင့် ခရီးစဉ်အခြေအနေကို သိမ်းဆည်းပြီးပါပြီ။'
                  : 'Seat pricing & trip sale status saved across devices.',
            }
          : { kind: 'err', text: res.error ?? 'Failed to save pricing.' }
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleCounterSellSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) return;
    setFeedback(null);
    if (selectedAvailableIds.length === 0) {
      setFeedback({
        kind: 'err',
        text:
          lang === 'my'
            ? 'ရောင်းချမည့် ထိုင်ခုံကို ဘယ်ဘက်ကားပုံစံပေါ်တွင် ရွေးချယ်ပါ။'
            : 'Tap at least one available seat on the cabin map first.',
      });
      return;
    }
    if (!passengerName.trim() || passengerPhone.trim().length < 6) {
      setFeedback({
        kind: 'err',
        text:
          lang === 'my'
            ? 'ခရီးသည် အမည်နှင့် ဖုန်းနံပါတ် (အနည်းဆုံး ၆ လုံး) ထည့်သွင်းပါ။'
            : 'Enter passenger name and a valid phone number (at least 6 digits).',
      });
      return;
    }

    setBusyAction(true);
    try {
      const res = await onAdminSellSeats({
        trip: activeTrip,
        seatIds: selectedAvailableIds,
        passengerName: passengerName.trim(),
        passengerPhone: passengerPhone.trim(),
        pickupPoint: pickupPoint.trim() || 'Gate Pickup',
        dropoffPoint: dropoffPoint.trim() || 'Destination Gate',
        paymentMethod,
        paymentNote: paymentNote.trim() || 'Admin Counter Sale',
        markAsPaid,
      });

      if (!res.ok) {
        setFeedback({ kind: 'err', text: res.error ?? 'Could not sell seats.' });
        return;
      }

      setSelectedAvailableIds([]);
      setPassengerName('');
      setPassengerPhone('');
      setPaymentNote('');
      setFeedback({
        kind: 'ok',
        text:
          lang === 'my'
            ? 'ဂိတ်ကောင်တာ ထိုင်ခုံအရောင်း စာရင်းသွင်းပြီးပါပြီ။'
            : 'Counter seat sale confirmed and synced.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  if (sortedTrips.length === 0) {
    return (
      <div className="rounded-3xl bg-white dark:bg-slate-900 p-8 text-center shadow-sm border border-slate-100 dark:border-slate-800">
        <CarSeatIcon className="h-10 w-10 text-amber-500 mx-auto mb-3" />
        <p className="font-display text-base font-bold text-slate-900 dark:text-white">
          {lang === 'my' ? 'ထုတ်ပြန်ထားသော ခရီးစဉ် မရှိသေးပါ' : 'No published trips yet'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          {lang === 'my'
            ? 'ထိုင်ခုံရောင်းချရန် ခရီးစဉ်ထုတ်ပြန် (Trip Scheduler) မှ အရင်ထည့်သွင်းပါ။'
            : 'Publish a departure in Trip Scheduler first to sell or manage seats.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Horizontal UI-Kit Trip Selector Strip */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2">
              <span className="h-8 w-8 rounded-full bg-[#FFF5CC] dark:bg-yellow-950/50 text-amber-600 dark:text-[#FFCE00] flex items-center justify-center">
                <CarSeatIcon className="h-4 w-4" />
              </span>
              {lang === 'my' ? 'ခရီးစဉ်အလိုက် ထိုင်ခုံရောင်းချ / စီမံမည်' : 'Trip Seat Inventory & Counter Sales'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'my'
                ? 'ကားထိုင်ခုံ ဈေးနှုန်းပြင်ခြင်း၊ ခုံပိတ်/ဖွင့်ခြင်းနှင့် ဂိတ်ကောင်တာမှ တိုက်ရိုက်ရောင်းချခြင်းများ ပြုလုပ်နိုင်ပါသည်။'
                : 'Edit seat fares, lock VIP/phone holds, inspect occupants, or sell walk-in seats directly.'}
            </p>
          </div>
          {activeTrip && (
            <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
              <span className="rounded-xl bg-[#FFF6CC] dark:bg-yellow-950/40 text-[#1E2538] dark:text-[#FFCE00] px-3 py-1.5">
                {counts.available} {lang === 'my' ? 'လွတ်' : 'free'}
              </span>
              <span className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 px-3 py-1.5">
                {counts.booked} {lang === 'my' ? 'ရောင်းပြီး' : 'sold'}
              </span>
              {(enableSeatLocking || counts.locked > 0) && (
                <span className="rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1.5">
                  {counts.locked} {lang === 'my' ? 'ပိတ်' : 'locked'}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {sortedTrips.map((tr) => {
            const veh = vehicles.find((v) => v.id === tr.vehicleId);
            const c = veh
              ? getTripSeatCounts(tr, veh.layout, bookings)
              : { total: 4, booked: 0, locked: 0, available: 4 };
            const selected = activeTrip?.id === tr.id;
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => setSelectedTripId(tr.id)}
                className={`min-w-[205px] shrink-0 text-left rounded-2xl p-3 border transition-all cursor-pointer interactive-press ${
                  selected
                    ? 'bg-[#FFCE00] border-[#FFCE00] text-[#1E2538] shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-[#FFCE00]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {tr.date}
                  </span>
                  <span>{formatTimeDisplay(tr.departureTime)}</span>
                </div>
                <p className="font-display text-sm font-extrabold mt-1 truncate">
                  {getRouteLabel(tr.route, lang)}
                </p>
                <div className="mt-1 flex items-center justify-between text-[11px] opacity-80">
                  <span className="truncate">{veh?.name ?? tr.vehicleId}</span>
                  <span className="font-mono font-bold tabular-nums">
                    {c.booked}/{c.total}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-xs font-bold border ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {activeTrip && activeVehicle && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Interactive Admin Seat Map + Seat Manifest */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
                    {activeVehicle.model}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeVehicle.name} · {activeVehicle.plateNumber} · {activeVehicle.layout}
                  </p>
                </div>
                {activeTrip.status === 'cancelled' && (
                  <span className="rounded-lg bg-red-100 text-red-700 px-2.5 py-1 text-[11px] font-bold">
                    {lang === 'my' ? 'ရောင်းချမှု ပိတ်ထားသည်' : 'Sales Paused'}
                  </span>
                )}
              </div>

              <SeatMap
                trip={activeTrip}
                layout={activeVehicle.layout}
                bookings={bookings}
                selectedSeatIds={selectedAvailableIds}
                lang={lang}
                t={t}
                showLockedLegend={enableSeatLocking}
                onToggleSeat={handleToggleAvailableSeat}
              />

              {/* Optional Seat Locking Option (Hidden by default for clean dispatch flow) */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <Lock className="h-3.5 w-3.5 text-amber-600 dark:text-[#FFCE00]" />
                    {lang === 'my'
                      ? 'ထိုင်ခုံ ခေတ္တပိတ်ခြင်း (Optional Seat Lock)'
                      : 'Enable Seat Locking (Optional Hold)'}
                  </span>
                  <input
                    type="checkbox"
                    checked={enableSeatLocking}
                    onChange={(e) => setEnableSeatLocking(e.target.checked)}
                    className="h-4 w-4 accent-[#1E2538] rounded cursor-pointer"
                  />
                </label>

                {(enableSeatLocking || activeTrip.lockedSeatIds.length > 0) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {enableSeatLocking && (
                      <button
                        type="button"
                        disabled={busyAction || selectedAvailableIds.length === 0}
                        onClick={() => void handleLockOrUnlock(selectedAvailableIds, 'lock')}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-600 disabled:opacity-40 text-white px-3.5 text-xs font-bold cursor-pointer interactive-press"
                      >
                        <Lock className="h-3.5 w-3.5 text-[#FFCE00]" />
                        {lang === 'my'
                          ? `ရွေးထားခုံ ပိတ်မည် (${selectedAvailableIds.length})`
                          : `Lock Selected (${selectedAvailableIds.length})`}
                      </button>
                    )}
                    {activeTrip.lockedSeatIds.length > 0 && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleLockOrUnlock(activeTrip.lockedSeatIds, 'unlock')}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#FFF6CC] dark:bg-yellow-950/40 hover:bg-[#FFCE00] text-[#1E2538] dark:text-[#FFCE00] px-3.5 text-xs font-bold cursor-pointer interactive-press"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        {lang === 'my'
                          ? `ပိတ်ထားခုံ အားလုံးဖွင့်မည် (${activeTrip.lockedSeatIds.length})`
                          : `Unlock All (${activeTrip.lockedSeatIds.length})`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Complete Seat Roster (Booked / Locked / Available) */}
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-display text-sm font-extrabold text-[#1E2538] dark:text-white">
                  {lang === 'my' ? 'ထိုင်ခုံ တစ်ခုံချင်းစီ စာရင်း' : 'Seat-by-Seat Manifest'}
                </h3>
                <span className="text-[11px] font-semibold text-slate-400">
                  {manifest.length} {lang === 'my' ? 'ခုံ' : 'seats'}
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {manifest.map((entry) => {
                  const isPaid = entry.booking?.paymentStatus === 'paid';
                  return (
                    <div
                      key={entry.seat.id}
                      className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`h-9 w-9 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 ${
                            entry.state === 'booked'
                              ? 'bg-[#1E2538] text-[#FFCE00] dark:border dark:border-[#FFCE00]/45'
                              : entry.state === 'locked'
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                : 'bg-[#FFF6CC] dark:bg-yellow-950/40 text-[#1E2538] dark:text-[#FFCE00]'
                          }`}
                        >
                          {entry.seat.code}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {lang === 'my' ? entry.seat.labelMy : entry.seat.labelEn}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatMmk(entry.price)}
                            </span>
                          </div>
                          {entry.booking ? (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                              {entry.booking.passengerName} ({entry.booking.passengerPhone}) ·{' '}
                              <span className="font-mono font-bold">{entry.booking.referenceCode}</span>
                            </p>
                          ) : (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500">
                              {entry.state === 'locked'
                                ? lang === 'my'
                                  ? 'ဝန်ထမ်းမှ ခေတ္တပိတ်ထားသည်'
                                  : 'Locked / Hold by Dispatch'
                                : lang === 'my'
                                  ? 'ရောင်းချရန် အသင့်'
                                  : 'Available for sale'}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Quick Row Controls */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry.state === 'available' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleAvailableSeat(entry.seat.id)}
                              className="min-h-[32px] rounded-lg bg-[#FFCE00] hover:bg-yellow-300 px-2.5 text-[11px] font-extrabold text-[#1E2538] cursor-pointer"
                            >
                              {selectedAvailableIds.includes(entry.seat.id)
                                ? lang === 'my'
                                  ? 'ရွေးပြီး'
                                  : 'Selected'
                                : lang === 'my'
                                  ? 'ရောင်းရန်ရွေး'
                                  : 'Select'}
                            </button>
                            {enableSeatLocking && (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void handleLockOrUnlock([entry.seat.id], 'lock')}
                                title={lang === 'my' ? 'ခုံပိတ်မည်' : 'Lock seat'}
                                className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                              >
                                <Lock className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}

                        {entry.state === 'locked' && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleLockOrUnlock([entry.seat.id], 'unlock')}
                            className="min-h-[32px] inline-flex items-center gap-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 text-amber-900 dark:text-amber-300 px-2.5 text-[11px] font-bold cursor-pointer"
                          >
                            <Unlock className="h-3 w-3" />
                            {lang === 'my' ? 'ဖွင့်မည်' : 'Unlock'}
                          </button>
                        )}

                        {entry.state === 'booked' && entry.booking && (
                          <>
                            {!isPaid ? (
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => void onConfirmPayment(entry.booking!)}
                                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 text-[11px] font-bold cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {lang === 'my' ? 'ငွေအတည်ပြု' : 'Mark Paid'}
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-1 text-[10px] font-extrabold">
                                <BadgeCheck className="h-3 w-3" />
                                Paid
                              </span>
                            )}
                            {onInspectBooking && (
                              <button
                                type="button"
                                onClick={() => onInspectBooking(entry.booking!)}
                                title={isPaid ? t.ticket.receiptTitle : t.ticket.invoiceTitle}
                                className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                              >
                                {isPaid ? (
                                  <ReceiptText className="h-3.5 w-3.5" />
                                ) : (
                                  <FileText className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() =>
                                void onUpdateBookingStatus(entry.booking!, 'Cancelled')
                              }
                              title={lang === 'my' ? 'ဘိုကင်ပယ်ဖျက်ပြီး ခုံပြန်ဖွင့်မည်' : 'Cancel & release seat'}
                              className="h-8 w-8 rounded-lg bg-red-50 dark:bg-red-950/50 hover:bg-red-100 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Counter Walk-in Sale Form + Seat Price Manager */}
          <div className="lg:col-span-6 space-y-5">
            {/* 1. Direct Counter Walk-In Seat Sale */}
            <form
              onSubmit={handleCounterSellSubmit}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-9 w-9 rounded-xl bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
                    <UserPlus className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white">
                      {lang === 'my' ? 'ဂိတ်ကောင်တာမှ ထိုင်ခုံ တိုက်ရိုက်ရောင်းချရန်' : 'Sell Walk-in / Counter Seats'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {selectedAvailableIds.length === 0
                        ? lang === 'my'
                          ? 'ဘယ်ဘက်မှ အားနေသော ထိုင်ခုံကို နှိပ်ရွေးပါ'
                          : 'Tap available seats on the map to begin'
                        : `${lang === 'my' ? 'ရွေးထားခုံ' : 'Selected'}: ${selectedAvailableIds
                            .map((id) => manifest.find((m) => m.seat.id === id)?.seat.code ?? id)
                            .join(', ')} · ${formatMmk(selectedTotalMmk)}`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.bookSeat.passengerName} *
                  </label>
                  <input
                    type="text"
                    value={passengerName}
                    onChange={(e) => setPassengerName(e.target.value)}
                    placeholder={lang === 'my' ? 'ခရီးသည် အမည်' : 'Walk-in passenger name'}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.bookSeat.passengerPhone} *
                  </label>
                  <input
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
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.bookSeat.pickupPoint}
                  </label>
                  <input
                    type="text"
                    value={pickupPoint}
                    onChange={(e) => setPickupPoint(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.bookSeat.dropoffPoint}
                  </label>
                  <input
                    type="text"
                    value={dropoffPoint}
                    onChange={(e) => setDropoffPoint(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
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
                      className={`min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer interactive-press ${
                        paymentMethod === pm
                          ? 'bg-[#1E2538] dark:bg-[#FFCE00] text-[#FFCE00] dark:text-[#1E2538] border-[#1E2538] dark:border-[#FFCE00]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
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
                    ? 'ငွေလက်ခံပြီး (Paid Receipt ချက်ချင်းထုတ်ပေးမည်)'
                    : 'Mark as Paid immediately (issue Official Paid Receipt)'}
                </span>
              </label>

              <button
                type="submit"
                disabled={busyAction || selectedAvailableIds.length === 0}
                className="w-full min-h-[46px] rounded-2xl bg-[#FFCE00] hover:bg-yellow-300 disabled:opacity-45 text-[#1E2538] text-sm font-extrabold shadow-xs cursor-pointer interactive-press"
              >
                {lang === 'my' ? 'ထိုင်ခုံ ရောင်းချမှု အတည်ပြုမည်' : 'Sell Selected Seat(s)'}
                {selectedTotalMmk > 0 ? ` · ${formatMmk(selectedTotalMmk)}` : ''}
              </button>
            </form>

            {/* 2. Edit Seat Prices & Trip Sales Toggle */}
            <form
              onSubmit={handleSavePricing}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.08)] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-9 w-9 rounded-xl bg-[#FFF6CC] dark:bg-slate-800 text-amber-600 dark:text-[#FFCE00] flex items-center justify-center shrink-0">
                    <Tag className="h-4 w-4" />
                  </span>
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-[#1E2538] dark:text-white">
                    {lang === 'my' ? 'ထိုင်ခုံဈေးနှုန်းနှင့် အရောင်းအခြေအနေ ပြင်ဆင်ရန်' : 'Seat Pricing & Trip Sale Status'}
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.common.frontRow}
                  </label>
                  <input
                    type="number"
                    min={5000}
                    step={1000}
                    value={frontPrice}
                    onChange={(e) => setFrontPrice(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.common.windowSeat}
                  </label>
                  <input
                    type="number"
                    min={5000}
                    step={1000}
                    value={windowPrice}
                    onChange={(e) => setWindowPrice(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    {t.common.middleSeat}
                  </label>
                  <input
                    type="number"
                    min={5000}
                    step={1000}
                    value={middlePrice}
                    onChange={(e) => setMiddlePrice(Number(e.target.value))}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setTripActive((v) => !v)}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold cursor-pointer interactive-press ${
                    tripActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                  }`}
                >
                  {tripActive ? <Clock className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                  {tripActive
                    ? lang === 'my'
                      ? 'အရောင်းဖွင့်ထားသည် (Active)'
                      : 'Public Sales Open'
                    : lang === 'my'
                      ? 'အရောင်းပိတ်ထားသည် (Paused)'
                      : 'Public Sales Paused'}
                </button>

                <button
                  type="submit"
                  disabled={busyAction}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-[#FFCE00] dark:hover:bg-[#FFD93B] text-white dark:text-[#1E2538] px-5 text-xs sm:text-sm font-extrabold cursor-pointer interactive-press"
                >
                  <DollarSign className="h-4 w-4 text-[#FFCE00] dark:text-[#1E2538]" />
                  {lang === 'my' ? 'ဈေးနှုန်း သိမ်းမည်' : 'Save Seat Pricing'}
                </button>
              </div>
            </form>

            {inspectedEntry && (
              <div className="rounded-2xl bg-[#FFFDF5] dark:bg-slate-800/70 border border-[#FFCE00]/60 px-4 py-3 text-xs text-slate-700 dark:text-slate-200 flex items-center justify-between gap-3">
                <span>
                  <strong className="font-mono">{inspectedEntry.seat.code}</strong> ·{' '}
                  {lang === 'my' ? inspectedEntry.seat.labelMy : inspectedEntry.seat.labelEn} ·{' '}
                  <strong className="tabular-nums">{formatMmk(inspectedEntry.price)}</strong>
                </span>
                <span className="font-bold uppercase tracking-wide text-[10px]">
                  {inspectedEntry.state}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
