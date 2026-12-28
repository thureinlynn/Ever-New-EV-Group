import type {
  Booking,
  DriverCashBalanceSummary,
  DriverCashSettlement,
  DriverProfile,
  Vehicle,
} from '../types';
import { isBookingAssignedToDriver } from './dispatchLifecycle';

export type DriverScope = Pick<
  DriverProfile,
  'id' | 'authUid' | 'email' | 'assignedVehicleId'
>;

export interface DriverLedgerEntry {
  id: string;
  kind: 'trip' | 'clearance';
  sortKey: string;
  date: string;
  booking?: Booking;
  settlement?: DriverCashSettlement;
}

export function isCashCollectedByDriver(booking: Booking): boolean {
  if (booking.paymentMethod !== 'Cash' || booking.status === 'Cancelled') {
    return false;
  }
  return (
    booking.paymentStatus === 'paid' ||
    booking.status === 'Picked Up' ||
    booking.status === 'Completed' ||
    booking.dispatchStatus === 'picked_up' ||
    booking.dispatchStatus === 'completed'
  );
}

export function getDriverTransactions(
  bookings: Booking[],
  driverScope: DriverScope,
  vehicles: Vehicle[]
): Booking[] {
  return bookings
    .filter(
      (b) =>
        b.status !== 'Cancelled' &&
        isBookingAssignedToDriver(b, driverScope, vehicles)
    )
    .sort((a, b) => {
      const timeCmp = (b.createdAt || `${b.date}T${b.time}`).localeCompare(
        a.createdAt || `${a.date}T${a.time}`
      );
      if (timeCmp !== 0) return timeCmp;
      return `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`);
    });
}

export function getDriverSettlementsForScope(
  settlements: DriverCashSettlement[],
  driverScope: Pick<DriverProfile, 'authUid' | 'email'>
): DriverCashSettlement[] {
  const emailLower = driverScope.email.trim().toLowerCase();
  const uid = driverScope.authUid?.trim() || '';
  return settlements
    .filter((s) => {
      if (s.driverEmail.trim().toLowerCase() === emailLower) return true;
      if (uid && s.driverId && s.driverId === uid) return true;
      return false;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function computeDriverCashBalance(
  bookings: Booking[],
  settlements: DriverCashSettlement[],
  driverScope: DriverScope,
  vehicles: Vehicle[]
): DriverCashBalanceSummary {
  const trips = getDriverTransactions(bookings, driverScope, vehicles);
  const driverSettlements = getDriverSettlementsForScope(settlements, driverScope);

  let cashCollectedMmk = 0;
  let cashPendingMmk = 0;
  let digitalTotalMmk = 0;
  let totalGrossMmk = 0;
  let cashTripsCount = 0;
  let completedTripsCount = 0;

  for (const b of trips) {
    const fare = Number.isFinite(b.totalFareMmk) ? b.totalFareMmk : 0;
    totalGrossMmk += fare;

    if (b.status === 'Completed' || b.dispatchStatus === 'completed') {
      completedTripsCount += 1;
    }

    if (b.paymentMethod === 'Cash') {
      cashTripsCount += 1;
      if (isCashCollectedByDriver(b)) {
        cashCollectedMmk += fare;
      } else {
        cashPendingMmk += fare;
      }
    } else {
      digitalTotalMmk += fare;
    }
  }

  let cashClearedMmk = 0;
  for (const s of driverSettlements) {
    if (Number.isFinite(s.amountMmk) && s.amountMmk > 0) {
      cashClearedMmk += s.amountMmk;
    }
  }

  const net = cashCollectedMmk - cashClearedMmk;
  return {
    cashCollectedMmk,
    cashPendingMmk,
    cashClearedMmk,
    cashBalanceOwedMmk: net > 0 ? net : 0,
    cashCreditOverpaidMmk: net < 0 ? Math.abs(net) : 0,
    digitalTotalMmk,
    totalGrossMmk,
    cashTripsCount,
    completedTripsCount,
  };
}

export function validateCashSettlementInput(input: {
  amountRaw: string | number;
  date: string;
  note?: string;
}):
  | { ok: true; amountMmk: number; date: string; note?: string }
  | { ok: false; errorEn: string; errorMy: string } {
  const num =
    typeof input.amountRaw === 'number'
      ? input.amountRaw
      : Number(String(input.amountRaw).replace(/,/g, '').trim());

  if (!Number.isFinite(num) || num <= 0) {
    return {
      ok: false,
      errorEn: 'Please enter a valid cash clearance amount greater than 0 MMK.',
      errorMy: '၀ ကျပ်ထက် ကြီးသော ငွေရှင်းပမာဏကို မှန်ကန်စွာ ထည့်ပါ။',
    };
  }

  const date = String(input.date ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return {
      ok: false,
      errorEn: 'Please select a valid clearance date (YYYY-MM-DD).',
      errorMy: 'ငွေရှင်းသည့်ရက်စွဲကို မှန်ကန်စွာ ရွေးချယ်ပါ။',
    };
  }

  const trimmedNote = String(input.note ?? '').trim();
  if (trimmedNote.length > 200) {
    return {
      ok: false,
      errorEn: 'Note must be 200 characters or fewer.',
      errorMy: 'မှတ်ချက်သည် စာလုံးရေ ၂၀၀ ထက် မကျော်ရပါ။',
    };
  }

  return {
    ok: true,
    amountMmk: Math.round(num),
    date,
    note: trimmedNote || undefined,
  };
}

export function buildDriverLedgerEntries(
  transactions: Booking[],
  settlements: DriverCashSettlement[]
): DriverLedgerEntry[] {
  const entries: DriverLedgerEntry[] = [];
  for (const booking of transactions) {
    entries.push({
      id: `trip-${booking.id}`,
      kind: 'trip',
      sortKey: booking.completedAt || booking.createdAt || `${booking.date}T${booking.time}`,
      date: booking.date,
      booking,
    });
  }
  for (const settlement of settlements) {
    entries.push({
      id: `clr-${settlement.id}`,
      kind: 'clearance',
      sortKey: settlement.createdAt || `${settlement.date}T23:59:59`,
      date: settlement.date,
      settlement,
    });
  }
  return entries.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
}
