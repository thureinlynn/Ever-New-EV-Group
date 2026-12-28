import type { AppDatabase } from '../types';
import { syncVehicleActiveSlots } from './availability';

export const FIRESTORE_BATCH_LIMIT = 400;

export function chunkItems<T>(items: T[], chunkSize = FIRESTORE_BATCH_LIMIT): T[][] {
  if (chunkSize <= 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }
  return chunks;
}

/**
 * Strips demo bookings and ghost seat/charter locks so Cloud Firestore resets
 * cleanly with zero leftover occupied seats or charter blocks.
 */
export function prepareCleanCloudSeed(seed: AppDatabase): AppDatabase {
  const cleanTrips = seed.trips.map((trip) => ({
    ...trip,
    lockedSeatIds: [],
  }));
  const cleanVehicles = seed.vehicles.map((vehicle) => ({
    ...vehicle,
    activeSlots: syncVehicleActiveSlots(vehicle, cleanTrips, []),
  }));
  return {
    ...seed,
    vehicles: cleanVehicles,
    trips: cleanTrips,
    bookings: [],
    updatedAt: new Date().toISOString(),
  };
}
