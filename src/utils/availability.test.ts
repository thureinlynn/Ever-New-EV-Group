import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSeatsTotal,
  canBookSeats,
  checkTripScheduleConflict,
  checkVehicleCharterAvailability,
  clampToMinPrebookDate,
  computeDailyAnalytics,
  computeEtaTime,
  countPendingBookings,
  findNextAvailableCharterDate,
  generateUniqueEntityId,
  getMinPrebookDate,
  getPrebookDateChips,
  getRouteEndpoints,
  getRouteLabel,
  getSeatLayout,
  getTripSeatCounts,
  getTripSeatManifest,
  getUpcomingRouteTrips,
  getVehicleBusySlots,
  syncVehicleActiveSlots,
  timesOverlap,
  toggleSeatLockIds,
} from './availability';
import {
  buildDynamicCorridorCurve,
  computeActiveRouteCamera,
  findRouteBetweenCities,
  formatDistanceLabel,
  formatDurationLabel,
  getDefaultRoutePoints,
  projectCityToSvg,
  projectPointToCamera,
  resolveRouteConfig,
  resolveRouteId,
  swapRouteId,
  validateCityPair,
} from '../data/routesConfig';
import type { Booking, Trip, Vehicle } from '../types';

const sampleTrip: Trip = {
  id: 'trip-1',
  vehicleId: 'veh-1',
  route: 'tgo-ygn',
  date: '2026-12-24',
  departureTime: '06:30',
  etaDurationMinutes: 270,
  pricing: { front: 38000, window: 32000, middle: 26000 },
  lockedSeatIds: ['R2'],
};

const seatBooking: Booking = {
  id: 'bk-1',
  referenceCode: 'EVS-1001',
  type: 'seat',
  route: 'tgo-ygn',
  date: '2026-12-24',
  time: '06:30',
  tripId: 'trip-1',
  vehicleId: 'veh-1',
  seatIds: ['F1'],
  passengerName: 'Ko Min',
  passengerPhone: '0912345678',
  pickupPoint: 'Taungoo Gate',
  dropoffPoint: 'Aung Mingalar',
  paymentMethod: 'KBZPay',
  totalFareMmk: 38000,
  status: 'Confirmed',
  createdAt: '2026-12-24T01:00:00Z',
};

const charterBooking: Booking = {
  id: 'bk-2',
  referenceCode: 'EVC-2001',
  type: 'charter',
  route: 'ygn-tgo',
  date: '2026-12-24',
  time: '14:00',
  vehicleId: 'veh-2',
  seatIds: [],
  passengerName: 'Daw Hla',
  passengerPhone: '0998765432',
  pickupPoint: 'Yangon Airport',
  dropoffPoint: 'Taungoo Center',
  paymentMethod: 'WavePay',
  totalFareMmk: 195000,
  status: 'Confirmed',
  createdAt: '2026-12-24T02:00:00Z',
};

test('seat layout passenger counts match 5-seater and 7-seater specs', () => {
  const five = getSeatLayout('5-seater');
  const seven = getSeatLayout('7-seater');
  assert.equal(five.length, 4);
  assert.equal(seven.length, 7);
  assert.equal(seven.filter((s) => s.row === 0).length, 1);
  assert.equal(seven.filter((s) => s.row === 1).length, 3);
  assert.equal(seven.filter((s) => s.row === 2).length, 3);
});

test('position-based pricing calculates live seat totals accurately', () => {
  const total = calculateSeatsTotal(['F1', 'R1', 'R2'], '5-seater', sampleTrip.pricing);
  assert.equal(total, 38000 + 32000 + 26000);
});

test('booking validation blocks already booked and locked seats', () => {
  assert.equal(canBookSeats(sampleTrip, ['F1'], [seatBooking], '5-seater').ok, false);
  assert.equal(canBookSeats(sampleTrip, ['R2'], [seatBooking], '5-seater').ok, false);
  assert.equal(canBookSeats(sampleTrip, ['R1', 'R3'], [seatBooking], '5-seater').ok, true);
});

