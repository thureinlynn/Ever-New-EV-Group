import test from 'node:test';
import assert from 'node:assert/strict';
import type { DriverProfile, UserProfile } from '../types';
import {
  computeLicenseExpiryStatus,
  formatTelHref,
  formatViberHref,
  isDriverRoleUser,
  resolveAppShellMode,
  validateDriverInput,
} from './driverProfile';

const nowRef = new Date('2026-12-27T00:00:00.000Z');

test('computeLicenseExpiryStatus computes valid, expiring soon, expired, and today accurately', () => {
  const valid = computeLicenseExpiryStatus('2027-06-27', nowRef);
  assert.equal(valid.severity, 'valid');
  assert.ok(valid.daysRemaining > 150);
  assert.match(valid.labelEn, /left/);

  const soon = computeLicenseExpiryStatus('2027-01-10', nowRef);
  assert.equal(soon.severity, 'expiring_soon');
  assert.equal(soon.daysRemaining, 14);
  assert.match(soon.labelEn, /Expiring soon/);

  const expired = computeLicenseExpiryStatus('2026-12-20', nowRef);
  assert.equal(expired.severity, 'expired');
  assert.equal(expired.daysRemaining, -7);
  assert.match(expired.labelEn, /Expired 7 days ago/);

  const today = computeLicenseExpiryStatus('2026-12-27', nowRef);
  assert.equal(today.severity, 'expired');
  assert.equal(today.daysRemaining, 0);
});

test('formatTelHref and formatViberHref normalize Myanmar mobile formats safely', () => {
  assert.equal(formatTelHref('09-42100-4821'), 'tel:+959421004821');
  assert.equal(formatTelHref('+959798129034'), 'tel:+959798129034');
  assert.equal(formatTelHref('123'), null);

  assert.equal(
    formatViberHref('09 45011 6510'),
    'viber://chat?number=%2B959450116510'
  );
  assert.equal(formatViberHref(''), null);
});

test('validateDriverInput enforces full profile including NRC, license, Viber, and emergency contact', () => {
  const bad = validateDriverInput({
    isEdit: false,
    email: 'driver1@evernewev.com',
    password: '123',
    fullName: 'Ko Zaw Lin',
    nrc: '7/TaKaNa(N)123456',
    licenseNumber: 'B-881920',
    licenseExpiryDate: '2027-05-01',
    phone: '09421004821',
    viberNumber: '09421004821',
    address: 'No. 14, Yangon',
    emergencyContacts: [{ name: 'Daw Mya', relation: 'Spouse', phone: '09421000000' }],
  });
  assert.equal(bad.ok, false);

  const missingEmergency = validateDriverInput({
    isEdit: true,
    email: 'driver1@evernewev.com',
    fullName: 'Ko Zaw Lin',
    nrc: '7/TaKaNa(N)123456',
    licenseNumber: 'B-881920',
    licenseExpiryDate: '2027-05-01',
    phone: '09421004821',
    viberNumber: '09421004821',
    address: 'No. 14, Yangon',
    emergencyContacts: [],
  });
  assert.equal(missingEmergency.ok, false);

  const ok = validateDriverInput({
    isEdit: false,
    email: 'DRIVER1@evernewev.com',
    password: 'password123',
    fullName: 'Ko Zaw Lin',
    nrc: '7/TaKaNa(N)123456',
    licenseNumber: 'B-881920',
    licenseExpiryDate: '2027-05-01',
    phone: '09421004821',
    viberNumber: '',
    address: 'No. 14, Yangon',
    emergencyContacts: [{ name: 'Daw Mya', relation: 'Spouse', phone: '09421000000' }],
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.email, 'driver1@evernewev.com');
    assert.equal(ok.viberNumber, '09421004821');
  }
});

test('strict role isolation: driver accounts always route to driver shell and never admin or customer', () => {
  const driverDoc: DriverProfile = {
    id: 'driver@evernewev.com',
    authUid: 'drv-uid-1',
    email: 'driver@evernewev.com',
    role: 'driver',
    fullName: 'Ko Zaw Lin',
    nrc: '7/TaKaNa(N)111222',
    licenseNumber: 'L-12345',
    licenseExpiryDate: '2027-10-01',
    phone: '09421004821',
    viberNumber: '09421004821',
    address: 'Taungoo',
    emergencyContacts: [{ name: 'Daw Hla', relation: 'Mother', phone: '09421004822' }],
    active: true,
    addedBy: 'evernewev.app@gmail.com',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const driverUser: UserProfile = {
    uid: 'drv-uid-1',
    email: 'driver@evernewev.com',
    displayName: 'Ko Zaw Lin',
    photoUrl: '',
    role: 'driver',
    provider: 'password',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const isDriver = isDriverRoleUser({
    currentUser: driverUser,
    drivers: [driverDoc],
    isAdmin: false,
  });
  assert.equal(isDriver, true);

  assert.equal(
    resolveAppShellMode({
      currentUser: driverUser,
      isAdmin: false,
      isDriver,
      adminOpen: true, // even if adminOpen flag is true, driver must stay isolated!
    }),
    'driver'
  );
});
