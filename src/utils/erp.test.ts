import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeErpSummary,
  computePaymentMethodBreakdown,
  computeVehicleSettlements,
  expensesToCsv,
  isDateInPeriod,
  transactionsToCsv,
} from './erp.ts';
import type { Booking, ExpenseEntry, Trip, Vehicle } from '../types.ts';

const VEHICLES: Vehicle[] = [
  {
    id: 'v1',
    name: 'EV-01',
    model: 'Toyota bZ3X',
    plateNumber: 'YGN-1A-1001',
    layout: '5-seater',
    batteryRangeKm: 520,
    batteryNote: 'Fast charge',
    charterPriceMmk: 190000,
    photoUrl: '',
    color: 'White',
    features: [],
    driverName: 'U Kyaw',
    driverPhone: '09-111',
    active: true,
  },
  {
    id: 'v2',
    name: 'EV-02',
    model: 'GAC Aion Y',
    plateNumber: 'YGN-2B-2002',
    layout: '5-seater',
    batteryRangeKm: 490,
    batteryNote: 'Fast charge',
    charterPriceMmk: 175000,
    photoUrl: '',
    color: 'Silver',
    features: [],
    driverName: 'U Min',
    driverPhone: '09-222',
    active: true,
  },
];

const TRIPS: Trip[] = [
  {
    id: 't1',
    vehicleId: 'v1',
    route: 'tgo-ygn',
    date: '2026-12-25',
    departureTime: '07:00',
    etaDurationMinutes: 270,
    pricing: { front: 38000, window: 33000, middle: 27000 },
    lockedSeatIds: [],
  },
  {
    id: 't2',
    vehicleId: 'v2',
    route: 'ygn-tgo',
    date: '2026-12-24',
    departureTime: '09:00',
    etaDurationMinutes: 270,
    pricing: { front: 38000, window: 33000, middle: 27000 },
    lockedSeatIds: [],
    status: 'cancelled',
  },
];

const BOOKINGS: Booking[] = [
  {
    id: 'b1',
    referenceCode: 'EVS-1001',
    type: 'seat',
    route: 'tgo-ygn',
    date: '2026-12-25',
    time: '07:00',
    tripId: 't1',
    vehicleId: 'v1',
    seatIds: ['F1', 'R1'],
    passengerName: 'Mg Mg',
    passengerPhone: '09-123456',
    pickupPoint: 'Taungoo',
    dropoffPoint: 'Yangon',
    paymentMethod: 'KBZPay',
    paymentStatus: 'paid',
    totalFareMmk: 71000,
    status: 'Confirmed',
    createdAt: '2026-12-25T01:00:00Z',
  },
  {
    id: 'b2',
    referenceCode: 'EVC-2002',
    type: 'charter',
    route: 'ygn-tgo',
    date: '2026-12-20',
    time: '08:30',
    vehicleId: 'v2',
    seatIds: [],
    passengerName: 'Daw, Su',
    passengerPhone: '09-777888',
    pickupPoint: 'Yangon',
    dropoffPoint: 'Taungoo',
    paymentMethod: 'Cash',
    paymentStatus: 'unpaid',
    totalFareMmk: 175000,
    status: 'Pending',
    createdAt: '2026-12-20T01:00:00Z',
  },
  {
    id: 'b3',
    referenceCode: 'EVS-3003',
    type: 'seat',
    route: 'tgo-ygn',
    date: '2026-12-25',
    time: '07:00',
    tripId: 't1',
    vehicleId: 'v1',
    seatIds: ['R3'],
    passengerName: 'Cancelled User',
    passengerPhone: '09-000000',
    pickupPoint: 'A',
    dropoffPoint: 'B',
    paymentMethod: 'WavePay',
    paymentStatus: 'unpaid',
    totalFareMmk: 33000,
    status: 'Cancelled',
    createdAt: '2026-12-25T02:00:00Z',
  },
];

const EXPENSES: ExpenseEntry[] = [
  {
    id: 'e1',
    date: '2026-12-25',
    category: 'Charging',
    description: 'DC fast charge',
    amountMmk: 18500,
    paymentMethod: 'KBZPay',
    vehicleId: 'v1',
    recordedBy: 'evernewev.app@gmail.com',
    createdAt: '2026-12-25T03:00:00Z',
  },
  {
    id: 'e2',
    date: '2026-12-25',
    category: 'Toll',
    description: 'Expressway toll',
    amountMmk: 6000,
    paymentMethod: 'Cash',
    recordedBy: 'evernewev.app@gmail.com',
    createdAt: '2026-12-25T04:00:00Z',
  },
];

