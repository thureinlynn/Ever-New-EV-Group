import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFleetDailyAllocation,
  formatScheduleConflictMessage,
} from './dispatchOverview';
import type { Booking, Trip, Vehicle } from '../types';

const mockVehicles: Vehicle[] = [
  {
    id: 'veh-1',
    name: 'Car 01',
    model: 'Toyota bZ3X',
    plateNumber: '1A-1111',
    layout: '5-seater',
    batteryRangeKm: 480,
    batteryNote: '60 kWh',
    charterPriceMmk: 190000,
    photoUrl: '',
    color: 'White',
    features: [],
    driverName: 'U Kyaw',
    driverPhone: '09111',
    active: true,
  },
  {
    id: 'veh-2',
    name: 'Car 02',
    model: 'BYD M6',
    plateNumber: '2B-2222',
    layout: '5-seater',
    batteryRangeKm: 450,
    batteryNote: '71 kWh',
    charterPriceMmk: 210000,
    photoUrl: '',
    color: 'Silver',
    features: [],
    driverName: 'U Aung',
    driverPhone: '09222',
    active: true,
  },
  {
    id: 'veh-3',
    name: 'Car 03',
    model: 'Aion Y Plus',
    plateNumber: '3C-3333',
    layout: '5-seater',
    batteryRangeKm: 490,
    batteryNote: '63 kWh',
    charterPriceMmk: 185000,
    photoUrl: '',
    color: 'Black',
    features: [],
    driverName: 'U Min',
    driverPhone: '09333',
    active: true,
  },
];

const mockTrips: Trip[] = [
  {
    id: 'trip-empty',
    vehicleId: 'veh-1',
    route: 'tgo-ygn',
    date: '2026-12-27',
    departureTime: '06:30',
    etaDurationMinutes: 270,
    pricing: { front: 38000, window: 33000, middle: 27000 },
    lockedSeatIds: [],
    bookedSeatIds: [],
    status: 'active',
  },
  {
    id: 'trip-sold',
    vehicleId: 'veh-2',
    route: 'ygn-tgo',
    date: '2026-12-27',
    departureTime: '08:00',
    etaDurationMinutes: 270,
    pricing: { front: 38000, window: 33000, middle: 27000 },
    lockedSeatIds: [],
    bookedSeatIds: ['F1'],
    status: 'active',
  },
];

const mockBookings: Booking[] = [
  {
    id: 'bk-charter',
    referenceCode: 'EVC-9001',
    type: 'charter',
    route: 'tgo-ygn',
    date: '2026-12-27',
    time: '15:00',
    vehicleId: 'veh-2',
    seatIds: [],
    passengerName: 'Daw Hla',
    passengerPhone: '0999999',
    pickupPoint: 'Home',
    dropoffPoint: 'Airport',
    paymentMethod: 'KBZPay',
    paymentStatus: 'paid',
    totalFareMmk: 210000,
    status: 'Confirmed',
    createdAt: '2026-12-26T00:00:00.000Z',
  },
];

test('buildFleetDailyAllocation classifies empty seat trips, sold seat trips, charters, and free vehicles', () => {
  const allocations = buildFleetDailyAllocation(
    mockVehicles,
    mockTrips,
    mockBookings,
    '2026-12-27'
  );

  assert.equal(allocations[0].mode, 'seat-trip');
  assert.equal(allocations[0].emptySeatTripCount, 1);
  assert.equal(allocations[0].slots[0].kind, 'seat-trip');
  if (allocations[0].slots[0].kind === 'seat-trip') {
    assert.equal(allocations[0].slots[0].canReleaseForCharter, true);
    assert.equal(allocations[0].slots[0].bookedSeats, 0);
  }

  assert.equal(allocations[1].mode, 'mixed');
  assert.equal(allocations[1].soldSeatTripCount, 1);
  assert.equal(allocations[1].charterCount, 1);
  assert.equal(allocations[1].slots[0].time, '08:00');
  assert.equal(allocations[1].slots[1].time, '15:00');

  assert.equal(allocations[2].mode, 'free');
  assert.equal(allocations[2].slots.length, 0);
});

test('formatScheduleConflictMessage explains charter vs seat-trip turnaround clearly', () => {
  const msg = formatScheduleConflictMessage(
    {
      kind: 'charter',
      referenceId: 'EVC-9001',
      label: 'Charter',
      date: '2026-12-27',
      time: '15:00',
      route: 'tgo-ygn',
    },
    'en'
  );
  assert.match(msg, /Private Charter/);
  assert.match(msg, /EVC-9001/);
  assert.match(msg, /5-hour buffer/);
});
