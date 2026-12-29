import test from 'node:test';
import assert from 'node:assert/strict';
import type { Booking, DriverProfile, Vehicle } from '../types';
import {
  applyDispatchTransition,
  buildDriverOperationsSummary,
  canTransitionDispatchStatus,
  formatGpsUpdatedLabel,
  formatSpeedKmh,
  getDispatchTaskProgress,
  interpolateCoordinates,
  isBookingAssignedToDriver,
  mapDispatchStatusToNotificationKind,
  resolveAssignedDriverSnapshot,
  shouldPublishLocationUpdate,
} from './dispatchLifecycle';

const baseBooking: Booking = {
  id: 'bk-10',
  referenceCode: 'EVS-8888',
  type: 'seat',
  route: 'tgo-ygn',
  date: '2026-12-27',
  time: '09:00',
  tripId: 'trip-1',
  vehicleId: 'veh-1',
  seatIds: ['F1'],
  passengerName: 'Daw Aye',
  passengerPhone: '0911122233',
  pickupPoint: 'Taungoo Gate',
  dropoffPoint: 'Yangon Terminal',
  paymentMethod: 'Cash',
  paymentStatus: 'unpaid',
  totalFareMmk: 38000,
  status: 'Confirmed',
  dispatchStatus: 'assigned',
  assignedDriverId: 'drv-1',
  assignedDriverEmail: 'driver1@evernewev.com',
  createdAt: '2026-12-27T08:00:00.000Z',
};

test('dispatch transition machine enforces Pending guard and ordered transitions with timestamps', () => {
  const pendingBooking: Booking = { ...baseBooking, status: 'Pending', dispatchStatus: 'unassigned' };
  const blockedPending = canTransitionDispatchStatus(pendingBooking, 'en_route_pickup');
  assert.equal(blockedPending.ok, false);

  const cancelledBooking: Booking = { ...baseBooking, status: 'Cancelled', dispatchStatus: 'assigned' };
  assert.equal(canTransitionDispatchStatus(cancelledBooking, 'en_route_pickup').ok, false);

  // Out-of-order jump from assigned -> picked_up or completed must fail
  assert.equal(canTransitionDispatchStatus(baseBooking, 'picked_up').ok, false);
  assert.equal(canTransitionDispatchStatus(baseBooking, 'completed').ok, false);

  // Valid step 1: assigned -> en_route_pickup
  const step1 = applyDispatchTransition(baseBooking, 'en_route_pickup', '2026-12-27T08:10:00.000Z');
  assert.equal(step1.ok, true);
  if (!step1.ok) return;
  assert.equal(step1.booking.dispatchStatus, 'en_route_pickup');
  assert.equal(step1.booking.status, 'Confirmed');
  assert.equal(step1.booking.acceptedAt, '2026-12-27T08:10:00.000Z');

  // Cannot complete before pick up
  assert.equal(canTransitionDispatchStatus(step1.booking, 'completed').ok, false);

  // Valid step 2: en_route_pickup -> picked_up
  const step2 = applyDispatchTransition(step1.booking, 'picked_up', '2026-12-27T08:30:00.000Z');
  assert.equal(step2.ok, true);
  if (!step2.ok) return;
  assert.equal(step2.booking.dispatchStatus, 'picked_up');
  assert.equal(step2.booking.status, 'Picked Up');
  assert.equal(step2.booking.pickedUpAt, '2026-12-27T08:30:00.000Z');

  // Valid step 3: picked_up -> completed
  const step3 = applyDispatchTransition(step2.booking, 'completed', '2026-12-27T12:30:00.000Z');
  assert.equal(step3.ok, true);
  if (!step3.ok) return;
  assert.equal(step3.booking.dispatchStatus, 'completed');
  assert.equal(step3.booking.status, 'Completed');
  assert.equal(step3.booking.completedAt, '2026-12-27T12:30:00.000Z');

  // Completed cannot regress or repeat
  assert.equal(canTransitionDispatchStatus(step3.booking, 'en_route_pickup').ok, false);
  assert.equal(canTransitionDispatchStatus(step3.booking, 'completed').ok, false);

  // Notification kind mapping matches every active dispatch transition
  assert.equal(mapDispatchStatusToNotificationKind('en_route_pickup'), 'driver_en_route');
  assert.equal(mapDispatchStatusToNotificationKind('picked_up'), 'driver_picked_up');
  assert.equal(mapDispatchStatusToNotificationKind('completed'), 'trip_completed');
});

