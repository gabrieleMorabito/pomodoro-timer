import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence, type Auth } from 'firebase/auth';
import { getFirestore, enableMultiTabIndexedDbPersistence, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const requiredConfigKeys: Array<keyof typeof firebaseConfig> = [
  'apiKey',
  'authDomain',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
];

const isMissingValue = (value: string | undefined) => {
  const trimmed = value?.trim() ?? '';
  return trimmed.length === 0 || /^your_/i.test(trimmed);
};

const missingConfigKeys = requiredConfigKeys.filter((key) => isMissingValue(firebaseConfig[key]));

const getAuthDomainMismatch = () => {
  const authDomain = firebaseConfig.authDomain?.trim() ?? '';
  const projectId = firebaseConfig.projectId?.trim() ?? '';
  if (!authDomain || !projectId) return null;
  if (!authDomain.endsWith('.firebaseapp.com')) return null;
  const authDomainProjectId = authDomain.split('.')[0];
  if (authDomainProjectId === projectId) return null;
  return `VITE_FIREBASE_PROJECT_ID (${projectId}) does not match VITE_FIREBASE_AUTH_DOMAIN (${authDomain}).`;
};

let app: FirebaseApp | null = null;
let initError: Error | null = null;

if (missingConfigKeys.length > 0) {
  initError = new Error(`Missing Firebase config values: ${missingConfigKeys.join(', ')}.`);
} else {
  const authDomainMismatch = getAuthDomainMismatch();
  if (authDomainMismatch) {
    initError = new Error(`Firebase config mismatch: ${authDomainMismatch}`);
  } else {
    try {
      app = initializeApp(firebaseConfig);
    } catch (error) {
      initError = error as Error;
    }
  }
}

export const firebaseInitError = initError;
export const googleProvider = new GoogleAuthProvider();
export const auth: Auth | null = app ? getAuth(app) : null;
export const db: Firestore | null = app ? getFirestore(app) : null;

if (auth) {
  setPersistence(auth, browserLocalPersistence).catch(() => {
    // Ignore persistence errors (private mode or unsupported).
  });
}

if (db) {
  enableMultiTabIndexedDbPersistence(db).catch(() => {
    // Allow Firestore to continue without multi-tab persistence.
  });
}
