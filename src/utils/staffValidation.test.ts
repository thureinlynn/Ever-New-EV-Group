import test from 'node:test';
import assert from 'node:assert/strict';
import type { Booking } from '../types';
import {
  getActiveBookingsForUser,
  mapStaffProvisionError,
  validateStaffAccountInput,
} from './staffValidation';

test('validateStaffAccountInput requires a valid email and at least 6-character password', () => {
  const badEmail = validateStaffAccountInput({
    email: 'invalid-email',
    displayName: 'Staff A',
    password: 'password123',
  });
  assert.equal(badEmail.ok, false);

  const missingPassword = validateStaffAccountInput({
    email: 'staff@evernewev.com',
    displayName: 'Staff A',
    password: '',
  });
  assert.equal(missingPassword.ok, false);

  const shortPassword = validateStaffAccountInput({
    email: 'staff@evernewev.com',
    displayName: 'Staff A',
    password: '12345',
  });
  assert.equal(shortPassword.ok, false);

  const valid = validateStaffAccountInput({
    email: '  Staff1@EverNewEV.com ',
    displayName: ' ',
    password: 'StaffPassword123',
  });
  assert.deepEqual(valid, {
    ok: true,
    email: 'staff1@evernewev.com',
    displayName: 'staff1',
    password: 'StaffPassword123',
  });
});

test('mapStaffProvisionError translates Firebase auth and Firestore permission error codes clearly', () => {
  const conflictMsg = mapStaffProvisionError({ code: 'auth/invalid-credential' }, 'en');
  assert.match(conflictMsg, /already exists/i);

  const weakMsg = mapStaffProvisionError({ code: 'auth/weak-password' }, 'en');
  assert.match(weakMsg, /6 characters/i);

  const permByCode = mapStaffProvisionError({ code: 'permission-denied' }, 'en');
  assert.match(permByCode, /firestore\.rules/i);

  const permByMsg = mapStaffProvisionError(
    new Error('Missing or insufficient permissions.'),
    'en'
  );
  assert.match(permByMsg, /Firebase Console/i);
});

test('getActiveBookingsForUser returns all active orders sorted newest-first and excludes completed/cancelled', () => {
  const base: Omit<Booking, 'id' | 'referenceCode' | 'status' | 'createdAt'> = {
    type: 'seat',
    route: 'tgo-ygn',
    date: '2026-12-27',
    time: '07:00',
    vehicleId: 'veh-bz3x-1',
    seatIds: ['B1'],
    passengerName: 'Aung',
    passengerPhone: '09777000111',
    pickupPoint: 'Gate',
    dropoffPoint: 'Downtown',
    paymentMethod: 'KBZPay',
    paymentStatus: 'unpaid',
    totalFareMmk: 33000,
    userId: 'u-1',
    userEmail: 'aung@example.com',
  };

  const bookings: Booking[] = [
    { ...base, id: 'b1', referenceCode: 'EVS-1', status: 'Confirmed', createdAt: '2026-12-26T08:00:00Z' },
    { ...base, id: 'b2', referenceCode: 'EVS-2', status: 'Completed', createdAt: '2026-12-26T09:00:00Z' },
    { ...base, id: 'b3', referenceCode: 'EVS-3', status: 'Pending', createdAt: '2026-12-26T10:00:00Z' },
    { ...base, id: 'b4', referenceCode: 'EVS-4', status: 'Picked Up', createdAt: '2026-12-26T11:00:00Z' },
    { ...base, id: 'b5', referenceCode: 'EVS-5', status: 'Cancelled', createdAt: '2026-12-26T12:00:00Z' },
    {
      ...base,
      id: 'b6',
      referenceCode: 'EVS-6',
      status: 'Confirmed',
      userId: 'other-user',
      userEmail: 'other@example.com',
      createdAt: '2026-12-26T13:00:00Z',
    },
  ];

  const active = getActiveBookingsForUser(bookings, { uid: 'u-1', email: 'AUNG@example.com' });
  assert.deepEqual(
    active.map((b) => b.id),
    ['b4', 'b3', 'b1']
  );
});
