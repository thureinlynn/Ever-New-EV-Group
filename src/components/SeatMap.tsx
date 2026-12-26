import React, { useId } from 'react';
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

/**
 * Coordinates calibrated directly onto the user-attached 5-seater top-down car illustration
 * /assets/aistudio/1000300900_909a43fc.png (832 x 1179, left-hand drive: 1 front + 3 back row).
 */
const FIVE_SEATER_IMAGE_SRC = '/assets/aistudio/1000300900_909a43fc.png';

const FIVE_SEATER_DRIVER_SPOT: SeatHotspot = {
  left: '38.4%',
  top: '44.2%',
  width: '7.4%',
  height: '11.4%',
};

const FIVE_SEATER_HOTSPOTS: Record<string, SeatHotspot> = {
  F1: { left: '52.2%', top: '43.4%', width: '10.6%', height: '12.6%' },
  R1: { left: '38.2%', top: '59.2%', width: '7.3%', height: '14.2%' },
  R2: { left: '45.9%', top: '59.2%', width: '7.0%', height: '14.2%' },
  R3: { left: '53.3%', top: '59.2%', width: '8.5%', height: '14.2%' },
};

/** Coordinates calibrated directly onto /assets/aistudio/Gemini_Generated_Image_63575544c4914453_aa65a689.jpeg (9:16 photo) */
const SEVEN_SEATER_HOTSPOTS: Record<string, SeatHotspot> = {
  F1: { left: '53.0%', top: '42.2%', width: '16.2%', height: '13.4%' },
  M1: { left: '29.2%', top: '56.8%', width: '17.2%', height: '11.4%' },
  M2: { left: '52.8%', top: '56.8%', width: '17.2%', height: '11.4%' },
  R1: { left: '28.2%', top: '69.6%', width: '14.0%', height: '11.8%' },
  R2: { left: '42.7%', top: '69.6%', width: '13.2%', height: '11.8%' },
  R3: { left: '56.4%', top: '69.6%', width: '14.0%', height: '11.8%' },
};

const SEVEN_SEATER_IMAGE_SRC =
  '/assets/aistudio/Gemini_Generated_Image_63575544c4914453_aa65a689.jpeg';

/**
 * Pixel-traced silhouette of the top-down EV body + side mirrors in normalized
 * objectBoundingBox [0..1] coordinates, inset ~2-3px inside outer pixels so
 * studio floor & drop shadow clip cleanly on both Light (#FFFFFF) and Dark (#0F172A) surfaces.
 */