test('vehicle-driver assignment snapshot & driver booking visibility scoping', () => {
  const driver: DriverProfile = {
    id: 'driver1@evernewev.com',
    authUid: 'drv-1',
    email: 'driver1@evernewev.com',
    role: 'driver',
    fullName: 'Ko Zaw Lin',
    nrc: '7/TaKaNa(N)111222',
    licenseNumber: 'B-9001',
    licenseExpiryDate: '2027-09-01',
    phone: '09421004821',
    viberNumber: '09421004821',
    address: 'Taungoo',
    emergencyContacts: [{ name: 'U Ba', relation: 'Father', phone: '09421009999' }],
    active: true,
    assignedVehicleId: 'veh-1',
    addedBy: 'admin@evernewev.com',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const vehicleAccount: Vehicle = {
    id: 'veh-1',
    name: 'Ever New 01',
    model: 'Toyota bZ3X EV',
    plateNumber: '1R-4821',
    layout: '5-seater',
    batteryRangeKm: 520,
    batteryNote: '95%',
    charterPriceMmk: 195000,
    photoUrl: '',
    color: 'White',
    features: [],
    driverName: 'Old Name',
    driverPhone: '09000',
    driverSource: 'account',
    assignedDriverId: 'drv-1',
    assignedDriverEmail: 'driver1@evernewev.com',
    active: true,
  };

  const snap = resolveAssignedDriverSnapshot(vehicleAccount, [driver]);
  assert.equal(snap.assignedDriverId, 'drv-1');
  assert.equal(snap.assignedDriverName, 'Ko Zaw Lin');
  assert.equal(snap.assignedDriverViber, '09421004821');

  assert.equal(isBookingAssignedToDriver(baseBooking, driver, [vehicleAccount]), true);

  const otherBooking: Booking = {
    ...baseBooking,
    id: 'bk-other',
    vehicleId: 'veh-99',
    assignedDriverId: 'drv-99',
    assignedDriverEmail: 'other@evernewev.com',
  };
  assert.equal(isBookingAssignedToDriver(otherBooking, driver, [vehicleAccount]), false);
});

test('GPS update throttling, coordinate interpolation, and operations live summary', () => {
  assert.equal(
    shouldPublishLocationUpdate({
      lastSent: null,
      nextLat: 18.94,
      nextLng: 96.45,
      nowMs: 1000,
    }),
    true
  );

  // Within 3.5s and <15m -> throttled
  assert.equal(
    shouldPublishLocationUpdate({
      lastSent: { lat: 18.94, lng: 96.45, timestampMs: 1000 },
      nextLat: 18.94001,
      nextLng: 96.45001,
      nowMs: 2500,
    }),
    false
  );

  // After 3.5s -> allowed
  assert.equal(
    shouldPublishLocationUpdate({
      lastSent: { lat: 18.94, lng: 96.45, timestampMs: 1000 },
      nextLat: 18.94001,
      nextLng: 96.45001,
      nowMs: 4600,
    }),
    true
  );

  const mid = interpolateCoordinates({ lat: 18, lng: 96 }, { lat: 20, lng: 98 }, 0.5);
  assert.equal(mid.lat, 19);
  assert.equal(mid.lng, 97);

  const ops = buildDriverOperationsSummary({
    bookings: [{ ...baseBooking, dispatchStatus: 'en_route_pickup' }],
    vehicles: [],
    drivers: [],
    locations: [
      {
        driverId: 'drv-1',
        driverEmail: 'driver1@evernewev.com',
        driverName: 'Ko Zaw Lin',
        lat: 18.95,
        lng: 96.46,
        updatedAt: '2026-12-27T08:12:00.000Z',
      },
    ],
  });
  assert.equal(ops.length, 1);
  assert.equal(ops[0].dispatchStatus, 'en_route_pickup');
  assert.equal(ops[0].location?.lat, 18.95);
});

test('dispatch task progress bar and GPS telemetry formatters', () => {
  const assignedProg = getDispatchTaskProgress(baseBooking);
  assert.equal(assignedProg.completedSteps, 0);
  assert.equal(assignedProg.percent, 0);
  assert.equal(assignedProg.nextStep, 'en_route_pickup');

  const enRouteProg = getDispatchTaskProgress({
    ...baseBooking,
    dispatchStatus: 'en_route_pickup',
  });
  assert.equal(enRouteProg.completedSteps, 1);
  assert.equal(enRouteProg.percent, 33);
  assert.equal(enRouteProg.nextStep, 'picked_up');

  const pickedUpProg = getDispatchTaskProgress({
    ...baseBooking,
    status: 'Picked Up',
    dispatchStatus: 'picked_up',
  });
  assert.equal(pickedUpProg.completedSteps, 2);
  assert.equal(pickedUpProg.percent, 67);
  assert.equal(pickedUpProg.nextStep, 'completed');

  const completedProg = getDispatchTaskProgress({
    ...baseBooking,
    status: 'Completed',
    dispatchStatus: 'completed',
  });
  assert.equal(completedProg.completedSteps, 3);
  assert.equal(completedProg.percent, 100);
  assert.equal(completedProg.nextStep, null);

  const pendingProg = getDispatchTaskProgress({
    ...baseBooking,
    status: 'Pending',
    dispatchStatus: 'unassigned',
  });
  assert.equal(pendingProg.nextStep, null);

  assert.equal(formatSpeedKmh(12.5), 45);
  assert.equal(formatSpeedKmh(null), null);
  assert.equal(formatSpeedKmh(-1), null);

  const now = Date.parse('2026-12-27T08:15:00.000Z');
  assert.equal(
    formatGpsUpdatedLabel('2026-12-27T08:14:40.000Z', now, 'en'),
    'Just now'
  );
  assert.equal(
    formatGpsUpdatedLabel('2026-12-27T08:12:00.000Z', now, 'en'),
    '3m ago'
  );
  assert.equal(
    formatGpsUpdatedLabel('2026-12-27T08:12:00.000Z', now, 'my'),
    '3 မိနစ်အကြာ'
  );
});

