import React from 'react';
import { Navigation } from 'lucide-react';
import type { Language, RouteId } from '../types';
import { getRouteEndpoints } from '../utils/availability';

interface CorridorMapHeroProps {
  route: RouteId;
  lang: Language;
  durationLabel: string;
  distanceLabel: string;
  className?: string;
}

/**
 * Clean vector corridor map inspired by the Taxi UI Kit screen headers:
 * minimalist road network, golden pickup halo, navy route line, and crimson destination pin.
 */
export const CorridorMapHero: React.FC<CorridorMapHeroProps> = ({
  route,
  lang,
  durationLabel,
  distanceLabel,
  className = '',
}) => {
  const { from, to } = getRouteEndpoints(route, lang);
  const isTgoToYgn = route === 'tgo-ygn';

  return (
    <div
      className={`relative overflow-hidden bg-[#EEF1F6] dark:bg-[#131A2A] select-none ${className}`}
      aria-hidden="true"
    >
      {/* Subtle UI-Kit Urban & Expressway Map Grid SVG */}
      <svg
        viewBox="0 0 800 260"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <pattern id="ev-map-grid" width="64" height="64" patternUnits="userSpaceOnUse">
            <path
              d="M 64 0 L 0 0 0 64"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              className="text-slate-300/60 dark:text-slate-700/45"
            />
          </pattern>
        </defs>
        <rect width="800" height="260" fill="url(#ev-map-grid)" />

        {/* Secondary roads */}
        <path
          d="M -20 210 C 140 185, 220 90, 380 120 C 520 148, 630 55, 820 45"
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
          strokeLinecap="round"
          className="text-white/90 dark:text-slate-800/90"
        />
        <path
          d="M 80 -10 L 210 270 M 470 -10 L 580 270"
          fill="none"
          stroke="currentColor"
          strokeWidth="10"
          className="text-white/80 dark:text-slate-800/80"
        />

        {/* Active Expressway Route Line */}
        <path
          d="M 175 162 C 295 152, 345 92, 465 112 C 550 126, 585 88, 635 84"
          fill="none"
          stroke="#2563EB"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="1 0"
          className="opacity-85"
        />

        {/* Origin Golden Pickup Halo */}
        <circle
          cx={isTgoToYgn ? 175 : 635}
          cy={isTgoToYgn ? 162 : 84}
          r="34"
          fill="#FFCE00"
          className="opacity-25"
        />
        <circle
          cx={isTgoToYgn ? 175 : 635}
          cy={isTgoToYgn ? 162 : 84}
          r="12"
          fill="#FFCE00"
          stroke="#1E2538"
          strokeWidth="3.5"
        />

        {/* Destination Crimson Pin */}
        <circle
          cx={isTgoToYgn ? 635 : 175}
          cy={isTgoToYgn ? 84 : 162}
          r="18"
          fill="#DC2626"
          className="opacity-20"
        />
        <circle
          cx={isTgoToYgn ? 635 : 175}
          cy={isTgoToYgn ? 84 : 162}
          r="9"
          fill="#DC2626"
          stroke="#FFFFFF"
          strokeWidth="3"
        />
      </svg>

      {/* Clean Corner Route Chip */}
      <div className="relative z-10 flex items-center justify-between p-4 sm:p-5">
        <div className="inline-flex items-center gap-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 px-3.5 py-2 shadow-sm text-xs font-bold text-[#1E2538] dark:text-white">
          <span className="h-6 w-6 rounded-full bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
            <Navigation className="h-3.5 w-3.5" />
          </span>
          <span className="truncate">{from} → {to}</span>
        </div>

        <div className="inline-flex items-center gap-2 rounded-2xl bg-[#1E2538] text-white px-3.5 py-2 shadow-sm text-xs font-bold tabular-nums">
          <span className="text-[#FFCE00]">{distanceLabel}</span>
          <span className="opacity-40">·</span>
          <span>{durationLabel}</span>
        </div>
      </div>
    </div>
  );
};