test('cancelling a booking frees up seats automatically', () => {
  const cancelled: Booking = { ...seatBooking, status: 'Cancelled' };
  const counts = getTripSeatCounts(sampleTrip, '5-seater', [cancelled]);
  assert.equal(counts.booked, 0);
  assert.equal(counts.locked, 1);
  assert.equal(counts.available, 3);
});

test('timesOverlap respects turnaround buffer window', () => {
  assert.equal(timesOverlap('06:30', '09:00', 300), true);
  assert.equal(timesOverlap('06:30', '13:30', 300), false);
});

test('strict charter engine blocks overlapping scheduled trip and active charter', () => {
  const resTrip = checkVehicleCharterAvailability(
    'veh-1',
    '2026-12-24',
    '08:00',
    [sampleTrip],
    [seatBooking, charterBooking]
  );
  assert.equal(resTrip.available, false);
  assert.equal(resTrip.conflict?.kind, 'trip');

  const resCharter = checkVehicleCharterAvailability(
    'veh-2',
    '2026-12-24',
    '12:00',
    [sampleTrip],
    [seatBooking, charterBooking]
  );
  assert.equal(resCharter.available, false);
  assert.equal(resCharter.conflict?.kind, 'charter');

  const resFree = checkVehicleCharterAvailability(
    'veh-2',
    '2026-12-24',
    '06:00',
    [sampleTrip],
    [seatBooking, charterBooking]
  );
  assert.equal(resFree.available, true);
});

test('cancelled charter no longer blocks vehicle availability', () => {
  const cancelledCharter: Booking = { ...charterBooking, status: 'Cancelled' };
  const res = checkVehicleCharterAvailability(
    'veh-2',
    '2026-12-24',
    '14:00',
    [sampleTrip],
    [cancelledCharter]
  );
  assert.equal(res.available, true);
});

test('trip schedule conflict check ignores the edited trip itself', () => {
  const selfCheck = checkTripScheduleConflict(
    'veh-1',
    '2026-12-24',
    '06:30',
    [sampleTrip],
    [seatBooking],
    'trip-1'
  );
  assert.equal(selfCheck.available, true);
});

test('ETA calculation wraps cleanly over 24h', () => {
  assert.equal(computeEtaTime('06:30', 270), '11:00');
  assert.equal(computeEtaTime('22:00', 270), '02:30');
});

test('daily analytics computes revenue, seats sold, charters, and occupancy', () => {
  const stats = computeDailyAnalytics(
    '2026-12-24',
    [sampleTrip],
    [seatBooking, charterBooking, { ...seatBooking, id: 'bk-c', status: 'Cancelled', totalFareMmk: 99999 }],
    { 'veh-1': '5-seater', 'veh-2': '7-seater' }
  );
  assert.equal(stats.seatsSold, 1);
  assert.equal(stats.totalSeatCapacity, 4);
  assert.equal(stats.chartersCount, 1);
  assert.equal(stats.occupancyRate, 25);
  assert.equal(stats.estimatedRevenueMmk, 38000 + 195000);
});

test('trip.bookedSeatIds blocks already-claimed seats even when bookings list is empty', () => {
  const tripWithCloudClaim: Trip = { ...sampleTrip, bookedSeatIds: ['F1', 'R1'] };
  assert.equal(canBookSeats(tripWithCloudClaim, ['F1'], [], '5-seater').ok, false);
  assert.equal(canBookSeats(tripWithCloudClaim, ['R3'], [], '5-seater').ok, true);
  const counts = getTripSeatCounts(tripWithCloudClaim, '5-seater', []);
  assert.equal(counts.booked, 2);
  assert.equal(counts.locked, 1);
  assert.equal(counts.available, 1);
});

