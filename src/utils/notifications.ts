import type {
  AppNotification,
  Booking,
  NotificationKind,
  UserProfile,
  Vehicle,
} from '../types';
import { formatMmk, formatTimeDisplay, getRouteLabel, getSeatLayout } from './availability';

export function formatBookingSeatLabel(booking: Booking, vehicle?: Vehicle): string {
  if (booking.type === 'charter') return 'Whole Car';
  if (!booking.seatIds || booking.seatIds.length === 0) return 'Seat';
  const layout = vehicle ? getSeatLayout(vehicle.layout) : [];
  return booking.seatIds
    .map((id) => layout.find((s) => s.id === id)?.code ?? id)
    .join(', ');
}

export function buildAdminBookingNotification(
  booking: Booking,
  vehicle?: Vehicle,
  actorUid?: string,
  nowIso = new Date().toISOString()
): AppNotification {
  const seatLabel = formatBookingSeatLabel(booking, vehicle);
  const routeEn = getRouteLabel(booking.route, 'en');
  const routeMy = getRouteLabel(booking.route, 'my');
  const timeText = formatTimeDisplay(booking.time);
  const typeEn = booking.type === 'charter' ? 'Private Charter' : `Seat (${seatLabel})`;
  const typeMy = booking.type === 'charter' ? 'စင်းလုံးငှား' : `ထိုင်ခုံ (${seatLabel})`;

  const fareMmk = Number(booking.totalFareMmk) || 0;

  return {
    id: `ntf-admin-${booking.id}`,
    audience: 'admin',
    kind: 'booking_created',
    bookingId: booking.id,
    referenceCode: booking.referenceCode,
    bookingType: booking.type,
    route: booking.route,
    date: booking.date,
    time: booking.time,
    passengerName: booking.passengerName,
    passengerPhone: booking.passengerPhone,
    seatLabel,
    totalFareMmk: fareMmk,
    titleEn: `New ${booking.type === 'charter' ? 'Charter' : 'Seat'} Booking · ${booking.referenceCode}`,
    titleMy: `ဘိုကင်အသစ် · ${booking.referenceCode}`,
    messageEn: `${booking.passengerName} (${booking.passengerPhone}) · ${routeEn} · ${booking.date} ${timeText} · ${typeEn} · ${formatMmk(fareMmk)}`,
    messageMy: `${booking.passengerName} (${booking.passengerPhone}) · ${routeMy} · ${booking.date} ${timeText} · ${typeMy} · ${formatMmk(fareMmk)}`,
    targetUserEmail: booking.userEmail,
    actorUid: actorUid ?? booking.userId,
    read: false,
    createdAt: nowIso,
  };
}

export function buildUserBookingNotification(
  booking: Booking,
  kind: Exclude<NotificationKind, 'booking_created' | 'driver_assigned'>,
  vehicle?: Vehicle,
  actorUid?: string,
  nowIso = new Date().toISOString()
): AppNotification {
  const seatLabel = formatBookingSeatLabel(booking, vehicle);
  const routeEn = getRouteLabel(booking.route, 'en');
  const routeMy = getRouteLabel(booking.route, 'my');
  const timeText = formatTimeDisplay(booking.time);
  const unitEn = booking.type === 'charter' ? 'Charter' : `Seat ${seatLabel}`;
  const unitMy = booking.type === 'charter' ? 'စင်းလုံးငှား' : `ခုံ ${seatLabel}`;

  const fareMmk = Number(booking.totalFareMmk) || 0;

  let titleEn = `Booking Confirmed · ${booking.referenceCode}`;
  let titleMy = `ဘိုကင် အတည်ပြုပြီး · ${booking.referenceCode}`;
  let messageEn = `Your ${unitEn} on ${routeEn} (${booking.date} · ${timeText}) is confirmed.`;
  let messageMy = `${routeMy} (${booking.date} · ${timeText}) ${unitMy} ဘိုကင်ကို အတည်ပြုပြီးပါပြီ။`;

  if (kind === 'booking_cancelled') {
    titleEn = `Booking Cancelled · ${booking.referenceCode}`;
    titleMy = `ဘိုကင် ပယ်ဖျက်လိုက်သည် · ${booking.referenceCode}`;
    messageEn = `Your ${unitEn} on ${routeEn} (${booking.date} · ${timeText}) was cancelled.`;
    messageMy = `${routeMy} (${booking.date} · ${timeText}) ${unitMy} ဘိုကင်ကို ပယ်ဖျက်လိုက်ပါသည်။`;
  } else if (kind === 'payment_confirmed') {
    titleEn = `Payment & Booking Confirmed · ${booking.referenceCode}`;
    titleMy = `ငွေပေးချေမှုနှင့် ဘိုကင် အတည်ပြုပြီး · ${booking.referenceCode}`;
    messageEn = `Payment of ${formatMmk(fareMmk)} received for ${routeEn} (${booking.date} · ${timeText}). Official receipt ready.`;
    messageMy = `${routeMy} (${booking.date} · ${timeText}) အတွက် ${formatMmk(fareMmk)} လက်ခံရရှိပြီး ပြေစာထုတ်ပေးပြီးပါပြီ။`;
  }

  return {
    id: `ntf-user-${booking.id}-${kind}`,
    audience: 'user',
    kind,
    bookingId: booking.id,
    referenceCode: booking.referenceCode,
    bookingType: booking.type,
    route: booking.route,
    date: booking.date,
    time: booking.time,
    passengerName: booking.passengerName,
    passengerPhone: booking.passengerPhone,
    seatLabel,
    totalFareMmk: fareMmk,
    titleEn,
    titleMy,
    messageEn,
    messageMy,
    targetUserId: booking.userId,
    targetUserEmail: booking.userEmail,
    actorUid,
    read: false,
    createdAt: nowIso,
  };
}

