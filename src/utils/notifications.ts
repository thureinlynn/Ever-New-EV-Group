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
  kind: Extract<
    NotificationKind,
    | 'booking_confirmed'
    | 'booking_cancelled'
    | 'payment_confirmed'
    | 'driver_en_route'
    | 'driver_picked_up'
    | 'trip_completed'
  >,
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
  const driverName = booking.assignedDriverName || vehicle?.assignedDriverName || vehicle?.driverName || 'Driver';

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
  } else if (kind === 'driver_en_route') {
    titleEn = `Driver On the Way · ${booking.referenceCode}`;
    titleMy = `ယာဉ်မောင်း သွားကြိုနေပါပြီ · ${booking.referenceCode}`;
    messageEn = `${driverName} is heading to your pickup point (${booking.pickupPoint}) for ${routeEn}.`;
    messageMy = `ယာဉ်မောင်း ${driverName} သည် ${booking.pickupPoint} သို့ သွားကြိုနေပါပြီ (${routeMy})။`;
  } else if (kind === 'driver_picked_up') {
    titleEn = `Picked Up · En Route · ${booking.referenceCode}`;
    titleMy = `ခရီးစဉ် စတင်ထွက်ခွာပါပြီ · ${booking.referenceCode}`;
    messageEn = `You are picked up for ${routeEn}. Have a pleasant zero-emission EV ride!`;
    messageMy = `${routeMy} ခရီးစဉ် စတင်ထွက်ခွာနေပါပြီ။ ဘေးကင်းပျော်ရွှင်သော EV ခရီးစဉ် ဖြစ်ပါစေ။`;
  } else if (kind === 'trip_completed') {
    titleEn = `Trip Completed · ${booking.referenceCode}`;
    titleMy = `ခရီးစဉ် ပြီးဆုံးပါပြီ · ${booking.referenceCode}`;
    messageEn = `Your ${routeEn} trip is complete. Thank you for riding with Ever New EV.`;
    messageMy = `${routeMy} ခရီးစဉ် အောင်မြင်စွာ ပြီးဆုံးပါပြီ။ Ever New EV ကို ရွေးချယ်မှုအတွက် ကျေးဇူးတင်ပါသည်။`;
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
    targetUserEmail: booking.userEmail?.toLowerCase(),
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

export function buildDriverCancelledNotification(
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

  return {
    id: `ntf-driver-${booking.id}-cancelled`,
    audience: 'driver',
    kind: 'booking_cancelled',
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
    titleEn: `Dispatch Cancelled · ${booking.referenceCode}`,
    titleMy: `ခရီးစဉ် ပယ်ဖျက်လိုက်သည် · ${booking.referenceCode}`,
    messageEn: `${booking.passengerName} (${routeEn} · ${booking.date} ${timeText}) was cancelled by Dispatch.`,
    messageMy: `${booking.passengerName} (${routeMy} · ${booking.date} ${timeText}) ခရီးစဉ်ကို Admin မှ ပယ်ဖျက်လိုက်ပါသည်။`,
    targetUserId: targetDriverId ?? booking.assignedDriverId,
    targetUserEmail: (targetDriverEmail ?? booking.assignedDriverEmail)?.toLowerCase(),
    actorUid,
    read: false,
    createdAt: nowIso,
  };
}

export function buildAdminDriverLifecycleNotification(
  booking: Booking,
  kind: 'driver_en_route' | 'driver_picked_up' | 'trip_completed',
  vehicle?: Vehicle,
  actorUid?: string,
  nowIso = new Date().toISOString()
): AppNotification {
  const seatLabel = formatBookingSeatLabel(booking, vehicle);
  const routeEn = getRouteLabel(booking.route, 'en');
  const routeMy = getRouteLabel(booking.route, 'my');
  const driverName = booking.assignedDriverName || vehicle?.assignedDriverName || vehicle?.driverName || 'Driver';
  const fareMmk = Number(booking.totalFareMmk) || 0;

  const titles: Record<typeof kind, { en: string; my: string; verbEn: string; verbMy: string }> = {
    driver_en_route: {
      en: `Driver Going to Pick Up · ${booking.referenceCode}`,
      my: `ယာဉ်မောင်း သွားကြိုနေသည် · ${booking.referenceCode}`,
      verbEn: 'accepted & going to pick up',
      verbMy: 'လက်ခံပြီး ခရီးသည်သွားကြိုနေသည်',
    },
    driver_picked_up: {
      en: `Passenger Picked Up · ${booking.referenceCode}`,
      my: `ခရီးသည် ကြိုပြီး · ${booking.referenceCode}`,
      verbEn: 'picked up passenger',
      verbMy: 'ခရီးသည်ကို ကြိုပြီးပါပြီ',
    },
    trip_completed: {
      en: `Trip Completed · ${booking.referenceCode}`,
      my: `ခရီးစဉ် ပြီးဆုံး · ${booking.referenceCode}`,
      verbEn: 'completed the trip',
      verbMy: 'ခရီးစဉ်ကို အောင်မြင်စွာ ပြီးဆုံးပါပြီ',
    },
  };
  const copy = titles[kind];

  return {
    id: `ntf-admin-${booking.id}-${kind}`,
    audience: 'admin',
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
    titleEn: copy.en,
    titleMy: copy.my,
    messageEn: `${driverName} ${copy.verbEn} · ${booking.passengerName} (${routeEn})`,
    messageMy: `${driverName} · ${copy.verbMy} · ${booking.passengerName} (${routeMy})`,
    targetUserEmail: booking.userEmail?.toLowerCase(),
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
  const bookingMap = new Map(bookings.map((b) => [b.id, b]));
  const byId = new Map<string, AppNotification>();

  for (const n of explicitNotifications) {
    if (!isNotificationForUser(n, currentUser)) continue;
    if (dismissedSet.has(n.id)) continue;
    const matchedBooking = bookingMap.get(n.bookingId);
    if (matchedBooking && matchedBooking.status === 'Pending' && n.kind !== 'booking_cancelled') {
      continue;
    }
    byId.set(n.id, { ...n, read: n.read || readSet.has(n.id) });
  }

  // Cross-device resilience: surface Confirmed / Cancelled / Completed only (NEVER Pending)
  for (const b of bookings) {
    if (!isBookingOwnedByUser(b, currentUser)) continue;
    if (b.status === 'Pending') continue;
    const veh = vehicleMap.get(b.vehicleId);
    if (b.status === 'Cancelled') {
      const synth = buildUserBookingNotification(b, 'booking_cancelled', veh, undefined, b.createdAt);
      if (!byId.has(synth.id) && !dismissedSet.has(synth.id)) {
        byId.set(synth.id, { ...synth, read: readSet.has(synth.id) });
      }
    } else if (b.status === 'Confirmed' || b.status === 'Picked Up' || b.status === 'Completed') {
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
  const byId = new Map<string, AppNotification>();

  for (const n of explicitNotifications) {
    if (!isNotificationForDriver(n, currentUser)) continue;
    if (dismissedSet.has(n.id)) continue;
    byId.set(n.id, { ...n, read: n.read || readSet.has(n.id) });
  }

  for (const b of assignedBookings) {
    if (b.status === 'Pending' || b.status === 'Cancelled') continue;
    const expectedId = `ntf-driver-${b.id}`;
    const hasAssignedAlert = Array.from(byId.values()).some(
      (n) => n.bookingId === b.id && n.kind === 'driver_assigned'
    );
    if (dismissedSet.has(expectedId) || byId.has(expectedId) || hasAssignedAlert) continue;
    const synth = buildDriverDispatchNotification(b, {
      targetDriverId: currentUser.uid,
      targetDriverEmail: currentUser.email,
      vehicle: vehicleMap.get(b.vehicleId),
      nowIso: b.approvedAt ?? b.assignedAt ?? b.createdAt,
    });
    byId.set(synth.id, { ...synth, read: readSet.has(synth.id) });
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
  const byId = new Map<string, AppNotification>();

  for (const n of explicitNotifications) {
    if (n.audience !== 'admin') continue;
    if (dismissedSet.has(n.id)) continue;
    byId.set(n.id, { ...n, read: n.read || readSet.has(n.id) });
  }

  // Synthesize booking_created alerts for customer-placed bookings if explicit doc was missing
  for (const b of bookings) {
    if ((!b.userId && !b.userEmail) || b.userId === 'counter-walkin') continue;
    const expectedId = `ntf-admin-${b.id}`;
    const hasCreatedAlert = Array.from(byId.values()).some(
      (n) => n.bookingId === b.id && n.kind === 'booking_created'
    );
    if (dismissedSet.has(expectedId) || byId.has(expectedId) || hasCreatedAlert) continue;
    const synth = buildAdminBookingNotification(
      b,
      vehicleMap.get(b.vehicleId),
      b.userId || b.userEmail,
      b.createdAt
    );
    byId.set(synth.id, { ...synth, read: readSet.has(synth.id) });
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface PwaNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

export interface BrowserNotifRuntime {
  NotificationCtor?: typeof Notification;
  serviceWorker?: {
    getRegistration?: () => Promise<{
      active?: unknown;
      showNotification?: (title: string, options?: NotificationOptions) => Promise<void>;
    } | undefined>;
  };
}

export function showPwaOrBrowserNotification(
  payload: PwaNotificationPayload,
  runtime?: BrowserNotifRuntime
): boolean {
  const NotificationCtor =
    runtime?.NotificationCtor ??
    (typeof globalThis !== 'undefined' && 'Notification' in globalThis
      ? (globalThis as { Notification?: typeof Notification }).Notification
      : undefined);

  if (!NotificationCtor || NotificationCtor.permission !== 'granted') {
    return false;
  }

  const icon = payload.icon ?? '/pwa-192x192.png';
  const badge = payload.badge ?? '/pwa-192x192.png';
  const fireFallbackConstructor = () => {
    try {
      new NotificationCtor(payload.title, {
        body: payload.body,
        tag: payload.tag,
        icon,
      });
      return true;
    } catch {
      return false;
    }
  };

  const swContainer =
    runtime?.serviceWorker ??
    (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? navigator.serviceWorker
      : undefined);

  if (swContainer && typeof swContainer.getRegistration === 'function') {
    try {
      void swContainer
        .getRegistration()
        .then((reg) => {
          if (reg && typeof reg.showNotification === 'function') {
            return reg.showNotification(payload.title, {
              body: payload.body,
              tag: payload.tag,
              icon,
              badge,
            });
          }
          fireFallbackConstructor();
          return undefined;
        })
        .catch(() => {
          fireFallbackConstructor();
        });
      return true;
    } catch {
      return fireFallbackConstructor();
    }
  }

  return fireFallbackConstructor();
}

export function sendRoleTestNotification(
  role: 'driver' | 'admin' | 'user',
  lang: 'en' | 'my',
  runtime?: BrowserNotifRuntime
): boolean {
  const copy = {
    driver: {
      en: {
        title: 'Driver PWA Alerts Enabled · Ever New EV',
        body: 'You will receive live dispatch, pickup, and trip alerts here.',
      },
      my: {
        title: 'ယာဉ်မောင်း PWA အသိပေးချက် ဖွင့်ပြီး · Ever New EV',
        body: 'တာဝန်ပေးအပ်မှုနှင့် ခရီးစဉ်အသိပေးချက်များကို ချက်ချင်းလက်ခံရရှိပါမည်။',
      },
    },
    admin: {
      en: {
        title: 'Admin PWA Alerts Enabled · Ever New EV',
        body: 'Instant browser & PWA popups are active for new bookings and driver updates.',
      },
      my: {
        title: 'Admin PWA အသိပေးချက် ဖွင့်ပြီး · Ever New EV',
        body: 'ဘိုကင်အသစ်များနှင့် ယာဉ်မောင်းလှုပ်ရှားမှုများကို ချက်ချင်းအသိပေးပါမည်။',
      },
    },
    user: {
      en: {
        title: 'Trip Alerts Enabled · Ever New EV',
        body: 'You will be notified when Admin confirms your booking or your driver is on the way.',
      },
      my: {
        title: 'ခရီးစဉ် အသိပေးချက် ဖွင့်ပြီး · Ever New EV',
        body: 'ဘိုကင်အတည်ပြုမှုနှင့် ယာဉ်မောင်းလာကြိုချိန်များကို အချိန်နှင့်တပြေးညီ အသိပေးပါမည်။',
      },
    },
  }[role][lang];

  return showPwaOrBrowserNotification(
    {
      title: copy.title,
      body: copy.body,
      tag: `ev-test-${role}`,
    },
    runtime
  );
}

export function dispatchBrowserNotification(
  notif: AppNotification,
  lang: 'en' | 'my',
  seenIds: Set<string>,
  runtime?: BrowserNotifRuntime
): boolean {
  if (notif.read || seenIds.has(notif.id)) return false;
  const ok = showPwaOrBrowserNotification(
    {
      title: lang === 'my' ? notif.titleMy : notif.titleEn,
      body: lang === 'my' ? notif.messageMy : notif.messageEn,
      tag: notif.id,
    },
    runtime
  );
  if (ok) {
    seenIds.add(notif.id);
  }
  return ok;
}
