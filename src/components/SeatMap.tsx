import React from 'react';
import { Check, Lock, X } from 'lucide-react';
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
  showLockedLegend?: boolean;
  onToggleSeat: (seatId: string) => void;
}

/** Crisp 3-spoke EV steering wheel matching the top-down reference blueprint */
const SteeringWheelSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 64 38"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    {/* Steering column mount */}
    <rect
      x="25"
      y="0"
      width="14"
      height="10"
      rx="2.5"
      className="fill-slate-400 dark:fill-slate-500"
    />
    <path
      d="M21 7h22"
      className="stroke-slate-300 dark:stroke-slate-600"
      strokeWidth="2"
      strokeLinecap="round"
    />
    {/* Outer rim */}
    <ellipse
      cx="32"
      cy="22"
      rx="24"
      ry="12.5"
      className="fill-white/70 dark:fill-slate-900/70 stroke-[#1E2538] dark:stroke-slate-200"
      strokeWidth="4.2"
    />
    {/* Left & right spokes */}
    <path
      d="M11 19l14 3M53 19l-14 3"
      className="stroke-[#1E2538] dark:stroke-slate-200"
      strokeWidth="4.5"
      strokeLinecap="round"
    />
    {/* Bottom spoke */}
    <path
      d="M32 25v8.5"
      className="stroke-[#1E2538] dark:stroke-slate-200"
      strokeWidth="5"
      strokeLinecap="round"
    />
    {/* Center airbag hub */}
    <ellipse
      cx="32"
      cy="22.5"
      rx="8"
      ry="5.5"
      className="fill-[#1E2538] dark:fill-slate-200"
    />
    {/* Subtle EV accent tick */}
    <circle cx="32" cy="22.5" r="1.8" className="fill-[#FFCE00]" />
  </svg>
);

/** Miniature top-down car seat swatch for the clean legend strip */
const LegendSeatSwatch: React.FC<{ variant: 'available' | 'selected' | 'booked' | 'locked' }> = ({
  variant,
}) => {
  const cushion =
    variant === 'selected'
      ? 'bg-[#FFCE00] border-[#D4A700]'
      : variant === 'booked'
        ? 'bg-slate-300 dark:bg-slate-700 border-slate-400/70 dark:border-slate-600'
        : variant === 'locked'
          ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-400 dark:border-amber-700 border-dashed'
          : 'bg-[#E9EDF2] dark:bg-slate-800 border-slate-400/70 dark:border-slate-500';
  const back =
    variant === 'selected'
      ? 'bg-[#F0C000] border-[#D4A700]'
      : variant === 'booked'
        ? 'bg-slate-300/80 dark:bg-slate-700/80 border-slate-400/60 dark:border-slate-600'
        : variant === 'locked'
          ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-400 dark:border-amber-700 border-dashed'
          : 'bg-[#DFE4EC] dark:bg-slate-700 border-slate-400/70 dark:border-slate-500';
  return (
    <span aria-hidden="true" className="inline-flex flex-col items-center shrink-0">
      <span className={`w-3.5 h-2.5 rounded-[3px] border ${cushion}`} />
      <span className={`w-3.5 h-1.5 rounded-b-[3px] border-x border-b -mt-px ${back}`} />
    </span>
  );
};

