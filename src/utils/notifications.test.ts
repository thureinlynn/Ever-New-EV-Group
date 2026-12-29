import test from 'node:test';
import assert from 'node:assert/strict';
import type { Booking, DriverProfile, UserProfile, Vehicle } from '../types';
import {
  buildAdminBookingNotification,
  buildAdminDriverLifecycleNotification,
  buildDriverCancelledNotification,
  buildDriverDispatchNotification,
  buildUserBookingNotification,
  dispatchBrowserNotification,
  mergeAdminNotifications,
  mergeDriverNotifications,
  mergeUserNotifications,
  sendRoleTestNotification,
  showPwaOrBrowserNotification,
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

const sampleDriver: DriverProfile = {
  id: 'driver1@evernewev.com',
  authUid: 'drv-1',
  email: 'driver1@evernewev.com',
  role: 'driver',
  fullName: 'Ko Tun',
  nrc: '7/TaKaNa(N)111222',
  licenseNumber: 'B-9001',
  licenseExpiryDate: '2027-09-01',
  phone: '09123456',
  viberNumber: '09123456',
  address: 'Taungoo',
  emergencyContacts: [],
  active: true,
  assignedVehicleId: 'veh-1',
  addedBy: 'admin@evernewev.com',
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

test('buildUserBookingNotification creates confirm, cancel, and driver progress user alerts', () => {
  const confirmed = buildUserBookingNotification(sampleBooking, 'booking_confirmed', sampleVehicle);
  assert.equal(confirmed.audience, 'user');
  assert.equal(confirmed.kind, 'booking_confirmed');
  assert.match(confirmed.titleEn, /Confirmed/);

  const cancelled = buildUserBookingNotification(sampleBooking, 'booking_cancelled', sampleVehicle);
  assert.equal(cancelled.kind, 'booking_cancelled');
  assert.match(cancelled.titleEn, /Cancelled/);

  const enRoute = buildUserBookingNotification(sampleBooking, 'driver_en_route', sampleVehicle);
  assert.equal(enRoute.kind, 'driver_en_route');
  assert.match(enRoute.titleEn, /On the Way/);

  const pickedUp = buildUserBookingNotification(sampleBooking, 'driver_picked_up', sampleVehicle);
  assert.equal(pickedUp.kind, 'driver_picked_up');
  assert.match(pickedUp.titleEn, /Picked Up/);

  const completed = buildUserBookingNotification(sampleBooking, 'trip_completed', sampleVehicle);
  assert.equal(completed.kind, 'trip_completed');
  assert.match(completed.titleEn, /Completed/);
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

test('mergeAdminNotifications retains multiple lifecycle alerts for the same bookingId', () => {
  const created = buildAdminBookingNotification(sampleBooking, sampleVehicle, 'usr-100', '2026-12-27T08:00:00.000Z');
  const enRoute = buildAdminDriverLifecycleNotification(sampleBooking, 'driver_en_route', sampleVehicle, sampleDriver.authUid, '2026-12-27T08:15:00.000Z');
  const pickedUp = buildAdminDriverLifecycleNotification(sampleBooking, 'driver_picked_up', sampleVehicle, sampleDriver.authUid, '2026-12-27T08:30:00.000Z');
  const completed = buildAdminDriverLifecycleNotification(sampleBooking, 'trip_completed', sampleVehicle, sampleDriver.authUid, '2026-12-27T12:00:00.000Z');

  const merged = mergeAdminNotifications({
    explicitNotifications: [created, enRoute, pickedUp, completed],
    bookings: [sampleBooking],
    vehicles: [sampleVehicle],
    readIds: [],
    dismissedIds: [],
  });

  assert.equal(merged.length, 4);
  assert.deepEqual(
    merged.map((m) => m.kind),
    ['trip_completed', 'driver_picked_up', 'driver_en_route', 'booking_created']
  );
});

test('mergeDriverNotifications retains dispatch and cancellation alerts for the same booking', () => {
  const driverSession: UserProfile = {
    uid: sampleDriver.authUid,
    email: sampleDriver.email,
    displayName: sampleDriver.fullName,
    photoUrl: '',
    role: 'driver',
    provider: 'password',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
  const assigned = buildDriverDispatchNotification(
    { ...sampleBooking, assignedDriverId: 'drv-1', assignedDriverEmail: 'driver1@evernewev.com' },
    {
      targetDriverId: sampleDriver.authUid,
      targetDriverEmail: sampleDriver.email,
      vehicle: sampleVehicle,
      actorUid: 'admin-1',
      nowIso: '2026-12-27T08:05:00.000Z',
    }
  );
  const cancelled = buildDriverCancelledNotification(
    { ...sampleBooking, status: 'Cancelled', assignedDriverId: 'drv-1', assignedDriverEmail: 'driver1@evernewev.com' },
    {
      targetDriverId: sampleDriver.authUid,
      targetDriverEmail: sampleDriver.email,
      vehicle: sampleVehicle,
      actorUid: 'admin-1',
      nowIso: '2026-12-27T08:20:00.000Z',
    }
  );

  const merged = mergeDriverNotifications({
    explicitNotifications: [assigned, cancelled],
    assignedBookings: [],
    vehicles: [sampleVehicle],
    currentUser: driverSession,
    readIds: [],
    dismissedIds: [],
  });

  assert.equal(merged.length, 2);
  assert.deepEqual(
    merged.map((m) => m.kind),
    ['booking_cancelled', 'driver_assigned']
  );
});

test('Pending bookings NEVER surface or synthesize booking_confirmed notifications for user', () => {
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

  const staleExplicitConfirmed = buildUserBookingNotification(
    { ...pendingBooking, status: 'Confirmed' },
    'booking_confirmed',
    sampleVehicle
  );
  const guarded = mergeUserNotifications({
    explicitNotifications: [staleExplicitConfirmed],
    bookings: [pendingBooking],
    vehicles: [sampleVehicle],
    currentUser: sampleUser,
    readIds: [],
    dismissedIds: [],
  });
  assert.equal(guarded.length, 0);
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

test('dispatchBrowserNotification deduplicates repeated notification IDs', () => {
  const seen = new Set<string>();
  const notif = buildAdminBookingNotification(sampleBooking, sampleVehicle, 'usr-100', '2026-12-27T08:05:00.000Z');
  let fired = 0;

  const originalNotification = (globalThis as { Notification?: unknown }).Notification;
  class FakeNotification {
    static permission = 'granted';
    constructor() {
      fired += 1;
    }
  }
  (globalThis as { Notification?: unknown }).Notification = FakeNotification;
  try {
    assert.equal(dispatchBrowserNotification(notif, 'en', seen), true);
    assert.equal(dispatchBrowserNotification(notif, 'en', seen), false);
    assert.equal(fired, 1);
  } finally {
    (globalThis as { Notification?: unknown }).Notification = originalNotification;
  }
});

test('showPwaOrBrowserNotification uses ServiceWorkerRegistration.showNotification when active SW exists', async () => {
  let swShownTitle = '';
  let swShownTag = '';
  let constructorCalled = 0;

  class MockNotification {
    static permission: NotificationPermission = 'granted';
    constructor() {
      constructorCalled += 1;
    }
  }

  const ok = showPwaOrBrowserNotification(
    { title: 'Dispatch Assigned', body: 'EVS-1234', tag: 'ntf-1' },
    {
      NotificationCtor: MockNotification as unknown as typeof Notification,
      serviceWorker: {
        getRegistration: async () => ({
          active: {},
          showNotification: async (title, opts) => {
            swShownTitle = title;
            swShownTag = opts?.tag ?? '';
          },
        }),
      },
    }
  );

  assert.equal(ok, true);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(swShownTitle, 'Dispatch Assigned');
  assert.equal(swShownTag, 'ntf-1');
  assert.equal(constructorCalled, 0);
});

test('sendRoleTestNotification fires bilingual test alert when permission is granted', () => {
  let firedTitle = '';
  class MockNotification {
    static permission: NotificationPermission = 'granted';
    constructor(title: string) {
      firedTitle = title;
    }
  }

  const ok = sendRoleTestNotification('driver', 'en', {
    NotificationCtor: MockNotification as unknown as typeof Notification,
  });
  assert.equal(ok, true);
  assert.match(firedTitle, /Driver PWA Alerts Enabled/);
});


