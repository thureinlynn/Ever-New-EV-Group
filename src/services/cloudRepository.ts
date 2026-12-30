import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import type {
  AdminAccount,
  AppDatabase,
  AppNotification,
  Booking,
  BookingStatus,
  CarConflictSlot,
  DispatchStatus,
  DriverCashSettlement,
  DriverLiveLocation,
  DriverProfile,
  NotificationKind,
  RouteId,
  SeatLayoutType,
  SeatPricing,
  Trip,
  UserProfile,
  UserRole,
  Vehicle,
} from '../types';
import { timesOverlap, VEHICLE_TURNAROUND_MINUTES } from '../utils/availability';
import { formatRouteCloudValue, resolveRouteConfig } from '../data/routesConfig';
import { isSafePhotoDataUrl } from '../utils/imageCompression';
import {
  firebaseAuth,
  firebaseConfig,
  firestoreDb,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';

import { DEFAULT_USER_AVATAR_URL, PRIMARY_OWNER_EMAIL } from '../constants/brand';
import { chunkItems, prepareCleanCloudSeed } from '../utils/resetPlanner';
import { isFirestoreOfflineOrUnavailableError } from '../utils/firebaseHelpers';

export { DEFAULT_USER_AVATAR_URL, PRIMARY_OWNER_EMAIL };

export const COLLECTIONS = {
  cars: 'cars',
  trips: 'trips',
  bookings: 'bookings',
  users: 'users',
  admins: 'admins',
  drivers: 'drivers',
  driverLocations: 'driver_locations',
  driverSettlements: 'driver_settlements',
  notifications: 'notifications',
} as const;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean;
}

function isPermissionDenied(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  const message = (error as { message?: unknown }).message;
  return (
    code === 'permission-denied' ||
    (typeof message === 'string' && message.toLowerCase().includes('insufficient permissions'))
  );
}

/** Normalizes mobile <input type="time"> values (e.g. "8:30", "08:30:00") to strict HH:mm for firestore.rules. */
export function normalizeTimeHHmm(raw: string): string {
  const m = String(raw ?? '').trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '07:00';
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function clampStr(raw: string | undefined, maxLen: number): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

async function ensureFirebaseUserReady(): Promise<User> {
  if (!firebaseAuth) {
    throw new Error('Firebase Auth is not configured.');
  }
  await firebaseAuth.authStateReady();
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error('Your login session expired on this device. Please sign in again in Profile and retry.');
  }
  return user;
}

function routeToCloud(route: RouteId, originCityId?: string, destinationCityId?: string): string {
  return formatRouteCloudValue(route, originCityId, destinationCityId);
}

function routeFromCloud(
  raw: unknown,
  originCityId?: unknown,
  destinationCityId?: unknown
): { route: RouteId; originCityId: string; destinationCityId: string } {
  const cfg = resolveRouteConfig(
    typeof raw === 'string' ? raw : undefined,
    typeof originCityId === 'string' ? originCityId : undefined,
    typeof destinationCityId === 'string' ? destinationCityId : undefined
  );
  return {
    route: cfg.id,
    originCityId: cfg.originCityId,
    destinationCityId: cfg.destinationCityId,
  };
}

function carToCloud(v: Vehicle): Record<string, unknown> {
  return stripUndefined({
    name: v.name,
    model: v.model,
    plateNumber: v.plateNumber,
    seatTemplate: v.layout,
    charterPrice: v.charterPriceMmk,
    photoUrl: v.photoUrl,
    photoDataUrl: v.photoDataUrl,
    active: v.active,
    batteryRangeKm: v.batteryRangeKm,
    batteryNote: v.batteryNote,
    color: v.color,
    features: v.features,
    driverName: v.driverName,
    driverPhone: v.driverPhone,
    driverViber: v.driverViber,
    driverSource: v.driverSource ?? 'custom',
    assignedDriverId: v.assignedDriverId,
    assignedDriverEmail: v.assignedDriverEmail?.toLowerCase(),
    assignedDriverName: v.assignedDriverName,
    activeSlots: v.activeSlots ?? [],
  });
}

function carFromCloud(id: string, d: Record<string, unknown>): Vehicle {
  const layoutRaw = d.seatTemplate ?? d.layout;
  const layout: SeatLayoutType = layoutRaw === '7-seater' ? '7-seater' : '5-seater';
  return {
    id,
    name: typeof d.name === 'string' ? d.name : 'Ever New EV',
    model: typeof d.model === 'string' ? d.model : 'EV Taxi',
    plateNumber: typeof d.plateNumber === 'string' ? d.plateNumber : '',
    layout,
    charterPriceMmk: Number(d.charterPrice ?? d.charterPriceMmk ?? 180000),
    photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : '',
    photoDataUrl: typeof d.photoDataUrl === 'string' ? d.photoDataUrl : undefined,
    active: d.active !== false,
    batteryRangeKm: Number(d.batteryRangeKm ?? 500),
    batteryNote: typeof d.batteryNote === 'string' ? d.batteryNote : 'Fast Charge EV',
    color: typeof d.color === 'string' ? d.color : 'Pearl White',
    features: Array.isArray(d.features) ? (d.features as string[]) : [],
    driverName: typeof d.driverName === 'string' ? d.driverName : 'Ever New Driver',
    driverPhone: typeof d.driverPhone === 'string' ? d.driverPhone : '',
    driverViber: typeof d.driverViber === 'string' ? d.driverViber : undefined,
    driverSource: d.driverSource === 'account' ? 'account' : 'custom',
    assignedDriverId: typeof d.assignedDriverId === 'string' ? d.assignedDriverId : undefined,
    assignedDriverEmail:
      typeof d.assignedDriverEmail === 'string' ? d.assignedDriverEmail : undefined,
    assignedDriverName:
      typeof d.assignedDriverName === 'string' ? d.assignedDriverName : undefined,
    activeSlots: Array.isArray(d.activeSlots) ? (d.activeSlots as CarConflictSlot[]) : [],
  };
}

function tripToCloud(t: Trip): Record<string, unknown> {
  const cfg = resolveRouteConfig(t.route, t.originCityId, t.destinationCityId);
  return stripUndefined({
    carId: t.vehicleId,
    route: routeToCloud(cfg.id, cfg.originCityId, cfg.destinationCityId),
    originCityId: cfg.originCityId,
    destinationCityId: cfg.destinationCityId,
    date: t.date,
    departureTime: normalizeTimeHHmm(t.departureTime),
    seatPrices: t.pricing,
    etaDurationMinutes: t.etaDurationMinutes,
    lockedSeatIds: t.lockedSeatIds,
    bookedSeatIds: t.bookedSeatIds ?? [],
    status: t.status ?? 'active',
    notes: t.notes,
  });
}

function tripFromCloud(id: string, d: Record<string, unknown>): Trip {
  const pricingRaw = (d.seatPrices ?? d.pricing ?? {}) as Partial<SeatPricing>;
  const resolved = routeFromCloud(d.route, d.originCityId, d.destinationCityId);
  return {
    id,
    vehicleId: String(d.carId ?? d.vehicleId ?? ''),
    route: resolved.route,
    originCityId: resolved.originCityId,
    destinationCityId: resolved.destinationCityId,
    date: typeof d.date === 'string' ? d.date : '',
    departureTime: typeof d.departureTime === 'string' ? d.departureTime : '07:00',
    etaDurationMinutes: Number(d.etaDurationMinutes ?? 270),
    pricing: {
      front: Number(pricingRaw.front ?? 38000),
      window: Number(pricingRaw.window ?? 33000),
      middle: Number(pricingRaw.middle ?? 27000),
    },
    lockedSeatIds: Array.isArray(d.lockedSeatIds) ? (d.lockedSeatIds as string[]) : [],
    bookedSeatIds: Array.isArray(d.bookedSeatIds) ? (d.bookedSeatIds as string[]) : [],
    status: d.status === 'cancelled' ? 'cancelled' : 'active',
    notes: typeof d.notes === 'string' ? d.notes : undefined,
  };
}

