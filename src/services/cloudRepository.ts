import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type {
  AdminSession,
  AppDatabase,
  Booking,
  BookingStatus,
  Trip,
  Vehicle,
} from '../types';
import {
  firebaseAuth,
  firebaseStorage,
  firestoreDb,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from './firebase';

const COLLECTIONS = {
  vehicles: 'vehicles',
  trips: 'trips',
  bookings: 'bookings',
} as const;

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

export const cloudRepository = {
  isEnabled(): boolean {
    return isFirebaseConfigured && !!firestoreDb && !!firebaseAuth;
  },

  /**
   * Loads publicly readable EV fleet vehicles and scheduled trips.
   * Does NOT read the protected `bookings` collection (staff-only per firestore.rules).
   */
  async fetchPublicCatalog(): Promise<{ vehicles: Vehicle[]; trips: Trip[] } | null> {
    if (!firestoreDb) return null;
    try {
      const [vehiclesSnap, tripsSnap] = await Promise.all([
        getDocs(query(collection(firestoreDb, COLLECTIONS.vehicles), limit(100))),
        getDocs(query(collection(firestoreDb, COLLECTIONS.trips), limit(250))),
      ]);

      return {
        vehicles: vehiclesSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Vehicle, 'id'>),
        })),
        trips: tripsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Trip, 'id'>),
        })),
      };
    } catch (error) {
      if (isPermissionDenied(error)) {
        console.info(
          '[Ever New EV] Using local demo catalog (deploy firestore.rules to enable public cloud catalog reads).'
        );
        return null;
      }
      handleFirestoreError(error, OperationType.LIST, 'vehicles|trips');
      return null;
    }
  },

  /**
   * Loads bookings for authenticated office staff only.
   */
  async fetchBookings(): Promise<Booking[] | null> {
    if (!firestoreDb || !firebaseAuth?.currentUser) return null;
    try {
      const bookingsSnap = await getDocs(
        query(collection(firestoreDb, COLLECTIONS.bookings), limit(500))
      );
      return bookingsSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Booking, 'id'>),
      }));
    } catch (error) {
      if (isPermissionDenied(error)) {
        console.info(
          '[Ever New EV] Staff account does not have bookings read permission yet (check staffUsers collection & firestore.rules).'
        );
        return null;
      }
      handleFirestoreError(error, OperationType.LIST, COLLECTIONS.bookings);
      return null;
    }
  },

  async fetchDatabase(): Promise<AppDatabase> {
    if (!firestoreDb) throw new Error('Firebase Firestore is not configured.');
    const catalog = await this.fetchPublicCatalog();
    const bookings = firebaseAuth?.currentUser ? await this.fetchBookings() : null;
    return {
      version: 2,
      vehicles: catalog?.vehicles ?? [],
      trips: catalog?.trips ?? [],
      bookings: bookings ?? [],
      updatedAt: new Date().toISOString(),
    };
  },

  async saveVehicle(vehicle: Vehicle): Promise<void> {
    if (!firestoreDb) return;
    try {
      const { id, ...data } = vehicle;
      await setDoc(doc(firestoreDb, COLLECTIONS.vehicles, id), stripUndefined(data));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${COLLECTIONS.vehicles}/${vehicle.id}`);
      throw error;
    }
  },

  async deleteVehicle(vehicleId: string): Promise<void> {
    if (!firestoreDb) return;
    try {
      await deleteDoc(doc(firestoreDb, COLLECTIONS.vehicles, vehicleId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${COLLECTIONS.vehicles}/${vehicleId}`);
      throw error;
    }
  },

  async saveTrip(trip: Trip): Promise<void> {
    if (!firestoreDb) return;
    try {
      const { id, ...data } = trip;
      await setDoc(doc(firestoreDb, COLLECTIONS.trips, id), stripUndefined(data));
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

  async createBooking(booking: Booking): Promise<void> {
    if (!firestoreDb) return;
    try {
      const { id, ...data } = booking;
      await setDoc(doc(firestoreDb, COLLECTIONS.bookings, id), stripUndefined(data));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${COLLECTIONS.bookings}/${booking.id}`);
      throw error;
    }
  },

  async updateBookingStatus(bookingId: string, status: BookingStatus): Promise<void> {
    if (!firestoreDb) return;
    try {
      await updateDoc(doc(firestoreDb, COLLECTIONS.bookings, bookingId), { status });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${COLLECTIONS.bookings}/${bookingId}`);
      throw error;
    }
  },

  /**
   * Uploads car photo to Firebase Storage and returns its public download URL.
   * Falls back to base64 FileReader when running in local demo mode.
   */
  async uploadVehiclePhoto(file: File, vehicleKey: string): Promise<string> {
    if (!firebaseStorage) {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Could not read image file.'));
        reader.onerror = () => reject(new Error('Image upload failed.'));
        reader.readAsDataURL(file);
      });
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageRef = ref(firebaseStorage, `fleet/${vehicleKey}-${Date.now()}-${safeName}`);
    await uploadBytes(storageRef, file, { contentType: file.type });
    return getDownloadURL(storageRef);
  },

  async signInStaff(email: string, password: string): Promise<AdminSession> {
    if (!firebaseAuth) throw new Error('Firebase Auth is not configured.');
    const cred = await signInWithEmailAndPassword(firebaseAuth, email, password);
    return {
      email: cred.user.email ?? email,
      displayName: cred.user.displayName ?? 'Ever New Dispatch Staff',
      loggedInAt: new Date().toISOString(),
    };
  },

  async signOutStaff(): Promise<void> {
    if (!firebaseAuth) return;
    await signOut(firebaseAuth);
  },

  subscribeAuth(callback: (user: User | null) => void): () => void {
    if (!firebaseAuth) return () => {};
    return onAuthStateChanged(firebaseAuth, callback);
  },
};
