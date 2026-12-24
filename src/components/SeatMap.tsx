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
        ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm ring-2 ring-emerald-200 dark:ring-emerald-900/70 animate-seat-pop'
        : state === 'booked'
          ? 'bg-slate-200/90 dark:bg-slate-800 text-slate-500 dark:text-slate-500 border-slate-300 dark:border-slate-700 cursor-not-allowed'
          : state === 'locked'
            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 cursor-not-allowed'
            : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/40 cursor-pointer';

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
        className={`relative min-w-0 w-full min-h-[68px] sm:min-h-[74px] rounded-2xl border px-1.5 sm:px-2 py-2 flex flex-col items-center justify-center gap-0.5 overflow-hidden transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${stateStyles}`}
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
              ? 'text-emerald-100 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {getCompactTierLabel(seat.tier)}
        </span>
        <span
          className={`font-mono text-[11px] font-bold tabular-nums leading-tight ${
            state === 'selected'
              ? 'text-white'
              : state === 'booked'
                ? 'text-slate-500 dark:text-slate-500'
                : state === 'locked'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-emerald-700 dark:text-emerald-400'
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
      <div className="flex flex-wrap items-center justify-center sm:justify-between gap-x-3 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 rounded-xl px-2.5 py-2">
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <span className="h-3 w-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 inline-block shrink-0" />
          {t.bookSeat.legendAvailable}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <span className="h-3 w-3 rounded border border-emerald-700 bg-emerald-600 inline-block shrink-0" />
          {t.bookSeat.legendSelected}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <span className="h-3 w-3 rounded border border-slate-300 dark:border-slate-600 bg-slate-200 dark:bg-slate-700 inline-block shrink-0" />
          {t.bookSeat.legendBooked}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <span className="h-3 w-3 rounded border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 inline-block shrink-0" />
          {t.bookSeat.legendLocked}
        </span>
      </div>

      {/* Responsive Top-Down EV Cabin Frame */}
      <div className="mx-auto w-full max-w-[336px] rounded-[24px] sm:rounded-[28px] border border-slate-200/90 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/60 px-2.5 py-3 sm:p-4 overflow-hidden">
        <div className="flex flex-col items-center mb-3">
          <div className="h-1.5 w-20 rounded-full bg-slate-300 dark:bg-slate-600" />
          <span className="mt-1 text-[9px] font-bold tracking-widest uppercase text-slate-400 dark:text-slate-500">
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
                  <div className="min-w-0 w-full min-h-[68px] sm:min-h-[74px] rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-200/50 dark:bg-slate-800 px-1.5 py-2 flex flex-col items-center justify-center gap-1 text-slate-600 dark:text-slate-400 overflow-hidden">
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
          <div className="h-1 w-20 rounded-full bg-slate-300/80 dark:bg-slate-600" />
        </div>
      </div>
    </div>
  );
};
