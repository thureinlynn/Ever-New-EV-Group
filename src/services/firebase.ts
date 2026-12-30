import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import {
  isFirestoreOfflineOrUnavailableError,
  normalizeFirebaseEnvValue,
  resolveFirestoreDatabaseId,
} from '../utils/firebaseHelpers';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: normalizeFirebaseEnvValue(env.VITE_FIREBASE_API_KEY),
  authDomain: normalizeFirebaseEnvValue(env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: normalizeFirebaseEnvValue(env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: normalizeFirebaseEnvValue(env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: normalizeFirebaseEnvValue(env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: normalizeFirebaseEnvValue(env.VITE_FIREBASE_APP_ID),
};

const REQUIRED_ENV_KEYS = [
  ['VITE_FIREBASE_API_KEY', firebaseConfig.apiKey],
  ['VITE_FIREBASE_AUTH_DOMAIN', firebaseConfig.authDomain],
  ['VITE_FIREBASE_PROJECT_ID', firebaseConfig.projectId],
  ['VITE_FIREBASE_APP_ID', firebaseConfig.appId],
] as const;

export const missingFirebaseEnvVars: string[] = REQUIRED_ENV_KEYS.filter(
  ([, value]) => !value || String(value).trim() === ''
).map(([key]) => key);

export const isFirebaseConfigured = missingFirebaseEnvVars.length === 0;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

const resolvedDatabaseId = resolveFirestoreDatabaseId(env.VITE_FIREBASE_DATABASE_ID);

if (isFirebaseConfigured) {
  appInstance = initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  try {
    dbInstance = resolvedDatabaseId
      ? initializeFirestore(
          appInstance,
          { experimentalAutoDetectLongPolling: true },
          resolvedDatabaseId
        )
      : initializeFirestore(appInstance, { experimentalAutoDetectLongPolling: true });
  } catch {
    dbInstance = resolvedDatabaseId
      ? getFirestore(appInstance, resolvedDatabaseId)
      : getFirestore(appInstance);
  }
}

export const firebaseProjectId = firebaseConfig.projectId;
export const firebaseDatabaseId = resolvedDatabaseId ?? '(default)';
export const firebaseApp = appInstance;
export const firebaseAuth = authInstance;
export const firestoreDb = dbInstance;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

async function validateFirestoreConnection(db: Firestore): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  const probe = () => getDocFromServer(doc(db, 'test', 'connection'));
  try {
    await probe();
  } catch (error) {
    if (!isFirestoreOfflineOrUnavailableError(error)) {
      return;
    }
    // Give experimentalAutoDetectLongPolling one retry window to switch from WebChannel to HTTP long-polling.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    try {
      await probe();
    } catch (retryError) {
      if (isFirestoreOfflineOrUnavailableError(retryError)) {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
}

if (dbInstance) {
  void validateFirestoreConnection(dbInstance);
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const user = authInstance?.currentUser ?? null;
  const info: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: user?.uid ?? null,
      email: user?.email ?? null,
      emailVerified: user?.emailVerified ?? null,
      isAnonymous: user?.isAnonymous ?? null,
      tenantId: user?.tenantId ?? null,
      providerInfo:
        user?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(info));
  return info;
}