test('admin seat manifest maps passengers, locks, and pricing per seat', () => {
  const manifest = getTripSeatManifest(sampleTrip, '5-seater', [seatBooking]);
  assert.equal(manifest.length, 4);
  const f1 = manifest.find((m) => m.seat.id === 'F1');
  const r2 = manifest.find((m) => m.seat.id === 'R2');
  const r1 = manifest.find((m) => m.seat.id === 'R1');
  assert.equal(f1?.state, 'booked');
  assert.equal(f1?.booking?.referenceCode, 'EVS-1001');
  assert.equal(f1?.price, 38000);
  assert.equal(r2?.state, 'locked');
  assert.equal(r1?.state, 'available');
  assert.equal(r1?.price, 32000);
});

test('toggleSeatLockIds locks and unlocks target seats cleanly without duplicates', () => {
  const locked = toggleSeatLockIds(['R2'], ['R1', 'R2', 'R3'], 'lock');
  assert.deepEqual(locked.sort(), ['R1', 'R2', 'R3']);
  const unlocked = toggleSeatLockIds(locked, ['R2', 'R1'], 'unlock');
  assert.deepEqual(unlocked, ['R3']);
});

test('completed charter and cancelled trip free up vehicle slot availability', () => {
  const completedCharter: Booking = { ...charterBooking, status: 'Completed' };
  const freeAfterComplete = checkVehicleCharterAvailability(
    'veh-2',
    '2026-12-24',
    '14:00',
    [],
    [completedCharter]
  );
  assert.equal(freeAfterComplete.available, true);

  const cancelledTrip: Trip = { ...sampleTrip, status: 'cancelled' };
  const freeAfterCancel = checkVehicleCharterAvailability(
    'veh-1',
    '2026-12-24',
    '06:30',
    [cancelledTrip],
    []
  );
  assert.equal(freeAfterCancel.available, true);
});

test('getVehicleBusySlots and syncVehicleActiveSlots list active orders and drop finished/cancelled ones', () => {
  const veh: Vehicle = {
    id: 'veh-2',
    name: 'Ever New 02',
    model: 'BYD M6',
    plateNumber: '2S-9034',
    layout: '7-seater',
    batteryRangeKm: 530,
    batteryNote: 'Blade',
    charterPriceMmk: 235000,
    photoUrl: '',
    color: 'White',
    features: [],
    driverName: 'Ko Aung',
    driverPhone: '09-123',
    active: true,
    activeSlots: [
      {
        bookingId: 'bk-stale',
        type: 'charter',
        date: '2026-12-24',
        time: '08:00',
        route: 'tgo-ygn',
        label: 'Stale',
      },
      {
        bookingId: 'bk-2',
        type: 'charter',
        date: '2026-12-24',
        time: '14:00',
        route: 'ygn-tgo',
        label: 'Charter 2:00 PM',
      },
    ],
  };

  const completedCharter: Booking = { ...charterBooking, status: 'Completed' };
  const synced = syncVehicleActiveSlots(veh, [sampleTrip], [completedCharter]);
  assert.equal(synced.length, 0);

  const activeSlots = syncVehicleActiveSlots(veh, [sampleTrip], [charterBooking]);
  assert.equal(activeSlots.length, 1);
  assert.equal(activeSlots[0].bookingId, 'bk-2');

  // getVehicleBusySlots hides completed charter even if stale activeSlots still had its bookingId
  const busyAfterComplete = getVehicleBusySlots(veh, [], [completedCharter], '2026-12-24');
  assert.equal(busyAfterComplete.some((s) => s.bookingId === 'bk-2'), false);
  // Keeps cloud-only slot that isn't cancelled locally
  assert.equal(busyAfterComplete.some((s) => s.bookingId === 'bk-stale'), true);
});

test('multi-city route resolution preserves legacy Taungoo <-> Yangon strings and supports new city pairs', () => {
  assert.equal(resolveRouteId('tgo-ygn'), 'tgo-ygn');
  assert.equal(resolveRouteId('ygn-tgo'), 'ygn-tgo');
  assert.equal(resolveRouteId('Taungoo -> Yangon'), 'tgo-ygn');
  assert.equal(resolveRouteId('Yangon -> Taungon'), 'ygn-tgo');
  assert.equal(resolveRouteId('Yangon -> Mandalay'), 'ygn-mdy');

  const nptMdy = resolveRouteConfig('npt-mdy');
  assert.equal(nptMdy.originCityId, 'naypyitaw');
  assert.equal(nptMdy.destinationCityId, 'mandalay');
  assert.equal(nptMdy.distanceKm, 265);

  assert.equal(swapRouteId('ygn-mdy'), 'mdy-ygn');
  assert.equal(swapRouteId('tgo-ygn'), 'ygn-tgo');
});

