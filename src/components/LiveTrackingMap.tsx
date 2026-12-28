import React, { useEffect, useRef, useState } from 'react';
import { Compass, LocateFixed, Navigation, Radio } from 'lucide-react';
import type { DriverLiveLocation, Language } from '../types';
import { interpolateCoordinates, type GeoCoord } from '../utils/dispatchLifecycle';

interface LiveTrackingMapProps {
  origin: GeoCoord;
  destination: GeoCoord;
  liveLocation?: DriverLiveLocation | null;
  driverName?: string;
  plateNumber?: string;
  lang: Language;
  heightClass?: string;
  badgeBottomClass?: string;
}

const FREE_RASTER_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: 'raster' as const,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster' as const,
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

function formatLastSeen(iso?: string, lang: Language = 'en'): string {
  if (!iso) return lang === 'my' ? 'GPS စောင့်ဆိုင်းနေသည်' : 'Waiting for GPS';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000));
  if (diffSec < 15) return lang === 'my' ? 'ယခုလေးတင်' : 'Just now';
  if (diffSec < 60) return lang === 'my' ? `${diffSec} စက္ကန့်အကြာ` : `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === 'my' ? `${mins} မိနစ်အကြာ` : `${mins}m ago`;
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({
  origin,
  destination,
  liveLocation,
  driverName,
  plateNumber,
  lang,
  heightClass = 'h-56 sm:h-64',
  badgeBottomClass = 'bottom-2',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const driverMarkerRef = useRef<import('maplibre-gl').Marker | null>(null);
  const currentPosRef = useRef<{ lat: number; lng: number } | null>(
    liveLocation ? { lat: liveLocation.lat, lng: liveLocation.lng } : null
  );
  const animFrameRef = useRef<number | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [followDriver, setFollowDriver] = useState(true);
  const followRef = useRef(true);
  followRef.current = followDriver;

  // Dynamic import keeps maplibre-gl out of the main bundle
  useEffect(() => {
    let cancelled = false;

    const mountMap = async () => {
      if (!containerRef.current) return;
      try {
        const [maplibreglMod] = await Promise.all([
          import('maplibre-gl'),
          import('maplibre-gl/dist/maplibre-gl.css'),
        ]);
        if (cancelled || !containerRef.current) return;
        const maplibregl =
          (maplibreglMod as unknown as { default?: typeof maplibreglMod })
            .default ?? maplibreglMod;

        const centerLng = liveLocation
          ? liveLocation.lng
          : (origin.lng + destination.lng) / 2;
        const centerLat = liveLocation
          ? liveLocation.lat
          : (origin.lat + destination.lat) / 2;

        const map = new maplibregl.Map({
          container: containerRef.current,
          style: FREE_RASTER_STYLE,
          center: [centerLng, centerLat],
          zoom: liveLocation ? 11 : 7,
          attributionControl: false,
        });

        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

        // Never hijack user pan/zoom once user interacts
        map.on('dragstart', () => setFollowDriver(false));
        map.on('zoomstart', () => setFollowDriver(false));
        map.on('error', () => {
          // Ignore individual tile fetch errors in offline headless environments
        });

        map.on('load', () => {
          if (cancelled) return;
          map.addSource('route-line', {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [origin.lng, origin.lat],
                  [destination.lng, destination.lat],
                ],
              },
            },
          });

          map.addLayer({
            id: 'route-line-layer',
            type: 'line',
            source: 'route-line',
            paint: {
              'line-color': '#1E2538',
              'line-width': 3.5,
              'line-dasharray': [2, 2],
              'line-opacity': 0.75,
            },
          });

          // Origin & destination pins
          const originEl = document.createElement('div');
          originEl.className =
            'h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white shadow';
          new maplibregl.Marker({ element: originEl })
            .setLngLat([origin.lng, origin.lat])
            .addTo(map);

          const destEl = document.createElement('div');
          destEl.className =
            'h-3.5 w-3.5 rounded-full bg-[#FFCE00] ring-2 ring-[#1E2538] shadow';
          new maplibregl.Marker({ element: destEl })
            .setLngLat([destination.lng, destination.lat])
            .addTo(map);

          // Live EV driver marker
          const evEl = document.createElement('div');
          evEl.className =
            'h-8 w-8 rounded-full bg-[#1E2538] text-[#FFCE00] border-2 border-[#FFCE00] shadow-lg flex items-center justify-center text-[10px] font-extrabold';
          evEl.textContent = 'EV';
          const initialPos = currentPosRef.current ?? origin;
          driverMarkerRef.current = new maplibregl.Marker({ element: evEl })
            .setLngLat([initialPos.lng, initialPos.lat])
            .addTo(map);

          if (!liveLocation) {
            const bounds = new maplibregl.LngLatBounds()
              .extend([origin.lng, origin.lat])
              .extend([destination.lng, destination.lat]);
            map.fitBounds(bounds, { padding: 48, maxZoom: 11, duration: 0 });
          }

          setMapReady(true);
        });

        mapRef.current = map;
      } catch {
        if (!cancelled) {
          setWebglUnavailable(true);
        }
      }
    };

    void mountMap();

    return () => {
      cancelled = true;
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
      driverMarkerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [origin.lat, origin.lng, destination.lat, destination.lng]);

  // Smoothly interpolate EV marker when live coordinates update
  useEffect(() => {
    if (!liveLocation || !mapReady || !driverMarkerRef.current) return;
    const target = { lat: liveLocation.lat, lng: liveLocation.lng };
    const start = currentPosRef.current ?? target;
    currentPosRef.current = target;

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
    }

    const startTime = performance.now();
    const durationMs = 700;

    const tick = (now: number) => {
      const alpha = Math.min(1, (now - startTime) / durationMs);
      const pos = interpolateCoordinates(start, target, alpha);
      driverMarkerRef.current?.setLngLat([pos.lng, pos.lat]);
      if (alpha < 1) {
        animFrameRef.current = requestAnimationFrame(tick);
      }
    };
    animFrameRef.current = requestAnimationFrame(tick);

    if (followRef.current && mapRef.current) {
      mapRef.current.easeTo({
        center: [target.lng, target.lat],
        duration: 600,
      });
    }
  }, [liveLocation?.lat, liveLocation?.lng, liveLocation?.updatedAt, mapReady]);

  const handleRecenter = () => {
    setFollowDriver(true);
    if (mapRef.current && liveLocation) {
      mapRef.current.easeTo({
        center: [liveLocation.lng, liveLocation.lat],
        zoom: 12,
        duration: 500,
      });
    }
  };

  const speedKmh =
    typeof liveLocation?.speed === 'number' && Number.isFinite(liveLocation.speed)
      ? Math.max(0, Math.round(liveLocation.speed * 3.6))
      : null;

  return (
    <div
      data-testid="live-tracking-map"
      className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 overflow-hidden"
    >
      <div className="px-3.5 py-2.5 bg-[#1E2538] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Radio
            className={`h-3.5 w-3.5 shrink-0 ${
              liveLocation ? 'text-emerald-400 animate-pulse' : 'text-amber-300'
            }`}
          />
          <span className="font-bold truncate">
            {driverName || (lang === 'my' ? 'EV ယာဉ်မောင်း' : 'EV Driver')}
            {plateNumber ? ` · ${plateNumber}` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-300 tabular-nums">
          {speedKmh !== null && <span>{speedKmh} km/h</span>}
          <span>{formatLastSeen(liveLocation?.updatedAt, lang)}</span>
          {!followDriver && liveLocation && (
            <button
              type="button"
              onClick={handleRecenter}
              className="inline-flex items-center gap-1 rounded-lg bg-[#FFCE00] px-2 py-0.5 text-[10px] font-extrabold text-[#1E2538] cursor-pointer"
            >
              <LocateFixed className="h-3 w-3" />
              {lang === 'my' ? 'ပြန်ချိန်' : 'Re-center'}
            </button>
          )}
        </div>
      </div>

      <div className={`relative w-full ${heightClass}`}>
        {!webglUnavailable ? (
          <div ref={containerRef} className="h-full w-full" />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-4 text-center bg-slate-100 dark:bg-slate-800 space-y-2">
            <Compass className="h-7 w-7 text-[#1E2538] dark:text-[#FFCE00]" />
            <p className="text-xs font-bold text-[#1E2538] dark:text-white">
              {lang === 'my' ? origin.labelMy : origin.labelEn} →{' '}
              {lang === 'my' ? destination.labelMy : destination.labelEn}
            </p>
            <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
              {liveLocation
                ? `GPS: ${liveLocation.lat.toFixed(5)}, ${liveLocation.lng.toFixed(5)}`
                : lang === 'my'
                  ? 'GPS တည်နေရာ စောင့်ဆိုင်းနေသည်'
                  : 'Awaiting live GPS ping'}
            </p>
          </div>
        )}

        {/* Lightweight coordinates bar */}
        <div className={`pointer-events-none absolute ${badgeBottomClass} left-2 right-2 flex flex-wrap items-center justify-between gap-2`}>
          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-xs border border-slate-200/80 dark:border-slate-700 px-2.5 py-1 text-[10px] font-mono font-bold text-[#1E2538] dark:text-slate-100 shadow-xs tabular-nums">
            <Navigation className="h-3 w-3 text-[#D97706] dark:text-[#FFCE00]" />
            {liveLocation ? (
              <span>
                {liveLocation.lat.toFixed(5)}, {liveLocation.lng.toFixed(5)}
              </span>
            ) : (
              <span>
                {lang === 'my' ? 'တည်နေရာ စတင်မစီးသေးပါ' : 'Live GPS not started yet'}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
