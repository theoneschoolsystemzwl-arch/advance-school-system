import { initializeApp, getApps } from 'firebase/app';
import { getAuth, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { firebaseConfig } from './advance-config.js';
export { firebaseConfig };
export const firebaseReady = Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId);
const app = firebaseReady ? (getApps()[0] ?? initializeApp(firebaseConfig)) : undefined;
export const auth = app ? getAuth(app) : undefined;
if (auth) {
    setPersistence(auth, browserLocalPersistence).catch(() => undefined);
}
export const db = app ? getFirestore(app) : undefined;
export const storage = app ? getStorage(app) : undefined;
