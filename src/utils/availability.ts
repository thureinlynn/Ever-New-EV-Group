import type {
  AvailabilityResult,
  Booking,
  CarConflictSlot,
  CityConfig,
  DailyAnalytics,
  Language,
  RouteConfig,
  RouteId,
  SeatDefinition,
  SeatLayoutType,
  SeatPricing,
  SeatVisualState,
  Trip,
  Vehicle,
} from '../types';
import {
  getCityById,
  getCityDisplayName,
  resolveRouteConfig,
} from '../data/routesConfig';

export const CORRIDOR_DISTANCE_KM = 280;
export const DEFAULT_TRIP_DURATION_MINUTES = 270; // 4h 30m EV Express
export const VEHICLE_TURNAROUND_MINUTES = 300; // 5h conflict buffer for whole-car/trip overlap

export function getSeatLayout(layout: SeatLayoutType): SeatDefinition[] {
  if (layout === '5-seater') {
    return [
      {
        id: 'F1',
        code: 'A1',
        row: 0,
        col: 1,
        tier: 'front',
        labelEn: 'Front Co-pilot',
        labelMy: 'ရှေ့ခန်း (ဘေးခုံ)',
      },
      {
        id: 'R1',
        code: 'B1',
        row: 1,
        col: 0,
        tier: 'window',
        labelEn: 'Rear Left Window',
        labelMy: 'နောက်ဘယ် ပြတင်း',
      },
      {
        id: 'R2',
        code: 'B2',
        row: 1,
        col: 1,
        tier: 'middle',
        labelEn: 'Rear Middle',
        labelMy: 'နောက်အလယ်ခုံ',
      },
      {
        id: 'R3',
        code: 'B3',
        row: 1,
        col: 2,
        tier: 'window',
        labelEn: 'Rear Right Window',
        labelMy: 'နောက်ညာ ပြတင်း',
      },
    ];
  }

  // 7-seater layout (1 front co-pilot + 3 middle bench + 3 rear bench = 7 passenger seats)
  return [
    {
      id: 'F1',
      code: 'A1',
      row: 0,
      col: 2,
      tier: 'front',
      labelEn: 'Front Co-pilot',
      labelMy: 'ရှေ့ခန်း (ဘေးခုံ)',
    },
    {
      id: 'M1',
      code: 'B1',
      row: 1,
      col: 0,
      tier: 'window',
      labelEn: 'Mid Left Window',
      labelMy: 'အလယ်ဘယ် ပြတင်း',
    },
    {
      id: 'M2',
      code: 'B2',
      row: 1,
      col: 1,
      tier: 'middle',
      labelEn: 'Mid Center',
      labelMy: 'အလယ်ခုံ (ဒုတိယတန်း)',
    },
    {
      id: 'M3',
      code: 'B3',
      row: 1,
      col: 2,
      tier: 'window',
      labelEn: 'Mid Right Window',
      labelMy: 'အလယ်ညာ ပြတင်း',
    },
    {
      id: 'R1',
      code: 'C1',
      row: 2,
      col: 0,
      tier: 'window',
      labelEn: 'Rear Left Window',
      labelMy: 'နောက်ဘယ် ပြတင်း',
    },
    {
      id: 'R2',
      code: 'C2',
      row: 2,
      col: 1,
      tier: 'middle',
      labelEn: 'Rear Center',
      labelMy: 'နောက်အလယ်ခုံ',
    },
    {
      id: 'R3',
      code: 'C3',
      row: 2,
      col: 2,
      tier: 'window',
      labelEn: 'Rear Right Window',
      labelMy: 'နောက်ညာ ပြတင်း',
    },
  ];
}

