import test from 'node:test';
import assert from 'node:assert/strict';
import type { Booking, UserProfile, Vehicle } from '../types';
import {
  buildAdminBookingNotification,
  buildUserBookingNotification,
  mergeAdminNotifications,
  mergeUserNotifications,
} from './notifications';

const sampleVehicle: Vehicle = {
  id: 'veh-1',
  name: 'Ever New 01',
  model: 'Toyota bZ3X EV',
  plateNumber: '1A-1001',
  layout: '5-seater',
  batteryRangeKm: 500,
  batteryNote: 'Fast charge',
  charterPriceMmk: 190000,
  photoUrl: '',
  color: 'White',
  features: [],
  driverName: 'Ko Tun',
  driverPhone: '09123456',
  active: true,
};

const sampleUser: UserProfile = {
  uid: 'usr-100',
  email: 'mgmg@example.com',
  displayName: 'Mg Mg',
  photoUrl: '',
  role: 'user',
  provider: 'password',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const sampleBooking: Booking = {
  id: 'bk-1',
  referenceCode: 'EVS-1234',
  type: 'seat',
  route: 'tgo-ygn',
  date: '2026-12-28',
  time: '07:00',
  tripId: 'trip-1',
  vehicleId: 'veh-1',
  seatIds: ['F1', 'R1'],
  passengerName: 'Mg Mg',
  passengerPhone: '099887766',
  pickupPoint: 'Taungoo Gate',
  dropoffPoint: 'Yangon Junction',
  paymentMethod: 'Cash',
  paymentStatus: 'unpaid',
  totalFareMmk: 71000,
  status: 'Confirmed',
  userId: 'usr-100',
  userEmail: 'mgmg@example.com',
  createdAt: '2026-12-27T08:00:00.000Z',
};

test('buildAdminBookingNotification builds brief admin booking summary', () => {
  const n = buildAdminBookingNotification(sampleBooking, sampleVehicle, 'usr-100', '2026-12-27T08:05:00.000Z');
  assert.equal(n.audience, 'admin');
  assert.equal(n.kind, 'booking_created');
  assert.equal(n.targetUserId, undefined);
  assert.equal(n.read, false);
  assert.match(n.titleEn, /EVS-1234/);
  assert.match(n.messageEn, /Mg Mg/);
  assert.match(n.messageEn, /099887766/);
  assert.match(n.messageEn, /A1, B1/);
});

test('buildUserBookingNotification creates confirm and cancel user alerts', () => {
  const confirmed = buildUserBookingNotification(sampleBooking, 'booking_confirmed', sampleVehicle);
  assert.equal(confirmed.audience, 'user');
  assert.equal(confirmed.kind, 'booking_confirmed');
  assert.match(confirmed.titleEn, /Confirmed/);

  const cancelled = buildUserBookingNotification(sampleBooking, 'booking_cancelled', sampleVehicle);
  assert.equal(cancelled.kind, 'booking_cancelled');
  assert.match(cancelled.titleEn, /Cancelled/);
});

test('mergeUserNotifications includes user-targeted notifications and respects read/dismiss state', () => {
  const cancelledBooking: Booking = { ...sampleBooking, id: 'bk-2', referenceCode: 'EVS-9999', status: 'Cancelled' };
  const otherUserBooking: Booking = { ...sampleBooking, id: 'bk-3', userId: 'usr-other', userEmail: 'other@example.com' };

  const explicit = [
    buildUserBookingNotification(sampleBooking, 'booking_confirmed', sampleVehicle, 'admin-1', '2026-12-27T09:00:00.000Z'),
  ];

  const merged = mergeUserNotifications({
    explicitNotifications: explicit,
    bookings: [sampleBooking, cancelledBooking, otherUserBooking],
    vehicles: [sampleVehicle],
    currentUser: sampleUser,
    readIds: [explicit[0].id],
    dismissedIds: [],
  });

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, explicit[0].id);
  assert.equal(merged[0].read, true);
  assert.equal(merged[1].kind, 'booking_cancelled');
  assert.equal(merged[1].read, false);

  const afterDismiss = mergeUserNotifications({
    explicitNotifications: explicit,
    bookings: [sampleBooking, cancelledBooking],
    vehicles: [sampleVehicle],
    currentUser: sampleUser,
    readIds: [],
    dismissedIds: ['ntf-user-bk-2-booking_cancelled'],
  });
  assert.equal(afterDismiss.length, 1);
  assert.equal(afterDismiss[0].id, explicit[0].id);
});

test('mergeAdminNotifications skips counter-walkin bookings and deduplicates explicit vs booking alerts', () => {
  const walkinBooking: Booking = { ...sampleBooking, id: 'bk-walkin', userId: 'counter-walkin' };
  const explicit = [
    buildAdminBookingNotification(sampleBooking, sampleVehicle, 'usr-100', '2026-12-27T10:00:00.000Z'),
  ];

  const merged = mergeAdminNotifications({
    explicitNotifications: explicit,
    bookings: [sampleBooking, walkinBooking],
    vehicles: [sampleVehicle],
    readIds: [],
    dismissedIds: [],
  });

  assert.equal(merged.length, 1);
  assert.equal(merged[0].bookingId, 'bk-1');
  assert.equal(merged[0].id, explicit[0].id);
});

test('Pending bookings NEVER synthesize booking_confirmed notifications for user', () => {
  const pendingBooking: Booking = {
    ...sampleBooking,
    id: 'bk-pending',
    referenceCode: 'EVS-7777',
    status: 'Pending',
  };
  const merged = mergeUserNotifications({
    explicitNotifications: [],
    bookings: [pendingBooking],
    vehicles: [sampleVehicle],
    currentUser: sampleUser,
    readIds: [],
    dismissedIds: [],
  });
  assert.equal(merged.length, 0);
});

test('mergeAdminNotifications synthesizes alert for userEmail-only booking and skips seed rows', () => {
  const emailOnlyBooking: Booking = {
    ...sampleBooking,
    id: 'bk-email-only',
    referenceCode: 'EVS-8888',
    userId: undefined,
    userEmail: 'guest@example.com',
    status: 'Pending',
  };
  const seedBooking: Booking = {
    ...sampleBooking,
    id: 'bk-seed',
    referenceCode: 'EVS-1000',
    userId: undefined,
    userEmail: undefined,
  };
  const merged = mergeAdminNotifications({
    explicitNotifications: [],
    bookings: [emailOnlyBooking, seedBooking],
    vehicles: [sampleVehicle],
    readIds: [],
    dismissedIds: [],
  });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].bookingId, 'bk-email-only');
  assert.equal(merged[0].referenceCode, 'EVS-8888');
});