const CAR_CUTOUT_POLYGON = [
  // Top nose -> Right hood -> Right front wheel flare
  '0.483,0.106',
  '0.555,0.108',
  '0.620,0.114',
  '0.692,0.123',
  '0.716,0.132',
  '0.735,0.141',
  '0.749,0.150',
  '0.759,0.163',
  '0.766,0.178',
  '0.770,0.195',
  '0.773,0.212',
  '0.788,0.222',
  '0.791,0.246',
  '0.790,0.272',
  '0.781,0.286',
  '0.774,0.319',
  '0.774,0.355',
  // Right side mirror
  '0.801,0.364',
  '0.821,0.373',
  '0.834,0.382',
  '0.838,0.391',
  '0.835,0.399',
  '0.776,0.408',
  // Right doors -> Right rear arch -> Rear bumper
  '0.775,0.470',
  '0.774,0.560',
  '0.773,0.670',
  '0.781,0.703',
  '0.792,0.716',
  '0.792,0.770',
  '0.788,0.795',
  '0.774,0.810',
  '0.770,0.835',
  '0.764,0.858',
  '0.754,0.875',
  '0.738,0.887',
  '0.714,0.895',
  '0.672,0.902',
  '0.583,0.908',
  '0.495,0.909',
  // Left rear bumper -> Left rear wheel flare
  '0.429,0.907',
  '0.326,0.899',
  '0.282,0.890',
  '0.260,0.881',
  '0.242,0.872',
  '0.231,0.862',
  '0.217,0.844',
  '0.207,0.826',
  '0.199,0.805',
  '0.188,0.775',
  '0.186,0.735',
  '0.187,0.694',
  '0.194,0.665',
  // Left doors -> Left side mirror
  '0.192,0.587',
  '0.190,0.488',
  '0.191,0.400',
  '0.180,0.391',
  '0.185,0.381',
  '0.192,0.372',
  '0.191,0.335',
  // Left front wheel flare -> Left hood -> Top nose
  '0.186,0.301',
  '0.186,0.265',
  '0.188,0.235',
  '0.195,0.208',
  '0.200,0.185',
  '0.207,0.167',
  '0.216,0.158',
  '0.227,0.149',
  '0.244,0.138',
  '0.268,0.128',
  '0.298,0.120',
  '0.350,0.113',
  '0.420,0.107',
].join(' ');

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
  const uid = useId().replace(/:/g, '');
  const clipId = `ev-car-cutout-${uid}`;
  const seats = getSeatLayout(layout);
  const hotspots = layout === '7-seater' ? SEVEN_SEATER_HOTSPOTS : FIVE_SEATER_HOTSPOTS;
  const isSevenSeater = layout === '7-seater';

  return (
    <div className="w-full max-w-full space-y-2.5 overflow-visible">
      {/* Hidden SVG ClipPath definition for seamless background removal */}
      <svg
        width="0"
        height="0"
        className="absolute pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            <polygon points={CAR_CUTOUT_POLYGON} />
          </clipPath>
        </defs>
      </svg>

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

      {/* Top-Down EV Cabin Seat Map (Attached illustration for 5-seater, photo cutout for 7-seater) */}
      {isSevenSeater ? (
        <div className="relative mx-auto w-[210px] sm:w-[224px] aspect-[212/326] bg-transparent select-none">
          {/* Exact 9:16 coordinate layer aligned to the clipped vehicle silhouette */}
          <div
            className="absolute"
            style={{
              left: '-4.1%',
              top: '-9.6%',
              width: '106.13%',
              aspectRatio: '9 / 16',
            }}
          >
            {/* Floating cutout car photo layer (studio floor & shadow clipped away) */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ filter: 'drop-shadow(0 12px 18px rgba(15, 23, 42, 0.24))' }}
            >
              <img
                src={SEVEN_SEATER_IMAGE_SRC}
                alt={lang === 'my' ? 'EV ကား ထိုင်ခုံပုံစံ' : 'Top-down EV cabin seat map'}
                draggable={false}
                decoding="async"
                referrerPolicy="no-referrer"
                style={{ clipPath: `url(#${clipId})` }}
                className="w-full h-full object-cover pointer-events-none select-none dark:brightness-[0.96]"
              />
            </div>

            {/* Non-clickable Driver badge on front-left cushion */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute flex items-center justify-center z-10"
              style={{ left: '29.4%', top: '44.0%', width: '17.4%', height: '10.6%' }}
            >
              <span className="rounded-md bg-[#1E2538]/82 border border-white/40 px-1.5 py-0.5 text-[7.5px] font-extrabold tracking-tight text-white shadow-xs leading-none text-center whitespace-nowrap">
                {lang === 'my' ? 'မောင်း' : 'Driver'}
              </span>
            </div>

            {/* Interactive Passenger Seat Buttons positioned directly over cabin seats */}
            {seats.map((seat) => {
              const spot = hotspots[seat.id];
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

              const isFrontHighlight = seat.tier === 'front';

              const overlayStyle =
                state === 'selected'
                  ? 'bg-[#FFCE00]/95 border-2 border-[#1E2538] text-[#1E2538] shadow-[0_0_0_2.5px_rgba(255,206,0,0.55),0_6px_14px_-4px_rgba(15,23,42,0.45)] scale-[1.03] z-20'
                  : state === 'booked'
                    ? 'bg-slate-900/78 border border-slate-400/60 text-slate-200 backdrop-blur-[1.5px]'
                    : state === 'locked'
                      ? 'bg-amber-950/82 border border-amber-400/85 border-dashed text-amber-200 backdrop-blur-[1.5px]'
                      : isFrontHighlight
                        ? 'bg-sky-950/48 hover:bg-[#1E2538]/85 border-[1.5px] border-cyan-300/90 hover:border-[#FFCE00] text-white backdrop-blur-[1px] shadow-[inset_0_0_10px_rgba(56,189,248,0.28)]'
                        : 'bg-emerald-950/48 hover:bg-[#1E2538]/85 border-[1.5px] border-emerald-300/90 hover:border-[#FFCE00] text-white backdrop-blur-[1px] shadow-[inset_0_0_10px_rgba(52,211,153,0.28)]';

              return (
                <button
                  key={seat.id}
                  type="button"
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
                  className={`absolute flex flex-col items-center justify-center rounded-xl px-0.5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFCE00] ${
                    isInteractive
                      ? 'cursor-pointer active:scale-95'
                      : 'cursor-not-allowed'
                  } ${overlayStyle}`}
                >
                  <span className="flex items-center justify-center gap-0.5 leading-none">
                    {state === 'selected' && (
                      <Check className="h-2.5 w-2.5 shrink-0 stroke-[3.2] text-[#1E2538]" />
                    )}
                    {state === 'booked' && (
                      <X className="h-2.5 w-2.5 shrink-0 stroke-[2.8] text-slate-300" />
                    )}
                    {state === 'locked' && (
                      <Lock className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                    )}
                    <span className="font-mono font-extrabold tracking-tight text-[10px]">
                      {seat.code}
                    </span>
                  </span>

                  <span
                    className={`font-mono font-extrabold tabular-nums leading-none mt-0.5 text-[8.5px] ${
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
      ) : (
        <div
          data-testid="five-seater-seatmap"
          className="relative mx-auto w-[258px] sm:w-[280px] rounded-[28px] bg-gradient-to-b from-white via-[#FAFBFD] to-[#F1F5F9] dark:from-[#F8FAFC] dark:via-[#F1F5F9] dark:to-[#E2E8F0] border border-slate-200/80 dark:border-slate-700/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-14px_rgba(15,23,42,0.22)] px-2 py-2 overflow-hidden select-none"
        >
          {/* Cropped framing box around visible car outline (x: 22%..78%, y: 8.5%..92%) */}
          <div className="relative mx-auto w-full aspect-[466/985] overflow-hidden">
            <div
              className="absolute"
              style={{
                left: '-39.29%',
                top: '-10.18%',
                width: '178.57%',
                aspectRatio: '832 / 1179',
              }}
            >
              <img
                src={FIVE_SEATER_IMAGE_SRC}
                alt={lang === 'my' ? '၅ ယောက်စီး EV ကား ထိုင်ခုံပုံစံ' : '5-seater top-down EV cabin seat map'}
                draggable={false}
                decoding="async"
                className="w-full h-full object-contain pointer-events-none select-none"
              />

              {/* Non-clickable Driver badge on front-left seat beneath the steering wheel */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute flex items-center justify-center z-10"
                style={{
                  left: FIVE_SEATER_DRIVER_SPOT.left,
                  top: FIVE_SEATER_DRIVER_SPOT.top,
                  width: FIVE_SEATER_DRIVER_SPOT.width,
                  height: FIVE_SEATER_DRIVER_SPOT.height,
                }}
              >
                <span className="rounded-md bg-[#1E2538]/88 border border-white/60 px-1 py-0.5 text-[7px] font-extrabold tracking-tight text-white shadow-xs leading-none text-center whitespace-nowrap">
                  {lang === 'my' ? 'မောင်း' : 'Driver'}
                </span>
              </div>

              {/* Interactive Passenger Seat Overlays: 1 front (F1) + 3 back row (R1, R2, R3) */}
              {seats.map((seat) => {
                const spot = hotspots[seat.id];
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
                    className={`absolute flex flex-col items-center justify-center rounded-xl px-0.5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFCE00] ${
                      isInteractive
                        ? 'cursor-pointer active:scale-95'
                        : 'cursor-not-allowed'
                    } ${overlayStyle}`}
                  >
                    <span className="flex items-center justify-center gap-0.5 leading-none">
                      {state === 'selected' && (
                        <Check className="h-2.5 w-2.5 shrink-0 stroke-[3.2] text-[#1E2538]" />
                      )}
                      {state === 'booked' && (
                        <X className="h-2.5 w-2.5 shrink-0 stroke-[2.8] text-slate-300" />
                      )}
                      {state === 'locked' && (
                        <Lock className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                      )}
                      <span
                        className={`font-mono font-extrabold tracking-tight leading-none ${
                          isFrontSeat ? 'text-[10.5px]' : 'text-[9.5px]'
                        }`}
                      >
                        {seat.code}
                      </span>
                    </span>

                    <span
                      className={`font-mono font-extrabold tabular-nums leading-none mt-1 ${
                        isFrontSeat ? 'text-[9px]' : 'text-[8px]'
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
      )}
    </div>
  );
};
