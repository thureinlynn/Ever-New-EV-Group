import type {
  Booking,
  BookingStatus,
  DispatchStatus,
  DriverLiveLocation,
  DriverProfile,
  RouteId,
  Vehicle,
} from '../types';
import { resolveRouteConfig } from '../data/routesConfig';

export interface GeoCoord {
  lat: number;
  lng: number;
  labelEn: string;
  labelMy: string;
}

export const CITY_GEO_COORDS: Record<string, GeoCoord> = {
  yangon: {
    lat: 16.8661,
    lng: 96.1561,
    labelEn: 'Yangon (Aung Mingalar / 8-Mile)',
    labelMy: 'ရန်ကုန် (အောင်မင်္ဂလာ / ၈ မိုင်)',
  },
  bago: {
    lat: 17.3352,
    lng: 96.4814,
    labelEn: 'Bago Expressway Gate',
    labelMy: 'ပဲခူး အမြန်လမ်းဂိတ်',
  },
  taungoo: {
    lat: 18.9429,
    lng: 96.4591,
    labelEn: 'Taungoo Bayintnaung Hub',
    labelMy: 'တောင်ငူ ဘုရင့်နောင်ဂိတ်',
  },
  naypyitaw: {
    lat: 19.7633,
    lng: 96.1297,
    labelEn: 'Naypyitaw Bawga Thiri',
    labelMy: 'နေပြည်တော် ဘောဂသီရိ',
  },
  mandalay: {
    lat: 21.9588,
    lng: 96.0891,
    labelEn: 'Mandalay Kywe Se Kan',
    labelMy: 'မန္တလေး ကျွဲဆည်ကန်',
  },
};

export function resolveBookingRouteGeo(booking: Pick<Booking, 'route' | 'originCityId' | 'destinationCityId'>): {
  origin: GeoCoord;
  destination: GeoCoord;
  routeId: RouteId;
} {
  const cfg = resolveRouteConfig(
    booking.route,
    booking.originCityId,
    booking.destinationCityId
  );
  const origin = CITY_GEO_COORDS[cfg.originCityId] ?? CITY_GEO_COORDS.taungoo;
  const destination =
    CITY_GEO_COORDS[cfg.destinationCityId] ?? CITY_GEO_COORDS.yangon;
  return { origin, destination, routeId: cfg.id };
}

/**
 * Validated forward-only state machine for driver dispatch transitions:
 *   assigned -> en_route_pickup -> picked_up -> completed
 * (also permits starting directly from unassigned when vehicle-linked driver accepts)
 */
const ALLOWED_NEXT_TRANSITIONS: Record<DispatchStatus, readonly DispatchStatus[]> = {
  unassigned: ['assigned', 'en_route_pickup'],
  assigned: ['en_route_pickup'],
  en_route_pickup: ['picked_up'],
  picked_up: ['completed'],
  completed: [],
};

export function normalizeBookingDispatchStatus(booking: Booking): DispatchStatus {
  if (booking.dispatchStatus) return booking.dispatchStatus;
  if (booking.status === 'Completed') return 'completed';
  if (booking.status === 'Picked Up') return 'picked_up';
  if (booking.assignedDriverId || booking.assignedDriverEmail) return 'assigned';
  return 'unassigned';
}

export function canTransitionDispatchStatus(
  booking: Booking,
  nextDispatchStatus: DispatchStatus
): { ok: true } | { ok: false; reason: string } {
  if (booking.status === 'Cancelled' || booking.status === 'Completed') {
    return {
      ok: false,
      reason: `${booking.status} booking cannot change dispatch status.`,
    };
  }
  if (booking.status === 'Pending' && nextDispatchStatus !== 'assigned') {
    return {
      ok: false,
      reason: 'Booking must be confirmed by Admin before driver dispatch actions.',
    };
  }
  const current = normalizeBookingDispatchStatus(booking);
  if (current === nextDispatchStatus) {
    return { ok: false, reason: `Booking is already in ${nextDispatchStatus} state.` };
  }
  const allowed = ALLOWED_NEXT_TRANSITIONS[current] ?? [];
  if (!allowed.includes(nextDispatchStatus)) {
    return {
      ok: false,
      reason: `Invalid dispatch transition from ${current} to ${nextDispatchStatus}.`,
    };
  }
  return { ok: true };
}

export function mapDispatchStatusToNotificationKind(
  dispatchStatus: DispatchStatus
): 'driver_en_route' | 'driver_picked_up' | 'trip_completed' | null {
  if (dispatchStatus === 'en_route_pickup') return 'driver_en_route';
  if (dispatchStatus === 'picked_up') return 'driver_picked_up';
  if (dispatchStatus === 'completed') return 'trip_completed';
  return null;
}

