import React, { useId, useMemo } from 'react';
import { Navigation, Zap } from 'lucide-react';
import type { CityId, Language, RouteId } from '../types';
import {
  buildDynamicCorridorCurve,
  computeActiveRouteCamera,
  formatDistanceLabel,
  formatDurationLabel,
  getActiveCities,
  getCityById,
  getCityDisplayName,
  projectCityToSvg,
  projectPointToCamera,
  resolveRouteConfig,
} from '../data/routesConfig';

interface CorridorMapHeroProps {
  route: RouteId;
  originCityId?: CityId;
  destinationCityId?: CityId;
  lang: Language;
  durationLabel?: string;
  distanceLabel?: string;
  /** 0 = resting, 1 = sheet pulled fully over map */
  parallaxProgress?: number;
  className?: string;
}

export { projectCityToSvg, buildDynamicCorridorCurve, computeActiveRouteCamera, projectPointToCamera };

/**
 * Dynamic multi-city expressway corridor map.
 * Automatically centers the active route in the viewport, highlights origin/destination markers,
 * animates the directional Bézier corridor curve, and scales subtly under pull-up sheets.
 */
export const CorridorMapHero: React.FC<CorridorMapHeroProps> = ({
  route,
  originCityId,
  destinationCityId,
  lang,
  durationLabel,
  distanceLabel,
  parallaxProgress = 0,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const activeCities = useMemo(() => getActiveCities(), []);

  const resolvedConfig = useMemo(
    () => resolveRouteConfig(route, originCityId, destinationCityId),
    [route, originCityId, destinationCityId]
  );

  const fromCity = getCityById(originCityId ?? resolvedConfig.originCityId) ?? activeCities[0];
  const isIntermediate =
    Boolean(originCityId && destinationCityId && originCityId === destinationCityId) ||
    Boolean(originCityId && !destinationCityId);
  const toCity = isIntermediate
    ? undefined
    : getCityById(destinationCityId ?? resolvedConfig.destinationCityId);

  const fromLabel = getCityDisplayName(fromCity, lang);
  const toLabel = toCity
    ? getCityDisplayName(toCity, lang)
    : lang === 'my'
      ? 'မြို့ရွေးပါ'
      : 'Select destination';

  const rawOriginPt = fromCity ? projectCityToSvg(fromCity) : { x: 180, y: 150 };
  const rawDestPt = toCity ? projectCityToSvg(toCity) : null;

  const camera = useMemo(
    () => computeActiveRouteCamera(rawOriginPt, rawDestPt, 400, 122),
    [rawOriginPt.x, rawOriginPt.y, rawDestPt?.x, rawDestPt?.y]
  );

  const originPt = useMemo(
    () => projectPointToCamera(rawOriginPt, camera),
    [rawOriginPt.x, rawOriginPt.y, camera]
  );
  const destPt = useMemo(
    () => (rawDestPt ? projectPointToCamera(rawDestPt, camera) : null),
    [rawDestPt?.x, rawDestPt?.y, camera]
  );

  const curve = useMemo(() => {
    if (!destPt) return null;
    return buildDynamicCorridorCurve(originPt, destPt);
  }, [originPt.x, originPt.y, destPt?.x, destPt?.y]);

  const effectiveDistanceLabel =
    distanceLabel ?? formatDistanceLabel(resolvedConfig.distanceKm, lang);
  const effectiveDurationLabel =
    durationLabel ?? formatDurationLabel(resolvedConfig.durationMinutes, lang);

  const routeGradId = `ev-route-grad-${uid}`;
  const gridId = `ev-map-grid-${uid}`;
  const glowId = `ev-route-glow-${uid}`;

  const clampedParallax = Math.min(1, Math.max(0, parallaxProgress));
  const mapLayerStyle: React.CSSProperties = {
    transform: `translate3d(0, ${-clampedParallax * 10}px, 0) scale(${1 - clampedParallax * 0.04})`,
    opacity: 1 - clampedParallax * 0.42,
  };

  // Shift background subtle geography gently with camera so panning feels anchored to a real map
  const bgOffsetX = Math.round((400 - camera.centerX) * 0.35);
  const bgOffsetY = Math.round((130 - camera.centerY) * 0.35);

  // Position labels cleanly so origin & destination never overlap each other or bottom sheet edge
  const originLabelY =
    destPt && originPt.y < destPt.y
      ? Math.max(58, originPt.y - 18)
      : Math.min(184, originPt.y + 26);
  const destLabelY =
    destPt && destPt.y <= originPt.y
      ? Math.max(58, destPt.y - 18)
      : Math.min(184, (destPt?.y ?? 90) + 26);

  return (
    <div
      data-testid="corridor-map-hero"
      data-route-id={resolvedConfig.id}
      data-active-center-x={destPt ? Math.round((originPt.x + destPt.x) / 2) : originPt.x}
      data-active-center-y={destPt ? Math.round((originPt.y + destPt.y) / 2) : originPt.y}
      className={`relative overflow-hidden bg-[#EAEFF7] dark:bg-[#0F172A] select-none ${className}`}
      aria-hidden="true"
    >
      <div
        className="absolute inset-0 will-change-transform transition-opacity duration-150"
        style={mapLayerStyle}
      >
        {/* Stylized Myanmar Expressway Vector Map */}
        <svg
          viewBox="0 0 800 260"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 h-full w-full"
        >
          <defs>
            <pattern
              id={gridId}
              width="56"
              height="56"
              patternUnits="userSpaceOnUse"
              patternTransform={`translate(${bgOffsetX} ${bgOffsetY})`}
            >
              <path
                d="M 56 0 L 0 0 0 56"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                className="text-slate-300/65 dark:text-slate-700/40"
              />
            </pattern>

            {destPt && (
              <linearGradient
                id={routeGradId}
                x1={originPt.x}
                y1={originPt.y}
                x2={destPt.x}
                y2={destPt.y}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#FFCE00" />
                <stop offset="52%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#DC2626" />
              </linearGradient>
            )}

            <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <rect width="800" height="260" fill={`url(#${gridId})`} />

          {/* Subtle topographic landscape & river arcs that drift gently with active route pan */}
          <g transform={`translate(${bgOffsetX} ${bgOffsetY})`}>
            <path
              d="M -180 60 Q 190 25, 360 88 T 980 155"
              fill="none"
              stroke="currentColor"
              strokeWidth="26"
              strokeLinecap="round"
              className="text-emerald-200/35 dark:text-emerald-900/20"
            />
            <path
              d="M -160 225 C 140 198, 235 98, 395 128 C 530 154, 640 62, 980 48"
              fill="none"
              stroke="currentColor"
              strokeWidth="14"
              strokeLinecap="round"
              className="text-white/90 dark:text-slate-800/90"
            />
            <path
              d="M 95 -60 L 215 320 M 465 -60 L 568 320 M 690 -60 L 745 320"
              fill="none"
              stroke="currentColor"
              strokeWidth="9"
              className="text-white/80 dark:text-slate-800/80"
            />
          </g>

          {/* Subtle EV Network Backbone connecting all active cities in projected camera space */}
          {activeCities.length > 1 && (
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="4 6"
              className="text-slate-400/45 dark:text-slate-600/50 transition-all duration-300"
              points={[...activeCities]
                .sort((a, b) => a.mapX - b.mapX)
                .map((c) => {
                  const pt = projectPointToCamera(projectCityToSvg(c), camera);
                  return `${pt.x},${pt.y}`;
                })
                .join(' ')}
            />
          )}

          {/* Secondary Inactive-Route City Nodes */}
          {activeCities.map((city) => {
            if (city.id === fromCity?.id || city.id === toCity?.id) return null;
            const pt = projectPointToCamera(projectCityToSvg(city), camera);
            if (pt.x < -30 || pt.x > 830 || pt.y < -30 || pt.y > 290) return null;
            return (
              <g key={city.id} className="opacity-65">
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="4"
                  fill="currentColor"
                  className="text-slate-500 dark:text-slate-400"
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="7.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  className="text-slate-400/50 dark:text-slate-600"
                />
                <text
                  x={pt.x}
                  y={pt.y + 17}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 text-[9px] font-bold tracking-wider uppercase"
                >
                  {city.code}
                </text>
              </g>
            );
          })}

          {/* Dynamic Active Route Curve */}
          {curve && (
            <>
              {/* Soft Golden Expressway Halo */}
              <path
                d={curve.pathD}
                fill="none"
                stroke="#FFCE00"
                strokeWidth="14"
                strokeLinecap="round"
                className="opacity-20 dark:opacity-15 transition-all duration-300"
              />

              {/* Active EV Corridor Line */}
              <path
                d={curve.pathD}
                fill="none"
                stroke={`url(#${routeGradId})`}
                strokeWidth="5"
                strokeLinecap="round"
                filter={`url(#${glowId})`}
                className="transition-all duration-300"
              />

              {/* Directional Animated Flow Dash */}
              <path
                d={curve.pathD}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeDasharray="6 10"
                className="opacity-70 dark:opacity-50 animate-route-dash"
              />

              {/* Dynamic Midpoint EV Rest / Supercharge Milestone */}
              <circle
                cx={curve.midpoint.x}
                cy={curve.midpoint.y}
                r="5.5"
                fill="#1E2538"
                stroke="#FFCE00"
                strokeWidth="2.5"
              />
              {resolvedConfig.evHubLabel && (
                <text
                  x={curve.midpoint.x}
                  y={Math.max(42, curve.midpoint.y - 14)}
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-[9.5px] font-bold tracking-wider uppercase"
                >
                  {resolvedConfig.evHubLabel}
                </text>
              )}
            </>
          )}

          {/* Origin Golden Pickup Node */}
          <circle cx={originPt.x} cy={originPt.y} r="28" fill="#FFCE00" className="opacity-25" />
          <circle cx={originPt.x} cy={originPt.y} r="15" fill="#FFCE00" className="opacity-35" />
          <circle
            cx={originPt.x}
            cy={originPt.y}
            r="10"
            fill="#FFCE00"
            stroke="#1E2538"
            strokeWidth="3.5"
          />
          <text
            x={originPt.x}
            y={originLabelY}
            textAnchor="middle"
            className="fill-[#1E2538] dark:fill-[#FFCE00] text-[11px] font-extrabold tracking-wide uppercase"
          >
            {fromLabel}
          </text>

          {/* Destination Crimson Pin */}
          {destPt && toCity && (
            <>
              <circle cx={destPt.x} cy={destPt.y} r="22" fill="#DC2626" className="opacity-20" />
              <circle
                cx={destPt.x}
                cy={destPt.y}
                r="9"
                fill="#DC2626"
                stroke="#FFFFFF"
                strokeWidth="3"
              />
              <text
                x={destPt.x}
                y={destLabelY}
                textAnchor="middle"
                className="fill-[#1E2538] dark:fill-slate-100 text-[11px] font-extrabold tracking-wide uppercase"
              >
                {toLabel}
              </text>
            </>
          )}
        </svg>
      </div>

      {/* Top-Left Dynamic Route Pill */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 max-w-[calc(100%-24px)]">
        <div className="inline-flex items-center gap-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-700/80 backdrop-blur-md px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-sm text-xs font-extrabold text-[#1E2538] dark:text-white">
          <span className="h-6 w-6 rounded-full bg-[#FFCE00] text-[#1E2538] flex items-center justify-center shrink-0">
            <Navigation className="h-3.5 w-3.5" />
          </span>
          <span data-testid="map-route-pill" className="truncate">
            {fromLabel} → {toLabel}
          </span>
        </div>
      </div>

      {/* Bottom-Right Dynamic Distance & Duration Pill */}
      {!isIntermediate && (
        <div className="absolute bottom-8 right-3 sm:bottom-9 sm:right-4 z-10">
          <div
            data-testid="map-telemetry-pill"
            className="inline-flex items-center gap-1.5 sm:gap-2 rounded-2xl bg-[#1E2538]/95 dark:bg-slate-950/95 border border-white/15 dark:border-[#FFCE00]/35 backdrop-blur-md text-white px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-md text-[11px] sm:text-xs font-bold tabular-nums whitespace-nowrap"
          >
            <Zap className="h-3.5 w-3.5 text-[#FFCE00] shrink-0" />
            <span className="text-[#FFCE00] font-extrabold">{effectiveDistanceLabel}</span>
            <span className="opacity-45">·</span>
            <span className="text-slate-100">{effectiveDurationLabel}</span>
          </div>
        </div>
      )}
    </div>
  );
};
