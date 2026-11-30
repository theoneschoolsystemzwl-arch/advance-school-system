import { applicationDefault, initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const expected = 'advance-school-system-zwl-2026';
if (process.env.ADVANCE_FIREBASE_PROJECT !== expected) {
  throw new Error('Explicit new-school project confirmation required.');
}
const mode = process.argv[2];
if (!['before-owner', 'after-owner'].includes(mode)) {
  throw new Error('Select before-owner or after-owner.');
}
const app = initializeApp({ credential: applicationDefault(), projectId: expected });
try {
  const auth = getAuth(app);
  const db = getFirestore(app);
  const { users, pageToken } = await auth.listUsers(2);
  const roots = await db.listCollections();
  const expectedCount = mode === 'before-owner' ? 0 : 1;
  if (pageToken || users.length !== expectedCount) {
    throw new Error('Unexpected authentication account count; stop without deleting anything.');
  }
  if (roots.length !== 0) {
    throw new Error('Firestore is not empty; stop without deleting anything.');
  }
  if (mode === 'after-owner') {
    const uid = process.env.ADVANCE_OWNER_UID;
    if (!uid || users[0].uid !== uid || users[0].disabled || users[0].customClaims?.owner !== true) {
      throw new Error('Only the separately verified, enabled Owner UID with owner claim may exist.');
    }
  }
  console.log(JSON.stringify({ projectId: expected, authUsers: users.length, firestoreRootCollections: roots.length, result: 'PASS', mode }));
} finally {
  await deleteApp(app);
}
