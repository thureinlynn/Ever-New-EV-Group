import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCacheBustedUrl,
  isChunkLoadError,
  isNewerBuildAvailable,
  shouldAttemptAutoReload,
} from './appUpdate';

test('isNewerBuildAvailable detects version changes safely and ignores dev mode', () => {
  assert.equal(isNewerBuildAvailable('20261226-1000', '20261226-1005'), true);
  assert.equal(isNewerBuildAvailable('20261226-1000', '20261226-1000'), false);
  assert.equal(isNewerBuildAvailable('20261226-1000', null), false);
  assert.equal(isNewerBuildAvailable('20261226-1000', ''), false);
  assert.equal(isNewerBuildAvailable('dev', '20261226-1005'), false);
});

test('isChunkLoadError identifies dynamic import and stale chunk failures across browsers', () => {
  assert.equal(
    isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/foo.js')),
    true
  );
  assert.equal(isChunkLoadError(new Error('Importing a module script failed.')), true);
  assert.equal(isChunkLoadError(new Error('ChunkLoadError: Loading chunk 42 failed.')), true);
  assert.equal(isChunkLoadError(new Error('Network timeout')), false);
  assert.equal(isChunkLoadError(null), false);
});

test('shouldAttemptAutoReload prevents infinite reload loops via buildId and cooldown', () => {
  assert.equal(shouldAttemptAutoReload(null, 'b2', 100_000, null), true);
  // Same build already attempted
  assert.equal(shouldAttemptAutoReload('b2', 'b2', 200_000, 100_000), false);
  // Different build within 20s cooldown
  assert.equal(shouldAttemptAutoReload('b1', 'b2', 105_000, 100_000), false);
  // Different build after cooldown
  assert.equal(shouldAttemptAutoReload('b1', 'b2', 125_000, 100_000), true);
  // Empty build id
  assert.equal(shouldAttemptAutoReload(null, '  ', 100_000, null), false);
});

test('buildCacheBustedUrl preserves existing query params and hash cleanly', () => {
  const result = buildCacheBustedUrl('https://evernew.app/?tab=orders#top', '20261226-1330');
  assert.equal(result, 'https://evernew.app/?tab=orders&__ev_v=20261226-1330#top');

  const updated = buildCacheBustedUrl(result, '20261226-1345');
  assert.equal(updated, 'https://evernew.app/?tab=orders&__ev_v=20261226-1345#top');
});
