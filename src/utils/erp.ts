import type {
  Booking,
  ErpPeriod,
  ErpSummary,
  ExpenseEntry,
  PaymentMethod,
  PaymentMethodSummary,
  Trip,
  Vehicle,
  VehicleSettlement,
} from '../types';
import { formatRouteCloudValue } from '../data/routesConfig';

export const PAYMENT_METHODS: PaymentMethod[] = ['KBZPay', 'WavePay', 'AYA Pay', 'Cash'];

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export function isDateInPeriod(
  dateStr: string,
  period: ErpPeriod,
  todayStr: string,
  customFrom?: string,
  customTo?: string
): boolean {
  if (!dateStr) return false;
  if (period === 'all') return true;
  if (period === 'today') return dateStr === todayStr;
  if (period === 'week') {
    const start = shiftDate(todayStr, -6);
    return dateStr >= start && dateStr <= todayStr;
  }
  if (period === 'month') {
    const start = shiftDate(todayStr, -29);
    return dateStr >= start && dateStr <= todayStr;
  }
  if (period === 'custom') {
    if (customFrom && dateStr < customFrom) return false;
    if (customTo && dateStr > customTo) return false;
    return true;
  }
  return true;
}

export function computeErpSummary(
  bookings: Booking[],
  expenses: ExpenseEntry[]
): ErpSummary {
  let seatBookingsCount = 0;
  let charterBookingsCount = 0;
  let seatsSold = 0;
  let grossSalesMmk = 0;
  let collectedMmk = 0;
  let pendingMmk = 0;
  let seatRevenueMmk = 0;
  let charterRevenueMmk = 0;
  let cancelledCount = 0;

  for (const b of bookings) {
    if (b.status === 'Cancelled') {
      cancelledCount += 1;
      continue;
    }
    grossSalesMmk += b.totalFareMmk;
    if (b.paymentStatus === 'paid') {
      collectedMmk += b.totalFareMmk;
    } else {
      pendingMmk += b.totalFareMmk;
    }

    if (b.type === 'charter') {
      charterBookingsCount += 1;
      charterRevenueMmk += b.totalFareMmk;
    } else {
      seatBookingsCount += 1;
      seatsSold += b.seatIds.length;
      seatRevenueMmk += b.totalFareMmk;
    }
  }

  const expensesMmk = expenses.reduce((sum, e) => sum + (e.amountMmk || 0), 0);
  const totalBookings = seatBookingsCount + charterBookingsCount;

  return {
    totalBookings,
    seatBookingsCount,
    charterBookingsCount,
    seatsSold,
    grossSalesMmk,
    collectedMmk,
    pendingMmk,
    seatRevenueMmk,
    charterRevenueMmk,
    expensesMmk,
    netProfitMmk: collectedMmk - expensesMmk,
    avgOrderMmk: totalBookings > 0 ? Math.round(grossSalesMmk / totalBookings) : 0,
    cancelledCount,
  };
}

export function computePaymentMethodBreakdown(
  bookings: Booking[]
): PaymentMethodSummary[] {
  const map = new Map<PaymentMethod, PaymentMethodSummary>();
  for (const m of PAYMENT_METHODS) {
    map.set(m, { method: m, count: 0, grossMmk: 0, paidMmk: 0, pendingMmk: 0 });
  }

  for (const b of bookings) {
    if (b.status === 'Cancelled') continue;
    const entry = map.get(b.paymentMethod);
    if (!entry) continue;
    entry.count += 1;
    entry.grossMmk += b.totalFareMmk;
    if (b.paymentStatus === 'paid') {
      entry.paidMmk += b.totalFareMmk;
    } else {
      entry.pendingMmk += b.totalFareMmk;
    }
  }

  return PAYMENT_METHODS.map((m) => map.get(m)!);
}

export function computeVehicleSettlements(
  vehicles: Vehicle[],
  trips: Trip[],
  bookings: Booking[],
  expenses: ExpenseEntry[]
): VehicleSettlement[] {
  const map = new Map<string, VehicleSettlement>();

  for (const v of vehicles) {
    map.set(v.id, {
      vehicleId: v.id,
      vehicleName: `${v.model} (${v.name})`,
      plateNumber: v.plateNumber,
      driverName: v.driverName || 'Unassigned',
      tripsCount: 0,
      seatsSold: 0,
      chartersCount: 0,
      grossRevenueMmk: 0,
      collectedMmk: 0,
      expensesMmk: 0,
      netContributionMmk: 0,
    });
  }

  for (const tr of trips) {
    if (tr.status === 'cancelled') continue;
    const row = map.get(tr.vehicleId);
    if (row) row.tripsCount += 1;
  }

  for (const b of bookings) {
    if (b.status === 'Cancelled') continue;
    const row = map.get(b.vehicleId);
    if (!row) continue;
    row.grossRevenueMmk += b.totalFareMmk;
    if (b.paymentStatus === 'paid') {
      row.collectedMmk += b.totalFareMmk;
    }
    if (b.type === 'charter') {
      row.chartersCount += 1;
    } else {
      row.seatsSold += b.seatIds.length;
    }
  }

  for (const exp of expenses) {
    if (!exp.vehicleId) continue;
    const row = map.get(exp.vehicleId);
    if (row) row.expensesMmk += exp.amountMmk;
  }

  return Array.from(map.values())
    .map((r) => ({
      ...r,
      netContributionMmk: r.grossRevenueMmk - r.expensesMmk,
    }))
    .sort((a, b) => b.grossRevenueMmk - a.grossRevenueMmk);
}

function csvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function transactionsToCsv(
  bookings: Booking[],
  vehicleMap: Map<string, Vehicle>
): string {
  const header = [
    'Ref Code',
    'Date',
    'Time',
    'Type',
    'Route',
    'Vehicle',
    'Plate',
    'Seats',
    'Passenger',
    'Phone',
    'Payment Method',
    'Payment Status',
    'Order Status',
    'Total MMK',
    'Paid At',
  ].join(',');

  const rows = bookings.map((b) => {
    const veh = vehicleMap.get(b.vehicleId);
    return [
      b.referenceCode,
      b.date,
      b.time,
      b.type,
      formatRouteCloudValue(b.route, b.originCityId, b.destinationCityId),
      veh?.model ?? b.vehicleId,
      veh?.plateNumber ?? '',
      b.type === 'charter' ? 'WHOLE CAR' : b.seatIds.join(' '),
      b.passengerName,
      b.passengerPhone,
      b.paymentMethod,
      b.paymentStatus === 'paid' ? 'PAID' : 'UNPAID',
      b.status,
      b.totalFareMmk,
      b.paidAt ?? '',
    ]
      .map(csvCell)
      .join(',');
  });

  return [header, ...rows].join('\n');
}

export function expensesToCsv(
  expenses: ExpenseEntry[],
  vehicleMap: Map<string, Vehicle>
): string {
  const header = [
    'Date',
    'Category',
    'Description',
    'Vehicle',
    'Payment Method',
    'Amount MMK',
    'Recorded By',
  ].join(',');

  const rows = expenses.map((e) => {
    const veh = e.vehicleId ? vehicleMap.get(e.vehicleId) : undefined;
    return [
      e.date,
      e.category,
      e.description,
      veh ? `${veh.model} (${veh.plateNumber})` : 'General / Office',
      e.paymentMethod,
      e.amountMmk,
      e.recordedBy,
    ]
      .map(csvCell)
      .join(',');
  });

  return [header, ...rows].join('\n');
}
