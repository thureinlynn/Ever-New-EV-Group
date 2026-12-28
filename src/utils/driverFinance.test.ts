import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Booking, DriverCashSettlement, Vehicle } from '../types';
import {
  buildDriverLedgerEntries,
  computeDriverCashBalance,
  getDriverTransactions,
  isCashCollectedByDriver,
  validateCashSettlementInput,
} from './driverFinance';

const VEHICLES: Vehicle[] = [
  {
    id: 'veh-1',
    name: 'EV-01',
    model: 'Toyota bZ3X',
    plateNumber: 'YGN-1A-1001',
    layout: '5-seater',
    charterPriceMmk: 220000,
    photoUrl: '/assets/aistudio/bz3x.jpg',
    active: true,
    batteryRangeKm: 420,
    batteryNote: 'Full charge',
    color: 'White',
    features: ['AC'],
    driverName: 'U Kyaw',
    driverSource: 'account',
    assignedDriverId: 'uid-drv-1',
    assignedDriverEmail: 'driver1@evernewev.com',
    assignedDriverName: 'U Kyaw',
    driverPhone: '09123456789',
    driverViber: '09123456789',
    activeSlots: [],
  },
];

const SCOPE = {
  id: 'driver1@evernewev.com',
  authUid: 'uid-drv-1',
  email: 'driver1@evernewev.com',
  assignedVehicleId: 'veh-1',
};

function makeBooking(overrides: Partial<Booking>): Booking {
  return {
    id: 'bk-1',
    referenceCode: 'EN-1001',
    type: 'seat',
    vehicleId: 'veh-1',
    route: 'tgo-ygn',
    date: '2026-12-28',
    time: '08:00',
    seatIds: ['s1'],
    passengerName: 'Aung Aung',
    passengerPhone: '099999999',
    pickupPoint: 'Taungoo Gate',
    dropoffPoint: 'Yangon Junction',
    paymentMethod: 'Cash',
    paymentStatus: 'unpaid',
    totalFareMmk: 35000,
    status: 'Confirmed',
    dispatchStatus: 'assigned',
    assignedDriverId: 'uid-drv-1',
    assignedDriverEmail: 'driver1@evernewev.com',
    createdAt: '2026-12-28T01:00:00.000Z',
    ...overrides,
  };
}

