import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSeatsTotal,
  canBookSeats,
  checkTripScheduleConflict,
  checkVehicleCharterAvailability,
  computeDailyAnalytics,
  computeEtaTime,
  getSeatLayout,
  getTripSeatCounts,
  timesOverlap,
} from './availability';
import type { Booking, Trip } from '../types';

const sampleTrip: Trip = {
  id: 'trip-1',
  vehicleId: 'veh-1',
  route: 'tgo-ygn',
  date: '2026-12-24',
  departureTime: '06:30',
  etaDurationMinutes: 270,
  pricing: { front: 38000, window: 32000, middle: 26000 },
  lockedSeatIds: ['R2'],
};

const seatBooking: Booking = {
  id: 'bk-1',
  referenceCode: 'EVS-1001',
  type: 'seat',
  route: 'tgo-ygn',
  date: '2026-12-24',
  time: '06:30',
  tripId: 'trip-1',
  vehicleId: 'veh-1',
  seatIds: ['F1'],
  passengerName: 'Ko Min',
  passengerPhone: '0912345678',
  pickupPoint: 'Taungoo Gate',
  dropoffPoint: 'Aung Mingalar',
  paymentMethod: 'KBZPay',
  totalFareMmk: 38000,
  status: 'Confirmed',
  createdAt: '2026-12-24T01:00:00Z',
};

const charterBooking: Booking = {
  id: 'bk-2',
  referenceCode: 'EVC-2001',
  type: 'charter',
  route: 'ygn-tgo',
  date: '2026-12-24',
  time: '14:00',
  vehicleId: 'veh-2',
  seatIds: [],
  passengerName: 'Daw Hla',
  passengerPhone: '0998765432',
  pickupPoint: 'Yangon Airport',
  dropoffPoint: 'Taungoo Center',
  paymentMethod: 'WavePay',
  totalFareMmk: 195000,
  status: 'Confirmed',
  createdAt: '2026-12-24T02:00:00Z',
};

test('seat layout passenger counts match 5-seater and 7-seater specs', () => {
  assert.equal(getSeatLayout('5-seater').length, 4);
  assert.equal(getSeatLayout('7-seater').length, 6);
});

test('position-based pricing calculates live seat totals accurately', () => {
  const total = calculateSeatsTotal(['F1', 'R1', 'R2'], '5-seater', sampleTrip.pricing);
  assert.equal(total, 38000 + 32000 + 26000);
});

test('booking validation blocks already booked and locked seats', () => {
  assert.equal(canBookSeats(sampleTrip, ['F1'], [seatBooking], '5-seater').ok, false);
  assert.equal(canBookSeats(sampleTrip, ['R2'], [seatBooking], '5-seater').ok, false);
  assert.equal(canBookSeats(sampleTrip, ['R1', 'R3'], [seatBooking], '5-seater').ok, true);
});

test('cancelling a booking frees up seats automatically', () => {
  const cancelled: Booking = { ...seatBooking, status: 'Cancelled' };
  const counts = getTripSeatCounts(sampleTrip, '5-seater', [cancelled]);
  assert.equal(counts.booked, 0);
  assert.equal(counts.locked, 1);
  assert.equal(counts.available, 3);
});

test('timesOverlap respects turnaround buffer window', () => {
  assert.equal(timesOverlap('06:30', '09:00', 300), true);
  assert.equal(timesOverlap('06:30', '13:30', 300), false);
});

test('strict charter engine blocks overlapping scheduled trip and active charter', () => {
  const resTrip = checkVehicleCharterAvailability(
    'veh-1',
    '2026-12-24',
    '08:00',
    [sampleTrip],
    [seatBooking, charterBooking]
  );
  assert.equal(resTrip.available, false);
  assert.equal(resTrip.conflict?.kind, 'trip');

  const resCharter = checkVehicleCharterAvailability(
    'veh-2',
    '2026-12-24',
    '12:00',
    [sampleTrip],
    [seatBooking, charterBooking]
  );
  assert.equal(resCharter.available, false);
  assert.equal(resCharter.conflict?.kind, 'charter');

  const resFree = checkVehicleCharterAvailability(
    'veh-2',
    '2026-12-24',
    '06:00',
    [sampleTrip],
    [seatBooking, charterBooking]
  );
  assert.equal(resFree.available, true);
});

test('cancelled charter no longer blocks vehicle availability', () => {
  const cancelledCharter: Booking = { ...charterBooking, status: 'Cancelled' };
  const res = checkVehicleCharterAvailability(
    'veh-2',
    '2026-12-24',
    '14:00',
    [sampleTrip],
    [cancelledCharter]
  );
  assert.equal(res.available, true);
});

test('trip schedule conflict check ignores the edited trip itself', () => {
  const selfCheck = checkTripScheduleConflict(
    'veh-1',
    '2026-12-24',
    '06:30',
    [sampleTrip],
    [seatBooking],
    'trip-1'
  );
  assert.equal(selfCheck.available, true);
});

test('ETA calculation wraps cleanly over 24h', () => {
  assert.equal(computeEtaTime('06:30', 270), '11:00');
  assert.equal(computeEtaTime('22:00', 270), '02:30');
});

test('daily analytics computes revenue, seats sold, charters, and occupancy', () => {
  const stats = computeDailyAnalytics(
    '2026-12-24',
    [sampleTrip],
    [seatBooking, charterBooking, { ...seatBooking, id: 'bk-c', status: 'Cancelled', totalFareMmk: 99999 }],
    { 'veh-1': '5-seater', 'veh-2': '7-seater' }
  );
  assert.equal(stats.seatsSold, 1);
  assert.equal(stats.totalSeatCapacity, 4);
  assert.equal(stats.chartersCount, 1);
  assert.equal(stats.occupancyRate, 25);
  assert.equal(stats.estimatedRevenueMmk, 38000 + 195000);
});

test('trip.bookedSeatIds blocks already-claimed seats even when bookings list is empty', () => {
  const tripWithCloudClaim: Trip = { ...sampleTrip, bookedSeatIds: ['F1', 'R1'] };
  assert.equal(canBookSeats(tripWithCloudClaim, ['F1'], [], '5-seater').ok, false);
  assert.equal(canBookSeats(tripWithCloudClaim, ['R3'], [], '5-seater').ok, true);
  const counts = getTripSeatCounts(tripWithCloudClaim, '5-seater', []);
  assert.equal(counts.booked, 2);
  assert.equal(counts.locked, 1);
  assert.equal(counts.available, 1);
});