export function buildDriverDispatchNotification(
  booking: Booking,
  params: {
    targetDriverId?: string;
    targetDriverEmail?: string;
    vehicle?: Vehicle;
    actorUid?: string;
    nowIso?: string;
  }
): AppNotification {
  const {
    targetDriverId,
    targetDriverEmail,
    vehicle,
    actorUid,
    nowIso = new Date().toISOString(),
  } = params;
  const seatLabel = formatBookingSeatLabel(booking, vehicle);
  const routeEn = getRouteLabel(booking.route, 'en');
  const routeMy = getRouteLabel(booking.route, 'my');
  const timeText = formatTimeDisplay(booking.time);
  const fareMmk = Number(booking.totalFareMmk) || 0;
  const platePart = vehicle?.plateNumber ? ` · ${vehicle.plateNumber}` : '';

  return {
    id: `ntf-driver-${booking.id}`,
    audience: 'driver',
    kind: 'driver_assigned',
    bookingId: booking.id,
    referenceCode: booking.referenceCode,
    bookingType: booking.type,
    route: booking.route,
    date: booking.date,
    time: booking.time,
    passengerName: booking.passengerName,
    passengerPhone: booking.passengerPhone,
    seatLabel,
    totalFareMmk: fareMmk,
    titleEn: `New Dispatch Assigned · ${booking.referenceCode}`,
    titleMy: `ခရီးစဉ်အသစ် တာဝန်ပေးပြီး · ${booking.referenceCode}`,
    messageEn: `${booking.passengerName} (${booking.passengerPhone}) · ${routeEn} · ${booking.date} ${timeText}${platePart} · Pickup: ${booking.pickupPoint}`,
    messageMy: `${booking.passengerName} (${booking.passengerPhone}) · ${routeMy} · ${booking.date} ${timeText}${platePart} · ကြိုရမည်: ${booking.pickupPoint}`,
    targetUserId: targetDriverId ?? booking.assignedDriverId,
    targetUserEmail: (targetDriverEmail ?? booking.assignedDriverEmail)?.toLowerCase(),
    actorUid,
    read: false,
    createdAt: nowIso,
  };
}

export function isBookingOwnedByUser(booking: Booking, user: UserProfile | null): boolean {
  if (!user) return false;
  const emailLower = user.email.trim().toLowerCase();
  return (
    booking.userId === user.uid ||
    (!!booking.userEmail && booking.userEmail.trim().toLowerCase() === emailLower)
  );
}

export function isNotificationForUser(notif: AppNotification, user: UserProfile | null): boolean {
  if (!user || notif.audience !== 'user') return false;
  const emailLower = user.email.trim().toLowerCase();
  return (
    notif.targetUserId === user.uid ||
    (!!notif.targetUserEmail && notif.targetUserEmail.trim().toLowerCase() === emailLower)
  );
}

export function isNotificationForDriver(notif: AppNotification, driver: UserProfile | null): boolean {
  if (!driver || notif.audience !== 'driver') return false;
  const emailLower = driver.email.trim().toLowerCase();
  return (
    notif.targetUserId === driver.uid ||
    (!!notif.targetUserEmail && notif.targetUserEmail.trim().toLowerCase() === emailLower)
  );
}