export const SeatMap: React.FC<SeatMapProps> = ({
  trip,
  layout,
  bookings,
  selectedSeatIds,
  lang,
  t,
  showLockedLegend = false,
  onToggleSeat,
}) => {
  const seats = getSeatLayout(layout);
  const rows = layout === '5-seater' ? [0, 1] : [0, 1, 2];
  const isSevenSeater = layout === '7-seater';

  const getCompactTierLabel = (tier: 'front' | 'window' | 'middle') => {
    if (lang === 'my') {
      if (tier === 'front') return 'ရှေ့';
      if (tier === 'window') return 'ပြတင်း';
      return 'အလယ်';
    }
    if (tier === 'front') return 'Front';
    if (tier === 'window') return 'Window';
    return 'Middle';
  };

  /** Renders a realistic top-down 2-part automotive seat matching the reference drawing:
   *  front rounded cushion (code, tier, fare) + rear backrest bolster with inset pillow headrest. */
  const renderSeatButton = (
    seatId: string,
    opts?: { compact?: boolean; benchEdge?: 'left' | 'middle' | 'right' }
  ) => {
    const seat = seats.find((s) => s.id === seatId);
    if (!seat) return null;

    const state = getSeatState(seat.id, trip, bookings, selectedSeatIds);
    const price = getSeatPrice(seat, trip.pricing);
    const isInteractive = state === 'available' || state === 'selected';
    const compact = opts?.compact ?? false;
    const isMiddleBench = opts?.benchEdge === 'middle';

    // Cushion (upper forward-facing seat pad)
    const cushionCls =
      state === 'selected'
        ? 'bg-gradient-to-b from-[#FFE055] via-[#FFCE00] to-[#F3BE00] border-[#D4A600] text-[#1E2538] shadow-[0_6px_16px_-6px_rgba(255,206,0,0.85),inset_0_1px_0_rgba(255,255,255,0.65)]'
        : state === 'booked'
          ? 'bg-slate-200/90 dark:bg-slate-800/80 border-slate-300/90 dark:border-slate-700 text-slate-400 dark:text-slate-500'
          : state === 'locked'
            ? 'bg-amber-50/95 dark:bg-amber-950/55 border-amber-400/90 dark:border-amber-700 border-dashed text-amber-800 dark:text-amber-300'
            : 'bg-gradient-to-b from-[#F4F6F9] to-[#E5EAF1] dark:from-slate-800 dark:to-slate-800/90 border-slate-400/75 dark:border-slate-500/80 text-[#1E2538] dark:text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_6px_-2px_rgba(15,23,42,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] group-hover:from-[#FFF8D6] group-hover:to-[#FFEEA3] group-hover:border-[#E0B100] dark:group-hover:from-slate-700 dark:group-hover:to-slate-800 dark:group-hover:border-[#FFCE00]';

    // Backrest bar (rear bottom section directly below cushion)
    const backrestCls =
      state === 'selected'
        ? 'bg-[#F0BE00] border-[#D4A600]'
        : state === 'booked'
          ? 'bg-slate-200/75 dark:bg-slate-800/60 border-slate-300/80 dark:border-slate-700'
          : state === 'locked'
            ? 'bg-amber-100/80 dark:bg-amber-950/60 border-amber-400/90 dark:border-amber-700 border-dashed'
            : 'bg-[#DFE5EE] dark:bg-slate-700/90 border-slate-400/75 dark:border-slate-500/80 group-hover:bg-[#FFE680] group-hover:border-[#E0B100] dark:group-hover:bg-slate-700 dark:group-hover:border-[#FFCE00]';

    // Inset headrest pillow pad inside the backrest
    const pillowCls =
      state === 'selected'
        ? 'bg-[#FFDE4D] border-[#C99A00]/80'
        : state === 'booked'
          ? 'bg-slate-300/65 dark:bg-slate-700/70 border-slate-400/40 dark:border-slate-600'
          : state === 'locked'
            ? 'bg-amber-200/75 dark:bg-amber-900/60 border-amber-400/70 dark:border-amber-700'
            : 'bg-[#EDF1F6] dark:bg-slate-600/80 border-slate-400/65 dark:border-slate-400/60 group-hover:bg-[#FFF6CC] group-hover:border-[#D4A600]/70';

    const statusBadge =
      state === 'selected' ? (
        <Check className="h-3 w-3 shrink-0 stroke-[3.2] text-[#1E2538]" />
      ) : state === 'booked' ? (
        <X className="h-3 w-3 shrink-0 stroke-[2.6] opacity-70" />
      ) : state === 'locked' ? (
        <Lock className="h-2.5 w-2.5 shrink-0" />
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

    // Slight authentic taper on the middle seat of the rear bench just like the sample drawing
    const seatHeight = isMiddleBench
      ? compact
        ? 'min-h-[48px]'
        : 'min-h-[54px]'
      : compact
        ? 'min-h-[52px]'
        : 'min-h-[60px]';

    const cushionRadius =
      opts?.benchEdge === 'left'
        ? 'rounded-tl-[16px] rounded-tr-[11px] rounded-b-[9px]'
        : opts?.benchEdge === 'right'
          ? 'rounded-tr-[16px] rounded-tl-[11px] rounded-b-[9px]'
          : opts?.benchEdge === 'middle'
            ? 'rounded-t-[10px] rounded-b-[8px]'
            : 'rounded-t-[16px] rounded-b-[10px]';

    const backrestRadius =
      opts?.benchEdge === 'left'
        ? 'rounded-tl-[6px] rounded-tr-[5px] rounded-bl-[10px] rounded-br-[6px]'
        : opts?.benchEdge === 'right'
          ? 'rounded-tr-[6px] rounded-tl-[5px] rounded-br-[10px] rounded-bl-[6px]'
          : opts?.benchEdge === 'middle'
            ? 'rounded-[5px]'
            : 'rounded-t-[6px] rounded-b-[10px]';

    return (
      <button
        key={seat.id}
        type="button"
        disabled={!isInteractive}
        aria-pressed={state === 'selected'}
        aria-label={`${seat.code} ${seatLabel} - ${stateLabel} - ${formatMmk(price)}`}
        onClick={() => onToggleSeat(seat.id)}
        className={`group relative flex flex-col items-stretch justify-end w-full min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFCE00] rounded-2xl transition-transform duration-150 ${
          isInteractive ? 'cursor-pointer active:scale-[0.95]' : 'cursor-not-allowed'
        } ${state === 'selected' ? 'animate-seat-pop z-10' : ''}`}
      >
        {/* Front Seat Cushion Pad */}
        <span
          className={`relative w-full ${seatHeight} ${cushionRadius} border-[1.75px] px-1 py-1.5 flex flex-col items-center justify-center gap-0.5 overflow-hidden transition-colors duration-150 ${cushionCls}`}
        >
          {/* Subtle seat-pan seam / diagonal stripe for booked seats */}
          {state === 'booked' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.18] bg-[repeating-linear-gradient(-45deg,transparent,transparent_5px,currentColor_5px,currentColor_6.5px)]"
            />
          )}

          <span className="relative flex items-center justify-center gap-0.5 leading-none">
            {statusBadge}
            <span className="font-mono text-[11px] sm:text-xs font-extrabold tracking-tight">
              {seat.code}
            </span>
          </span>

          <span
            className={`relative text-[9px] leading-tight text-center max-w-full truncate ${
              state === 'selected'
                ? 'text-[#1E2538]/85 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            {getCompactTierLabel(seat.tier)}
          </span>

          <span
            className={`relative font-mono text-[10px] sm:text-[11px] font-extrabold tabular-nums leading-none mt-0.5 ${
              state === 'selected'
                ? 'text-[#1E2538]'
                : state === 'booked'
                  ? 'text-slate-400 dark:text-slate-500'
                  : state === 'locked'
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-[#1E2538] dark:text-[#FFCE00]'
            }`}
          >
            {state === 'booked'
              ? lang === 'my'
                ? 'ပြီး'
                : 'Sold'
              : state === 'locked'
                ? lang === 'my'
                  ? 'ပိတ်'
                  : 'Held'
                : `${(price / 1000).toFixed(0)}k`}
          </span>
        </span>

        {/* Rear Backrest + Centered Inset Headrest Pillow (matching carseat blueprint) */}
        <span
          aria-hidden="true"
          className={`w-full h-[20px] sm:h-[22px] ${backrestRadius} border-[1.75px] -mt-[2px] flex items-center justify-center px-1 transition-colors duration-150 ${backrestCls}`}
        >
          <span
            className={`w-[62%] h-[11px] sm:h-[12px] rounded-[5px] border-[1.5px] transition-colors duration-150 ${pillowCls}`}
          />
        </span>
      </button>
    );
  };

  /** Non-selectable driver seat with clean white/neutral fill + steering wheel right above */
  const renderDriverSeat = (compact = false) => (
    <div className="flex flex-col items-center w-full min-w-0 select-none">
      {/* Steering wheel positioned directly ahead of driver seat */}
      <SteeringWheelSvg className="w-[54px] sm:w-[58px] h-auto -mb-0.5 relative z-10 drop-shadow-[0_1px_1px_rgba(15,23,42,0.12)]" />

      {/* Driver cushion (clean crisp white like the sample blueprint) */}
      <div
        className={`w-full ${
          compact ? 'min-h-[52px]' : 'min-h-[60px]'
        } rounded-t-[16px] rounded-b-[10px] border-[1.75px] border-slate-500/80 dark:border-slate-400/75 bg-white dark:bg-slate-900/90 flex flex-col items-center justify-center px-1 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-none`}
      >
        <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-200 leading-tight text-center truncate max-w-full">
          {t.bookSeat.driverLabel}
        </span>
        <span className="mt-0.5 text-[8.5px] font-semibold text-slate-400 dark:text-slate-500 leading-none">
          EV
        </span>
      </div>

      {/* Driver backrest + pillow */}
      <div
        aria-hidden="true"
        className="w-full h-[20px] sm:h-[22px] rounded-t-[6px] rounded-b-[10px] border-[1.75px] border-slate-500/80 dark:border-slate-400/75 bg-slate-50 dark:bg-slate-800/80 -mt-[2px] flex items-center justify-center px-1"
      >
        <span className="w-[62%] h-[11px] sm:h-[12px] rounded-[5px] border-[1.5px] border-slate-500/70 dark:border-slate-400/70 bg-white dark:bg-slate-900" />
      </div>
    </div>
  );

  // Chassis SVG height adjusts smoothly between 5-seater sedan/SUV and 7-seater MPV
  const chassisViewBox = isSevenSeater ? '0 0 320 560' : '0 0 320 490';
  const bodyMaxHeight = isSevenSeater ? 'max-w-[308px]' : 'max-w-[300px]';

  return (
    <div className="w-full max-w-full space-y-3 overflow-hidden">
      {/* Clean Real-App Legend Strip (unboxed text + mini car-seat shape swatches) */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-200/70 dark:border-slate-800 pb-2.5">
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <LegendSeatSwatch variant="available" />
          {t.bookSeat.legendAvailable}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <LegendSeatSwatch variant="selected" />
          {t.bookSeat.legendSelected}
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
          <LegendSeatSwatch variant="booked" />
          {t.bookSeat.legendBooked}
        </span>
        {(showLockedLegend || trip.lockedSeatIds.length > 0) && (
          <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
            <LegendSeatSwatch variant="locked" />
            {t.bookSeat.legendLocked}
          </span>
        )}
      </div>

      {/* Modernized Top-Down Car Chassis inspired directly by the user's blueprint */}
      <div className={`relative mx-auto w-full ${bodyMaxHeight} select-none`}>
        {/* Soft realistic ground contact shadow */}
        <div
          aria-hidden="true"
          className="absolute inset-x-10 top-6 bottom-5 rounded-[56px] bg-slate-900/12 dark:bg-black/45 blur-xl pointer-events-none"
        />

        {/* Precision SVG Car Body Shell (mirrors carseat_a74ef5ae.jpg silhouette) */}
        <svg
          viewBox={chassisViewBox}
          fill="none"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="evBodyLight" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#E6ECF3" />
              <stop offset="14%" stopColor="#FFFFFF" />
              <stop offset="50%" stopColor="#F9FBFE" />
              <stop offset="86%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </linearGradient>
            <linearGradient id="evGlass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBD5E1" stopOpacity="0.85" />
              <stop offset="45%" stopColor="#E2E8F0" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id="evGlassDark" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#334155" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#1E293B" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0.92" />
            </linearGradient>
            <linearGradient id="evHeadlight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFF7CC" />
              <stop offset="55%" stopColor="#FFCE00" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <linearGradient id="evTaillight" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#DC2626" />
              <stop offset="50%" stopColor="#F87171" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>

          {/* Left & Right Aerodynamic Side Mirrors (swept back at A-pillar shoulders) */}
          <path
            d={
              isSevenSeater
                ? 'M42 132 L14 140 C8 142 7 151 11 155 C16 156 32 150 42 146 Z'
                : 'M42 126 L14 134 C8 136 7 145 11 149 C16 150 32 144 42 140 Z'
            }
            className="fill-white dark:fill-slate-800 stroke-slate-400/90 dark:stroke-slate-500"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d={
              isSevenSeater
                ? 'M278 132 L306 140 C312 142 313 151 309 155 C304 156 288 150 278 146 Z'
                : 'M278 126 L306 134 C312 136 313 145 309 149 C304 150 288 144 278 140 Z'
            }
            className="fill-white dark:fill-slate-800 stroke-slate-400/90 dark:stroke-slate-500"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* Main Sculpted Chassis Outline (curved nose, sleek sides, tapered rear) */}
          <path
            d={
              isSevenSeater
                ? 'M160 10 C222 10 272 34 278 88 L279 448 C278 504 268 532 238 542 C214 550 188 552 160 552 C132 552 106 550 82 542 C52 532 42 504 41 448 L42 88 C48 34 98 10 160 10 Z'
                : 'M160 10 C222 10 272 34 278 88 L279 384 C278 438 268 462 238 472 C214 480 188 482 160 482 C132 482 106 480 82 472 C52 462 42 438 41 384 L42 88 C48 34 98 10 160 10 Z'
            }
            fill="url(#evBodyLight)"
            className="dark:fill-slate-900 stroke-slate-400/90 dark:stroke-slate-600"
            strokeWidth="2.6"
          />

          {/* Inner Hood Subtle Sculpted Lines */}
          <path
            d="M114 28 L80 96 C132 82 188 82 240 96 L206 28 C176 20 144 20 114 28 Z"
            className="fill-slate-50/70 dark:fill-slate-800/40 stroke-slate-300/80 dark:stroke-slate-700"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Swept-Back Corner Headlights (left & right aerodynamic blades with LED amber-gold glow) */}
          <path
            d="M52 74 C56 46 72 30 94 24 C84 44 74 62 60 76 Z"
            fill="url(#evHeadlight)"
            className="stroke-amber-500/80 dark:stroke-yellow-400/80"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M268 74 C264 46 248 30 226 24 C236 44 246 62 260 76 Z"
            fill="url(#evHeadlight)"
            className="stroke-amber-500/80 dark:stroke-yellow-400/80"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Wiper Cowl Arc above Windshield */}
          <path
            d="M68 106 C126 89 194 89 252 106"
            className="stroke-slate-300/90 dark:stroke-slate-600"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Panoramic Front Windshield (with subtle center notch like reference blueprint) */}
          <path
            d="M66 116 C126 98 194 98 254 116 L246 146 C220 143 196 144 172 138 C164 147 118 151 74 148 Z"
            fill="url(#evGlass)"
            className="dark:opacity-35 stroke-slate-400/85 dark:stroke-slate-500"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Subtle glass reflection streak */}
          <path
            d="M110 110 L132 142 M126 108 L142 132"
            className="stroke-white/60 dark:stroke-white/15"
            strokeWidth="4"
            strokeLinecap="round"
          />

          {/* Side Door Panel Cut Lines */}
          <path
            d={isSevenSeater ? 'M43 170 L43 418 M277 170 L277 418' : 'M43 166 L43 356 M277 166 L277 356'}
            className="stroke-slate-200 dark:stroke-slate-700/80"
            strokeWidth="1.4"
          />
          {/* Subtle door handle dashes */}
          <rect
            x="45.5"
            y={isSevenSeater ? 236 : 228}
            width="2.5"
            height="16"
            rx="1.25"
            className="fill-slate-300 dark:fill-slate-600"
          />
          <rect
            x="272"
            y={isSevenSeater ? 236 : 228}
            width="2.5"
            height="16"
            rx="1.25"
            className="fill-slate-300 dark:fill-slate-600"
          />
          <rect
            x="45.5"
            y={isSevenSeater ? 344 : 316}
            width="2.5"
            height="16"
            rx="1.25"
            className="fill-slate-300 dark:fill-slate-600"
          />
          <rect
            x="272"
            y={isSevenSeater ? 344 : 316}
            width="2.5"
            height="16"
            rx="1.25"
            className="fill-slate-300 dark:fill-slate-600"
          />

          {/* Subtle Cabin Floor Mat */}
          <rect
            x="55"
            y="160"
            width="210"
            height={isSevenSeater ? 282 : 212}
            rx="20"
            className="fill-slate-50/75 dark:fill-slate-950/45 stroke-slate-200/80 dark:stroke-slate-800"
            strokeWidth="1.2"
          />

          {/* Trapezoid Rear Windshield */}
          <path
            d={
              isSevenSeater
                ? 'M78 456 L242 456 L252 518 C190 526 130 526 68 518 Z'
                : 'M78 386 L242 386 L252 448 C190 456 130 456 68 448 Z'
            }
            fill="url(#evGlass)"
            className="dark:opacity-35 stroke-slate-400/85 dark:stroke-slate-500"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d={isSevenSeater ? 'M116 462 L102 512 M132 462 L120 502' : 'M116 392 L102 442 M132 392 L120 432'}
            className="stroke-white/50 dark:stroke-white/12"
            strokeWidth="3.5"
            strokeLinecap="round"
          />

          {/* Curved Rear Corner Taillights (crimson LED blades matching blueprint) */}
          <path
            d={
              isSevenSeater
                ? 'M56 502 C58 522 68 534 86 536 C74 526 66 515 62 496 Z'
                : 'M56 432 C58 452 68 464 86 466 C74 456 66 445 62 426 Z'
            }
            fill="url(#evTaillight)"
            className="stroke-red-700/80"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d={
              isSevenSeater
                ? 'M264 502 C262 522 252 534 234 536 C246 526 254 515 258 496 Z'
                : 'M264 432 C262 452 252 464 234 466 C246 456 254 445 258 426 Z'
            }
            fill="url(#evTaillight)"
            className="stroke-red-700/80"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>

        {/* Interactive Cabin Overlay Aligned Inside Chassis Frame */}
        <div
          className={`relative z-10 px-[50px] sm:px-[54px] flex flex-col justify-between ${
            isSevenSeater ? 'pt-[138px] pb-[86px] min-h-[526px]' : 'pt-[128px] pb-[84px] min-h-[458px]'
          }`}
        >
          {/* Quiet subtle direction label inside hood trapezoid */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 top-[44px] text-[8.5px] font-extrabold tracking-[0.2em] uppercase text-slate-400 dark:text-slate-500 whitespace-nowrap"
          >
            {lang === 'my' ? 'ကားရှေ့ · EV' : 'FRONT · EV'}
          </span>

          <div className={isSevenSeater ? 'space-y-3' : 'space-y-4'}>
            {rows.map((rowIdx) => {
              if (rowIdx === 0) {
                const frontSeat = seats.find((s) => s.row === 0);
                return (
                  <div
                    key="row-0"
                    className={`grid items-end ${
                      isSevenSeater
                        ? 'grid-cols-[minmax(0,1fr)_minmax(0,0.22fr)_minmax(0,1fr)] gap-1'
                        : 'grid-cols-2 gap-4'
                    }`}
                  >
                    {renderDriverSeat(isSevenSeater)}

                    {isSevenSeater && <div aria-hidden="true" />}

                    {frontSeat && renderSeatButton(frontSeat.id, { compact: isSevenSeater })}
                  </div>
                );
              }

              if (isSevenSeater && rowIdx === 1) {
                const m1 = seats.find((s) => s.id === 'M1');
                const m2 = seats.find((s) => s.id === 'M2');
                return (
                  <div
                    key="row-1"
                    className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.28fr)_minmax(0,1fr)] gap-1 items-center"
                  >
                    {m1 && renderSeatButton(m1.id, { compact: true })}
                    <div className="flex items-center justify-center text-[8px] font-bold text-slate-400/90 uppercase tracking-wider [writing-mode:vertical-rl]">
                      {lang === 'my' ? 'လမ်း' : 'Aisle'}
                    </div>
                    {m2 && renderSeatButton(m2.id, { compact: true })}
                  </div>
                );
              }

              const rowSeats = seats
                .filter((s) => s.row === rowIdx)
                .sort((a, b) => a.col - b.col);

              return (
                <div
                  key={`row-${rowIdx}`}
                  className="grid grid-cols-3 gap-0.5 sm:gap-1 items-end"
                >
                  {rowSeats.map((s, idx) =>
                    renderSeatButton(s.id, {
                      compact: isSevenSeater,
                      benchEdge: idx === 0 ? 'left' : idx === 2 ? 'right' : 'middle',
                    })
                  )}
                </div>
              );
            })}
          </div>

          {/* Quiet subtle rear label inside rear glass */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 -translate-x-1/2 bottom-[34px] text-[8.5px] font-extrabold tracking-[0.2em] uppercase text-slate-500/80 dark:text-slate-400/80 whitespace-nowrap"
          >
            {lang === 'my' ? 'ကားနောက်' : 'REAR'}
          </span>
        </div>
      </div>
    </div>
  );
};