test('validateCityPair prevents selecting the same city for origin and destination', () => {
  assert.equal(validateCityPair('taungoo', 'taungoo').ok, false);
  assert.equal(validateCityPair('yangon', 'unknown-city').ok, false);
  assert.equal(validateCityPair('yangon', 'mandalay').ok, true);
  assert.equal(findRouteBetweenCities('taungoo', 'taungoo'), null);
});

test('multi-city labels, distances, and default pickup/dropoff points resolve in English and Burmese', () => {
  const endpoints = getRouteEndpoints('ygn-npt', 'en');
  assert.equal(endpoints.from, 'Yangon');
  assert.equal(endpoints.to, 'Naypyitaw');
  assert.match(getRouteLabel('ygn-mdy', 'my'), /ရန်ကုန်.*မန္တလေး/);
  assert.equal(formatDistanceLabel(280, 'my'), '၂၈၀ ကီလိုမီတာ');
  assert.equal(formatDurationLabel(270, 'en'), '4h 30m');

  const pts = getDefaultRoutePoints('tgo-mdy', 'en', 'seat');
  assert.match(pts.pickup, /Taungoo/);
  assert.match(pts.dropoff, /Mandalay/);
});

test('dynamic SVG corridor map projection and Bézier curve update cleanly when cities change', () => {
  const ygnPt = projectCityToSvg({ mapX: 20, mapY: 66 });
  const mdyPt = projectCityToSvg({ mapX: 84, mapY: 27 });
  assert.equal(ygnPt.x, 160);
  assert.equal(ygnPt.y, 172);
  assert.equal(mdyPt.x, 672);
  assert.equal(mdyPt.y, 70);

  const curve = buildDynamicCorridorCurve(ygnPt, mdyPt);
  assert.match(curve.pathD, /^M 160 172 C /);
  assert.match(curve.pathD, /672 70$/);
  assert.ok(curve.midpoint.x > ygnPt.x && curve.midpoint.x < mdyPt.x);
});

test('computeActiveRouteCamera centers short, edge, and long routes at (400, 122) within safe bounds', () => {
  const routes = [
    ['tgo-ygn', { mapX: 54, mapY: 46 }, { mapX: 20, mapY: 66 }],
    ['ygn-bgo', { mapX: 20, mapY: 66 }, { mapX: 36, mapY: 57 }],
    ['npt-mdy', { mapX: 70, mapY: 36 }, { mapX: 84, mapY: 27 }],
    ['ygn-mdy', { mapX: 20, mapY: 66 }, { mapX: 84, mapY: 27 }],
  ] as const;

  for (const [, origCity, destCity] of routes) {
    const rawOrig = projectCityToSvg(origCity);
    const rawDest = projectCityToSvg(destCity);
    const cam = computeActiveRouteCamera(rawOrig, rawDest, 400, 122);
    const pOrig = projectPointToCamera(rawOrig, cam);
    const pDest = projectPointToCamera(rawDest, cam);

    const midX = (pOrig.x + pDest.x) / 2;
    const midY = (pOrig.y + pDest.y) / 2;
    assert.ok(Math.abs(midX - 400) <= 1, `midX should be centered, got ${midX}`);
    assert.ok(Math.abs(midY - 122) <= 1, `midY should be centered, got ${midY}`);
    // Safe horizontal bounds even on narrow 390px mobile slice (~[137..663])
    assert.ok(Math.min(pOrig.x, pDest.x) >= 210);
    assert.ok(Math.max(pOrig.x, pDest.x) <= 590);
    // Safe vertical bounds clearing header & -26px bottom sheet overlap
    assert.ok(Math.min(pOrig.y, pDest.y) >= 70);
    assert.ok(Math.max(pOrig.y, pDest.y) <= 174);
  }
});

