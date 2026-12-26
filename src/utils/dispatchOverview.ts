import type { AvailabilityConflict, Booking, Language, RouteId, Trip, Vehicle } from '../types';
import {
  formatTimeDisplay,
  getTripSeatCounts,
} from './availability';

export type VehicleDayMode = 'free' | 'seat-trip' | 'charter' | 'mixed';

export type DailyDispatchSlot =
  | {
      kind: 'seat-trip';
      id: string;
      time: string;
      route: RouteId;
      bookedSeats: number;
      totalSeats: number;
      lockedSeats: number;
      canReleaseForCharter: boolean;
      trip: Trip;
    }
  | {
      kind: 'charter';
      id: string;
      time: string;
      route: RouteId;
      passengerName: string;
      referenceCode: string;
      totalFareMmk: number;
      paymentStatus: 'paid' | 'unpaid';
      booking?: Booking;
    };

export interface VehicleDailyAllocation {
  vehicle: Vehicle;
  date: string;
  mode: VehicleDayMode;
  slots: DailyDispatchSlot[];
  emptySeatTripCount: number;
  soldSeatTripCount: number;
  charterCount: number;
}

export function buildFleetDailyAllocation(
  vehicles: Vehicle[],
  trips: Trip[],
  bookings: Booking[],
  date: string
): VehicleDailyAllocation[] {
  return vehicles.map((vehicle) => {
    const slots: DailyDispatchSlot[] = [];

    const dayTrips = trips.filter(
      (tr) => tr.vehicleId === vehicle.id && tr.date === date && tr.status !== 'cancelled'
    );
    for (const trip of dayTrips) {
      const counts = getTripSeatCounts(trip, vehicle.layout, bookings);
      slots.push({
        kind: 'seat-trip',
        id: trip.id,
        time: trip.departureTime,
        route: trip.route,
        bookedSeats: counts.booked,
        totalSeats: counts.total,
        lockedSeats: counts.locked,
        canReleaseForCharter: counts.booked === 0,
        trip,
      });
    }

    const dayCharters = bookings.filter(
      (b) =>
        b.type === 'charter' &&
        b.vehicleId === vehicle.id &&
        b.date === date &&
        b.status !== 'Cancelled' &&
        b.status !== 'Completed'
    );
    for (const charter of dayCharters) {
      slots.push({
        kind: 'charter',
        id: charter.id,
        time: charter.time,
        route: charter.route,
        passengerName: charter.passengerName,
        referenceCode: charter.referenceCode,
        totalFareMmk: charter.totalFareMmk,
        paymentStatus: charter.paymentStatus === 'paid' ? 'paid' : 'unpaid',
        booking: charter,
      });
    }

    // Include any cloud-synced charter slots not mirrored in local bookings list
    for (const cloudSlot of vehicle.activeSlots ?? []) {
      if (cloudSlot.type !== 'charter' || cloudSlot.date !== date) continue;
      const alreadyIncluded = slots.some(
        (s) => s.kind === 'charter' && (s.id === cloudSlot.bookingId || s.time === cloudSlot.time)
      );
      if (!alreadyIncluded) {
        slots.push({
          kind: 'charter',
          id: cloudSlot.bookingId,
          time: cloudSlot.time,
          route: cloudSlot.route,
          passengerName: 'Charter Reservation',
          referenceCode: cloudSlot.bookingId,
          totalFareMmk: vehicle.charterPriceMmk,
          paymentStatus: 'unpaid',
        });
      }
    }

    slots.sort((a, b) => a.time.localeCompare(b.time));

    const emptySeatTripCount = slots.filter(
      (s) => s.kind === 'seat-trip' && s.canReleaseForCharter
    ).length;
    const soldSeatTripCount = slots.filter(
      (s) => s.kind === 'seat-trip' && !s.canReleaseForCharter
    ).length;
    const charterCount = slots.filter((s) => s.kind === 'charter').length;
    const seatTripCount = emptySeatTripCount + soldSeatTripCount;

    let mode: VehicleDayMode = 'free';
    if (seatTripCount > 0 && charterCount > 0) mode = 'mixed';
    else if (charterCount > 0) mode = 'charter';
    else if (seatTripCount > 0) mode = 'seat-trip';

    return {
      vehicle,
      date,
      mode,
      slots,
      emptySeatTripCount,
      soldSeatTripCount,
      charterCount,
    };
  });
}

export function formatScheduleConflictMessage(
  conflict: AvailabilityConflict,
  lang: Language
): string {
  const timeLabel = formatTimeDisplay(conflict.time);
  if (conflict.kind === 'charter') {
    return lang === 'my'
      ? `ဤကားကို ${timeLabel} တွင် စင်းလုံးငှား (${conflict.referenceId}) ဘိုကင်ယူထားပြီး ဖြစ်ပါသည်။ စင်းလုံးငှားနှင့် ထိုင်ခုံခရီးစဉ်ကြား ၅ နာရီခြားရန် လိုအပ်ပါသည်။`
      : `Car is reserved for a Private Charter at ${timeLabel} (${conflict.referenceId}). A 5-hour buffer applies between Charters and Seat Trips.`;
  }
  return lang === 'my'
    ? `ဤကားတွင် ${timeLabel} ၌ ထိုင်ခုံခရီးစဉ် ထုတ်ပြန်ထားပြီး ဖြစ်ပါသည်။ ကားတစ်စီးတည်းအတွက် ခရီးစဉ်တစ်ခုနှင့်တစ်ခု ၅ နာရီခြားရန် လိုအပ်ပါသည်။`
    : `Car already has a Seat-Planned Trip at ${timeLabel}. Scheduled trips on the same car must be at least 5 hours apart.`;
}
