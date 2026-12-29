import React, { useEffect, useRef, useState } from 'react';
import { Compass, LocateFixed, MapPin, Navigation, Radio } from 'lucide-react';
import type { DriverLiveLocation, Language } from '../types';
import {
  computeMapBounds,
  formatDistanceBetween,
  interpolateCoordinates,
  isValidLatLng,
  type GeoCoord,
} from '../utils/dispatchLifecycle';
import {
  queryLocationPermissionState,
  requestCurrentGeoPosition,
  type BrowserPermissionState,
} from '../utils/permissions';

const PERM_SYNC_EVENT = 'evernew-device-permissions-sync';

interface LiveTrackingMapProps {
  origin: GeoCoord;
  destination: GeoCoord;
  liveLocation?: DriverLiveLocation | null;
  userLocation?: { lat: number; lng: number } | null;
  showUserLocation?: boolean;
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

function createUserMarkerElement(label: string): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.setAttribute('data-testid', 'map-user-marker');
  wrapper.className = 'relative flex flex-col items-center pointer-events-none select-none';

  const pill = document.createElement('span');
  pill.className =
    'mb-1 rounded-full bg-sky-600 text-white px-2 py-0.5 text-[9px] font-extrabold leading-none shadow-md border border-white whitespace-nowrap';
  pill.textContent = label;
  wrapper.appendChild(pill);

  const pinBox = document.createElement('span');
  pinBox.className = 'relative flex h-5 w-5 items-center justify-center';

  const pulse = document.createElement('span');
  pulse.className = 'absolute inline-flex h-full w-full rounded-full bg-sky-400/50 animate-ping';
  pinBox.appendChild(pulse);

  const core = document.createElement('span');
  core.className =
    'relative h-3.5 w-3.5 rounded-full bg-sky-500 border-2 border-white shadow-md';
  pinBox.appendChild(core);

