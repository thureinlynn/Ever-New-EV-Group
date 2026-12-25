import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  FileText,
  History,
  KeyRound,
  ReceiptText,
  Ticket,
  UserRound,
} from 'lucide-react';
import type {
  Booking,
  BookingStatus,
  Language,
  UserProfile,
  Vehicle,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
} from '../utils/availability';
import { CarSeatIcon } from './CarSeatIcon';
import { VehicleCardImage } from './VehicleCardImage';
import { REAL_BZ3X_PHOTO } from '../utils/vehicleVisuals';

type BookingFilterTab = 'all' | 'active' | 'history';

interface OrdersViewProps {
  currentUser: UserProfile | null;
  bookings: Booking[];
  vehicles: Vehicle[];
  lang: Language;
  t: TranslationStrings;
  onSelectBooking: (booking: Booking) => void;
  onGoToBookSeat: () => void;
  onGoToCharter: () => void;
  onGoToSignIn: () => void;
}

const STATUS_BADGE: Record<BookingStatus, string> = {
  Pending:
    'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  Confirmed:
    'bg-yellow-50 dark:bg-yellow-950/50 text-amber-900 dark:text-[#FFCE00] border-yellow-300 dark:border-yellow-700/70',
  'Picked Up':
    'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  Completed:
    'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  Cancelled:
    'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70',
};

const PROGRESS_STEPS: { key: BookingStatus; labelEn: string; labelMy: string }[] = [
  { key: 'Pending', labelEn: 'Pending', labelMy: 'စောင့်ဆိုင်း' },
  { key: 'Confirmed', labelEn: 'Confirmed', labelMy: 'အတည်ပြုပြီး' },
  { key: 'Picked Up', labelEn: 'Picked Up', labelMy: 'ကြိုပြီး' },
  { key: 'Completed', labelEn: 'Completed', labelMy: 'ပြီးဆုံး' },
];

