import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, X } from 'lucide-react';
import type { Booking, Language, Vehicle } from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  formatMmk,
  formatTimeDisplay,
  getRouteLabel,
  getSeatLayout,
} from '../utils/availability';
import { BrandLogo } from './BrandLogo';

interface TicketModalProps {
  booking: Booking | null;
  vehicle?: Vehicle;
  lang: Language;
  t: TranslationStrings;
  onClose: () => void;
}

export const TicketModal: React.FC<TicketModalProps> = ({
  booking,
  vehicle,
  lang,
  t,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!booking) return null;

  const seatCodes = (() => {
    if (booking.type === 'charter') return t.ticket.wholeCar;
    const layout = vehicle ? getSeatLayout(vehicle.layout) : [];
    return booking.seatIds
      .map((id) => layout.find((s) => s.id === id)?.code ?? id)
      .join(', ');
  })();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(booking.referenceCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B0F17]/70 backdrop-blur-xs p-0 sm:p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl overflow-hidden animate-sheet-up sm:animate-panel-in border border-slate-200 pb-safe">
        <div className="h-1.5 w-full ev-livery-stripe" />
        <div className="bg-[#0B0F17] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-[#FFD302] shrink-0" />
            <div>
              <h3 id="ticket-modal-title" className="font-display text-base font-extrabold leading-snug">
                {booking.type === 'charter'
                  ? t.ticket.charterConfirmedTitle
                  : t.ticket.confirmedTitle}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">Ever New EV Group</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between rounded-2xl bg-[#FFFBEB] border border-[#FFD302] px-4 py-3">
            <div>
              <p className="text-[11px] font-bold text-slate-600">
                {t.ticket.referenceCode}
              </p>
              <p className="font-mono text-lg font-extrabold text-[#0B0F17] tracking-wide">
                {booking.referenceCode}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B0F17] hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-[#FFD302] transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t.ticket.copied : t.ticket.copyBtn}
            </button>
          </div>

          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500">{t.ticket.route}</dt>
              <dd className="font-bold text-[#0B0F17] text-right">
                {getRouteLabel(booking.route, lang)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500">{t.ticket.schedule}</dt>
              <dd className="font-bold text-[#0B0F17] tabular-nums text-right">
                {booking.date} · {formatTimeDisplay(booking.time)}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500">{t.ticket.vehicle}</dt>
              <dd className="font-semibold text-[#0B0F17] text-right">
                {vehicle ? `${vehicle.model} (${vehicle.plateNumber})` : booking.vehicleId}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500">{t.ticket.seats}</dt>
              <dd className="font-extrabold text-[#CD0006] text-right">
                {seatCodes}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500">{t.ticket.passenger}</dt>
              <dd className="font-semibold text-[#0B0F17] text-right">
                {booking.passengerName} · {booking.passengerPhone}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500">{t.ticket.pickupDropoff}</dt>
              <dd className="font-medium text-slate-800 text-right max-w-[60%]">
                {booking.pickupPoint} → {booking.dropoffPoint}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5 gap-3">
              <dt className="text-slate-500">{t.ticket.payment}</dt>
              <dd className="font-medium text-slate-800 text-right">
                {booking.paymentMethod}
                {booking.paymentNote ? ` (${booking.paymentNote})` : ''}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-between pt-3 border-t border-dashed border-slate-300">
            <div className="flex items-center gap-2.5">
              <BrandLogo size="sm" />
              <span className="text-sm font-bold text-slate-600">{t.ticket.total}</span>
            </div>
            <span className="font-mono text-lg font-extrabold text-[#0B0F17] tabular-nums">
              {formatMmk(booking.totalFareMmk)}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-xl bg-[#FFD302] hover:bg-[#F2C600] text-[#0B0F17] text-sm font-extrabold transition-colors cursor-pointer"
          >
            {t.ticket.doneBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
