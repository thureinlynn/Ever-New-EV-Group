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

interface SeatHotspot {
  left: string;
  top: string;
  width: string;
  height: string;
}

interface CabinTemplateConfig {
  imageSrc: string;
  testId: string;
  containerWidthClass: string;
  cropAspectClass: string;
  innerLeft: string;
  innerTop: string;
  innerWidth: string;
  innerAspectRatio: string;
  driverSpot: SeatHotspot;
  hotspots: Record<string, SeatHotspot>;
  altMy: string;
  altEn: string;
}

/**
 * Coordinates calibrated directly onto the user-attached 5-seater top-down car illustration
 * /assets/aistudio/1000300900_909a43fc.png (832 x 1179, left-hand drive: 1 front + 3 back row).
 */
const FIVE_SEATER_TEMPLATE: CabinTemplateConfig = {
  imageSrc: '/assets/aistudio/1000300900_909a43fc.png',
  testId: 'five-seater-seatmap',
  containerWidthClass: 'w-[258px] sm:w-[280px]',
  cropAspectClass: 'aspect-[466/985]',
  innerLeft: '-39.29%',
  innerTop: '-10.18%',
  innerWidth: '178.57%',
  innerAspectRatio: '832 / 1179',
  driverSpot: { left: '38.4%', top: '44.2%', width: '7.4%', height: '11.4%' },
  hotspots: {
    F1: { left: '52.2%', top: '43.4%', width: '10.6%', height: '12.6%' },
    R1: { left: '38.2%', top: '59.2%', width: '7.3%', height: '14.2%' },
    R2: { left: '45.9%', top: '59.2%', width: '7.0%', height: '14.2%' },
    R3: { left: '53.3%', top: '59.2%', width: '8.5%', height: '14.2%' },
  },
  altMy: '၅ ယောက်စီး EV ကား ထိုင်ခုံပုံစံ',
  altEn: '5-seater top-down EV cabin seat map',
};

/**
 * Coordinates calibrated directly onto the user-attached 7-seater top-down car illustration
 * /assets/aistudio/123bd4e5-744e-4089-9fa0-1a091bb70dd0_6c5968e9.png (423 x 600,
 * left-hand drive: 1 front + 3 second row + 3 third row = 7 passenger seats).
 */
const SEVEN_SEATER_TEMPLATE: CabinTemplateConfig = {
  imageSrc: '/assets/aistudio/123bd4e5-744e-4089-9fa0-1a091bb70dd0_6c5968e9.png',
  testId: 'seven-seater-seatmap',
  containerWidthClass: 'w-[274px] sm:w-[296px]',
  cropAspectClass: 'aspect-[237/501]',
  innerLeft: '-39.29%',
  innerTop: '-10.18%',
  innerWidth: '178.57%',
  innerAspectRatio: '423 / 600',
  driverSpot: { left: '37.4%', top: '44.0%', width: '8.5%', height: '11.4%' },
  hotspots: {
    F1: { left: '51.8%', top: '43.2%', width: '11.8%', height: '13.0%' },
    M1: { left: '38.2%', top: '59.0%', width: '7.7%', height: '11.7%' },
    M2: { left: '46.2%', top: '59.0%', width: '6.4%', height: '11.7%' },
    M3: { left: '52.9%', top: '59.0%', width: '9.8%', height: '11.7%' },
    R1: { left: '38.8%', top: '72.2%', width: '7.9%', height: '8.4%' },
    R2: { left: '47.0%', top: '72.2%', width: '5.9%', height: '8.4%' },
    R3: { left: '53.2%', top: '72.2%', width: '9.3%', height: '8.4%' },
  },
  altMy: '၇ ယောက်စီး EV ကား ထိုင်ခုံပုံစံ',
  altEn: '7-seater top-down EV cabin seat map',
};