export const OrdersView: React.FC<OrdersViewProps> = ({
  currentUser,
  bookings,
  vehicles,
  lang,
  t,
  onSelectBooking,
  onGoToBookSeat,
  onGoToCharter,
  onGoToSignIn,
}) => {
  const [bookingTab, setBookingTab] = useState<BookingFilterTab>('all');
  const [copiedRef, setCopiedRef] = useState(false);

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) map.set(v.id, v);
    return map;
  }, [vehicles]);

  const myBookings = useMemo(() => {
    if (!currentUser) return [];
    const emailLower = currentUser.email.toLowerCase();
    return bookings
      .filter(
        (b) =>
          b.userId === currentUser.uid ||
          (b.userEmail && b.userEmail.toLowerCase() === emailLower)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [bookings, currentUser]);

  const activeBookingsList = useMemo(
    () =>
      myBookings.filter(
        (b) => b.status === 'Pending' || b.status === 'Confirmed' || b.status === 'Picked Up'
      ),
    [myBookings]
  );

  const rideHistoryList = useMemo(
    () =>
      myBookings.filter(
        (b) =>
          b.status === 'Completed' ||
          b.status === 'Cancelled' ||
          b.paymentStatus === 'paid'
      ),
    [myBookings]
  );

  const paidBookingsCount = useMemo(
    () => myBookings.filter((b) => b.paymentStatus === 'paid').length,
    [myBookings]
  );

  const visibleBookings = useMemo(() => {
    if (bookingTab === 'active') return activeBookingsList;
    if (bookingTab === 'history') return rideHistoryList;
    return myBookings;
  }, [bookingTab, activeBookingsList, rideHistoryList, myBookings]);

  const activeBooking = activeBookingsList[0] ?? null;
  const activeVehicle = activeBooking ? vehicleMap.get(activeBooking.vehicleId) : undefined;
  const activeStepIdx = activeBooking
    ? PROGRESS_STEPS.findIndex((s) => s.key === activeBooking.status)
    : -1;
  const activeSeatsLabel = activeBooking
    ? activeBooking.type === 'charter'
      ? t.ticket.wholeCar
      : activeBooking.seatIds
          .map((id) =>
            activeVehicle
              ? getSeatLayout(activeVehicle.layout).find((s) => s.id === id)?.code ?? id
              : id
          )
          .join(', ')
    : '';

  const copyBookingRef = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!currentUser) {
    return (
      <div className="max-w-xl mx-auto py-4 space-y-5 animate-view-in">
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.1)] overflow-hidden text-center">
          <div className="h-2 w-full bg-[#FFCE00]" />
          <div className="p-7 sm:p-9 space-y-4">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center">
              <ClipboardList className="h-8 w-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-extrabold text-[#1E2538] dark:text-white">
                {lang === 'my' ? 'ကျွန်ုပ်၏ အော်ဒါနှင့် မှတ်တမ်းများ' : 'My Orders & Ride History'}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                {lang === 'my'
                  ? 'လက်ရှိ ဘိုကင်အခြေအနေ၊ Invoice နှင့် Paid ပြေစာများကို ကြည့်ရှုရန် အကောင့်ဝင်ရောက်ပါ။'
                  : 'Sign in to track your live trip status, open booking invoices, and view paid receipts.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onGoToSignIn}
                className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-6 text-sm font-extrabold text-[#1E2538] interactive-press cursor-pointer shadow-xs"
              >
                <UserRound className="h-4 w-4" />
                {lang === 'my' ? 'အကောင့်ဝင် / ဖွင့်ရန်' : 'Sign In to View Orders'}
              </button>
              <button
                type="button"
                onClick={onGoToBookSeat}
                className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-700 px-5 text-sm font-bold text-white interactive-press cursor-pointer"
              >
                <CarSeatIcon className="h-4 w-4 text-[#FFCE00]" />
                {t.nav.book}
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-view-in">
      {/* Golden Hero Summary Banner */}
      <section className="rounded-3xl bg-[#FFCE00] text-[#1E2538] dark:bg-gradient-to-br dark:from-[#1E2538] dark:to-[#111827] dark:text-white border border-[#E5B800]/40 dark:border-slate-800 shadow-[0_14px_34px_-12px_rgba(30,37,56,0.18)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#1E2538]/75 dark:text-[#FFCE00]">
              <ClipboardList className="h-3.5 w-3.5" />
              {lang === 'my' ? 'အော်ဒါနှင့် ခရီးစဉ်များ' : 'Orders & Trips'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-0.5 leading-tight">
              {lang === 'my' ? 'ကျွန်ုပ်၏ ဘိုကင်အခြေအနေ' : 'My Orders'}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToBookSeat}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-[#FFCE00] dark:hover:bg-[#FFD93B] text-white dark:text-[#1E2538] px-3.5 text-xs font-extrabold interactive-press cursor-pointer"
            >
              <CarSeatIcon className="h-3.5 w-3.5 text-[#FFCE00] dark:text-[#1E2538]" />
              {t.nav.book}
            </button>
            <button
              type="button"
              onClick={onGoToCharter}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-white/80 hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700 text-[#1E2538] dark:text-white px-3.5 text-xs font-extrabold interactive-press cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {t.nav.charter}
            </button>
          </div>
        </div>

        {/* 3 Quick Order Metrics */}
        <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-[#1E2538]/15 dark:border-white/10">
          <div className="rounded-2xl bg-white/50 dark:bg-white/5 px-3 py-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
              {lang === 'my' ? 'စုစုပေါင်း' : 'Total Orders'}
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
              {myBookings.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white/50 dark:bg-white/5 px-3 py-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
              {lang === 'my' ? 'လက်ရှိခရီး' : 'Active'}
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
              {activeBookingsList.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white/50 dark:bg-white/5 px-3 py-2.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#1E2538]/70 dark:text-slate-400">
              {lang === 'my' ? 'Paid ပြေစာ' : 'Paid'}
            </p>
            <p className="font-mono text-lg font-extrabold tabular-nums mt-0.5">
              {paidBookingsCount}
            </p>
          </div>
        </div>
      </section>

      {/* Current Active Booking Status Card */}
      {activeBooking ? (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-[#FFCE00]/70 dark:border-slate-800 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.1)] p-5 sm:p-6 space-y-4 animate-card-in">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative h-16 w-24 sm:h-20 sm:w-28 rounded-2xl overflow-hidden bg-[#F5F6FA] dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0 shadow-xs">
                <VehicleCardImage
                  src={activeVehicle?.photoUrl || activeVehicle?.photoDataUrl || ''}
                  alt={activeVehicle?.model ?? 'EV Taxi'}
                  fallbackSrc={REAL_BZ3X_PHOTO}
                  className="h-full w-full"
                />
                {activeVehicle?.plateNumber && (
                  <span className="absolute bottom-1 inset-x-1 text-center truncate font-mono text-[8px] sm:text-[9px] font-extrabold bg-[#1E2538]/85 text-[#FFCE00] rounded-md px-1 py-0.5 leading-none">
                    {activeVehicle.plateNumber}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#D97706] dark:text-[#FFCE00]">
                    {lang === 'my' ? 'လက်ရှိ ခရီးစဉ် အခြေအနေ' : 'Current Order Status'}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      activeBooking.paymentStatus === 'paid'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                    }`}
                  >
                    {activeBooking.paymentStatus === 'paid' ? (
                      <>
                        <BadgeCheck className="h-3 w-3" />
                        {t.ticket.statusPaid}
                      </>
                    ) : (
                      <>
                        <Clock className="h-3 w-3" />
                        {t.ticket.statusUnpaid}
                      </>
                    )}
                  </span>
                </div>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[#1E2538] dark:text-white mt-0.5 leading-snug">
                  {getRouteLabel(activeBooking.route, lang)}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
                  {activeBooking.date} · {formatTimeDisplay(activeBooking.time)} ·{' '}
                  {activeVehicle?.model ?? activeBooking.vehicleId}
                </p>
                <p className="text-[11px] font-bold text-[#1E2538] dark:text-slate-200 mt-0.5 truncate">
                  {activeSeatsLabel}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => copyBookingRef(activeBooking.referenceCode)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#F5F6FA] dark:bg-slate-800 hover:bg-[#FFF6CC] dark:hover:bg-slate-700 px-3 py-1.5 font-mono text-xs font-extrabold text-[#1E2538] dark:text-white shrink-0 interactive-press cursor-pointer"
            >
              {copiedRef ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {activeBooking.referenceCode}
            </button>
          </div>
          <div className="sm:hidden flex items-center justify-between gap-2 -mt-1">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t.ticket.referenceCode}
            </span>
            <button
              type="button"
              onClick={() => copyBookingRef(activeBooking.referenceCode)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F5F6FA] dark:bg-slate-800 px-2.5 py-1 font-mono text-[11px] font-extrabold text-[#1E2538] dark:text-white cursor-pointer"
            >
              {copiedRef ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              {activeBooking.referenceCode}
            </button>
          </div>

          {/* 4-Step Live Status Progress */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            {PROGRESS_STEPS.map((st, idx) => {
              const done = idx <= activeStepIdx;
              return (
                <div key={st.key} className="space-y-1.5">
                  <div
                    className={`h-2 rounded-full transition-colors ${
                      done ? 'bg-[#FFCE00]' : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  />
                  <p
                    className={`text-[10px] sm:text-[11px] font-bold leading-tight ${
                      done ? 'text-[#1E2538] dark:text-white' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {lang === 'my' ? st.labelMy : st.labelEn}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
              <CheckCircle2 className="h-4 w-4 text-[#F59E0B] dark:text-[#FFCE00]" />
              {activeBooking.status} · {activeBooking.paymentMethod}
            </span>
            <div className="flex items-center gap-3">
              <span className="font-mono text-base font-extrabold text-[#1E2538] dark:text-white tabular-nums">
                {formatMmk(activeBooking.totalFareMmk)}
              </span>
              <button
                type="button"
                onClick={() => onSelectBooking(activeBooking)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] px-3.5 py-2 text-xs font-extrabold text-[#1E2538] interactive-press cursor-pointer shadow-2xs"
              >
                {activeBooking.paymentStatus === 'paid' ? (
                  <>
                    <ReceiptText className="h-3.5 w-3.5" />
                    {lang === 'my' ? 'ပြေစာကြည့်ရန်' : 'View Receipt'}
                  </>
                ) : (
                  <>
                    <FileText className="h-3.5 w-3.5" />
                    {lang === 'my' ? 'Invoice ကြည့်ရန်' : 'View Invoice'}
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center">
            <CarSeatIcon className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white">
              {lang === 'my' ? 'လက်ရှိ အော်ဒါ မရှိသေးပါ' : 'No active order right now'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {lang === 'my'
                ? 'ထိုင်ခုံ သို့မဟုတ် ကားအပြည့် စင်းလုံးငှား မှာယူပြီး ဤနေရာတွင် အချိန်နှင့်တပြေးညီ ခြေရာခံပါ။'
                : 'Book a seat or private charter to track pickup status live right here.'}
            </p>
          </div>
        </section>
      )}

      {/* My Bookings & Ride History (Mini Shortcut + Full Filterable List) */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.09)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-extrabold text-[#1E2538] dark:text-white flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-full bg-[#FFF6CC] dark:bg-[#FFCE00]/15 text-[#1E2538] dark:text-[#FFCE00] flex items-center justify-center shrink-0">
              <Ticket className="h-4 w-4" />
            </span>
            {lang === 'my' ? 'ကျွန်ုပ်၏ ဘိုကင်နှင့် ပြေစာများ' : 'My Bookings & Ride History'}
          </h2>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'my'
              ? 'Invoice / ပြေစာ ကြည့်ရန် နှိပ်ပါ'
              : 'Tap any booking for Invoice or Receipt'}
          </p>
        </div>

        {/* All / Active / Ride History Filter Pills */}
        <div
          role="tablist"
          aria-label="Booking history filter"
          className="grid grid-cols-3 gap-1 bg-[#F5F6FA] dark:bg-slate-800 p-1 rounded-xl"
        >
          {(
            [
              ['all', lang === 'my' ? 'အားလုံး' : 'All', myBookings.length],
              ['active', lang === 'my' ? 'လက်ရှိ' : 'Active', activeBookingsList.length],
              ['history', lang === 'my' ? 'မှတ်တမ်း' : 'Ride History', rideHistoryList.length],
            ] as [BookingFilterTab, string, number][]
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={bookingTab === key}
              onClick={() => setBookingTab(key)}
              className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-extrabold interactive-press cursor-pointer ${
                bookingTab === key
                  ? key === 'history'
                    ? 'bg-[#FFCE00] text-[#1E2538] shadow-xs'
                    : 'bg-[#1E2538] dark:bg-[#FFCE00] text-white dark:text-[#1E2538] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#1E2538] dark:hover:text-white'
              }`}
            >
              {key === 'history' && <History className="h-3.5 w-3.5 hidden sm:inline" />}
              <span>{label}</span>
              <span className="tabular-nums opacity-80">({count})</span>
            </button>
          ))}
        </div>

        {visibleBookings.length === 0 ? (
          <div className="rounded-2xl bg-[#F5F6FA] dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center">
            <Calendar className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {bookingTab === 'history'
                ? lang === 'my'
                  ? 'ပြီးစီးပြီးသား သို့မဟုတ် ငွေရှင်းပြီးသား ခရီးစဉ် မရှိသေးပါ'
                  : 'No completed or paid rides in history yet'
                : lang === 'my'
                  ? 'လက်ရှိ ဘိုကင်မှတ်တမ်း မရှိသေးပါ'
                  : 'No bookings linked to this account yet'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleBookings.map((booking) => {
              const veh = vehicleMap.get(booking.vehicleId);
              const isPaid = booking.paymentStatus === 'paid';
              const seatsLabel =
                booking.type === 'charter'
                  ? t.ticket.wholeCar
                  : booking.seatIds
                      .map((id) =>
                        veh
                          ? getSeatLayout(veh.layout).find((s) => s.id === id)?.code ?? id
                          : id
                      )
                      .join(', ');

              return (
                <button
                  key={booking.id}
                  type="button"
                  onClick={() => onSelectBooking(booking)}
                  aria-label={`${booking.referenceCode} ${getRouteLabel(booking.route, lang)} — ${
                    isPaid ? t.ticket.receiptTitle : t.ticket.invoiceTitle
                  }`}
                  className={`w-full text-left rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-card cursor-pointer transition-colors ${
                    isPaid
                      ? 'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/35 dark:bg-emerald-950/20 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/35'
                      : 'border-slate-200/80 dark:border-slate-800 bg-[#F5F6FA]/70 dark:bg-slate-800/40 hover:border-[#FFCE00]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#1E2538] dark:text-white">
                        {booking.referenceCode}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[booking.status]}`}
                      >
                        {booking.status}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          isPaid
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                        }`}
                      >
                        {isPaid ? (
                          <>
                            <BadgeCheck className="h-3 w-3" />
                            {lang === 'my' ? 'Paid ပြေစာ' : 'Paid Receipt'}
                          </>
                        ) : (
                          <>
                            <FileText className="h-3 w-3" />
                            {lang === 'my' ? 'Invoice · ငွေရှင်းရန်' : 'Invoice · Pay Pending'}
                          </>
                        )}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-[#1E2538] dark:text-slate-100">
                      {getRouteLabel(booking.route, lang)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {booking.date} · {formatTimeDisplay(booking.time)} ·{' '}
                      {veh?.model ?? booking.vehicleId} · {seatsLabel}
                    </p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="sm:text-right">
                      <span className="font-mono text-sm font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums block">
                        {formatMmk(booking.totalFareMmk)}
                      </span>
                      <span className="block text-[11px] text-slate-400 dark:text-slate-500">
                        {booking.paymentMethod}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1E2538] dark:text-[#FFCE00]">
                      {isPaid
                        ? lang === 'my'
                          ? 'ပြေစာဖွင့်မည်'
                          : 'View Receipt'
                        : lang === 'my'
                          ? 'Invoice ဖွင့်မည်'
                          : 'View Invoice'}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