function bookingToCloud(b: Booking): Record<string, unknown> {
  return stripUndefined({
    referenceCode: clampStr(b.referenceCode, 32) ?? b.referenceCode,
    type: b.type,
    tripId: b.tripId,
    carId: b.vehicleId,
    route: routeToCloud(b.route, b.originCityId, b.destinationCityId),
    date: b.date,
    departureTime: normalizeTimeHHmm(b.time),
    seats: b.seatIds,
    customerName: clampStr(b.passengerName, 120) ?? 'Passenger',
    phone: clampStr(b.passengerPhone, 40) ?? b.passengerPhone,
    pickup: clampStr(b.pickupPoint, 240) ?? '',
    dropoff: clampStr(b.dropoffPoint, 240) ?? '',
    paymentMethod: b.paymentMethod,
    paymentNote: clampStr(b.paymentNote, 240) || undefined,
    paymentStatus: b.paymentStatus ?? 'unpaid',
    paidAt: b.paidAt,
    paidConfirmedBy: b.paidConfirmedBy,
    totalFareMmk: b.totalFareMmk,
    status: b.status,
    dispatchStatus: b.dispatchStatus,
    assignedDriverId: clampStr(b.assignedDriverId, 128),
    assignedDriverEmail: clampStr(b.assignedDriverEmail?.toLowerCase(), 160),
    assignedDriverName: clampStr(b.assignedDriverName, 120),
    assignedDriverPhone: clampStr(b.assignedDriverPhone, 40),
    assignedDriverViber: clampStr(b.assignedDriverViber, 40),
    assignedAt: clampStr(b.assignedAt, 64),
    approvedAt: clampStr(b.approvedAt, 64),
    acceptedAt: clampStr(b.acceptedAt, 64),
    pickedUpAt: clampStr(b.pickedUpAt, 64),
    completedAt: clampStr(b.completedAt, 64),
    userId: b.userId,
    userEmail: clampStr(b.userEmail, 160),
    createdAt: clampStr(b.createdAt, 64) || new Date().toISOString(),
  });
}

function bookingFromCloud(id: string, d: Record<string, unknown>): Booking {
  const resolved = routeFromCloud(d.route, d.originCityId, d.destinationCityId);
  const rawDs = String(d.dispatchStatus ?? '');
  const dispatchStatus: DispatchStatus | undefined =
    rawDs === 'unassigned' ||
    rawDs === 'assigned' ||
    rawDs === 'en_route_pickup' ||
    rawDs === 'picked_up' ||
    rawDs === 'completed'
      ? rawDs
      : undefined;
  return {
    id,
    referenceCode: String(d.referenceCode ?? id),
    type: d.type === 'charter' ? 'charter' : 'seat',
    tripId: typeof d.tripId === 'string' ? d.tripId : undefined,
    vehicleId: String(d.carId ?? d.vehicleId ?? ''),
    route: resolved.route,
    originCityId: resolved.originCityId,
    destinationCityId: resolved.destinationCityId,
    date: typeof d.date === 'string' ? d.date : '',
    time: String(d.departureTime ?? d.time ?? '07:00'),
    seatIds: Array.isArray(d.seats)
      ? (d.seats as string[])
      : Array.isArray(d.seatIds)
        ? (d.seatIds as string[])
        : [],
    passengerName: String(d.customerName ?? d.passengerName ?? ''),
    passengerPhone: String(d.phone ?? d.passengerPhone ?? ''),
    pickupPoint: String(d.pickup ?? d.pickupPoint ?? ''),
    dropoffPoint: String(d.dropoff ?? d.dropoffPoint ?? ''),
    paymentMethod: (d.paymentMethod as Booking['paymentMethod']) ?? 'KBZPay',
    paymentNote: typeof d.paymentNote === 'string' ? d.paymentNote : undefined,
    paymentStatus: d.paymentStatus === 'paid' ? 'paid' : 'unpaid',
    paidAt: typeof d.paidAt === 'string' ? d.paidAt : undefined,
    paidConfirmedBy: typeof d.paidConfirmedBy === 'string' ? d.paidConfirmedBy : undefined,
    totalFareMmk: Number(d.totalFareMmk ?? 0),
    status: (d.status as BookingStatus) ?? 'Pending',
    dispatchStatus,
    assignedDriverId: typeof d.assignedDriverId === 'string' ? d.assignedDriverId : undefined,
    assignedDriverEmail:
      typeof d.assignedDriverEmail === 'string' ? d.assignedDriverEmail : undefined,
    assignedDriverName:
      typeof d.assignedDriverName === 'string' ? d.assignedDriverName : undefined,
    assignedDriverPhone:
      typeof d.assignedDriverPhone === 'string' ? d.assignedDriverPhone : undefined,
    assignedDriverViber:
      typeof d.assignedDriverViber === 'string' ? d.assignedDriverViber : undefined,
    assignedAt: typeof d.assignedAt === 'string' ? d.assignedAt : undefined,
    approvedAt: typeof d.approvedAt === 'string' ? d.approvedAt : undefined,
    acceptedAt: typeof d.acceptedAt === 'string' ? d.acceptedAt : undefined,
    pickedUpAt: typeof d.pickedUpAt === 'string' ? d.pickedUpAt : undefined,
    completedAt: typeof d.completedAt === 'string' ? d.completedAt : undefined,
    userId: typeof d.userId === 'string' ? d.userId : undefined,
    userEmail: typeof d.userEmail === 'string' ? d.userEmail : undefined,
    createdAt:
      typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
  };
}

function notificationToCloud(n: AppNotification): Record<string, unknown> {
  return stripUndefined({
    id: clampStr(n.id, 128) ?? n.id,
    audience: n.audience,
    kind: n.kind,
    bookingId: clampStr(n.bookingId, 128) ?? n.bookingId,
    referenceCode: clampStr(n.referenceCode, 32) ?? n.referenceCode,
    bookingType: n.bookingType,
    route: clampStr(String(n.route), 80) ?? String(n.route),
    date: n.date,
    time: normalizeTimeHHmm(n.time),
    passengerName: clampStr(n.passengerName, 120) ?? 'Passenger',
    passengerPhone: clampStr(n.passengerPhone, 40),
    seatLabel: clampStr(n.seatLabel, 80),
    totalFareMmk: Math.max(0, Number(n.totalFareMmk ?? 0)),
    titleEn: clampStr(n.titleEn, 160) ?? n.titleEn,
    titleMy: clampStr(n.titleMy, 200) ?? n.titleMy,
    messageEn: clampStr(n.messageEn, 400) ?? n.messageEn,
    messageMy: clampStr(n.messageMy, 500) ?? n.messageMy,
    targetUserId: clampStr(n.targetUserId, 128),
    targetUserEmail: clampStr(n.targetUserEmail, 160),
    actorUid: clampStr(n.actorUid, 128),
    read: Boolean(n.read),
    createdAt: clampStr(n.createdAt, 64) ?? new Date().toISOString(),
  });
}