export function deriveBookingStatusFromDispatch(
  currentStatus: BookingStatus,
  nextDispatchStatus: DispatchStatus
): BookingStatus {
  if (currentStatus === 'Cancelled') return 'Cancelled';
  if (nextDispatchStatus === 'picked_up') return 'Picked Up';
  if (nextDispatchStatus === 'completed') return 'Completed';
  if (nextDispatchStatus === 'assigned' || nextDispatchStatus === 'en_route_pickup') {
    return currentStatus === 'Pending' ? 'Confirmed' : currentStatus;
  }
  return currentStatus;
}

export function applyDispatchTransition(
  booking: Booking,
  nextDispatchStatus: DispatchStatus,
  nowIso: string = new Date().toISOString()
): { ok: true; booking: Booking } | { ok: false; reason: string } {
  const check = canTransitionDispatchStatus(booking, nextDispatchStatus);
  if (!check.ok) return check;

  const nextStatus = deriveBookingStatusFromDispatch(booking.status, nextDispatchStatus);
  const updated: Booking = {
    ...booking,
    status: nextStatus,
    dispatchStatus: nextDispatchStatus,
    assignedAt: booking.assignedAt ?? nowIso,
    acceptedAt:
      nextDispatchStatus === 'en_route_pickup'
        ? booking.acceptedAt ?? nowIso
        : booking.acceptedAt,
    pickedUpAt:
      nextDispatchStatus === 'picked_up'
        ? booking.pickedUpAt ?? nowIso
        : booking.pickedUpAt,
    completedAt:
      nextDispatchStatus === 'completed'
        ? booking.completedAt ?? nowIso
        : booking.completedAt,
  };

  return { ok: true, booking: updated };
}

export function isBookingAssignedToDriver(
  booking: Booking,
  driver: Pick<DriverProfile, 'id' | 'authUid' | 'email' | 'assignedVehicleId'> | null,
  vehicles: readonly Vehicle[] = []
): boolean {
  if (!driver) return false;
  const emailLower = driver.email.trim().toLowerCase();

  if (
    (booking.assignedDriverId &&
      (booking.assignedDriverId === driver.authUid || booking.assignedDriverId === driver.id)) ||
    (booking.assignedDriverEmail && booking.assignedDriverEmail.trim().toLowerCase() === emailLower)
  ) {
    return true;
  }

  // Fallback check via linked vehicle if vehicle was paired with this driver account
  const matchedVehicle = vehicles.find((v) => v.id === booking.vehicleId);
  if (matchedVehicle && matchedVehicle.driverSource === 'account') {
    return (
      matchedVehicle.assignedDriverId === driver.authUid ||
      matchedVehicle.assignedDriverId === driver.id ||
      matchedVehicle.assignedDriverEmail?.trim().toLowerCase() === emailLower
    );
  }

  if (driver.assignedVehicleId && booking.vehicleId === driver.assignedVehicleId) {
    return true;
  }

  return false;
}

export function resolveAssignedDriverSnapshot(
  vehicle: Vehicle | undefined,
  drivers: readonly DriverProfile[]
): {
  assignedDriverId?: string;
  assignedDriverEmail?: string;
  assignedDriverName?: string;
  assignedDriverPhone?: string;
  assignedDriverViber?: string;
} {
  if (!vehicle) return {};
  if (vehicle.driverSource === 'account' || vehicle.assignedDriverId || vehicle.assignedDriverEmail) {
    const emailLower = vehicle.assignedDriverEmail?.trim().toLowerCase();
    const matched = drivers.find(
      (d) =>
        d.authUid === vehicle.assignedDriverId ||
        d.id === vehicle.assignedDriverId ||
        (emailLower && d.email.trim().toLowerCase() === emailLower)
    );
    if (matched) {
      return {
        assignedDriverId: matched.authUid || matched.id,
        assignedDriverEmail: matched.email.trim().toLowerCase(),
        assignedDriverName: matched.fullName,
        assignedDriverPhone: matched.phone,
        assignedDriverViber: matched.viberNumber,
      };
    }
  }
  return {
    assignedDriverId: vehicle.assignedDriverId,
    assignedDriverEmail: vehicle.assignedDriverEmail?.trim().toLowerCase(),
    assignedDriverName: vehicle.assignedDriverName || vehicle.driverName || undefined,
    assignedDriverPhone: vehicle.driverPhone || undefined,
    assignedDriverViber: vehicle.driverViber || vehicle.driverPhone || undefined,
  };
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function shouldPublishLocationUpdate(params: {
  lastSent: { lat: number; lng: number; timestampMs: number } | null;
  nextLat: number;
  nextLng: number;
  nowMs: number;
  minIntervalMs?: number;
  minDistanceMeters?: number;
}): boolean {
  const {
    lastSent,
    nextLat,
    nextLng,
    nowMs,
    minIntervalMs = 3500,
    minDistanceMeters = 15,
  } = params;
  if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) return false;
  if (!lastSent) return true;
  const elapsed = nowMs - lastSent.timestampMs;
  if (elapsed >= minIntervalMs) return true;
  const moved = haversineMeters(lastSent.lat, lastSent.lng, nextLat, nextLng);
  return moved >= minDistanceMeters && elapsed >= 1500;
}