  wrapper.appendChild(pinBox);
  return wrapper;
}

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({
  origin,
  destination,
  liveLocation,
  userLocation,
  showUserLocation = true,
  driverName,
  plateNumber,
  lang,
  heightClass = 'h-56 sm:h-64',
  badgeBottomClass = 'bottom-2',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const maplibreglRef = useRef<typeof import('maplibre-gl') | null>(null);
  const driverMarkerRef = useRef<import('maplibre-gl').Marker | null>(null);
  const userMarkerRef = useRef<import('maplibre-gl').Marker | null>(null);
  const currentPosRef = useRef<{ lat: number; lng: number } | null>(
    liveLocation ? { lat: liveLocation.lat, lng: liveLocation.lng } : null
  );
  const animFrameRef = useRef<number | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [followDriver, setFollowDriver] = useState(true);
  const followRef = useRef(true);
  followRef.current = followDriver;

  const [locationPerm, setLocationPerm] = useState<BrowserPermissionState>('default');
  const [geoUserLoc, setGeoUserLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [requestingUserLoc, setRequestingUserLoc] = useState(false);
  const [userLocHint, setUserLocHint] = useState<string | null>(null);

  const effectiveUserLocation = isValidLatLng(geoUserLoc)
    ? geoUserLoc
    : isValidLatLng(userLocation)
      ? userLocation
      : null;

  // Keep location permission state synchronized and watch GPS silently once already granted
  useEffect(() => {
    if (!showUserLocation) return;
    let active = true;

    const checkPerm = async () => {
      const state = await queryLocationPermissionState();
      if (active) setLocationPerm(state);
    };

    void checkPerm();
    const onSync = () => {
      void checkPerm();
    };
    window.addEventListener(PERM_SYNC_EVENT, onSync);
    window.addEventListener('focus', onSync);
    return () => {
      active = false;
      window.removeEventListener(PERM_SYNC_EVENT, onSync);
      window.removeEventListener('focus', onSync);
    };
  }, [showUserLocation]);

  useEffect(() => {
    if (!showUserLocation || locationPerm !== 'granted') return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (isValidLatLng(next)) {
          setGeoUserLoc(next);
          setUserLocHint(null);
        }
      },
      () => {
        // Keep last known coordinates quietly if GPS temporarily drops
      },
      { enableHighAccuracy: false, maximumAge: 15000, timeout: 15000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [showUserLocation, locationPerm]);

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
        maplibreglRef.current = maplibregl;

        const centerLng = liveLocation
          ? liveLocation.lng
          : effectiveUserLocation
            ? effectiveUserLocation.lng
            : (origin.lng + destination.lng) / 2;
        const centerLat = liveLocation
          ? liveLocation.lat
          : effectiveUserLocation
            ? effectiveUserLocation.lat
            : (origin.lat + destination.lat) / 2;

        const map = new maplibregl.Map({
          container: containerRef.current,
          style: FREE_RASTER_STYLE,
          center: [centerLng, centerLat],
          zoom: liveLocation ? 11 : effectiveUserLocation ? 10 : 7,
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
            const boundsPoints = computeMapBounds([
              origin,
              destination,
              effectiveUserLocation,
            ]);
            if (boundsPoints) {
              const bounds = new maplibregl.LngLatBounds(
                boundsPoints[0],
                boundsPoints[1]
              );
              map.fitBounds(bounds, { padding: 48, maxZoom: 11, duration: 0 });
            }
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
      setMapReady(false);
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
      driverMarkerRef.current = null;
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [origin.lat, origin.lng, destination.lat, destination.lng]);

  // Keep user location pin synchronized on MapLibre canvas
  useEffect(() => {
    if (!showUserLocation || !mapReady || !mapRef.current || !maplibreglRef.current) {
      return;
    }

    if (!effectiveUserLocation) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      return;
    }

    const label = lang === 'my' ? 'သင်' : 'You';
    if (!userMarkerRef.current) {
      const markerEl = createUserMarkerElement(label);
      userMarkerRef.current = new maplibreglRef.current.Marker({
        element: markerEl,
        anchor: 'bottom',
      })
        .setLngLat([effectiveUserLocation.lng, effectiveUserLocation.lat])
        .addTo(mapRef.current);
      userMarkerRef.current.getElement().style.zIndex = '5';
    } else {
      userMarkerRef.current.setLngLat([
        effectiveUserLocation.lng,
        effectiveUserLocation.lat,
      ]);
      const pill = userMarkerRef.current.getElement().querySelector('span');
      if (pill) pill.textContent = label;
    }
  }, [
    showUserLocation,
    mapReady,
    effectiveUserLocation?.lat,
    effectiveUserLocation?.lng,
    lang,
  ]);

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

  const handleMyLocationAction = async () => {
    setUserLocHint(null);
    if (effectiveUserLocation) {
      setFollowDriver(false);
      mapRef.current?.easeTo({
        center: [effectiveUserLocation.lng, effectiveUserLocation.lat],
        zoom: 12,
        duration: 500,
      });
      return;
    }

    setRequestingUserLoc(true);
    try {
      const res = await requestCurrentGeoPosition();
      setLocationPerm(res.permission);
      if (res.ok) {
        const nextLoc = { lat: res.lat, lng: res.lng };
        setGeoUserLoc(nextLoc);
        setFollowDriver(false);
        mapRef.current?.easeTo({
          center: [nextLoc.lng, nextLoc.lat],
          zoom: 12,
          duration: 500,
        });
        window.dispatchEvent(new CustomEvent(PERM_SYNC_EVENT));
      } else {
        setUserLocHint(
          res.permission === 'denied'
            ? lang === 'my'
              ? 'တည်နေရာ ခွင့်ပြုချက် ပိတ်ထားပါသည်'
              : 'Location blocked in browser settings'
            : lang === 'my'
              ? 'တည်နေရာ ရယူ၍ မရသေးပါ'
              : 'Unable to detect your location'
        );
      }
    } finally {
      setRequestingUserLoc(false);
    }
  };

  const speedKmh =
    typeof liveLocation?.speed === 'number' && Number.isFinite(liveLocation.speed)
      ? Math.max(0, Math.round(liveLocation.speed * 3.6))
      : null;

  const userToEvDistance =
    effectiveUserLocation && liveLocation
      ? formatDistanceBetween(effectiveUserLocation, liveLocation, lang)
      : '';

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
                ? `EV GPS: ${liveLocation.lat.toFixed(5)}, ${liveLocation.lng.toFixed(5)}`
                : lang === 'my'
                  ? 'EV GPS တည်နေရာ စောင့်ဆိုင်းနေသည်'
                  : 'Awaiting live EV GPS ping'}
            </p>
            {effectiveUserLocation && (
              <p
                data-testid="map-user-fallback-coords"
                className="font-mono text-[11px] font-bold text-sky-700 dark:text-sky-300 tabular-nums"
              >
                {lang === 'my' ? 'သင့်တည်နေရာ' : 'You'}:{' '}
                {effectiveUserLocation.lat.toFixed(5)}, {effectiveUserLocation.lng.toFixed(5)}
                {userToEvDistance ? ` · ${userToEvDistance}` : ''}
              </p>
            )}
          </div>
        )}

        {/* Lightweight coordinates & user location control bar */}
        <div
          className={`pointer-events-none absolute ${badgeBottomClass} left-2 right-2 flex flex-wrap items-center justify-between gap-2`}
        >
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

          {showUserLocation && locationPerm !== 'unsupported' && (
            <div className="pointer-events-auto flex flex-col items-end gap-1">
              {userLocHint && (
                <span className="rounded-lg bg-amber-950/90 text-amber-100 px-2 py-0.5 text-[10px] font-bold shadow">
                  {userLocHint}
                </span>
              )}
              <button
                type="button"
                disabled={requestingUserLoc}
                onClick={() => void handleMyLocationAction()}
                data-testid="map-my-location-btn"
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[10px] font-extrabold shadow-xs border transition-colors cursor-pointer disabled:opacity-60 ${
                  effectiveUserLocation
                    ? 'bg-sky-600/95 hover:bg-sky-700 text-white border-white/60'
                    : locationPerm === 'denied'
                      ? 'bg-amber-50/95 text-amber-800 border-amber-200'
                      : 'bg-white/95 dark:bg-slate-900/95 hover:bg-[#FFF6CC] text-[#1E2538] dark:text-white border-slate-200/80 dark:border-slate-700'
                }`}
              >
                <MapPin className="h-3 w-3 shrink-0" />
                {effectiveUserLocation ? (
                  <span className="tabular-nums">
                    {lang === 'my' ? 'သင့်နေရာ' : 'You'}
                    {userToEvDistance ? ` · ${userToEvDistance}` : ''}
                  </span>
                ) : requestingUserLoc ? (
                  <span>...</span>
                ) : locationPerm === 'denied' ? (
                  <span>{lang === 'my' ? 'တည်နေရာ ပိတ်ထား' : 'Location Blocked'}</span>
                ) : (
                  <span>{lang === 'my' ? 'မိမိတည်နေရာ ပြမည်' : 'My Location'}</span>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