function notificationFromCloud(id: string, d: Record<string, unknown>): AppNotification {
  const rawKind = String(d.kind ?? 'booking_confirmed');
  const kind: NotificationKind =
    rawKind === 'booking_created' ||
    rawKind === 'booking_confirmed' ||
    rawKind === 'booking_cancelled' ||
    rawKind === 'payment_confirmed' ||
    rawKind === 'driver_assigned' ||
    rawKind === 'driver_en_route' ||
    rawKind === 'driver_picked_up' ||
    rawKind === 'trip_completed'
      ? rawKind
      : 'booking_confirmed';

  const audience =
    d.audience === 'admin' ? 'admin' : d.audience === 'driver' ? 'driver' : 'user';

  return {
    id: typeof d.id === 'string' ? d.id : id,
    audience,
    kind,
    bookingId: String(d.bookingId ?? ''),
    referenceCode: String(d.referenceCode ?? ''),
    bookingType: d.bookingType === 'charter' ? 'charter' : 'seat',
    route: (typeof d.route === 'string' ? d.route : 'tgo-ygn') as RouteId,
    date: typeof d.date === 'string' ? d.date : '',
    time: typeof d.time === 'string' ? d.time : '07:00',
    passengerName: String(d.passengerName ?? ''),
    passengerPhone: typeof d.passengerPhone === 'string' ? d.passengerPhone : undefined,
    seatLabel: typeof d.seatLabel === 'string' ? d.seatLabel : undefined,
    totalFareMmk: Number(d.totalFareMmk ?? 0),
    titleEn: String(d.titleEn ?? ''),
    titleMy: String(d.titleMy ?? ''),
    messageEn: String(d.messageEn ?? ''),
    messageMy: String(d.messageMy ?? ''),
    targetUserId: typeof d.targetUserId === 'string' ? d.targetUserId : undefined,
    targetUserEmail: typeof d.targetUserEmail === 'string' ? d.targetUserEmail : undefined,
    actorUid: typeof d.actorUid === 'string' ? d.actorUid : undefined,
    read: Boolean(d.read),
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
  };
}