test('isDateInPeriod handles today, week, month, all, and custom windows', () => {
  assert.equal(isDateInPeriod('2026-12-25', 'today', '2026-12-25'), true);
  assert.equal(isDateInPeriod('2026-12-24', 'today', '2026-12-25'), false);
  assert.equal(isDateInPeriod('2026-12-19', 'week', '2026-12-25'), true);
  assert.equal(isDateInPeriod('2026-12-18', 'week', '2026-12-25'), false);
  assert.equal(isDateInPeriod('2026-11-26', 'month', '2026-12-25'), true);
  assert.equal(isDateInPeriod('2026-01-01', 'all', '2026-12-25'), true);
  assert.equal(isDateInPeriod('2026-12-20', 'custom', '2026-12-25', '2026-12-19', '2026-12-21'), true);
  assert.equal(isDateInPeriod('2026-12-22', 'custom', '2026-12-25', '2026-12-19', '2026-12-21'), false);
});

test('computeErpSummary excludes cancelled orders and separates collected vs pending', () => {
  const s = computeErpSummary(BOOKINGS, EXPENSES);
  assert.equal(s.totalBookings, 2);
  assert.equal(s.seatBookingsCount, 1);
  assert.equal(s.charterBookingsCount, 1);
  assert.equal(s.seatsSold, 2);
  assert.equal(s.grossSalesMmk, 246000);
  assert.equal(s.collectedMmk, 71000);
  assert.equal(s.pendingMmk, 175000);
  assert.equal(s.expensesMmk, 24500);
  assert.equal(s.netProfitMmk, 46500);
  assert.equal(s.cancelledCount, 1);
  assert.equal(s.avgOrderMmk, 123000);
});

test('computePaymentMethodBreakdown aggregates paid and pending per payment rail', () => {
  const rows = computePaymentMethodBreakdown(BOOKINGS);
  const kbz = rows.find((r) => r.method === 'KBZPay')!;
  const cash = rows.find((r) => r.method === 'Cash')!;
  const wave = rows.find((r) => r.method === 'WavePay')!;
  assert.equal(kbz.paidMmk, 71000);
  assert.equal(kbz.pendingMmk, 0);
  assert.equal(cash.pendingMmk, 175000);
  assert.equal(wave.count, 0); // cancelled excluded
});

test('computeVehicleSettlements tracks revenue, trips, and assigned expenses per vehicle', () => {
  const rows = computeVehicleSettlements(VEHICLES, TRIPS, BOOKINGS, EXPENSES);
  const v1 = rows.find((r) => r.vehicleId === 'v1')!;
  const v2 = rows.find((r) => r.vehicleId === 'v2')!;
  assert.equal(v1.tripsCount, 1);
  assert.equal(v1.seatsSold, 2);
  assert.equal(v1.expensesMmk, 18500);
  assert.equal(v1.netContributionMmk, 52500);
  assert.equal(v2.tripsCount, 0); // cancelled trip excluded
  assert.equal(v2.chartersCount, 1);
  assert.equal(v2.netContributionMmk, 175000);
});

test('CSV exports properly quote commas and emit all columns', () => {
  const map = new Map(VEHICLES.map((v) => [v.id, v]));
  const multiCityBooking: Booking = {
    ...BOOKINGS[0],
    id: 'b-mdy',
    referenceCode: 'EVS-4004',
    route: 'ygn-mdy',
    originCityId: 'yangon',
    destinationCityId: 'mandalay',
  };
  const txCsv = transactionsToCsv([BOOKINGS[0], BOOKINGS[1], multiCityBooking], map);
  assert.match(txCsv, /"Daw, Su"/);
  assert.match(txCsv, /EVS-1001/);
  assert.match(txCsv, /Yangon -> Mandalay/);
  const expCsv = expensesToCsv(EXPENSES, map);
  assert.match(expCsv, /Charging/);
  assert.match(expCsv, /General \/ Office/);
});