export function interpolateCoordinates(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  alpha: number
): { lat: number; lng: number } {
  const clamped = Math.max(0, Math.min(1, alpha));
  return {
    lat: from.lat + (to.lat - from.lat) * clamped,
    lng: from.lng + (to.lng - from.lng) * clamped,
  };
}

export function buildDriverOperationsSummary(params: {
  bookings: readonly Booking[];
  vehicles: readonly Vehicle[];
  drivers: readonly DriverProfile[];
  locations: readonly DriverLiveLocation[];
}): {
  booking: Booking;
  vehicle?: Vehicle;
  driver?: DriverProfile;
  dispatchStatus: DispatchStatus;
  location?: DriverLiveLocation;
}[] {
  const { bookings, vehicles, drivers, locations } = params;
  const vehMap = new Map(vehicles.map((v) => [v.id, v]));
  const locByDriverId = new Map<string, DriverLiveLocation>();
  for (const loc of locations) {
    locByDriverId.set(loc.driverId, loc);
    if (loc.driverEmail) locByDriverId.set(loc.driverEmail.toLowerCase(), loc);
  }

  return bookings
    .filter((b) => {
      if (b.status === 'Cancelled') return false;
      const ds = normalizeBookingDispatchStatus(b);
      return ds === 'assigned' || ds === 'en_route_pickup' || ds === 'picked_up' || ds === 'completed';
    })
    .sort((a, b) => {
      const rank = (ds: DispatchStatus) =>
        ds === 'en_route_pickup' ? 0 : ds === 'picked_up' ? 1 : ds === 'assigned' ? 2 : 3;
      const diff = rank(normalizeBookingDispatchStatus(a)) - rank(normalizeBookingDispatchStatus(b));
      if (diff !== 0) return diff;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .map((b) => {
      const vehicle = vehMap.get(b.vehicleId);
      const emailLower = b.assignedDriverEmail?.trim().toLowerCase();
      const driver = drivers.find(
        (d) =>
          (b.assignedDriverId &&
            (d.authUid === b.assignedDriverId || d.id === b.assignedDriverId)) ||
          (emailLower && d.email.trim().toLowerCase() === emailLower)
      );
      const location =
        (b.assignedDriverId && locByDriverId.get(b.assignedDriverId)) ||
        (emailLower && locByDriverId.get(emailLower)) ||
        (driver && (locByDriverId.get(driver.authUid) || locByDriverId.get(driver.email.toLowerCase()))) ||
        undefined;

      return {
        booking: b,
        vehicle,
        driver,
        dispatchStatus: normalizeBookingDispatchStatus(b),
        location,
      };
    });
}

export type ActiveDispatchStep = Extract<
  DispatchStatus,
  'en_route_pickup' | 'picked_up' | 'completed'
>;

export const DISPATCH_TASK_STEPS: readonly ActiveDispatchStep[] = [
  'en_route_pickup',
  'picked_up',
  'completed',
] as const;

export interface DispatchTaskProgress {
  currentStatus: DispatchStatus;
  completedSteps: number;
  totalSteps: number;
  percent: number;
  nextStep: ActiveDispatchStep | null;
}

export function getDispatchTaskProgress(booking: Booking): DispatchTaskProgress {
  const currentStatus = normalizeBookingDispatchStatus(booking);
  let completedSteps = 0;
  let candidateNext: ActiveDispatchStep | null = 'en_route_pickup';

  if (currentStatus === 'en_route_pickup') {
    completedSteps = 1;
    candidateNext = 'picked_up';
  } else if (currentStatus === 'picked_up') {
    completedSteps = 2;
    candidateNext = 'completed';
  } else if (currentStatus === 'completed') {
    completedSteps = 3;
    candidateNext = null;
  }

  const nextStep =
    candidateNext && canTransitionDispatchStatus(booking, candidateNext).ok
      ? candidateNext
      : null;

  const percent =
    completedSteps === 0
      ? 0
      : completedSteps === 1
        ? 33
        : completedSteps === 2
          ? 67
          : 100;

  return {
    currentStatus,
    completedSteps,
    totalSteps: DISPATCH_TASK_STEPS.length,
    percent,
    nextStep,
  };
}

export function formatSpeedKmh(speedMps: number | null | undefined): number | null {
  if (typeof speedMps !== 'number' || !Number.isFinite(speedMps) || speedMps < 0) {
    return null;
  }
  return Math.round(speedMps * 3.6);
}

export function formatGpsUpdatedLabel(
  updatedAtIso: string | undefined,
  nowMs: number,
  lang: 'my' | 'en'
): string | null {
  if (!updatedAtIso) return null;
  const parsed = Date.parse(updatedAtIso);
  if (!Number.isFinite(parsed)) return null;
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 45) {
    return lang === 'my' ? 'ယခုလေးတင်' : 'Just now';
  }
  if (diffSec < 3600) {
    const mins = Math.max(1, Math.floor(diffSec / 60));
    return lang === 'my' ? `${mins} မိနစ်အကြာ` : `${mins}m ago`;
  }
  return new Date(parsed).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