export const cloudRepository = {
  isEnabled(): boolean {
    return isFirebaseConfigured && !!firestoreDb && !!firebaseAuth;
  },

  getCurrentAuthUid(): string | null {
    return firebaseAuth?.currentUser?.uid ?? null;
  },

  /**
   * Real-time Firestore subscriptions for cross-device fleet & schedule sync.
   */
  subscribePublicCatalog(
    onVehicles: (vehicles: Vehicle[]) => void,
    onTrips: (trips: Trip[]) => void,
    onError?: (err: Error, source: 'cars' | 'trips') => void
  ): () => void {
    if (!firestoreDb) return () => {};
    const unsubCars = onSnapshot(
      query(collection(firestoreDb, COLLECTIONS.cars), limit(100)),
      (snap) => {
        onVehicles(snap.docs.map((d) => carFromCloud(d.id, d.data())));
      },
      (err) => {
        if (!isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.cars);
        }
        if (isPermissionDenied(err)) {
          onError?.(
            new Error(
              'Firestore permission denied reading cars. Publish firestore.rules in Firebase Console.'
            ),
            'cars'
          );
          return;
        }
        onError?.(err instanceof Error ? err : new Error(String(err)), 'cars');
      }
    );

    const unsubTrips = onSnapshot(
      query(collection(firestoreDb, COLLECTIONS.trips), limit(250)),
      (snap) => {
        onTrips(snap.docs.map((d) => tripFromCloud(d.id, d.data())));
      },
      (err) => {
        if (!isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.trips);
        }
        if (isPermissionDenied(err)) {
          onError?.(
            new Error(
              'Firestore permission denied reading trips. Publish firestore.rules in Firebase Console.'
            ),
            'trips'
          );
          return;
        }
        onError?.(err instanceof Error ? err : new Error(String(err)), 'trips');
      }
    );

    return () => {
      unsubCars();
      unsubTrips();
    };
  },

  subscribeUserBookings(
    uid: string,
    onUpdate: (bookings: Booking[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    return onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.bookings),
        where('userId', '==', uid),
        limit(100)
      ),
      (snap) => {
        onUpdate(
          snap.docs
            .map((d) => bookingFromCloud(d.id, d.data()))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => {
        if (!isPermissionDenied(err) && !isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.bookings);
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  subscribeAllBookings(
    onUpdate: (bookings: Booking[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    return onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.bookings),
        orderBy('createdAt', 'desc'),
        limit(500)
      ),
      (snap) => {
        onUpdate(
          snap.docs
            .map((d) => bookingFromCloud(d.id, d.data()))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => {
        if (!isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.bookings);
        }
        if (isPermissionDenied(err)) {
          onError?.(
            new Error(
              'Firestore permission denied reading bookings. Publish the latest firestore.rules in Firebase Console.'
            )
          );
          return;
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  subscribeAdmins(
    onUpdate: (admins: AdminAccount[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    return onSnapshot(
      query(collection(firestoreDb, COLLECTIONS.admins), limit(50)),
      (snap) => {
        onUpdate(snap.docs.map((d) => d.data() as AdminAccount));
      },
      (err) => {
        if (!isPermissionDenied(err) && !isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.admins);
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  subscribeDrivers(
    onUpdate: (drivers: DriverProfile[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    return onSnapshot(
      query(collection(firestoreDb, COLLECTIONS.drivers), limit(100)),
      (snap) => {
        onUpdate(snap.docs.map((d) => ({ ...(d.data() as DriverProfile), id: d.id })));
      },
      (err) => {
        if (!isPermissionDenied(err) && !isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.drivers);
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  subscribeMyDriverProfile(
    email: string,
    onUpdate: (driver: DriverProfile | null) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    const emailId = normalizeEmail(email);
    return onSnapshot(
      doc(firestoreDb, COLLECTIONS.drivers, emailId),
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        onUpdate({ ...(snap.data() as DriverProfile), id: snap.id });
      },
      () => {
        onUpdate(null);
      }
    );
  },

  subscribeDriverBookings(
    uid: string,
    email: string,
    onUpdate: (bookings: Booking[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    const emailLower = normalizeEmail(email);
    const byId = new Map<string, Booking>();

    const emit = () => {
      onUpdate(
        Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    };

    const unsubByUid = onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.bookings),
        where('assignedDriverId', '==', uid),
        limit(100)
      ),
      (snap) => {
        for (const d of snap.docs) {
          byId.set(d.id, bookingFromCloud(d.id, d.data()));
        }
        emit();
      },
      (err) => {
        if (!isPermissionDenied(err) && !isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.bookings);
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );

    const unsubByEmail = onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.bookings),
        where('assignedDriverEmail', '==', emailLower),
        limit(100)
      ),
      (snap) => {
        for (const d of snap.docs) {
          byId.set(d.id, bookingFromCloud(d.id, d.data()));
        }
        emit();
      },
      () => {
        // Secondary email query fallback
      }
    );

    return () => {
      unsubByUid();
      unsubByEmail();
    };
  },

  subscribeDriverNotifications(
    uid: string,
    email: string,
    onUpdate: (notifications: AppNotification[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    const emailLower = normalizeEmail(email);
    const byId = new Map<string, AppNotification>();
    const emit = () => {
      onUpdate(
        Array.from(byId.values())
          .filter((n) => n.audience === 'driver')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    };

    const handleSnapErr = (err: unknown) => {
      if (isPermissionDenied(err)) {
        onError?.(
          new Error(
            'Publish firestore.rules in Firebase Console to enable real-time driver notifications.'
          )
        );
        return;
      }
      if (!isFirestoreOfflineOrUnavailableError(err)) {
        handleFirestoreError(err, OperationType.LIST, COLLECTIONS.notifications);
      }
      onError?.(err instanceof Error ? err : new Error(String(err)));
    };

    const unsubUid = onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.notifications),
        where('targetUserId', '==', uid),
        limit(50)
      ),
      (snap) => {
        for (const d of snap.docs) {
          byId.set(d.id, notificationFromCloud(d.id, d.data()));
        }
        emit();
      },
      handleSnapErr
    );

    const unsubEmail = onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.notifications),
        where('targetUserEmail', '==', emailLower),
        limit(50)
      ),
      (snap) => {
        for (const d of snap.docs) {
          byId.set(d.id, notificationFromCloud(d.id, d.data()));
        }
        emit();
      },
      handleSnapErr
    );

    return () => {
      unsubUid();
      unsubEmail();
    };
  },

  subscribeUserNotifications(
    uid: string,
    onUpdate: (notifications: AppNotification[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    return onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.notifications),
        where('targetUserId', '==', uid),
        limit(60)
      ),
      (snap) => {
        onUpdate(
          snap.docs
            .map((d) => notificationFromCloud(d.id, d.data()))
            .filter((n) => n.audience === 'user')
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => {
        if (isPermissionDenied(err)) {
          onError?.(
            new Error(
              'Publish firestore.rules in Firebase Console to enable real-time user notifications.'
            )
          );
          return;
        }
        if (!isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.notifications);
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  subscribeAdminNotifications(
    onUpdate: (notifications: AppNotification[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    return onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.notifications),
        where('audience', '==', 'admin'),
        limit(250)
      ),
      (snap) => {
        onUpdate(
          snap.docs
            .map((d) => notificationFromCloud(d.id, d.data()))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => {
        if (isPermissionDenied(err)) {
          onError?.(
            new Error(
              'Publish firestore.rules in Firebase Console to enable real-time admin notifications.'
            )
          );
          return;
        }
        if (!isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.notifications);
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  async saveNotification(
    notification: AppNotification
  ): Promise<{ ok: boolean; permissionDenied?: boolean; error?: string }> {
    if (!firestoreDb || !firebaseAuth?.currentUser) {
      return { ok: false, error: 'Firebase session unavailable.' };
    }
    try {
      await setDoc(
        doc(firestoreDb, COLLECTIONS.notifications, notification.id),
        notificationToCloud(notification)
      );
      return { ok: true };
    } catch (error) {
      if (isPermissionDenied(error)) {
        return {
          ok: false,
          permissionDenied: true,
          error: 'Firestore rules denied writing notification.',
        };
      }
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.notifications}/${notification.id}`);
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  },

  async saveNotifications(
    notifications: AppNotification[]
  ): Promise<{ saved: number; failed: number; permissionDenied: boolean; firstError?: string }> {
    if (notifications.length === 0) {
      return { saved: 0, failed: 0, permissionDenied: false };
    }
    const results = await Promise.all(notifications.map((n) => this.saveNotification(n)));
    let saved = 0;
    let failed = 0;
    let permissionDenied = false;
    let firstError: string | undefined;
    for (const r of results) {
      if (r.ok) {
        saved += 1;
      } else {
        failed += 1;
        if (r.permissionDenied) permissionDenied = true;
        if (!firstError && r.error) firstError = r.error;
      }
    }
    return { saved, failed, permissionDenied, firstError };
  },

  async markNotificationRead(notifId: string, read = true): Promise<void> {
    if (!firestoreDb || !firebaseAuth?.currentUser) return;
    try {
      await updateDoc(doc(firestoreDb, COLLECTIONS.notifications, notifId), { read });
    } catch (error) {
      if (isPermissionDenied(error)) return;
      // Ignore not-found for synthesized local alerts
    }
  },

  async deleteNotification(notifId: string): Promise<void> {
    if (!firestoreDb || !firebaseAuth?.currentUser) return;
    try {
      await deleteDoc(doc(firestoreDb, COLLECTIONS.notifications, notifId));
    } catch (error) {
      if (isPermissionDenied(error)) return;
      // Ignore not-found for synthesized local alerts
    }
  },

  async fetchUserBookings(uid: string): Promise<Booking[] | null> {
    if (!firestoreDb || !firebaseAuth?.currentUser) return null;
    try {
      const snap = await getDocs(
        query(
          collection(firestoreDb, COLLECTIONS.bookings),
          where('userId', '==', uid),
          limit(100)
        )
      );
      return snap.docs
        .map((d) => bookingFromCloud(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      if (isPermissionDenied(error)) {
        console.info('[Ever New EV] Deploy firestore.rules to enable user booking history.');
        return null;
      }
      handleFirestoreError(error, OperationType.LIST, COLLECTIONS.bookings);
      return null;
    }
  },

  async fetchAllBookings(): Promise<Booking[] | null> {
    if (!firestoreDb || !firebaseAuth?.currentUser) return null;
    try {
      const snap = await getDocs(
        query(
          collection(firestoreDb, COLLECTIONS.bookings),
          orderBy('createdAt', 'desc'),
          limit(500)
        )
      );
      return snap.docs
        .map((d) => bookingFromCloud(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (error) {
      if (isPermissionDenied(error)) {
        console.info('[Ever New EV] Admin read permission required for all bookings.');
        return null;
      }
      handleFirestoreError(error, OperationType.LIST, COLLECTIONS.bookings);
      return null;
    }
  },

  async saveVehicle(vehicle: Vehicle): Promise<void> {
    if (!firestoreDb) return;
    if (!isSafePhotoDataUrl(vehicle.photoDataUrl)) {
      throw new Error('Car image is too large for Firestore (must be under 250 KB).');
    }
    try {
      await setDoc(doc(firestoreDb, COLLECTIONS.cars, vehicle.id), carToCloud(vehicle));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.cars}/${vehicle.id}`);
      throw error;
    }
  },

  async deleteVehicle(vehicleId: string): Promise<void> {
    if (!firestoreDb) return;
    try {
      await deleteDoc(doc(firestoreDb, COLLECTIONS.cars, vehicleId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${COLLECTIONS.cars}/${vehicleId}`);
      throw error;
    }
  },

  async syncVehicleActiveSlots(vehicleId: string, activeSlots: CarConflictSlot[]): Promise<void> {
    if (!firestoreDb) return;
    try {
      await updateDoc(doc(firestoreDb, COLLECTIONS.cars, vehicleId), { activeSlots });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.cars}/${vehicleId}`);
      throw error;
    }
  },

  async saveTrip(trip: Trip): Promise<void> {
    if (!firestoreDb) return;
    try {
      await setDoc(doc(firestoreDb, COLLECTIONS.trips, trip.id), tripToCloud(trip));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.trips}/${trip.id}`);
      throw error;
    }
  },

  async deleteTrip(tripId: string): Promise<void> {
    if (!firestoreDb) return;
    try {
      await deleteDoc(doc(firestoreDb, COLLECTIONS.trips, tripId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${COLLECTIONS.trips}/${tripId}`);
      throw error;
    }
  },

  async syncVehiclesBatch(vehicles: Vehicle[]): Promise<void> {
    if (!firestoreDb || vehicles.length === 0) return;
    for (const v of vehicles) {
      if (!isSafePhotoDataUrl(v.photoDataUrl)) {
        throw new Error(`Car image for ${v.model} exceeds the 250 KB Firestore Spark limit.`);
      }
    }
    try {
      const batch = writeBatch(firestoreDb);
      for (const v of vehicles) {
        batch.set(doc(firestoreDb, COLLECTIONS.cars, v.id), carToCloud(v));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, COLLECTIONS.cars);
      throw error;
    }
  },

  async syncTripsBatch(trips: Trip[]): Promise<void> {
    if (!firestoreDb || trips.length === 0) return;
    try {
      const batch = writeBatch(firestoreDb);
      for (const tr of trips) {
        batch.set(doc(firestoreDb, COLLECTIONS.trips, tr.id), tripToCloud(tr));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, COLLECTIONS.trips);
      throw error;
    }
  },

  /**
   * Atomic Firestore transaction for shared seat booking:
   * Prevents two customers from claiming the same seat simultaneously.
   */
  async createSeatBookingTx(booking: Booking, tripId: string): Promise<void> {
    if (!firestoreDb) return;
    const db = firestoreDb;
    const authUser = await ensureFirebaseUserReady();
    const tripRef = doc(db, COLLECTIONS.trips, tripId);
    const bookingRef = doc(db, COLLECTIONS.bookings, booking.id);
    const cloudBooking = bookingToCloud({
      ...booking,
      userId: booking.userId || authUser.uid,
      userEmail: booking.userEmail || authUser.email || undefined,
    });

    try {
      if (!Array.isArray(booking.seatIds) || booking.seatIds.length === 0) {
        throw new Error('Please select at least one seat.');
      }
      if (!Number.isFinite(booking.totalFareMmk) || booking.totalFareMmk < 1000) {
        throw new Error('Invalid booking fare amount.');
      }
      await runTransaction(db, async (tx) => {
        const tripSnap = await tx.get(tripRef);
        if (!tripSnap.exists()) {
          throw new Error(
            'This scheduled trip is not saved in Firestore yet. Ask admin to refresh or re-publish trips.'
          );
        }
        const data = tripSnap.data();
        if (data.status === 'cancelled') {
          throw new Error('This scheduled trip was cancelled and can no longer be booked.');
        }
        const locked = Array.isArray(data.lockedSeatIds)
          ? (data.lockedSeatIds as string[])
          : [];
        const booked = Array.isArray(data.bookedSeatIds)
          ? (data.bookedSeatIds as string[])
          : [];

        for (const seatId of booking.seatIds) {
          if (booked.includes(seatId)) {
            throw new Error(`Seat ${seatId} was just booked by another passenger.`);
          }
          if (locked.includes(seatId)) {
            throw new Error(`Seat ${seatId} is currently locked by dispatch.`);
          }
        }

        const nextBooked = Array.from(new Set([...booked, ...booking.seatIds]));
        tx.update(tripRef, { bookedSeatIds: nextBooked });
        tx.set(bookingRef, cloudBooking);
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${COLLECTIONS.trips}/${tripId} & ${COLLECTIONS.bookings}/${booking.id}`
      );
      if (isPermissionDenied(error)) {
        throw new Error(
          `Booking could not be saved: Firestore rules denied permission on ${COLLECTIONS.trips}/${tripId} or ${COLLECTIONS.bookings}/${booking.id}. Publish the latest firestore.rules in Firebase Console.`
        );
      }
      throw error;
    }
  },

  /**
   * Atomic Firestore transaction for whole-car charter booking:
   * Checks overlapping slots within the 5-hour buffer on cars/{carId}.activeSlots.
   */
  async createCharterBookingTx(booking: Booking, carId: string): Promise<void> {
    if (!firestoreDb) return;
    const db = firestoreDb;
    const authUser = await ensureFirebaseUserReady();
    const carRef = doc(db, COLLECTIONS.cars, carId);
    const bookingRef = doc(db, COLLECTIONS.bookings, booking.id);
    const normalizedTime = normalizeTimeHHmm(booking.time);
    const cloudBooking = bookingToCloud({
      ...booking,
      time: normalizedTime,
      userId: booking.userId || authUser.uid,
      userEmail: booking.userEmail || authUser.email || undefined,
    });

    try {
      if (!Number.isFinite(booking.totalFareMmk) || booking.totalFareMmk < 1000) {
        throw new Error('Invalid charter fare amount.');
      }
      await runTransaction(db, async (tx) => {
        const carSnap = await tx.get(carRef);
        if (!carSnap.exists()) {
          throw new Error(
            'Selected vehicle is not saved in Firestore yet. Ask admin to save or seed the fleet.'
          );
        }
        const data = carSnap.data();
        if (data.active === false) {
          throw new Error('This vehicle is currently inactive for charter bookings.');
        }
        const activeSlots = Array.isArray(data.activeSlots)
          ? (data.activeSlots as CarConflictSlot[])
          : [];

        const conflict = activeSlots.find(
          (slot) =>
            slot.date === booking.date &&
            timesOverlap(slot.time, normalizedTime, VEHICLE_TURNAROUND_MINUTES)
        );
        if (conflict) {
          throw new Error(`This EV is already reserved (${conflict.label}).`);
        }

        const newSlot: CarConflictSlot = {
          bookingId: booking.id,
          type: 'charter',
          date: booking.date,
          time: normalizedTime,
          route: booking.route,
          label: `Charter ${normalizedTime}`,
        };
        tx.update(carRef, { activeSlots: [...activeSlots, newSlot] });
        tx.set(bookingRef, cloudBooking);
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${COLLECTIONS.cars}/${carId} & ${COLLECTIONS.bookings}/${booking.id}`
      );
      if (isPermissionDenied(error)) {
        throw new Error(
          `Charter could not be saved: Firestore rules denied permission on ${COLLECTIONS.cars}/${carId} or ${COLLECTIONS.bookings}/${booking.id}. Publish the latest firestore.rules in Firebase Console.`
        );
      }
      throw error;
    }
  },

  /**
   * Atomic status update: reads current booking inside the transaction to prevent stale state,
   * validates terminal states, and releases seats or charter slot on cancellation/completion.
   */
  async updateBookingStatusTx(booking: Booking, nextStatus: BookingStatus): Promise<void> {
    if (!firestoreDb) return;
    const db = firestoreDb;
    const bookingRef = doc(db, COLLECTIONS.bookings, booking.id);

    try {
      await runTransaction(db, async (tx) => {
        const bookingSnap = await tx.get(bookingRef);
        if (!bookingSnap.exists()) {
          throw new Error('Booking record was not found in Firestore.');
        }
        const snapData = bookingSnap.data();
        const currentStatus = (snapData.status as BookingStatus) ?? 'Pending';
        const bType = snapData.type === 'charter' ? 'charter' : 'seat';
        const tripId = typeof snapData.tripId === 'string' ? snapData.tripId : undefined;
        const vehicleId = String(snapData.carId ?? snapData.vehicleId ?? booking.vehicleId);
        const seatIds = Array.isArray(snapData.seats)
          ? (snapData.seats as string[])
          : booking.seatIds;

        if (currentStatus === 'Cancelled' && nextStatus !== 'Cancelled') {
          throw new Error('Cancelled bookings cannot be reopened.');
        }
        if (currentStatus === 'Completed' && nextStatus !== 'Completed') {
          throw new Error('Completed trips cannot be reverted.');
        }

        const isCancelling = nextStatus === 'Cancelled' && currentStatus !== 'Cancelled';
        const isReleasingCharter =
          bType === 'charter' &&
          (nextStatus === 'Cancelled' || nextStatus === 'Completed') &&
          currentStatus !== 'Cancelled' &&
          currentStatus !== 'Completed';

        if (isCancelling && bType === 'seat' && tripId) {
          const tripRef = doc(db, COLLECTIONS.trips, tripId);
          const tripSnap = await tx.get(tripRef);
          if (tripSnap.exists()) {
            const booked = Array.isArray(tripSnap.data().bookedSeatIds)
              ? (tripSnap.data().bookedSeatIds as string[])
              : [];
            const releaseSet = new Set(seatIds);
            tx.update(tripRef, {
              bookedSeatIds: booked.filter((s) => !releaseSet.has(s)),
            });
          }
        } else if (isReleasingCharter && vehicleId) {
          const carRef = doc(db, COLLECTIONS.cars, vehicleId);
          const carSnap = await tx.get(carRef);
          if (carSnap.exists()) {
            const slots = Array.isArray(carSnap.data().activeSlots)
              ? (carSnap.data().activeSlots as CarConflictSlot[])
              : [];
            tx.update(carRef, {
              activeSlots: slots.filter((s) => s.bookingId !== booking.id),
            });
          }
        }

        const statusPatch: Record<string, unknown> = { status: nextStatus };
        if (currentStatus === 'Pending' && nextStatus === 'Confirmed' && !snapData.approvedAt) {
          statusPatch.approvedAt = new Date().toISOString();
        }
        if (nextStatus === 'Completed') {
          statusPatch.dispatchStatus = 'completed';
          if (!snapData.completedAt) {
            statusPatch.completedAt = new Date().toISOString();
          }
        }
        tx.update(bookingRef, statusPatch);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.bookings}/${booking.id}`);
      throw error;
    }
  },

  /**
   * Transactional payment confirmation so Pending orders confirm atomically and
   * Cancelled orders cannot be marked Paid from stale client state.
   */
  async confirmBookingPayment(
    booking: Booking,
    adminEmail: string
  ): Promise<{ paidAt: string; nextStatus: BookingStatus }> {
    const paidAt = new Date().toISOString();
    const fallbackStatus: BookingStatus =
      booking.status === 'Pending' ? 'Confirmed' : booking.status;

    if (!firestoreDb) {
      return { paidAt, nextStatus: fallbackStatus };
    }
    const db = firestoreDb;
    const bookingRef = doc(db, COLLECTIONS.bookings, booking.id);
    try {
      let resolvedNextStatus = fallbackStatus;
      await runTransaction(db, async (tx) => {
        const bookingSnap = await tx.get(bookingRef);
        if (!bookingSnap.exists()) {
          throw new Error('Booking record was not found in Firestore.');
        }
        const snapData = bookingSnap.data();
        const currentStatus = (snapData.status as BookingStatus) ?? 'Pending';
        if (currentStatus === 'Cancelled') {
          throw new Error('Cannot confirm payment for a cancelled booking.');
        }
        resolvedNextStatus = currentStatus === 'Pending' ? 'Confirmed' : currentStatus;
        const patch: Record<string, unknown> = {
          paymentStatus: 'paid',
          paidAt,
          paidConfirmedBy: adminEmail,
          status: resolvedNextStatus,
        };
        if (currentStatus === 'Pending' && !snapData.approvedAt) {
          patch.approvedAt = paidAt;
        }
        tx.update(bookingRef, patch);
      });
      return { paidAt, nextStatus: resolvedNextStatus };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.bookings}/${booking.id}`);
      throw error;
    }
  },

  /**
   * Batch seeds initial cars, trips, and primary owner admin doc on first run.
   */
  async seedInitialData(seed: AppDatabase): Promise<void> {
    if (!firestoreDb) throw new Error('Firebase Firestore is not configured.');
    const batch = writeBatch(firestoreDb);

    for (const vehicle of seed.vehicles) {
      batch.set(doc(firestoreDb, COLLECTIONS.cars, vehicle.id), carToCloud(vehicle));
    }
    for (const trip of seed.trips) {
      batch.set(doc(firestoreDb, COLLECTIONS.trips, trip.id), tripToCloud(trip));
    }
    const ownerAdmin: AdminAccount = {
      email: PRIMARY_OWNER_EMAIL,
      displayName: 'Ever New EV Owner',
      role: 'owner',
      active: true,
      addedBy: PRIMARY_OWNER_EMAIL,
      createdAt: new Date().toISOString(),
    };
    batch.set(doc(firestoreDb, COLLECTIONS.admins, PRIMARY_OWNER_EMAIL), ownerAdmin);

    await batch.commit();
  },

  /**
   * Resets Cloud Firestore operational collections and re-seeds fresh cars and trips.
   * Preserves auth-linked admins, users, and drivers so accounts stay intact.
   * Booking deletion is only attempted by the primary owner (enforced by firestore.rules).
   */
  async resetCloudDemoData(
    seed: AppDatabase,
    isPrimaryOwner: boolean
  ): Promise<{
    cleanSeed: AppDatabase;
    bookingsDeleted: number;
    bookingsSkippedForNonOwner: boolean;
    carsReset: number;
    tripsReset: number;
    notificationsDeleted: number;
  }> {
    if (!firestoreDb) throw new Error('Firebase Firestore is not configured.');
    const db = firestoreDb;
    const cleanSeed = prepareCleanCloudSeed(seed);
    const seedCarIds = new Set(cleanSeed.vehicles.map((v) => v.id));
    const seedTripIds = new Set(cleanSeed.trips.map((t) => t.id));

    type BatchOp =
      | { kind: 'delete'; col: string; id: string }
      | { kind: 'set'; col: string; id: string; data: Record<string, unknown>; merge?: boolean };

    const ops: BatchOp[] = [];
    let bookingsDeleted = 0;
    let notificationsDeleted = 0;

    // 1. Delete stale cars/trips not in the fresh seed
    const [carsSnap, tripsSnap, notifsSnap, locsSnap, settlementsSnap] = await Promise.all([
      getDocs(collection(db, COLLECTIONS.cars)),
      getDocs(collection(db, COLLECTIONS.trips)),
      getDocs(collection(db, COLLECTIONS.notifications)),
      getDocs(collection(db, COLLECTIONS.driverLocations)),
      getDocs(collection(db, COLLECTIONS.driverSettlements)),
    ]);

    carsSnap.forEach((d) => {
      if (!seedCarIds.has(d.id)) {
        ops.push({ kind: 'delete', col: COLLECTIONS.cars, id: d.id });
      }
    });
    tripsSnap.forEach((d) => {
      if (!seedTripIds.has(d.id)) {
        ops.push({ kind: 'delete', col: COLLECTIONS.trips, id: d.id });
      }
    });
    notifsSnap.forEach((d) => {
      ops.push({ kind: 'delete', col: COLLECTIONS.notifications, id: d.id });
      notificationsDeleted += 1;
    });
    locsSnap.forEach((d) => {
      ops.push({ kind: 'delete', col: COLLECTIONS.driverLocations, id: d.id });
    });
    settlementsSnap.forEach((d) => {
      ops.push({ kind: 'delete', col: COLLECTIONS.driverSettlements, id: d.id });
    });

    // 2. Delete all bookings if primary owner (firestore.rules restricts booking deletion to primary owner)
    if (isPrimaryOwner) {
      const bookingsSnap = await getDocs(collection(db, COLLECTIONS.bookings));
      bookingsSnap.forEach((d) => {
        ops.push({ kind: 'delete', col: COLLECTIONS.bookings, id: d.id });
        bookingsDeleted += 1;
      });
    }

    // 3. Re-seed fresh cars and trips with empty bookedSeatIds and zero charter slots
    for (const vehicle of cleanSeed.vehicles) {
      ops.push({
        kind: 'set',
        col: COLLECTIONS.cars,
        id: vehicle.id,
        data: carToCloud(vehicle) as unknown as Record<string, unknown>,
      });
    }
    for (const trip of cleanSeed.trips) {
      ops.push({
        kind: 'set',
        col: COLLECTIONS.trips,
        id: trip.id,
        data: tripToCloud(trip) as unknown as Record<string, unknown>,
      });
    }

    // 4. Ensure primary owner doc exists when owner runs reset
    if (isPrimaryOwner) {
      ops.push({
        kind: 'set',
        col: COLLECTIONS.admins,
        id: PRIMARY_OWNER_EMAIL,
        merge: true,
        data: {
          email: PRIMARY_OWNER_EMAIL,
          displayName: 'Ever New EV Owner',
          role: 'owner',
          active: true,
          addedBy: PRIMARY_OWNER_EMAIL,
          createdAt: new Date().toISOString(),
        },
      });
    }

    // 5. Commit in chunks under Firestore's 500-op batch limit
    for (const chunk of chunkItems(ops)) {
      const batch = writeBatch(db);
      for (const op of chunk) {
        const ref = doc(db, op.col, op.id);
        if (op.kind === 'delete') {
          batch.delete(ref);
        } else if (op.merge) {
          batch.set(ref, op.data, { merge: true });
        } else {
          batch.set(ref, op.data);
        }
      }
      await batch.commit();
    }

    return {
      cleanSeed,
      bookingsDeleted,
      bookingsSkippedForNonOwner: !isPrimaryOwner,
      carsReset: cleanSeed.vehicles.length,
      tripsReset: cleanSeed.trips.length,
      notificationsDeleted,
    };
  },

  // --- Auth & User Profiles ---

  async upsertUserProfile(profile: UserProfile): Promise<void> {
    if (!firestoreDb) return;
    try {
      await setDoc(
        doc(firestoreDb, COLLECTIONS.users, profile.uid),
        stripUndefined({
          uid: profile.uid,
          email: normalizeEmail(profile.email),
          displayName: profile.displayName,
          photoUrl: profile.photoUrl,
          role: profile.role,
          provider: profile.provider,
          createdAt: profile.createdAt,
          updatedAt: new Date().toISOString(),
        }),
        { merge: true }
      );
    } catch (error) {
      if (isPermissionDenied(error)) {
        console.info('[Ever New EV] Profile sync skipped (deploy firestore.rules).');
        return;
      }
      if (isFirestoreOfflineOrUnavailableError(error)) {
        return;
      }
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.users}/${profile.uid}`);
    }
  },

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    if (!firestoreDb) return null;
    const ref = doc(firestoreDb, COLLECTIONS.users, uid);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return null;
      return snap.data() as UserProfile;
    } catch (error) {
      if (isPermissionDenied(error)) return null;
      if (isFirestoreOfflineOrUnavailableError(error)) {
        try {
          const cached = await getDocFromCache(ref);
          return cached.exists() ? (cached.data() as UserProfile) : null;
        } catch {
          return null;
        }
      }
      handleFirestoreError(error, OperationType.GET, `${COLLECTIONS.users}/${uid}`);
      return null;
    }
  },

  async resolveUserRole(email: string): Promise<UserRole> {
    const clean = normalizeEmail(email);
    if (clean === PRIMARY_OWNER_EMAIL) return 'owner';
    if (!firestoreDb) return 'user';
    try {
      const adminSnap = await getDoc(doc(firestoreDb, COLLECTIONS.admins, clean));
      if (adminSnap.exists() && adminSnap.data().active !== false) {
        return adminSnap.data().role === 'owner' ? 'owner' : 'admin';
      }
    } catch (err) {
      if (!isPermissionDenied(err) && !isFirestoreOfflineOrUnavailableError(err)) {
        throw err;
      }
    }
    try {
      const driverSnap = await getDoc(doc(firestoreDb, COLLECTIONS.drivers, clean));
      if (driverSnap.exists() && driverSnap.data().active !== false) {
        return 'driver';
      }
    } catch (err) {
      if (!isPermissionDenied(err) && !isFirestoreOfflineOrUnavailableError(err)) {
        throw err;
      }
    }
    return 'user';
  },

  async signInWithEmail(email: string, password: string): Promise<UserProfile> {
    if (!firebaseAuth) throw new Error('Firebase Auth is not configured.');
    const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
    return this.syncFirebaseUser(cred.user, 'password');
  },

  async registerWithEmail(
    email: string,
    password: string,
    displayName: string
  ): Promise<UserProfile> {
    if (!firebaseAuth) throw new Error('Firebase Auth is not configured.');
    const cred = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password);
    const trimmedName = displayName.trim() || email.split('@')[0];
    await updateProfile(cred.user, {
      displayName: trimmedName,
      photoURL: DEFAULT_USER_AVATAR_URL,
    });
    return this.syncFirebaseUser(cred.user, 'password', trimmedName, DEFAULT_USER_AVATAR_URL);
  },

  async signInWithGoogle(): Promise<UserProfile> {
    if (!firebaseAuth) throw new Error('Firebase Auth is not configured.');
    const cred = await signInWithPopup(firebaseAuth, googleProvider);
    return this.syncFirebaseUser(cred.user, 'google');
  },

  async syncFirebaseUser(
    user: User,
    providerHint: 'password' | 'google',
    overrideName?: string,
    overridePhoto?: string
  ): Promise<UserProfile> {
    const email = normalizeEmail(user.email ?? '');
    const isGoogle =
      providerHint === 'google' ||
      user.providerData.some((p) => p.providerId === 'google.com');
    const photoUrl =
      overridePhoto ||
      (isGoogle && user.photoURL ? user.photoURL : user.photoURL || DEFAULT_USER_AVATAR_URL);
    const role = await this.resolveUserRole(email);
    const existing = await this.getUserProfile(user.uid);
    const now = new Date().toISOString();

    const profile: UserProfile = {
      uid: user.uid,
      email,
      displayName: overrideName || user.displayName || existing?.displayName || email.split('@')[0],
      photoUrl,
      role,
      provider: isGoogle ? 'google' : 'password',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    await this.upsertUserProfile(profile);
    return profile;
  },

  async signOutUser(): Promise<void> {
    if (!firebaseAuth) return;
    await signOut(firebaseAuth);
  },

  async updateUserDisplayName(profile: UserProfile, nextName: string): Promise<UserProfile> {
    const cleanName = nextName.trim();
    if (!cleanName) throw new Error('Display name cannot be empty.');
    const updated: UserProfile = {
      ...profile,
      displayName: cleanName,
      updatedAt: new Date().toISOString(),
    };
    if (firebaseAuth?.currentUser && firebaseAuth.currentUser.uid === profile.uid) {
      await updateProfile(firebaseAuth.currentUser, { displayName: cleanName });
      await this.upsertUserProfile(updated);
    }
    return updated;
  },

  async changeUserPassword(currentPassword: string, newPassword: string): Promise<void> {
    const user = firebaseAuth?.currentUser;
    if (!user || !user.email) {
      throw new Error('Please sign in again before changing your password.');
    }
    const isPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
    if (!isPasswordProvider) {
      throw new Error('Password is managed by your Google account.');
    }
    const cred = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  },

  async sendPasswordReset(email: string): Promise<void> {
    if (!firebaseAuth) throw new Error('Firebase Auth is not configured.');
    const clean = normalizeEmail(email);
    await sendPasswordResetEmail(firebaseAuth, clean);
  },

  subscribeAuth(callback: (user: User | null) => void): () => void {
    if (!firebaseAuth) return () => {};
    return onAuthStateChanged(firebaseAuth, callback);
  },

  // --- Admin Accounts Management ---

  async fetchAdmins(): Promise<AdminAccount[] | null> {
    if (!firestoreDb || !firebaseAuth?.currentUser) return null;
    try {
      const snap = await getDocs(query(collection(firestoreDb, COLLECTIONS.admins), limit(50)));
      return snap.docs.map((d) => d.data() as AdminAccount);
    } catch (error) {
      if (isPermissionDenied(error)) return null;
      handleFirestoreError(error, OperationType.LIST, COLLECTIONS.admins);
      return null;
    }
  },

  async provisionStaffAccount(
    email: string,
    password: string,
    displayName: string
  ): Promise<{ uid: string; alreadyExisted: boolean }> {
    if (!isFirebaseConfigured || !firebaseAuth) {
      throw new Error('Firebase Auth is not configured.');
    }
    const cleanEmail = normalizeEmail(email);
    const trimmedName = displayName.trim() || cleanEmail.split('@')[0];
    const secondaryApp = initializeApp(
      firebaseConfig,
      `evernew-staff-provision-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    );
    const secondaryAuth = getAuth(secondaryApp);

    try {
      try {
        const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
        await updateProfile(cred.user, {
          displayName: trimmedName,
          photoURL: DEFAULT_USER_AVATAR_URL,
        });
        return { uid: cred.user.uid, alreadyExisted: false };
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (code === 'auth/email-already-in-use') {
          // Verify that the provided password matches the existing account so staff login works immediately
          const existingCred = await signInWithEmailAndPassword(
            secondaryAuth,
            cleanEmail,
            password
          );
          if (trimmedName && existingCred.user.displayName !== trimmedName) {
            await updateProfile(existingCred.user, { displayName: trimmedName }).catch(() => {});
          }
          return { uid: existingCred.user.uid, alreadyExisted: true };
        }
        throw err;
      }
    } finally {
      await signOut(secondaryAuth).catch(() => {});
      await deleteApp(secondaryApp).catch(() => {});
    }
  },

  async saveAdmin(admin: AdminAccount): Promise<void> {
    if (!firestoreDb) return;
    const emailId = normalizeEmail(admin.email);
    try {
      await setDoc(doc(firestoreDb, COLLECTIONS.admins, emailId), {
        ...admin,
        email: emailId,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.admins}/${emailId}`);
      throw error;
    }
  },

  async deleteAdmin(email: string): Promise<void> {
    const emailId = normalizeEmail(email);
    if (emailId === PRIMARY_OWNER_EMAIL) {
      throw new Error('Primary owner account cannot be removed.');
    }
    if (!firestoreDb) return;
    try {
      await deleteDoc(doc(firestoreDb, COLLECTIONS.admins, emailId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${COLLECTIONS.admins}/${emailId}`);
      throw error;
    }
  },

  // --- Driver Profiles, Dispatch Lifecycle & Live Locations ---

  async saveDriver(driver: DriverProfile): Promise<void> {
    if (!firestoreDb) return;
    const emailId = normalizeEmail(driver.email);
    if (driver.photoDataUrl && !isSafePhotoDataUrl(driver.photoDataUrl)) {
      throw new Error('Driver photo is too large for Firestore. Please upload a smaller image.');
    }
    try {
      await setDoc(
        doc(firestoreDb, COLLECTIONS.drivers, emailId),
        stripUndefined({
          ...driver,
          id: emailId,
          email: emailId,
          role: 'driver',
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.drivers}/${emailId}`);
      throw error;
    }
  },

  async deleteDriver(email: string): Promise<void> {
    if (!firestoreDb) return;
    const emailId = normalizeEmail(email);
    try {
      await deleteDoc(doc(firestoreDb, COLLECTIONS.drivers, emailId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${COLLECTIONS.drivers}/${emailId}`);
      throw error;
    }
  },

  subscribeDriverSettlements(
    onUpdate: (settlements: DriverCashSettlement[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    return onSnapshot(
      query(collection(firestoreDb, COLLECTIONS.driverSettlements), limit(400)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as DriverCashSettlement), id: d.id }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        onUpdate(list);
      },
      (err) => {
        if (!isPermissionDenied(err) && !isFirestoreOfflineOrUnavailableError(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.driverSettlements);
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  subscribeMyDriverSettlements(
    email: string,
    onUpdate: (settlements: DriverCashSettlement[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser || !email) return () => {};
    const emailLower = normalizeEmail(email);
    return onSnapshot(
      query(
        collection(firestoreDb, COLLECTIONS.driverSettlements),
        where('driverEmail', '==', emailLower),
        limit(200)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as DriverCashSettlement), id: d.id }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        onUpdate(list);
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },

  async saveDriverSettlement(settlement: DriverCashSettlement): Promise<void> {
    if (!firestoreDb) return;
    const id = settlement.id;
    try {
      await setDoc(
        doc(firestoreDb, COLLECTIONS.driverSettlements, id),
        stripUndefined({
          ...settlement,
          id,
          driverEmail: normalizeEmail(settlement.driverEmail),
          recordedBy: normalizeEmail(settlement.recordedBy),
        })
      );
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `${COLLECTIONS.driverSettlements}/${id}`
      );
      throw error;
    }
  },

  async deleteDriverSettlement(id: string): Promise<void> {
    if (!firestoreDb) return;
    try {
      await deleteDoc(doc(firestoreDb, COLLECTIONS.driverSettlements, id));
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${COLLECTIONS.driverSettlements}/${id}`
      );
      throw error;
    }
  },

  async updateBookingDispatchFields(
    booking: Booking,
    fields: Partial<
      Pick<
        Booking,
        | 'status'
        | 'dispatchStatus'
        | 'assignedDriverId'
        | 'assignedDriverEmail'
        | 'assignedDriverName'
        | 'assignedDriverPhone'
        | 'assignedDriverViber'
        | 'assignedAt'
        | 'approvedAt'
        | 'acceptedAt'
        | 'pickedUpAt'
        | 'completedAt'
      >
    >
  ): Promise<void> {
    if (!firestoreDb) return;
    const db = firestoreDb;
    const bookingRef = doc(db, COLLECTIONS.bookings, booking.id);
    const cleanFields = stripUndefined({
      ...fields,
      assignedDriverEmail: fields.assignedDriverEmail?.toLowerCase(),
    });

    try {
      await runTransaction(db, async (tx) => {
        const bookingSnap = await tx.get(bookingRef);
        if (!bookingSnap.exists()) {
          throw new Error('Booking record was not found in Firestore.');
        }
        const snapData = bookingSnap.data();
        const currentStatus = (snapData.status as BookingStatus) ?? 'Pending';
        const bType = snapData.type === 'charter' ? 'charter' : 'seat';
        const vehicleId = String(snapData.carId ?? snapData.vehicleId ?? booking.vehicleId);

        if (currentStatus === 'Cancelled') {
          throw new Error('This booking was cancelled and cannot be dispatched.');
        }
        if (currentStatus === 'Completed' && fields.status && fields.status !== 'Completed') {
          throw new Error('Completed trips cannot be modified.');
        }

        const shouldReleaseCharter =
          bType === 'charter' &&
          fields.status === 'Completed' &&
          currentStatus !== 'Completed';

        if (shouldReleaseCharter && vehicleId) {
          const carRef = doc(db, COLLECTIONS.cars, vehicleId);
          const carSnap = await tx.get(carRef);
          if (carSnap.exists()) {
            const slots = Array.isArray(carSnap.data().activeSlots)
              ? (carSnap.data().activeSlots as CarConflictSlot[])
              : [];
            tx.update(carRef, {
              activeSlots: slots.filter((s) => s.bookingId !== booking.id),
            });
          }
        }
        tx.update(bookingRef, cleanFields);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.bookings}/${booking.id}`);
      throw error;
    }
  },

  async publishDriverLocation(location: DriverLiveLocation): Promise<void> {
    if (!firestoreDb || !firebaseAuth?.currentUser) return;
    const uid = firebaseAuth.currentUser.uid;
    try {
      await setDoc(
        doc(firestoreDb, COLLECTIONS.driverLocations, uid),
        stripUndefined({
          ...location,
          driverId: uid,
          driverEmail: normalizeEmail(location.driverEmail),
        })
      );
    } catch (error) {
      if (isPermissionDenied(error)) return;
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.driverLocations}/${uid}`);
    }
  },

  subscribeDriverLocation(
    driverId: string,
    onUpdate: (loc: DriverLiveLocation | null) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser || !driverId) return () => {};
    return onSnapshot(
      doc(firestoreDb, COLLECTIONS.driverLocations, driverId),
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        onUpdate(snap.data() as DriverLiveLocation);
      },
      () => {
        onUpdate(null);
      }
    );
  },

  subscribeActiveDriverLocations(
    onUpdate: (locations: DriverLiveLocation[]) => void,
    onError?: (err: Error) => void
  ): () => void {
    if (!firestoreDb || !firebaseAuth?.currentUser) return () => {};
    return onSnapshot(
      query(collection(firestoreDb, COLLECTIONS.driverLocations), limit(60)),
      (snap) => {
        onUpdate(snap.docs.map((d) => d.data() as DriverLiveLocation));
      },
      (err) => {
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },
};
