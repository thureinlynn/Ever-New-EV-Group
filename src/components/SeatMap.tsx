import React from 'react';
import { Check, Lock, UserRound, XCircle } from 'lucide-react';
import type {
  Booking,
  Language,
  SeatLayoutType,
  Trip,
} from '../types';
import type { TranslationStrings } from '../i18n/translations';
import {
  formatMmk,
  getSeatLayout,
  getSeatPrice,
  getSeatState,
} from '../utils/availability';

interface SeatMapProps {
  trip: Trip;
  layout: SeatLayoutType;
  bookings: Booking[];
  selectedSeatIds: string[];
  lang: Language;
  t: TranslationStrings;
  onToggleSeat: (seatId: string) => void;
}

export const SeatMap: React.FC<SeatMapProps> = ({
  trip,
  layout,
  bookings,
  selectedSeatIds,
  lang,
  t,
  onToggleSeat,
}) => {
  const seats = getSeatLayout(layout);
  const rows = layout === '5-seater' ? [0, 1] : [0, 1, 2];

  const getCompactTierLabel = (tier: 'front' | 'window' | 'middle') => {
    if (lang === 'my') {
      if (tier === 'front') return 'ရှေ့ခုံ';
      if (tier === 'window') return 'ပြတင်း';
      return 'အလယ်';
    }
    if (tier === 'front') return 'Front';
    if (tier === 'window') return 'Window';
    return 'Middle';
  };

  const renderSeatButton = (seatId: string) => {
    const seat = seats.find((s) => s.id === seatId);
    if (!seat) return null;

    const state = getSeatState(seat.id, trip, bookings, selectedSeatIds);
    const price = getSeatPrice(seat, trip.pricing);
    const isInteractive = state === 'available' || state === 'selected';

    const stateStyles =
      state === 'selected'
        ? 'bg-[#FFD302] text-[#0B0F17] border-[#0B0F17] shadow-sm ring-2 ring-[#FFD302]/50'
        : state === 'booked'
          ? 'bg-slate-200/90 text-slate-500 border-slate-300 cursor-not-allowed'
          : state === 'locked'
            ? 'bg-red-50 text-[#CD0006] border-red-200 cursor-not-allowed'
            : 'bg-white text-[#0B0F17] border-slate-200 hover:border-[#0B0F17] hover:bg-[#FFD302]/12 cursor-pointer';

    const statusIcon =
      state === 'selected' ? (
        <Check className="h-3.5 w-3.5 shrink-0 stroke-[2.8]" />
      ) : state === 'booked' ? (
        <XCircle className="h-3.5 w-3.5 shrink-0" />
      ) : state === 'locked' ? (
        <Lock className="h-3.5 w-3.5 shrink-0" />
      ) : null;

    const seatLabel = lang === 'my' ? seat.labelMy : seat.labelEn;
    const stateLabel =
      state === 'selected'
        ? t.bookSeat.legendSelected
        : state === 'booked'
          ? t.bookSeat.legendBooked
          : state === 'locked'
            ? t.bookSeat.legendLocked
            : t.bookSeat.legendAvailable;

    return (
      <button
        key={seat.id}
        type="button"
        disabled={!isInteractive}
        aria-pressed={state === 'selected'}
        aria-label={`${seat.code} ${seatLabel} - ${stateLabel} - ${formatMmk(price)}`}
        onClick={() => onToggleSeat(seat.id)}
        className={`relative min-w-0 w-full min-h-[68px] sm:min-h-[74px] rounded-2xl border px-1.5 sm:px-2 py-2 flex flex-col items-center justify-center gap-0.5 overflow-hidden transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0F17] ${stateStyles}`}
      >
        <div className="flex items-center justify-center gap-1 min-w-0 max-w-full">
          {statusIcon}
          <span className="font-mono text-xs font-extrabold tracking-tight">
            {seat.code}
          </span>
        </div>
        <span
          className={`text-[10px] leading-tight text-center max-w-full truncate ${
            state === 'selected'
              ? 'text-[#0B0F17]/80 font-semibold'
              : 'text-slate-500'
          }`}
        >
          {getCompactTierLabel(seat.tier)}
        </span>
        <span
          className={`font-mono text-[11px] font-bold tabular-nums leading-tight ${
            state === 'selected'
              ? 'text-[#0B0F17]'
              : state === 'booked'
                ? 'text-slate-500'
                : state === 'locked'
                  ? 'text-[#CD0006]'
                  : 'text-emerald-700'
          }`}
        >
          {state === 'booked'
            ? t.bookSeat.legendBooked
            : state === 'locked'
              ? t.bookSeat.legendLocked
              : `${(price / 1000).toFixed(0)}k`}
        </span>
      </button>
    );
  };

  return (
    <div className="w-full max-w-full space-y-3 overflow-hidden">
      {/* Compact Legend */}
      <div className="flex flex-wrap items-center justify-center sm:justify-between gap-x-3 gap-y-1.5 text-[11px] text-slate-600 bg-[#F6F7F9] border border-slate-200/70 rounded-xl px-2.5 py-2">
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <span className="h-3 w-3 rounded border border-slate-300 bg-white inline-block shrink-0" />
          {t.bookSeat.legendAvailable}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <span className="h-3 w-3 rounded border border-[#0B0F17] bg-[#FFD302] inline-block shrink-0" />
          {t.bookSeat.legendSelected}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <span className="h-3 w-3 rounded border border-slate-300 bg-slate-200 inline-block shrink-0" />
          {t.bookSeat.legendBooked}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <span className="h-3 w-3 rounded border border-red-200 bg-red-50 inline-block shrink-0" />
          {t.bookSeat.legendLocked}
        </span>
      </div>

      {/* Responsive Top-Down EV Cabin Frame */}
      <div className="mx-auto w-full max-w-[336px] rounded-[24px] sm:rounded-[28px] border border-slate-200/90 bg-gradient-to-b from-slate-100 via-[#F6F7F9] to-slate-100/80 px-2.5 py-3 sm:p-4 shadow-inner overflow-hidden">
        {/* Windshield front curve indicator */}
        <div className="flex flex-col items-center mb-3">
          <div className="h-1.5 w-20 rounded-full bg-[#0B0F17]/20" />
          <span className="mt-1 text-[9px] font-bold tracking-widest uppercase text-slate-400">
            {lang === 'my' ? 'ကားရှေ့ဘက်' : 'FRONT'}
          </span>
        </div>

        <div className="space-y-2.5 sm:space-y-3">
          {rows.map((rowIdx) => {
            if (rowIdx === 0) {
              const frontSeat = seats.find((s) => s.row === 0);
              return (
                <div
                  key="row-0"
                  className={`grid gap-1.5 sm:gap-2.5 ${
                    layout === '5-seater'
                      ? 'grid-cols-2'
                      : 'grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,1fr)]'
                  }`}
                >
                  <div className="min-w-0 w-full min-h-[68px] sm:min-h-[74px] rounded-2xl border border-dashed border-slate-300 bg-[#0B0F17]/[0.04] px-1.5 py-2 flex flex-col items-center justify-center gap-1 text-slate-600 overflow-hidden">
                    <UserRound className="h-4 w-4 shrink-0" />
                    <span className="text-[10px] sm:text-[11px] font-semibold text-center leading-tight truncate max-w-full">
                      {t.bookSeat.driverLabel}
                    </span>
                  </div>
                  {layout === '7-seater' && <div className="min-w-0" />}
                  {frontSeat && renderSeatButton(frontSeat.id)}
                </div>
              );
            }

            if (layout === '7-seater' && rowIdx === 1) {
              const m1 = seats.find((s) => s.id === 'M1');
              const m2 = seats.find((s) => s.id === 'M2');
              return (
                <div
                  key="row-1"
                  className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)_minmax(0,1fr)] gap-1.5 sm:gap-2.5 items-center"
                >
                  {m1 && renderSeatButton(m1.id)}
                  <div className="min-w-0 flex items-center justify-center text-[9px] sm:text-[10px] font-semibold text-slate-400 text-center leading-tight px-0.5">
                    {lang === 'my' ? 'လျှောက်' : 'Aisle'}
                  </div>
                  {m2 && renderSeatButton(m2.id)}
                </div>
              );
            }

            const rowSeats = seats
              .filter((s) => s.row === rowIdx)
              .sort((a, b) => a.col - b.col);

            return (
              <div
                key={`row-${rowIdx}`}
                className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-1.5 sm:gap-2.5"
              >
                {rowSeats.map((s) => renderSeatButton(s.id))}
              </div>
            );
          })}
        </div>

        <div className="flex flex-col items-center mt-3">
          <div className="h-1 w-20 rounded-full bg-slate-300/80" />
        </div>
      </div>
    </div>
  );
};