test('pre-book date helpers start from tomorrow and clamp today/past dates', () => {
  const minDate = getMinPrebookDate(new Date(2026, 11, 28, 10, 0));
  assert.equal(minDate, '2026-12-29');

  const chips = getPrebookDateChips('2026-12-28', 7);
  assert.equal(chips.length, 7);
  assert.equal(chips[0], '2026-12-29');
  assert.equal(chips[6], '2027-01-04');

  assert.equal(clampToMinPrebookDate('2026-12-28', minDate), '2026-12-29');
  assert.equal(clampToMinPrebookDate('2026-12-20', minDate), '2026-12-29');
  assert.equal(clampToMinPrebookDate('2026-12-30', minDate), '2026-12-30');
});

test('getUpcomingRouteTrips lists future trips on other days excluding selected date and cancelled trips', () => {
  const trips: Trip[] = [
    { ...sampleTrip, id: 't-today', date: '2026-12-28', departureTime: '06:30' },
    { ...sampleTrip, id: 't-tmr', date: '2026-12-29', departureTime: '07:00' },
    { ...sampleTrip, id: 't-d2-b', date: '2026-12-30', departureTime: '14:00' },
    { ...sampleTrip, id: 't-d2-a', date: '2026-12-30', departureTime: '08:00' },
    { ...sampleTrip, id: 't-cancel', date: '2026-12-30', departureTime: '09:00', status: 'cancelled' },
    { ...sampleTrip, id: 't-other-route', route: 'ygn-tgo', date: '2026-12-30', departureTime: '08:00' },
  ];
  const list = getUpcomingRouteTrips(trips, 'tgo-ygn', '2026-12-29', '2026-12-29');
  assert.deepEqual(
    list.map((t) => t.id),
    ['t-d2-a', 't-d2-b']
  );
});

test('findNextAvailableCharterDate skips dates with conflicting trips or charter bookings', () => {
  const veh: Vehicle = {
    id: 'veh-test',
    name: 'EV 01',
    model: 'Toyota bZ3X',
    plateNumber: '1R-0001',
    layout: '5-seater',
    batteryRangeKm: 500,
    batteryNote: 'Full',
    charterPriceMmk: 195000,
    photoUrl: '/test.jpg',
    color: 'White',
    features: [],
    driverName: 'Ko Test',
    driverPhone: '091234567',
    active: true,
    activeSlots: [],
  };
  const trips: Trip[] = [
    { ...sampleTrip, id: 't-29', vehicleId: 'veh-test', date: '2026-12-29', departureTime: '08:00' },
    { ...sampleTrip, id: 't-30', vehicleId: 'veh-test', date: '2026-12-30', departureTime: '09:00' },
  ];
  const next = findNextAvailableCharterDate(veh, trips, [], '2026-12-29', '08:30');
  assert.equal(next, '2026-12-31');
});

test('countPendingBookings counts Pending bookings across all dates and excludes Confirmed/Cancelled', () => {
  const bookings: Booking[] = [
    { ...seatBooking, id: 'p-1', date: '2026-12-29', status: 'Pending' },
    { ...charterBooking, id: 'p-2', date: '2027-01-05', status: 'Pending' },
    { ...seatBooking, id: 'c-1', date: '2026-12-29', status: 'Confirmed' },
    { ...seatBooking, id: 'x-1', date: '2026-12-29', status: 'Cancelled' },
  ];
  assert.equal(countPendingBookings(bookings), 2);
});

test('generateUniqueEntityId creates distinct safe IDs on rapid consecutive calls', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 200; i += 1) {
    const id = generateUniqueEntityId('bk');
    assert.match(id, /^bk-[a-z0-9-]+$/);
    ids.add(id);
  }
  assert.equal(ids.size, 200);
});
