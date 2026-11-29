// Explicit new-project configuration. No original school connection is permitted.
const settings = globalThis.ADVANCE_SCHOOL_CONFIG;
if (!settings || !settings.firebase || !settings.ownerEmail) throw new Error('Advance School System is not configured. Deployment blocked.');
const f = settings.firebase;
if (f.projectId !== 'advance-school-system' || f.authDomain !== 'advance-school-system.firebaseapp.com' || !f.apiKey || !f.appId || !f.messagingSenderId || (f.storageBucket && !['advance-school-system.appspot.com','advance-school-system.firebasestorage.app'].includes(f.storageBucket))) throw new Error('Independent Firebase configuration required.');
export const firebaseConfig = Object.freeze({...f});
export const ownerEmail = String(settings.ownerEmail).trim().toLowerCase();
