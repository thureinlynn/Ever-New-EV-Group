import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkItems, prepareCleanCloudSeed } from './resetPlanner';
import { buildSeedDatabase } from '../data/seedData';

test('chunkItems splits lists cleanly without dropping or duplicating entries', () => {
  assert.deepEqual(chunkItems([], 3), []);
  assert.deepEqual(chunkItems([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunkItems(['a', 'b'], 10), [['a', 'b']]);
});

test('prepareCleanCloudSeed removes all demo bookings and clears charter/seat locks', () => {
  const seed = buildSeedDatabase();
  assert.ok(seed.bookings.length > 0, 'seed database should start with demo bookings');

  const clean = prepareCleanCloudSeed(seed);
  assert.equal(clean.bookings.length, 0);
  assert.equal(clean.vehicles.length, seed.vehicles.length);
  assert.equal(clean.trips.length, seed.trips.length);

  for (const trip of clean.trips) {
    assert.deepEqual(trip.lockedSeatIds, []);
  }
  for (const vehicle of clean.vehicles) {
    const charterSlots = (vehicle.activeSlots ?? []).filter((s) => s.type === 'charter');
    assert.equal(charterSlots.length, 0, `${vehicle.id} should not keep ghost charter slots`);
  }
});
