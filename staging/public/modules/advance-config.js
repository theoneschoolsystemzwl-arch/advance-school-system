// Explicit new-project configuration. No original school connection is permitted.
const settings = globalThis.ADVANCE_SCHOOL_CONFIG;
if (!settings || !settings.firebase || !settings.ownerEmail || !settings.ownerUid) throw new Error('Advance School System is not configured. Deployment blocked.');
const f = settings.firebase;
if (f.projectId !== 'advance-school-system-zwl-2026' || f.authDomain !== 'advance-school-system-zwl-2026.firebaseapp.com' || !f.apiKey || !f.appId || String(f.messagingSenderId) !== '175725072379' || !String(f.appId).startsWith('1:175725072379:web:') || (f.storageBucket && !['advance-school-system-zwl-2026.appspot.com','advance-school-system-zwl-2026.firebasestorage.app'].includes(f.storageBucket))) throw new Error('Independent Firebase configuration required.');
export const firebaseConfig = Object.freeze({...f});
export const ownerEmail = String(settings.ownerEmail).trim().toLowerCase();

export const ownerUid = String(settings.ownerUid).trim();
if (!ownerUid) throw new Error('New owner UID required');
