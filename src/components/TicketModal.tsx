import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Printer,
  ReceiptText,
  X,
} from 'lucide-react';
import type { Booking, Language, Vehicle } from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
} from '../utils/availability';
import { BrandLogo } from './BrandLogo';
import { DriverContactButtons } from './DriverContactButtons';

interface TicketModalProps {
  booking: Booking | null;
  vehicle?: Vehicle;
  mode?: 'pending' | 'confirmed' | 'detail';
  lang: Language;
  t: TranslationStrings;
  onClose: () => void;
}

function formatPaidTimestamp(iso?: string, lang: Language = 'en'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(lang === 'my' ? 'my-MM' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const TicketModal: React.FC<TicketModalProps> = ({
  booking,
  vehicle,
  mode = 'detail',
  lang,
  t,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!booking) return null;

  const isPaid = booking.paymentStatus === 'paid';
  const isPending = booking.status === 'Pending';
  const isCancelled = booking.status === 'Cancelled';
  const seatCodes = (() => {
    if (booking.type === 'charter') return t.ticket.wholeCar;
    const layout = vehicle ? getSeatLayout(vehicle.layout) : [];
    return booking.seatIds
      .map((id) => layout.find((s) => s.id === id)?.code ?? id)
      .join(', ');
  })();

  const headerTitle = isPending
    ? lang === 'my'
      ? 'ဘိုကင်တင်သွင်းပြီး (Pending)'
      : 'Booking Request · Pending'
    : isCancelled
      ? lang === 'my'
        ? 'ဘိုကင် ပယ်ဖျက်ထားသည်'
        : 'Booking Cancelled'
      : mode === 'confirmed'
        ? booking.type === 'charter'
          ? t.ticket.charterConfirmedTitle
          : t.ticket.confirmedTitle
        : isPaid
          ? t.ticket.receiptTitle
          : t.ticket.invoiceTitle;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(booking.referenceCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
    >
      <div className="w-full max-w-md max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col animate-sheet-up sm:animate-panel-in border border-slate-200 dark:border-slate-800 pb-safe">
        {/* Taxi UI Kit Ticket Header: Golden Hero (Paid) vs Charcoal Navy (Invoice/Pending) */}
        <div
          className={`px-5 py-4 flex items-center justify-between shrink-0 ${
            isPaid
              ? 'bg-[#FFCE00] text-[#1E2538]'
              : 'bg-[#1E2538] dark:bg-slate-950 text-white border-b-4 border-[#FFCE00]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${
                isPaid
                  ? 'bg-[#1E2538] text-[#FFCE00]'
                  : 'bg-[#FFCE00]/15 text-[#FFCE00]'
              }`}
            >
              {isPaid ? (
                <ReceiptText className="h-5 w-5" />
              ) : isPending ? (
                <Clock className="h-5 w-5" />
              ) : mode === 'confirmed' ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <FileText className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3
                id="ticket-modal-title"
                className="font-display text-base font-extrabold leading-snug"
              >
                {headerTitle}
              </h3>
              <p
                className={`text-xs mt-0.5 truncate ${
                  isPaid ? 'text-[#1E2538]/80 font-semibold' : 'text-slate-300'
                }`}
              >
                Ever New EV Group · {getRouteLabel(booking.route, lang)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className={`h-9 w-9 flex items-center justify-center rounded-xl cursor-pointer shrink-0 ${
              isPaid
                ? 'text-[#1E2538]/80 hover:text-[#1E2538] hover:bg-black/10'
                : 'text-white/80 hover:text-white hover:bg-white/15'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Reference & Mint Paid Pill Card */}
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
              isPaid
                ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                : 'bg-[#F5F6FA] dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t.ticket.referenceCode}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide ${
                    isPaid
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                  }`}
                >
                  {isPaid ? (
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
              <p className="font-mono text-lg font-extrabold text-[#1E2538] dark:text-white tracking-wide mt-0.5">
                {booking.referenceCode}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-[#FFCE00] dark:hover:bg-[#FFD93B] px-3 py-1.5 text-xs font-extrabold text-white dark:text-[#1E2538] interactive-press cursor-pointer shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t.ticket.copied : t.ticket.copyBtn}
            </button>
          </div>

          {/* Invoice / Receipt Line Items */}
          <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t.ticket.route}</dt>
              <dd className="font-bold text-[#1E2538] dark:text-white text-right">
                {getRouteLabel(booking.route, lang)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t.ticket.schedule}</dt>
              <dd className="font-bold text-[#1E2538] dark:text-white tabular-nums text-right">
                {booking.date} · {formatTimeDisplay(booking.time)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t.ticket.vehicle}</dt>
              <dd className="font-semibold text-[#1E2538] dark:text-slate-100 text-right">
                {vehicle ? `${vehicle.model} (${vehicle.plateNumber})` : booking.vehicleId}
              </dd>
            </div>
            {!isPending &&
              !isCancelled &&
              (booking.assignedDriverName || vehicle?.assignedDriverName || vehicle?.driverName) && (
                <div className="flex items-center justify-between py-2.5 gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">{t.common.driver}</dt>
                  <dd className="flex flex-wrap items-center justify-end gap-2 text-right">
                    <span className="font-semibold text-[#1E2538] dark:text-slate-100">
                      {booking.assignedDriverName ||
                        vehicle?.assignedDriverName ||
                        vehicle?.driverName}
                    </span>
                    <DriverContactButtons
                      compact
                      phone={booking.assignedDriverPhone || vehicle?.driverPhone}
                      viberNumber={booking.assignedDriverViber || vehicle?.driverViber}
                      driverName={
                        booking.assignedDriverName ||
                        vehicle?.assignedDriverName ||
                        vehicle?.driverName
                      }
                      lang={lang}
                    />
                  </dd>
                </div>
              )}
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t.ticket.seats}</dt>
              <dd className="font-extrabold text-[#D97706] dark:text-[#FFCE00] text-right">
                {seatCodes}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t.ticket.passenger}</dt>
              <dd className="font-semibold text-[#1E2538] dark:text-slate-100 text-right">
                {booking.passengerName} · {booking.passengerPhone}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t.ticket.pickupDropoff}</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-200 text-right max-w-[60%]">
                {booking.pickupPoint} → {booking.dropoffPoint}
              </dd>
            </div>
            <div className="flex items-start justify-between py-2.5 gap-3">
              <dt className="text-slate-500 dark:text-slate-400">{t.ticket.payment}</dt>
              <dd className="flex flex-col items-end gap-1 font-medium text-slate-800 dark:text-slate-200 text-right">
                <span>
                  {booking.paymentMethod}
                  {booking.paymentNote ? ` (${booking.paymentNote})` : ''}
                </span>
                {isPaid && (
                  <span
                    data-testid="receipt-payment-paid-badge"
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300"
                  >
                    <BadgeCheck className="h-3.5 w-3.5" />
                    {lang === 'my' ? 'ပေးချေပြီး (Paid)' : 'Paid'}
                  </span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500 dark:text-slate-400">
                {lang === 'my' ? 'ခရီးစဉ် အခြေအနေ' : 'Trip Status'}
              </dt>
              <dd className="text-right">
                {isPending ? (
                  <span
                    data-testid="ticket-status-pending"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/70 px-2.5 py-0.5 text-xs font-extrabold text-amber-800 dark:text-amber-300"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {lang === 'my'
                      ? 'Admin အတည်ပြုရန် စောင့်ဆိုင်းဆဲ (Pending)'
                      : 'Pending Admin Approval'}
                  </span>
                ) : (
                  <span className="font-bold text-[#1E2538] dark:text-white">
                    {booking.status}
                  </span>
                )}
              </dd>
            </div>
            {isPaid && booking.paidAt && (
              <div className="flex items-center justify-between py-2.5 gap-3">
                <dt className="text-slate-500 dark:text-slate-400">{t.ticket.paidAtLabel}</dt>
                <dd className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 text-right tabular-nums">
                  {formatPaidTimestamp(booking.paidAt, lang)}
                </dd>
              </div>
            )}
          </dl>

          {isPending ? (
            <div
              data-testid="call-ahead-confirm-notice"
              className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700/70 p-3.5 space-y-2.5 text-xs text-amber-950 dark:text-amber-100 leading-relaxed"
            >
              <div className="space-y-1">
                <p className="font-extrabold text-amber-900 dark:text-[#FFCE00]">
                  {lang === 'my'
                    ? 'Admin အတည်ပြုချက် စောင့်ဆိုင်းနေပါသည်'
                    : 'Waiting for Admin approval'}
                </p>
                <p className="text-amber-900/90 dark:text-amber-200">
                  {lang === 'my'
                    ? `သင့်ဘိုကင်သည် Pending အခြေအနေတွင် ရှိနေပါသေးသည်။ Dispatch Admin မှ လက်ခံအတည်ပြုပြီးမှသာ Orders ကဏ္ဍတွင် အတည်ပြုကြောင်း အကြောင်းကြားချက် ပေါ်လာပါမည်။ အမြန်အတည်ပြုလိုပါက ဘိုကင်ကုဒ် (${booking.referenceCode}) ဖြင့် ကြိုတင်ဖုန်းဆက်နိုင်ပါသည်။`
                    : `Your booking stays Pending until Dispatch Admin accepts it—no confirmation notification is sent yet. To confirm faster, call ahead with your reference code (${booking.referenceCode}).`}
                </p>
              </div>
              {(booking.assignedDriverPhone || vehicle?.driverPhone) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/80 dark:border-amber-800/60">
                  <span className="font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
                    {booking.assignedDriverName ||
                      vehicle?.assignedDriverName ||
                      vehicle?.driverName ||
                      (lang === 'my' ? 'တာဝန်ခံ / ယာဉ်မောင်း' : 'Dispatch / Driver')}
                    {' · '}
                    {booking.assignedDriverPhone || vehicle?.driverPhone}
                  </span>
                  <DriverContactButtons
                    compact
                    phone={booking.assignedDriverPhone || vehicle?.driverPhone}
                    viberNumber={booking.assignedDriverViber || vehicle?.driverViber}
                    driverName={
                      booking.assignedDriverName ||
                      vehicle?.assignedDriverName ||
                      vehicle?.driverName
                    }
                    lang={lang}
                  />
                </div>
              )}
            </div>
          ) : !isPaid ? (
            <div className="rounded-xl bg-[#FFF6CC]/80 dark:bg-amber-950/40 border border-[#FFCE00]/60 dark:border-amber-800/70 px-3.5 py-2.5 text-xs text-[#1E2538] dark:text-amber-200 leading-relaxed">
              {lang === 'my'
                ? 'ဤလွှာသည် ငွေတောင်းခံလွှာ (Invoice) ဖြစ်ပါသည်။ ဝန်ထမ်းမှ ငွေပေးချေမှုကို အတည်ပြုပြီးပါက တရားဝင် Paid ပြေစာအဖြစ် Ride History တွင် ပြောင်းလဲပြသပေးပါမည်။'
                : 'This document is an Invoice. Once staff confirms your payment, it converts into an official Paid Receipt inside your Ride History.'}
            </div>
          ) : null}

          {/* Perforated Ticket Tear Line with Side Notches */}
          <div className="relative flex items-center py-1" aria-hidden="true">
            <span className=" -ml-8 h-6 w-6 rounded-full bg-[#F5F6FA] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0" />
            <span className="flex-1 border-t-2 border-dashed border-slate-200 dark:border-slate-700 mx-2" />
            <span className=" -mr-8 h-6 w-6 rounded-full bg-[#F5F6FA] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0" />
          </div>

          {/* Total Fare */}
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="sm" />
              <div>
                <span className="text-sm font-bold text-[#1E2538] dark:text-slate-200 block">
                  {t.ticket.total}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                  {isPaid
                    ? lang === 'my'
                      ? 'ငွေပေးချေမှု အောင်မြင်သည်'
                      : 'Settled in full'
                    : lang === 'my'
                      ? 'ပေးချေရန် ကျသင့်ငွေ'
                      : 'Amount due'}
                </span>
              </div>
            </div>
            <span className="font-mono text-xl font-extrabold text-[#1E2538] dark:text-[#FFCE00] tabular-nums">
              {formatMmk(booking.totalFareMmk)}
            </span>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1E2538] hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border dark:border-slate-700 px-4 text-xs sm:text-sm font-bold text-white interactive-press cursor-pointer shrink-0"
            >
              <Printer className="h-4 w-4 text-[#FFCE00]" />
              {t.ticket.printBtn}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] rounded-xl bg-[#FFCE00] hover:bg-[#FFD93B] text-[#1E2538] text-sm font-extrabold interactive-press cursor-pointer shadow-xs"
            >
              {t.ticket.doneBtn}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
