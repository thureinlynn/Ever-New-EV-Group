import React, { useId } from 'react';
import { Navigation, Zap } from 'lucide-react';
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
 * Creative expressway corridor map with diagonally separated HUD badges
 * so route and distance/duration never touch on compact mobile screens.
 */
export const CorridorMapHero: React.FC<CorridorMapHeroProps> = ({
  route,
  lang,
  durationLabel,
  distanceLabel,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const { from, to } = getRouteEndpoints(route, lang);
  const isTgoToYgn = route === 'tgo-ygn';

  const originX = isTgoToYgn ? 158 : 642;
  const originY = isTgoToYgn ? 174 : 74;
  const destX = isTgoToYgn ? 642 : 158;
  const destY = isTgoToYgn ? 74 : 174;

  const routeGradId = `ev-route-grad-${uid}`;
  const gridId = `ev-map-grid-${uid}`;
  const glowId = `ev-route-glow-${uid}`;

  return (
    <div
      className={`relative overflow-hidden bg-[#EAEFF7] dark:bg-[#0F172A] select-none ${className}`}
      aria-hidden="true"
    >
      {/* Stylized Myanmar Expressway Vector Map */}
      <svg
        viewBox="0 0 800 260"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <pattern id={gridId} width="56" height="56" patternUnits="userSpaceOnUse">
            <path
              d="M 56 0 L 0 0 0 56"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
              className="text-slate-300/65 dark:text-slate-700/40"
            />
          </pattern>

          <linearGradient id={routeGradId} x1={originX} y1={originY} x2={destX} y2={destY} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFCE00" />
            <stop offset="52%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>

          <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width="800" height="260" fill={`url(#${gridId})`} />

        {/* Subtle topographic landscape & river arcs */}
        <path
          d="M -30 60 Q 190 25, 360 88 T 830 155"
          fill="none"
          stroke="currentColor"
          strokeWidth="26"
          strokeLinecap="round"
          className="text-emerald-200/35 dark:text-emerald-900/20"
        />
        <path
          d="M -20 225 C 140 198, 235 98, 395 128 C 530 154, 640 62, 820 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="14"
          strokeLinecap="round"
          className="text-white/90 dark:text-slate-800/90"
        />
        <path
          d="M 95 -10 L 215 270 M 465 -10 L 568 270 M 690 -10 L 745 270"
          fill="none"
          stroke="currentColor"
          strokeWidth="9"
          className="text-white/80 dark:text-slate-800/80"
        />

        {/* Soft Golden Expressway Halo */}
        <path
          d="M 158 174 C 280 162, 342 94, 462 114 C 546 128, 592 84, 642 74"
          fill="none"
          stroke="#FFCE00"
          strokeWidth="14"
          strokeLinecap="round"
          className="opacity-20 dark:opacity-15"
        />

        {/* Active EV Corridor Line */}
        <path
          d="M 158 174 C 280 162, 342 94, 462 114 C 546 128, 592 84, 642 74"
          fill="none"
          stroke={`url(#${routeGradId})`}
          strokeWidth="5"
          strokeLinecap="round"
          filter={`url(#${glowId})`}
        />
        <path
          d="M 158 174 C 280 162, 342 94, 462 114 C 546 128, 592 84, 642 74"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="6 10"
          className="opacity-65 dark:opacity-45"
        />

        {/* Midpoint EV Rest / Supercharge Milestone */}
        <circle
          cx="408"
          cy="113"
          r="6"
          fill="#1E2538"
          stroke="#FFCE00"
          strokeWidth="2.5"
        />
        <text
          x="408"
          y="97"
          textAnchor="middle"
          className="fill-slate-600 dark:fill-slate-300 text-[10px] font-bold tracking-wider uppercase"
        >
          115 Mi · EV Hub
        </text>

        {/* Origin Golden Pickup Node */}
        <circle cx={originX} cy={originY} r="28" fill="#FFCE00" className="opacity-25" />
        <circle cx={originX} cy={originY} r="15" fill="#FFCE00" className="opacity-35" />
        <circle
          cx={originX}
          cy={originY}
          r="10"
          fill="#FFCE00"
          stroke="#1E2538"
          strokeWidth="3.5"
        />
        <text
          x={originX}
          y={originY + 28}
          textAnchor="middle"
          className="fill-[#1E2538] dark:fill-[#FFCE00] text-[11px] font-extrabold tracking-wide uppercase"
        >
          {from}
        </text>

        {/* Destination Crimson Pin */}
        <circle cx={destX} cy={destY} r="22" fill="#DC2626" className="opacity-20" />
        <circle
          cx={destX}
          cy={destY}
          r="9"
          fill="#DC2626"
          stroke="#FFFFFF"
          strokeWidth="3"
        />
        <text
          x={destX}
          y={destY - 18}
          textAnchor="middle"
          className="fill-[#1E2538] dark:fill-slate-100 text-[11px] font-extrabold tracking-wide uppercase"
        >
          {to}
        </text>
      </svg>

      {/* Top-Left Route Pill (always clear of telemetry badge) */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 max-w-[calc(100%-24px)]">
        <div className="inline-flex items-center gap-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-700/80 backdrop-blur-md px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-sm text-xs font-extrabold text-[#1E2538] dark:text-white">
          <span className="h-6 w-6 rounded-full bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
            <Navigation className="h-3.5 w-3.5" />
          </span>
          <span className="truncate">{from} → {to}</span>
        </div>
      </div>

      {/* Bottom-Right Distance & Duration Pill (diagonally separated, positioned clear of -mt-6 card overlap) */}
      <div className="absolute bottom-8 right-3 sm:bottom-9 sm:right-4 z-10">
        <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-2xl bg-[#1E2538]/95 dark:bg-slate-950/95 border border-white/15 dark:border-[#FFCE00]/35 backdrop-blur-md text-white px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-md text-[11px] sm:text-xs font-bold tabular-nums whitespace-nowrap">
          <Zap className="h-3.5 w-3.5 text-[#FFCE00] shrink-0" />
          <span className="text-[#FFCE00] font-extrabold">{distanceLabel}</span>
          <span className="opacity-45">·</span>
          <span className="text-slate-100">{durationLabel}</span>
        </div>
      </div>
    </div>
  );
};
