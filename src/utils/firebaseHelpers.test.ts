import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isFirestoreOfflineOrUnavailableError,
  normalizeFirebaseEnvValue,
  resolveFirestoreDatabaseId,
} from './firebaseHelpers';

test('normalizeFirebaseEnvValue trims whitespace and surrounding quotes', () => {
  assert.equal(normalizeFirebaseEnvValue('  "my-project"  '), 'my-project');
  assert.equal(normalizeFirebaseEnvValue(" 'AIzaSyTest' "), 'AIzaSyTest');
  assert.equal(normalizeFirebaseEnvValue(undefined), '');
  assert.equal(normalizeFirebaseEnvValue(''), '');
});

test('resolveFirestoreDatabaseId returns undefined for blank, (default), and GA4 IDs', () => {
  assert.equal(resolveFirestoreDatabaseId(''), undefined);
  assert.equal(resolveFirestoreDatabaseId('"(default)"'), undefined);
  assert.equal(resolveFirestoreDatabaseId('default'), undefined);
  assert.equal(resolveFirestoreDatabaseId('G-ABC123XYZ'), undefined);
  assert.equal(resolveFirestoreDatabaseId(' "evernew-db" '), 'evernew-db');
});

test('isFirestoreOfflineOrUnavailableError detects unavailable and offline Firestore errors cleanly', () => {
  assert.equal(
    isFirestoreOfflineOrUnavailableError({
      code: 'unavailable',
      message: 'The operation could not be completed',
    }),
    true
  );
  assert.equal(
    isFirestoreOfflineOrUnavailableError(
      new Error('Failed to get document because the client is offline.')
    ),
    true
  );
  assert.equal(
    isFirestoreOfflineOrUnavailableError({
      code: 'permission-denied',
      message: 'Missing or insufficient permissions.',
    }),
    false
  );
});
