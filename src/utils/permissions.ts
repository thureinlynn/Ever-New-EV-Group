import type { CityId } from '../types';
import { CITY_GEO_COORDS, haversineMeters, type GeoCoord } from './dispatchLifecycle';

export type BrowserPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

export interface NotificationLike {
  permission?: NotificationPermission;
  requestPermission?: (
    cb?: (perm: NotificationPermission) => void
  ) => Promise<NotificationPermission> | void;
}

export interface NavigatorGeoLike {
  geolocation?: {
    getCurrentPosition: (
      success: (pos: { coords: { latitude: number; longitude: number } }) => void,
      error?: (err: { code?: number; message?: string }) => void,
      options?: PositionOptions
    ) => void;
  };
  permissions?: {
    query: (desc: { name: 'geolocation' }) => Promise<{ state: PermissionState }>;
  };
}

export type GeoRequestResult =
  | {
      ok: true;
      lat: number;
      lng: number;
      permission: 'granted';
    }
  | {
      ok: false;
      permission: BrowserPermissionState;
      errorCode?: number;
      error: string;
    };

export function normalizePermissionValue(
  raw: string | undefined | null
): BrowserPermissionState {
  if (raw === 'granted') return 'granted';
  if (raw === 'denied') return 'denied';
  if (raw === 'default' || raw === 'prompt') return 'default';
  return 'unsupported';
}

export function getNotificationPermissionState(
  notifGlobal?: NotificationLike | null
): BrowserPermissionState {
  const ctor =
    notifGlobal !== undefined
      ? notifGlobal
      : typeof globalThis !== 'undefined' && 'Notification' in globalThis
        ? (globalThis as { Notification?: NotificationLike }).Notification
        : undefined;
  if (!ctor) return 'unsupported';
  return normalizePermissionValue(ctor.permission);
}

export async function requestNotificationPermissionState(
  notifGlobal?: NotificationLike | null
): Promise<BrowserPermissionState> {
  const ctor =
    notifGlobal !== undefined
      ? notifGlobal
      : typeof globalThis !== 'undefined' && 'Notification' in globalThis
        ? (globalThis as { Notification?: NotificationLike }).Notification
        : undefined;
  if (!ctor || typeof ctor.requestPermission !== 'function') {
    return getNotificationPermissionState(ctor);
  }
  try {
    let resolved: NotificationPermission | undefined;
    const maybePromise = ctor.requestPermission((cbPerm) => {
      resolved = cbPerm;
    });
    if (maybePromise && typeof (maybePromise as Promise<NotificationPermission>).then === 'function') {
      resolved = await maybePromise;
    }
    return normalizePermissionValue(resolved ?? ctor.permission);
  } catch {
    return getNotificationPermissionState(ctor);
  }
}

export async function queryLocationPermissionState(
  navGlobal?: NavigatorGeoLike | null
): Promise<BrowserPermissionState> {
  const nav =
    navGlobal !== undefined
      ? navGlobal
      : typeof navigator !== 'undefined'
        ? (navigator as unknown as NavigatorGeoLike)
        : undefined;
  if (!nav?.geolocation) return 'unsupported';
  if (nav.permissions && typeof nav.permissions.query === 'function') {
    try {
      const status = await nav.permissions.query({ name: 'geolocation' });
      return normalizePermissionValue(status.state);
    } catch {
      return 'default';
    }
  }
  return 'default';
}

export function requestCurrentGeoPosition(
  navGlobal?: NavigatorGeoLike | null,
  options: PositionOptions = { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
): Promise<GeoRequestResult> {
  const nav =
    navGlobal !== undefined
      ? navGlobal
      : typeof navigator !== 'undefined'
        ? (navigator as unknown as NavigatorGeoLike)
        : undefined;
  if (!nav?.geolocation || typeof nav.geolocation.getCurrentPosition !== 'function') {
    return Promise.resolve({
      ok: false,
      permission: 'unsupported',
      error: 'Geolocation is not supported in this browser.',
    });
  }

  return new Promise((resolve) => {
    try {
      nav.geolocation!.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            resolve({
              ok: false,
              permission: 'default',
              error: 'Received invalid GPS coordinates.',
            });
            return;
          }
          resolve({
            ok: true,
            lat,
            lng,
            permission: 'granted',
          });
        },
        (err) => {
          const isDenied = err?.code === 1;
          resolve({
            ok: false,
            permission: isDenied ? 'denied' : 'default',
            errorCode: err?.code,
            error: err?.message || (isDenied ? 'Location permission denied.' : 'Unable to determine location.'),
          });
        },
        options
      );
    } catch {
      resolve({
        ok: false,
        permission: 'unsupported',
        error: 'Geolocation request failed.',
      });
    }
  });
}

export function findNearestCityFromCoords(
  lat: number,
  lng: number
): { cityId: CityId; distanceKm: number; coord: GeoCoord } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: { cityId: CityId; distanceKm: number; coord: GeoCoord } | null = null;
  let bestMeters = Number.POSITIVE_INFINITY;
  for (const [cityId, coord] of Object.entries(CITY_GEO_COORDS)) {
    const meters = haversineMeters(lat, lng, coord.lat, coord.lng);
    if (meters < bestMeters) {
      bestMeters = meters;
      best = {
        cityId: cityId as CityId,
        distanceKm: Math.round(meters / 1000),
        coord,
      };
    }
  }
  return best;
}

export function shouldShowPermissionPromptBanner(states: {
  notifPerm: BrowserPermissionState;
  locationPerm?: BrowserPermissionState;
  dismissed: boolean;
}): boolean {
  if (states.dismissed) return false;
  if (states.notifPerm === 'default') return true;
  if (states.locationPerm === 'default') return true;
  return false;
}

export function readPermissionPromptDismissed(storageKey: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(storageKey) === '1';
  } catch {
    return false;
  }
}

export function savePermissionPromptDismissed(storageKey: string, dismissed: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (dismissed) {
      window.localStorage.setItem(storageKey, '1');
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // Ignore storage quota/privacy-mode errors
  }
}