export function timeToMinutes(timeStr: string): number {
  const parts = timeStr.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeEtaTime(departureTime: string, durationMinutes: number): string {
  return minutesToTime(timeToMinutes(departureTime) + durationMinutes);
}

export function formatTimeDisplay(timeStr: string): string {
  const total = timeToMinutes(timeStr);
  const h24 = Math.floor(total / 60) % 24;
  const m = total % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatMmk(amount: number): string {
  return `${Math.round(amount).toLocaleString('en-US')} MMK`;
}

export function getRouteLabel(route: RouteId, lang: Language): string {
  const { from, to } = getRouteEndpoints(route, lang);
  return `${from} → ${to}`;
}

export function getRouteEndpoints(
  route: RouteId,
  lang: Language
): {
  from: string;
  to: string;
  originCity?: CityConfig;
  destinationCity?: CityConfig;
  routeConfig: RouteConfig;
} {
  const routeConfig = resolveRouteConfig(route);
  const originCity = getCityById(routeConfig.originCityId);
  const destinationCity = getCityById(routeConfig.destinationCityId);
  return {
    from: getCityDisplayName(originCity, lang) || routeConfig.originCityId,
    to: getCityDisplayName(destinationCity, lang) || routeConfig.destinationCityId,
    originCity,
    destinationCity,
    routeConfig,
  };
}

export function getBookedSeatIdsForTrip(
  tripId: string,
  bookings: Booking[],
  tripBookedSeatIds?: string[]
): string[] {
  const booked = new Set<string>(tripBookedSeatIds ?? []);
  for (const booking of bookings) {
    if (
      booking.type === 'seat' &&
      booking.tripId === tripId &&
      booking.status !== 'Cancelled'
    ) {
      for (const seatId of booking.seatIds) {
        booked.add(seatId);
      }
    }
  }
  return Array.from(booked);
}

export function getSeatState(
  seatId: string,
  trip: Trip,
  bookings: Booking[],
  selectedSeatIds: string[]
): SeatVisualState {
  if (selectedSeatIds.includes(seatId)) return 'selected';
  const bookedIds = getBookedSeatIdsForTrip(trip.id, bookings, trip.bookedSeatIds);
  if (bookedIds.includes(seatId)) return 'booked';
  if (trip.lockedSeatIds.includes(seatId)) return 'locked';
  return 'available';
}

export function getSeatPrice(seat: SeatDefinition, pricing: SeatPricing): number {
  return pricing[seat.tier];
}

export function calculateSeatsTotal(
  selectedSeatIds: string[],
  layout: SeatLayoutType,
  pricing: SeatPricing
): number {
  const defs = getSeatLayout(layout);
  let sum = 0;
  for (const seatId of selectedSeatIds) {
    const def = defs.find((d) => d.id === seatId);
    if (def) sum += pricing[def.tier];
  }
  return sum;
}

export function getLowestTripFare(pricing: SeatPricing): number {
  return Math.min(pricing.front, pricing.window, pricing.middle);
}

export function getTripSeatCounts(
  trip: Trip,
  layout: SeatLayoutType,
  bookings: Booking[]
): {total: number; booked: number; locked: number; available: number} {
  const defs = getSeatLayout(layout);
  const bookedSet = new Set(getBookedSeatIdsForTrip(trip.id, bookings, trip.bookedSeatIds));
  const lockedSet = new Set(trip.lockedSeatIds);
  let booked = 0;
  let locked = 0;
  for (const seat of defs) {
    if (bookedSet.has(seat.id)) booked += 1;
    else if (lockedSet.has(seat.id)) locked += 1;
  }
  return {
    total: defs.length,
    booked,
    locked,
    available: Math.max(0, defs.length - booked - locked),
  };
}

export interface TripSeatManifestEntry {
  seat: SeatDefinition;
  state: 'available' | 'booked' | 'locked';
  price: number;
  booking?: Booking;
}

export function getSeatPassengerBooking(
  tripId: string,
  seatId: string,
  bookings: Booking[]
): Booking | undefined {
  return bookings.find(
    (b) =>
      b.type === 'seat' &&
      b.tripId === tripId &&
      b.status !== 'Cancelled' &&
      b.seatIds.includes(seatId)
  );
}

export function getTripSeatManifest(
  trip: Trip,
  layout: SeatLayoutType,
  bookings: Booking[]
): TripSeatManifestEntry[] {
  const defs = getSeatLayout(layout);
  const bookedSet = new Set(getBookedSeatIdsForTrip(trip.id, bookings, trip.bookedSeatIds));
  const lockedSet = new Set(trip.lockedSeatIds);

  return defs.map((seat) => {
    const booking = getSeatPassengerBooking(trip.id, seat.id, bookings);
    const isBooked = bookedSet.has(seat.id) || !!booking;
    const state: 'available' | 'booked' | 'locked' = isBooked
      ? 'booked'
      : lockedSet.has(seat.id)
        ? 'locked'
        : 'available';
    return {
      seat,
      state,
      price: getSeatPrice(seat, trip.pricing),
      booking,
    };
  });
}

export function toggleSeatLockIds(
  currentLocked: string[],
  seatIds: string[],
  action: 'lock' | 'unlock'
): string[] {
  const set = new Set(currentLocked);
  for (const id of seatIds) {
    if (action === 'lock') {
      set.add(id);
    } else {
      set.delete(id);
    }
  }
  return Array.from(set);
}

export function canBookSeats(
  trip: Trip,
  requestedSeatIds: string[],
  bookings: Booking[],
  layout: SeatLayoutType
): {ok: boolean; reason?: string} {
  if (requestedSeatIds.length === 0) {
    return {ok: false, reason: 'Please select at least one seat.'};
  }
  const defs = getSeatLayout(layout);
  const validIds = new Set(defs.map((d) => d.id));
  const bookedIds = new Set(getBookedSeatIdsForTrip(trip.id, bookings, trip.bookedSeatIds));
  const lockedIds = new Set(trip.lockedSeatIds);

  for (const id of requestedSeatIds) {
    if (!validIds.has(id)) {
      return {ok: false, reason: `Seat ${id} does not exist on this vehicle.`};
    }
    if (bookedIds.has(id)) {
      return {ok: false, reason: `Seat ${id} has already been booked.`};
    }
    if (lockedIds.has(id)) {
      return {ok: false, reason: `Seat ${id} is currently locked by dispatch.`};
    }
  }
  return {ok: true};
}

export function timesOverlap(
  timeA: string,
  timeB: string,
  bufferMinutes: number = VEHICLE_TURNAROUND_MINUTES
): boolean {
  const a = timeToMinutes(timeA);
  const b = timeToMinutes(timeB);
  return Math.abs(a - b) < bufferMinutes;
}

/**
 * Strict Availability Engine for Whole-Car Charter:
 * Marks a vehicle unavailable if it has:
 * 1) an active (non-cancelled) whole-car charter overlapping within turnaround buffer
 * 2) OR a published scheduled shared trip overlapping within turnaround buffer
 */
export function checkVehicleCharterAvailability(
  vehicleId: string,
  date: string,
  time: string,
  trips: Trip[],
  bookings: Booking[],
  bufferMinutes: number = VEHICLE_TURNAROUND_MINUTES
): AvailabilityResult {
  // 1. Check active whole-car charters (Pending / Confirmed / Picked Up)
  for (const booking of bookings) {
    if (
      booking.type === 'charter' &&
      booking.status !== 'Cancelled' &&
      booking.status !== 'Completed' &&
      booking.vehicleId === vehicleId &&
      booking.date === date &&
      timesOverlap(booking.time, time, bufferMinutes)
    ) {
      return {
        available: false,
        conflict: {
          kind: 'charter',
          referenceId: booking.referenceCode,
          label: `Booked charter (${formatTimeDisplay(booking.time)})`,
          date: booking.date,
          time: booking.time,
          route: booking.route,
        },
      };
    }
  }

  // 2. Check active published scheduled shared trips
  for (const trip of trips) {
    if (
      trip.status !== 'cancelled' &&
      trip.vehicleId === vehicleId &&
      trip.date === date &&
      timesOverlap(trip.departureTime, time, bufferMinutes)
    ) {
      return {
        available: false,
        conflict: {
          kind: 'trip',
          referenceId: trip.id,
          label: `Scheduled trip (${formatTimeDisplay(trip.departureTime)})`,
          date: trip.date,
          time: trip.departureTime,
          route: trip.route,
        },
      };
    }
  }

  return {available: true};
}

/**
 * Returns all active busy/in-order slots for a vehicle (optionally filtered to a single date).
 * Combines active non-cancelled scheduled trips, active charters (Pending/Confirmed/Picked Up),
 * and any extra cloud-synced activeSlots not already represented.
 */
export function getVehicleBusySlots(
  vehicle: Pick<Vehicle, 'id' | 'activeSlots'>,
  trips: Trip[],
  bookings: Booking[],
  date?: string
): CarConflictSlot[] {
  const slots: CarConflictSlot[] = [];
  const seenKeys = new Set<string>();

  const pushSlot = (slot: CarConflictSlot) => {
    if (date && slot.date !== date) return;
    const key = `${slot.type}:${slot.date}:${slot.time}:${slot.bookingId}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    slots.push(slot);
  };

  for (const booking of bookings) {
    if (
      booking.type === 'charter' &&
      booking.vehicleId === vehicle.id &&
      booking.status !== 'Cancelled' &&
      booking.status !== 'Completed'
    ) {
      pushSlot({
        bookingId: booking.id,
        type: 'charter',
        date: booking.date,
        time: booking.time,
        route: booking.route,
        label: `Charter ${formatTimeDisplay(booking.time)}`,
      });
    }
  }

  for (const trip of trips) {
    if (trip.vehicleId === vehicle.id && trip.status !== 'cancelled') {
      pushSlot({
        bookingId: trip.id,
        type: 'trip',
        date: trip.date,
        time: trip.departureTime,
        route: trip.route,
        label: `Trip ${formatTimeDisplay(trip.departureTime)}`,
      });
    }
  }

  // Merge cloud-synced slots that aren't already mirrored locally (e.g. from another user's private booking)
  for (const cloudSlot of vehicle.activeSlots ?? []) {
    if (date && cloudSlot.date !== date) continue;
    const matchedTrip =
      cloudSlot.type === 'trip'
        ? trips.find((tr) => tr.id === cloudSlot.bookingId)
        : undefined;
    if (matchedTrip && matchedTrip.status === 'cancelled') continue;
    const matchedBooking =
      cloudSlot.type === 'charter'
        ? bookings.find((b) => b.id === cloudSlot.bookingId)
        : undefined;
    if (
      matchedBooking &&
      (matchedBooking.status === 'Cancelled' || matchedBooking.status === 'Completed')
    ) {
      continue;
    }
    const alreadyTimeSlot = slots.some(
      (s) =>
        s.date === cloudSlot.date &&
        s.time === cloudSlot.time &&
        s.type === cloudSlot.type
    );
    if (!alreadyTimeSlot) {
      pushSlot(cloudSlot);
    }
  }

  return slots.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

/**
 * Rebuilds a vehicle's activeSlots array strictly from live active trips and active charters.
 */
export function syncVehicleActiveSlots(
  vehicle: Vehicle,
  trips: Trip[],
  bookings: Booking[]
): CarConflictSlot[] {
  const slots: CarConflictSlot[] = [];
  for (const booking of bookings) {
    if (
      booking.type === 'charter' &&
      booking.vehicleId === vehicle.id &&
      booking.status !== 'Cancelled' &&
      booking.status !== 'Completed'
    ) {
      slots.push({
        bookingId: booking.id,
        type: 'charter',
        date: booking.date,
        time: booking.time,
        route: booking.route,
        label: `Charter ${formatTimeDisplay(booking.time)}`,
      });
    }
  }
  for (const trip of trips) {
    if (trip.vehicleId === vehicle.id && trip.status !== 'cancelled') {
      slots.push({
        bookingId: trip.id,
        type: 'trip',
        date: trip.date,
        time: trip.departureTime,
        route: trip.route,
        label: `Trip ${formatTimeDisplay(trip.departureTime)}`,
      });
    }
  }
  return slots.sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

/**
 * Admin Trip Scheduler conflict check (optionally excluding the trip being edited).
 */
export function checkTripScheduleConflict(
  vehicleId: string,
  date: string,
  departureTime: string,
  trips: Trip[],
  bookings: Booking[],
  excludeTripId?: string
): AvailabilityResult {
  const filteredTrips = excludeTripId
    ? trips.filter((t) => t.id !== excludeTripId)
    : trips;
  return checkVehicleCharterAvailability(
    vehicleId,
    date,
    departureTime,
    filteredTrips,
    bookings
  );
}

export function computeDailyAnalytics(
  date: string,
  trips: Trip[],
  bookings: Booking[],
  vehicleLayouts: Record<string, SeatLayoutType>
): DailyAnalytics {
  const todaysTrips = trips.filter((t) => t.date === date);
  const todaysActiveBookings = bookings.filter(
    (b) => b.date === date && b.status !== 'Cancelled'
  );

  let totalSeatCapacity = 0;
  for (const trip of todaysTrips) {
    const layout = vehicleLayouts[trip.vehicleId] ?? '5-seater';
    totalSeatCapacity += getSeatLayout(layout).length;
  }

  let seatsSold = 0;
  let chartersCount = 0;
  let estimatedRevenueMmk = 0;
  let pendingCount = 0;

  for (const booking of todaysActiveBookings) {
    estimatedRevenueMmk += booking.totalFareMmk;
    if (booking.status === 'Pending') pendingCount += 1;
    if (booking.type === 'seat') {
      seatsSold += booking.seatIds.length;
    } else {
      chartersCount += 1;
    }
  }

  const occupancyRate =
    totalSeatCapacity > 0
      ? Math.min(100, Math.round((seatsSold / totalSeatCapacity) * 100))
      : 0;

  return {
    seatsSold,
    totalSeatCapacity,
    chartersCount,
    occupancyRate,
    estimatedRevenueMmk,
    pendingCount,
    activeTripsCount: todaysTrips.length,
  };
}

export function countPendingBookings(bookings: readonly Booking[]): number {
  let count = 0;
  for (const b of bookings) {
    if (b.status === 'Pending') count += 1;
  }
  return count;
}

export function generateUniqueEntityId(prefix = 'bk'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'id';
  const uuid =
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${safePrefix}-${Date.now().toString(36)}-${uuid}`;
}

export function generateReferenceCode(prefix: 'EVS' | 'EVC'): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${rand}`;
}

export function toLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, offset: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  return toLocalDateString(dt);
}

export function getDateChipInfo(dateStr: string, lang: Language): {
  weekday: string;
  dayNum: string;
  monthShort: string;
} {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekdayEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()];
  const weekdayMy = ['တနင်္ဂနွေ', 'တနင်္လာ', 'အင်္ဂါ', 'ဗုဒ္ဓဟူး', 'ကြာသပတေး', 'သောကြာ', 'စနေ'][dt.getDay()];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    weekday: lang === 'my' ? weekdayMy : weekdayEn,
    dayNum: String(d),
    monthShort: months[dt.getMonth()],
  };
}

/**
 * Ever New EV is a pre-book taxi service: customer bookings start from tomorrow
 * (the next calendar day) onwards.
 */
export function getMinPrebookDate(baseDate: Date = new Date()): string {
  return addDays(toLocalDateString(baseDate), 1);
}

/** Returns `count` consecutive pre-book dates starting from tomorrow (`baseDateStr + 1`). */
export function getPrebookDateChips(baseDateStr: string, count = 7): string[] {
  return Array.from({ length: count }, (_, i) => addDays(baseDateStr, i + 1));
}

export function clampToMinPrebookDate(selectedDate: string, minPrebookDate: string): string {
  if (!selectedDate || selectedDate < minPrebookDate) return minPrebookDate;
  return selectedDate;
}

/**
 * Returns non-cancelled upcoming trips on the same route for other pre-bookable days
 * so users can always discover and switch to available cars/seats on another day.
 */
export function getUpcomingRouteTrips(
  trips: Trip[],
  routeId: RouteId,
  excludeDate: string,
  minPrebookDate: string,
  limit = 6
): Trip[] {
  return trips
    .filter(
      (tr) =>
        tr.route === routeId &&
        tr.status !== 'cancelled' &&
        tr.date >= minPrebookDate &&
        tr.date !== excludeDate
    )
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      return dateCmp !== 0 ? dateCmp : a.departureTime.localeCompare(b.departureTime);
    })
    .slice(0, limit);
}

/**
 * Finds the earliest future date (`>= startDate`) where a vehicle is completely free
 * for whole-car charter at `time` (checking both scheduled trips/bookings and activeSlots).
 */
export function findNextAvailableCharterDate(
  vehicle: Vehicle,
  trips: Trip[],
  bookings: Booking[],
  startDate: string,
  time: string,
  maxLookaheadDays = 14
): string | null {
  for (let offset = 1; offset <= maxLookaheadDays; offset += 1) {
    const candidateDate = addDays(startDate, offset);
    const base = checkVehicleCharterAvailability(vehicle.id, candidateDate, time, trips, bookings);
    if (!base.available) continue;
    const busySlots = getVehicleBusySlots(vehicle, trips, bookings, candidateDate);
    const slotConflict = busySlots.find((s) =>
      timesOverlap(s.time, time, VEHICLE_TURNAROUND_MINUTES)
    );
    if (!slotConflict) return candidateDate;
  }
  return null;
}

