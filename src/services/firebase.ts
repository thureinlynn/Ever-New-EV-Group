import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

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
  authEmail: string | null;
  authUid: string | null;
}

const env = import.meta.env;

const REQUIRED_ENV_KEYS = [
  ['VITE_FIREBASE_API_KEY', env.VITE_FIREBASE_API_KEY],
  ['VITE_FIREBASE_AUTH_DOMAIN', env.VITE_FIREBASE_AUTH_DOMAIN],
  ['VITE_FIREBASE_PROJECT_ID', env.VITE_FIREBASE_PROJECT_ID],
  ['VITE_FIREBASE_APP_ID', env.VITE_FIREBASE_APP_ID],
] as const;

export const missingFirebaseEnvVars: string[] = REQUIRED_ENV_KEYS.filter(
  ([, value]) => !value || String(value).trim() === ''
).map(([key]) => key);

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: env.VITE_FIREBASE_APP_ID ?? '',
};

export const isFirebaseConfigured = missingFirebaseEnvVars.length === 0;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  appInstance = initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  const rawDatabaseId = env.VITE_FIREBASE_DATABASE_ID?.trim();
  const databaseId =
    rawDatabaseId && !rawDatabaseId.startsWith('G-') ? rawDatabaseId : undefined;
  dbInstance = databaseId
    ? getFirestore(appInstance, databaseId)
    : getFirestore(appInstance);
}

export const firebaseApp = appInstance;
export const firebaseAuth = authInstance;
export const firestoreDb = dbInstance;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
    authEmail: user?.email ?? null,
    authUid: user?.uid ?? null,
  };
  console.error('[Ever New EV Firebase]', JSON.stringify(info));
  return info;
}