/** Miniature seat status swatch for the compact legend strip */
const LegendSeatSwatch: React.FC<{ variant: 'available' | 'selected' | 'booked' | 'locked' }> = ({
  variant,
}) => {
  const swatchCls =
    variant === 'selected'
      ? 'bg-[#FFCE00] border-[#1E2538] dark:border-[#FFCE00]'
      : variant === 'booked'
        ? 'bg-slate-600/85 border-slate-500'
        : variant === 'locked'
          ? 'bg-amber-900/80 border-amber-400 border-dashed'
          : 'bg-emerald-500/25 border-emerald-500';
  return (
    <span
      aria-hidden="true"
      className={`inline-block w-3.5 h-3.5 rounded-[5px] border-[1.5px] shrink-0 ${swatchCls}`}
    />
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
  const template = layout === '7-seater' ? SEVEN_SEATER_TEMPLATE : FIVE_SEATER_TEMPLATE;
  const isSevenSeater = layout === '7-seater';

  return (
    <div className="w-full max-w-full space-y-2.5 overflow-visible">
      {/* Compact Seat Status Legend */}
      <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-200/70 dark:border-slate-800 pb-2">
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

      {/* Unified Top-Down EV Cabin Seat Map (transparent attached illustrations for both 5-seater & 7-seater) */}
      <div
        data-testid={template.testId}
        className={`relative mx-auto ${template.containerWidthClass} rounded-[28px] bg-gradient-to-b from-white via-[#FAFBFD] to-[#F1F5F9] dark:from-[#F8FAFC] dark:via-[#F1F5F9] dark:to-[#E2E8F0] border border-slate-200/80 dark:border-slate-700/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-14px_rgba(15,23,42,0.22)] px-2 py-2 overflow-hidden select-none`}
      >
        <div className={`relative mx-auto w-full ${template.cropAspectClass} overflow-hidden`}>
          <div
            className="absolute"
            style={{
              left: template.innerLeft,
              top: template.innerTop,
              width: template.innerWidth,
              aspectRatio: template.innerAspectRatio,
            }}
          >
            <img
              src={template.imageSrc}
              alt={lang === 'my' ? template.altMy : template.altEn}
              draggable={false}
              decoding="async"
              className="w-full h-full object-contain pointer-events-none select-none"
            />

            {/* Non-clickable Driver badge on front-left seat beneath the steering wheel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute flex items-center justify-center z-10"
              style={{
                left: template.driverSpot.left,
                top: template.driverSpot.top,
                width: template.driverSpot.width,
                height: template.driverSpot.height,
              }}
            >
              <span className="rounded-md bg-[#1E2538]/88 border border-white/60 px-1 py-0.5 text-[7px] font-extrabold tracking-tight text-white shadow-xs leading-none text-center whitespace-nowrap">
                {lang === 'my' ? 'မောင်း' : 'Driver'}
              </span>
            </div>

            {/* Interactive Passenger Seat Overlays */}
            {seats.map((seat) => {
              const spot = template.hotspots[seat.id];
              if (!spot) return null;

              const state = getSeatState(seat.id, trip, bookings, selectedSeatIds);
              const price = getSeatPrice(seat, trip.pricing);
              const isInteractive = state === 'available' || state === 'selected';
              const seatLabel = lang === 'my' ? seat.labelMy : seat.labelEn;
              const stateLabel =
                state === 'selected'
                  ? t.bookSeat.legendSelected
                  : state === 'booked'
                    ? t.bookSeat.legendBooked
                    : state === 'locked'
                      ? t.bookSeat.legendLocked
                      : t.bookSeat.legendAvailable;

              const isFrontSeat = seat.tier === 'front';
              const isRearThirdRow = isSevenSeater && seat.row === 2;

              const overlayStyle =
                state === 'selected'
                  ? 'bg-[#FFCE00]/94 border-2 border-[#1E2538] text-[#1E2538] shadow-[0_0_0_2px_rgba(255,206,0,0.6),0_6px_14px_-4px_rgba(15,23,42,0.45)] scale-[1.03] z-20'
                  : state === 'booked'
                    ? 'bg-slate-800/86 border border-slate-400/80 text-slate-100'
                    : state === 'locked'
                      ? 'bg-amber-950/86 border border-amber-400 border-dashed text-amber-100'
                      : isFrontSeat
                        ? 'bg-[#1E2538]/58 hover:bg-[#1E2538]/84 border-[1.5px] border-cyan-300 hover:border-[#FFCE00] text-white backdrop-blur-[0.5px] shadow-xs'
                        : 'bg-[#1E2538]/54 hover:bg-[#1E2538]/84 border-[1.5px] border-emerald-300 hover:border-[#FFCE00] text-white backdrop-blur-[0.5px] shadow-xs';

              return (
                <button
                  key={seat.id}
                  type="button"
                  data-testid={`seat-btn-${seat.id}`}
                  disabled={!isInteractive}
                  aria-pressed={state === 'selected'}
                  aria-label={`${seat.code} ${seatLabel} - ${stateLabel} - ${formatMmk(price)}`}
                  onClick={() => onToggleSeat(seat.id)}
                  style={{
                    left: spot.left,
                    top: spot.top,
                    width: spot.width,
                    height: spot.height,
                  }}
                  className={`absolute flex flex-col items-center justify-center ${
                    isRearThirdRow ? 'rounded-lg px-0' : 'rounded-xl px-0.5'
                  } transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFCE00] ${
                    isInteractive
                      ? 'cursor-pointer active:scale-95'
                      : 'cursor-not-allowed'
                  } ${overlayStyle}`}
                >
                  <span className="flex items-center justify-center gap-0.5 leading-none">
                    {state === 'selected' && (
                      <Check
                        className={`${
                          isRearThirdRow ? 'h-2 w-2' : 'h-2.5 w-2.5'
                        } shrink-0 stroke-[3.2] text-[#1E2538]`}
                      />
                    )}
                    {state === 'booked' && (
                      <X
                        className={`${
                          isRearThirdRow ? 'h-2 w-2' : 'h-2.5 w-2.5'
                        } shrink-0 stroke-[2.8] text-slate-300`}
                      />
                    )}
                    {state === 'locked' && (
                      <Lock
                        className={`${isRearThirdRow ? 'h-2 w-2' : 'h-2.5 w-2.5'} shrink-0 text-amber-300`}
                      />
                    )}
                    <span
                      className={`font-mono font-extrabold tracking-tight leading-none ${
                        isFrontSeat
                          ? 'text-[10.5px]'
                          : isRearThirdRow
                            ? 'text-[8.5px]'
                            : 'text-[9.5px]'
                      }`}
                    >
                      {seat.code}
                    </span>
                  </span>

                  <span
                    className={`font-mono font-extrabold tabular-nums leading-none ${
                      isRearThirdRow ? 'mt-0.5 text-[7px]' : 'mt-1 text-[8px]'
                    } ${
                      state === 'selected'
                        ? 'text-[#1E2538]'
                        : state === 'booked'
                          ? 'text-slate-300'
                          : state === 'locked'
                            ? 'text-amber-200'
                            : 'text-[#FFCE00]'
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
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
