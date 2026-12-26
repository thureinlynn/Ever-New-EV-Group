import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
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
  Booking,
  BookingStatus,
  CarConflictSlot,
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

export { DEFAULT_USER_AVATAR_URL, PRIMARY_OWNER_EMAIL };

export const COLLECTIONS = {
  cars: 'cars',
  trips: 'trips',
  bookings: 'bookings',
  users: 'users',
  admins: 'admins',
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
    userId: b.userId,
    userEmail: clampStr(b.userEmail, 160),
    createdAt: b.createdAt,
  });
}

function bookingFromCloud(id: string, d: Record<string, unknown>): Booking {
  const resolved = routeFromCloud(d.route, d.originCityId, d.destinationCityId);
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
    status: (d.status as BookingStatus) ?? 'Confirmed',
    userId: typeof d.userId === 'string' ? d.userId : undefined,
    userEmail: typeof d.userEmail === 'string' ? d.userEmail : undefined,
    createdAt:
      typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
  };
}

export const cloudRepository = {
  isEnabled(): boolean {
    return isFirebaseConfigured && !!firestoreDb && !!firebaseAuth;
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
        handleFirestoreError(err, OperationType.LIST, COLLECTIONS.cars);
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
        handleFirestoreError(err, OperationType.LIST, COLLECTIONS.trips);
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
        if (!isPermissionDenied(err)) {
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
      query(collection(firestoreDb, COLLECTIONS.bookings), limit(500)),
      (snap) => {
        onUpdate(
          snap.docs
            .map((d) => bookingFromCloud(d.id, d.data()))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      },
      (err) => {
        if (!isPermissionDenied(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.bookings);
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
        if (!isPermissionDenied(err)) {
          handleFirestoreError(err, OperationType.LIST, COLLECTIONS.admins);
        }
        onError?.(err instanceof Error ? err : new Error(String(err)));
      }
    );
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
        query(collection(firestoreDb, COLLECTIONS.bookings), limit(500))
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
      await runTransaction(db, async (tx) => {
        const tripSnap = await tx.get(tripRef);
        if (!tripSnap.exists()) {
          throw new Error(
            'This scheduled trip is not saved in Firestore yet. Ask admin to refresh or re-publish trips.'
          );
        }
        const data = tripSnap.data();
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
      await runTransaction(db, async (tx) => {
        const carSnap = await tx.get(carRef);
        if (!carSnap.exists()) {
          throw new Error(
            'Selected vehicle is not saved in Firestore yet. Ask admin to save or seed the fleet.'
          );
        }
        const data = carSnap.data();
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
   * Atomic status update: cancelling a booking releases seats or charter slot.
   */
  async updateBookingStatusTx(booking: Booking, nextStatus: BookingStatus): Promise<void> {
    if (!firestoreDb) return;
    const db = firestoreDb;
    const bookingRef = doc(db, COLLECTIONS.bookings, booking.id);

    try {
      await runTransaction(db, async (tx) => {
        const isCancelling = nextStatus === 'Cancelled' && booking.status !== 'Cancelled';
        const isReleasingCharter =
          booking.type === 'charter' &&
          (nextStatus === 'Cancelled' || nextStatus === 'Completed') &&
          booking.status !== 'Cancelled' &&
          booking.status !== 'Completed';
        if (isCancelling && booking.type === 'seat' && booking.tripId) {
          const tripRef = doc(db, COLLECTIONS.trips, booking.tripId);
          const tripSnap = await tx.get(tripRef);
          if (tripSnap.exists()) {
            const booked = Array.isArray(tripSnap.data().bookedSeatIds)
              ? (tripSnap.data().bookedSeatIds as string[])
              : [];
            const releaseSet = new Set(booking.seatIds);
            tx.update(tripRef, {
              bookedSeatIds: booked.filter((s) => !releaseSet.has(s)),
            });
          }
        } else if (isReleasingCharter) {
          const carRef = doc(db, COLLECTIONS.cars, booking.vehicleId);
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
        tx.update(bookingRef, { status: nextStatus });
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.bookings}/${booking.id}`);
      throw error;
    }
  },

  /**
   * Confirms customer payment on Firestore so the booking becomes an official Paid Receipt
   * visible in Ride History across devices.
   */
  async confirmBookingPayment(
    booking: Booking,
    adminEmail: string
  ): Promise<{ paidAt: string; nextStatus: BookingStatus }> {
    const paidAt = new Date().toISOString();
    const nextStatus: BookingStatus =
      booking.status === 'Pending' ? 'Confirmed' : booking.status;

    if (!firestoreDb) {
      return { paidAt, nextStatus };
    }
    try {
      await updateDoc(doc(firestoreDb, COLLECTIONS.bookings, booking.id), {
        paymentStatus: 'paid',
        paidAt,
        paidConfirmedBy: adminEmail,
        status: nextStatus,
      });
      return { paidAt, nextStatus };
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
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.users}/${profile.uid}`);
    }
  },

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    if (!firestoreDb) return null;
    try {
      const snap = await getDoc(doc(firestoreDb, COLLECTIONS.users, uid));
      if (!snap.exists()) return null;
      return snap.data() as UserProfile;
    } catch (error) {
      if (isPermissionDenied(error)) return null;
      handleFirestoreError(error, OperationType.GET, `${COLLECTIONS.users}/${uid}`);
      return null;
    }
  },

  async resolveUserRole(email: string): Promise<UserRole> {
    const clean = normalizeEmail(email);
    if (clean === PRIMARY_OWNER_EMAIL) return 'owner';
    if (!firestoreDb) return 'user';
    try {
      const snap = await getDoc(doc(firestoreDb, COLLECTIONS.admins, clean));
      if (snap.exists() && snap.data().active !== false) {
        return snap.data().role === 'owner' ? 'owner' : 'admin';
      }
    } catch {
      // Fallback to regular user role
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
};
