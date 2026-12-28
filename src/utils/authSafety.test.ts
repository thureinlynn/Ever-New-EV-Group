import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapFirebaseAuthError,
  resolveIsAdminUser,
  sanitizeInitialSession,
  shouldAttachCloudListeners,
} from './authSafety';
import type { AdminAccount, UserProfile } from '../types';

const OWNER_EMAIL = 'evernewev.app@gmail.com';

const baseUser: UserProfile = {
  uid: 'uid-1',
  email: 'customer@example.com',
  displayName: 'Customer',
  photoUrl: '',
  role: 'user',
  provider: 'password',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('sanitizeInitialSession rejects forged or stale demo session when cloud mode is active', () => {
  const forgedDemo: UserProfile = {
    ...baseUser,
    email: OWNER_EMAIL,
    role: 'owner',
    provider: 'demo',
  };
  assert.equal(sanitizeInitialSession(forgedDemo, true), null);
  assert.deepEqual(sanitizeInitialSession(forgedDemo, false), forgedDemo);
  assert.deepEqual(sanitizeInitialSession(baseUser, true), baseUser);
});

test('resolveIsAdminUser ignores localStorage admins cache when user has cloud role "user"', () => {
  const tamperedAdmins: AdminAccount[] = [
    {
      email: 'customer@example.com',
      displayName: 'Tampered',
      role: 'admin',
      active: true,
      addedBy: OWNER_EMAIL,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  assert.equal(
    resolveIsAdminUser({
      currentUser: baseUser,
      admins: tamperedAdmins,
      isCloudEnabled: true,
      cloudAdminsSynced: false,
      primaryOwnerEmail: OWNER_EMAIL,
    }),
    false
  );
});

test('resolveIsAdminUser revokes cloud admin access immediately when synced admins removes them', () => {
  const staffUser: UserProfile = {
    ...baseUser,
    email: 'staff@evernewev.com',
    role: 'admin',
  };
  assert.equal(
    resolveIsAdminUser({
      currentUser: staffUser,
      admins: [],
      isCloudEnabled: true,
      cloudAdminsSynced: false,
      primaryOwnerEmail: OWNER_EMAIL,
    }),
    true
  );
  assert.equal(
    resolveIsAdminUser({
      currentUser: staffUser,
      admins: [
        {
          email: OWNER_EMAIL,
          displayName: 'Owner',
          role: 'owner',
          active: true,
          addedBy: OWNER_EMAIL,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      isCloudEnabled: true,
      cloudAdminsSynced: true,
      primaryOwnerEmail: OWNER_EMAIL,
    }),
    false
  );
});

test('shouldAttachCloudListeners waits until Firebase Auth uid matches currentUser.uid', () => {
  assert.equal(
    shouldAttachCloudListeners({
      isCloudEnabled: true,
      currentUser: baseUser,
      firebaseAuthUid: null,
    }),
    false
  );
  assert.equal(
    shouldAttachCloudListeners({
      isCloudEnabled: true,
      currentUser: baseUser,
      firebaseAuthUid: 'different-uid',
    }),
    false
  );
  assert.equal(
    shouldAttachCloudListeners({
      isCloudEnabled: true,
      currentUser: { ...baseUser, provider: 'demo' },
      firebaseAuthUid: baseUser.uid,
    }),
    false
  );
  assert.equal(
    shouldAttachCloudListeners({
      isCloudEnabled: false,
      currentUser: baseUser,
      firebaseAuthUid: baseUser.uid,
    }),
    false
  );
  assert.equal(
    shouldAttachCloudListeners({
      isCloudEnabled: true,
      currentUser: baseUser,
      firebaseAuthUid: baseUser.uid,
    }),
    true
  );
});

test('mapFirebaseAuthError translates auth/internal-error, DB_TIMEOUT, and authorized domain failures clearly', () => {
  assert.match(mapFirebaseAuthError({ code: 'auth/internal-error' }, 'en'), /Firebase Auth encountered a temporary error/);
  assert.match(mapFirebaseAuthError({ code: 'auth/unauthorized-domain' }, 'en'), /Authorized domains/);
  assert.match(mapFirebaseAuthError(new Error('DB_TIMEOUT while syncing'), 'en'), /timed out/);
  assert.match(mapFirebaseAuthError({ code: 'auth/invalid-credential' }, 'my'), /မမှန်ကန်ပါ/);
});