export function mergeUserNotifications(params: {
  explicitNotifications: readonly AppNotification[];
  bookings: readonly Booking[];
  vehicles: readonly Vehicle[];
  currentUser: UserProfile | null;
  readIds: readonly string[];
  dismissedIds: readonly string[];
}): AppNotification[] {
  const { explicitNotifications, bookings, vehicles, currentUser, readIds, dismissedIds } = params;
  if (!currentUser) return [];

  const dismissedSet = new Set(dismissedIds);
  const readSet = new Set(readIds);
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
  const byId = new Map<string, AppNotification>();

  for (const n of explicitNotifications) {
    if (!isNotificationForUser(n, currentUser)) continue;
    if (dismissedSet.has(n.id)) continue;
    byId.set(n.id, { ...n, read: n.read || readSet.has(n.id) });
  }

  // Cross-device resilience: surface Confirmed / Cancelled only (NEVER Pending)
  for (const b of bookings) {
    if (!isBookingOwnedByUser(b, currentUser)) continue;
    if (b.status === 'Pending') continue;
    const veh = vehicleMap.get(b.vehicleId);
    if (b.status === 'Cancelled') {
      const synth = buildUserBookingNotification(b, 'booking_cancelled', veh, undefined, b.createdAt);
      if (!byId.has(synth.id) && !dismissedSet.has(synth.id)) {
        byId.set(synth.id, { ...synth, read: readSet.has(synth.id) });
      }
    } else if (b.status === 'Confirmed') {
      const hasAnyConfirmed = Array.from(byId.values()).some(
        (existing) =>
          existing.bookingId === b.id &&
          (existing.kind === 'booking_confirmed' || existing.kind === 'payment_confirmed')
      );
      if (!hasAnyConfirmed) {
        const synth = buildUserBookingNotification(
          b,
          'booking_confirmed',
          veh,
          undefined,
          b.approvedAt ?? b.createdAt
        );
        if (!dismissedSet.has(synth.id)) {
          byId.set(synth.id, { ...synth, read: readSet.has(synth.id) });
        }
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function mergeDriverNotifications(params: {
  explicitNotifications: readonly AppNotification[];
  assignedBookings: readonly Booking[];
  vehicles: readonly Vehicle[];
  currentUser: UserProfile | null;
  readIds: readonly string[];
  dismissedIds: readonly string[];
}): AppNotification[] {
  const { explicitNotifications, assignedBookings, vehicles, currentUser, readIds, dismissedIds } =
    params;
  if (!currentUser) return [];

  const dismissedSet = new Set(dismissedIds);
  const readSet = new Set(readIds);
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
  const byBookingId = new Map<string, AppNotification>();

  for (const n of explicitNotifications) {
    if (!isNotificationForDriver(n, currentUser)) continue;
    if (dismissedSet.has(n.id)) continue;
    byBookingId.set(n.bookingId, { ...n, read: n.read || readSet.has(n.id) });
  }

  for (const b of assignedBookings) {
    if (b.status === 'Pending' || b.status === 'Cancelled') continue;
    const expectedId = `ntf-driver-${b.id}`;
    if (dismissedSet.has(expectedId) || byBookingId.has(b.id)) continue;
    const synth = buildDriverDispatchNotification(b, {
      targetDriverId: currentUser.uid,
      targetDriverEmail: currentUser.email,
      vehicle: vehicleMap.get(b.vehicleId),
      nowIso: b.approvedAt ?? b.assignedAt ?? b.createdAt,
    });
    byBookingId.set(b.id, { ...synth, read: readSet.has(synth.id) });
  }

  return Array.from(byBookingId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function mergeAdminNotifications(params: {
  explicitNotifications: readonly AppNotification[];
  bookings: readonly Booking[];
  vehicles: readonly Vehicle[];
  readIds: readonly string[];
  dismissedIds: readonly string[];
}): AppNotification[] {
  const { explicitNotifications, bookings, vehicles, readIds, dismissedIds } = params;
  const dismissedSet = new Set(dismissedIds);
  const readSet = new Set(readIds);
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
  const byBookingId = new Map<string, AppNotification>();

  for (const n of explicitNotifications) {
    if (n.audience !== 'admin') continue;
    if (dismissedSet.has(n.id)) continue;
    byBookingId.set(n.bookingId, { ...n, read: n.read || readSet.has(n.id) });
  }

  // Synthesize alerts for customer-placed bookings even if Firestore /notifications rules aren't published yet
  for (const b of bookings) {
    if ((!b.userId && !b.userEmail) || b.userId === 'counter-walkin') continue;
    const expectedId = `ntf-admin-${b.id}`;
    if (dismissedSet.has(expectedId) || byBookingId.has(b.id)) continue;
    const synth = buildAdminBookingNotification(
      b,
      vehicleMap.get(b.vehicleId),
      b.userId || b.userEmail,
      b.createdAt
    );
    byBookingId.set(b.id, { ...synth, read: readSet.has(synth.id) });
  }

  return Array.from(byBookingId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