describe('driverFinance', () => {
  it('identifies cash collected when trip is picked up, completed, or paid', () => {
    assert.equal(isCashCollectedByDriver(makeBooking({ status: 'Confirmed', dispatchStatus: 'assigned' })), false);
    assert.equal(isCashCollectedByDriver(makeBooking({ status: 'Picked Up', dispatchStatus: 'picked_up' })), true);
    assert.equal(isCashCollectedByDriver(makeBooking({ status: 'Completed', dispatchStatus: 'completed' })), true);
    assert.equal(isCashCollectedByDriver(makeBooking({ status: 'Confirmed', paymentStatus: 'paid' })), true);
    assert.equal(isCashCollectedByDriver(makeBooking({ paymentMethod: 'KBZPay', status: 'Completed' })), false);
    assert.equal(isCashCollectedByDriver(makeBooking({ status: 'Cancelled', paymentStatus: 'paid' })), false);
  });

  it('computes cash collected, pending, cleared, owed, and digital totals accurately', () => {
    const bookings: Booking[] = [
      makeBooking({ id: 'b1', totalFareMmk: 35000, status: 'Completed', dispatchStatus: 'completed', paymentMethod: 'Cash', createdAt: '2026-12-28T02:00:00.000Z' }),
      makeBooking({ id: 'b2', totalFareMmk: 25000, status: 'Confirmed', dispatchStatus: 'assigned', paymentMethod: 'Cash', createdAt: '2026-12-28T03:00:00.000Z' }),
      makeBooking({ id: 'b3', totalFareMmk: 40000, status: 'Confirmed', paymentStatus: 'paid', paymentMethod: 'Cash', createdAt: '2026-12-28T04:00:00.000Z' }),
      makeBooking({ id: 'b4', totalFareMmk: 50000, status: 'Completed', dispatchStatus: 'completed', paymentMethod: 'KBZPay', paymentStatus: 'paid', createdAt: '2026-12-28T05:00:00.000Z' }),
      makeBooking({ id: 'b5', totalFareMmk: 99000, status: 'Cancelled', paymentMethod: 'Cash', paymentStatus: 'paid', createdAt: '2026-12-28T06:00:00.000Z' }),
      makeBooking({ id: 'b6', totalFareMmk: 70000, vehicleId: 'veh-other', assignedDriverId: 'other', assignedDriverEmail: 'other@evernewev.com', status: 'Completed', paymentMethod: 'Cash' }),
    ];

    const settlements: DriverCashSettlement[] = [
      {
        id: 'clr-1',
        driverEmail: 'driver1@evernewev.com',
        driverId: 'uid-drv-1',
        driverName: 'U Kyaw',
        amountMmk: 30000,
        date: '2026-12-28',
        note: 'Partial handover at gate',
        recordedBy: 'evernewev.app@gmail.com',
        createdAt: '2026-12-28T07:00:00.000Z',
      },
      {
        id: 'clr-other',
        driverEmail: 'other@evernewev.com',
        driverId: 'uid-other',
        driverName: 'Other',
        amountMmk: 50000,
        date: '2026-12-28',
        recordedBy: 'evernewev.app@gmail.com',
        createdAt: '2026-12-28T07:30:00.000Z',
      },
    ];

    const summary = computeDriverCashBalance(bookings, settlements, SCOPE, VEHICLES);
    assert.equal(summary.cashCollectedMmk, 75000); // 35000 + 40000
    assert.equal(summary.cashPendingMmk, 25000);
    assert.equal(summary.cashClearedMmk, 30000);
    assert.equal(summary.cashBalanceOwedMmk, 45000);
    assert.equal(summary.cashCreditOverpaidMmk, 0);
    assert.equal(summary.digitalTotalMmk, 50000);
    assert.equal(summary.totalGrossMmk, 150000);
    assert.equal(summary.cashTripsCount, 3);
    assert.equal(summary.completedTripsCount, 2);
  });

  it('tracks credit overpaid if admin clears more than collected cash', () => {
    const bookings = [makeBooking({ id: 'b1', totalFareMmk: 20000, status: 'Completed', paymentMethod: 'Cash' })];
    const settlements: DriverCashSettlement[] = [
      {
        id: 'clr-1',
        driverEmail: 'driver1@evernewev.com',
        driverId: 'uid-drv-1',
        driverName: 'U Kyaw',
        amountMmk: 25000,
        date: '2026-12-28',
        recordedBy: 'evernewev.app@gmail.com',
        createdAt: '2026-12-28T08:00:00.000Z',
      },
    ];
    const summary = computeDriverCashBalance(bookings, settlements, SCOPE, VEHICLES);
    assert.equal(summary.cashBalanceOwedMmk, 0);
    assert.equal(summary.cashCreditOverpaidMmk, 5000);
  });

  it('validates settlement input properly', () => {
    assert.equal(validateCashSettlementInput({ amountRaw: '0', date: '2026-12-28' }).ok, false);
    assert.equal(validateCashSettlementInput({ amountRaw: '-1000', date: '2026-12-28' }).ok, false);
    assert.equal(validateCashSettlementInput({ amountRaw: '15,000', date: '28/12/2026' }).ok, false);
    const ok = validateCashSettlementInput({ amountRaw: '15,000', date: '2026-12-28', note: '  Cash drop  ' });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.amountMmk, 15000);
      assert.equal(ok.note, 'Cash drop');
    }
  });

  it('merges trips and clearances into newest-first ledger entries', () => {
    const trips = getDriverTransactions(
      [makeBooking({ id: 'b1', createdAt: '2026-12-28T02:00:00.000Z' })],
      SCOPE,
      VEHICLES
    );
    const settlements: DriverCashSettlement[] = [
      {
        id: 'clr-1',
        driverEmail: 'driver1@evernewev.com',
        driverId: 'uid-drv-1',
        driverName: 'U Kyaw',
        amountMmk: 10000,
        date: '2026-12-28',
        recordedBy: 'evernewev.app@gmail.com',
        createdAt: '2026-12-28T09:00:00.000Z',
      },
    ];
    const ledger = buildDriverLedgerEntries(trips, settlements);
    assert.equal(ledger.length, 2);
    assert.equal(ledger[0].kind, 'clearance');
    assert.equal(ledger[1].kind, 'trip');
  });
});
