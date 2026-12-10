'use strict';

const { hasOwnerClaim } = require('./migration-audit.cjs');

const legacyEmployeeId = /^[ATE][1-9][0-9]{0,8}$/;
const v2Id = /^(AC|EMP)[1-9][0-9]{0,8}$/;
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/;
const projectPattern = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const loopback = /^127\.0\.0\.1:\d+$/;
const employeeRoles = { A: 'Admin', T: 'Teacher', E: 'Employee' };

async function checkCutover(db, auth, ownerUid, id) {
  if (!uidPattern.test(ownerUid) || !v2Id.test(id)) throw new Error('Invalid cutover scope');
  const owner = await auth.getUser(ownerUid);
  if (owner.disabled) throw new Error('Configured Owner account is disabled');

  const candidates = await db.runTransaction(async tx => {
    const aliases = db.collection('tossIdentityV2Numbers');
    const records = db.collection('tossIdentityV2Records');
    const accounts = db.collection('advanceSparkAccounts');
    const workspace = await tx.get(db.collection('advanceOwnerWorkspace').doc(ownerUid));
    if (!workspace.exists) throw new Error('Configured Owner workspace was not found');
    const alias = (await tx.get(aliases.doc(id))).data();
    if (typeof alias?.internalId !== 'string') throw new Error('V2 identity was not found');
    const row = (await tx.get(records.doc(alias.internalId))).data();
    const link = row?.legacyAuth;
    const kind = id.startsWith('AC') ? 'AC' : 'EMP';
    const role = kind === 'AC' ? 'Parent' : employeeRoles[link?.id?.[0]];
    if (!row || row.id !== id || row.kind !== kind || row.internalId !== alias.internalId ||
        !link || link.ownerUid !== ownerUid || !uidPattern.test(link.uid) ||
        link.uid === ownerUid || !role || link.role !== role ||
        (kind === 'AC' ? link.id !== id : !legacyEmployeeId.test(link.id))) {
      throw new Error('V2 identity lacks a verified non-owner migration link');
    }
    if (!row.credential || row.reset || !Number.isSafeInteger(row.lastSuccessfulLoginAt) ||
        row.lastSuccessfulLoginAt <= 0 || row.lastSuccessfulLoginAt > Date.now()) {
      throw new Error('V2 sign-in has not been verified with the current credentials and grants');
    }
    const legacy = await tx.get(accounts.where('uid', '==', link.uid));
    const mapped = await tx.get(records.where('legacyAuth.uid', '==', link.uid));
    if (legacy.size !== 1 || mapped.size !== 1 || mapped.docs[0].id !== row.internalId ||
        legacy.docs[0].id !== link.id || legacy.docs[0].data().role !== role ||
        legacy.docs[0].data().status !== 'active') {
      throw new Error('Legacy account binding is missing, ambiguous or inactive');
    }
    return { v2Id: id, legacyId: link.id, uid: link.uid };
  }, { readOnly: true });

  const legacy = await auth.getUser(candidates.uid);
  if (hasOwnerClaim(legacy.customClaims)) throw new Error('Legacy Auth UID carries an Owner claim');
  return { ...candidates, legacyDisabled: Boolean(legacy.disabled) };
}

function localDemo(projectId) {
  const { FIRESTORE_EMULATOR_HOST: firestoreHost, FIREBASE_AUTH_EMULATOR_HOST: authHost } = process.env;
  return typeof projectId === 'string' && projectId.startsWith('demo-') &&
    [firestoreHost, authHost].every(host => loopback.test(host || ''));
}

async function rehearseCutover(auth, candidate) {
  if (!localDemo(auth.app.options.projectId)) throw new Error('Rehearsal requires an isolated Firebase demo project');
  if (candidate.legacyDisabled) throw new Error('Rehearsal requires an enabled legacy account');
  try {
    await auth.updateUser(candidate.uid, { disabled: true });
    await auth.revokeRefreshTokens(candidate.uid);
    if (!(await auth.getUser(candidate.uid)).disabled) throw new Error('Legacy authentication was not disabled');
  } finally {
    await auth.updateUser(candidate.uid, { disabled: false });
  }
  if ((await auth.getUser(candidate.uid)).disabled) throw new Error('Legacy account could not be restored');
}

async function main() {
  const { initializeApp, deleteApp } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  const { getFirestore } = require('firebase-admin/firestore');
  const [projectId, ownerUid, id, action, ...extra] = process.argv.slice(2);
  if (!projectId || !projectPattern.test(projectId) || !ownerUid || !uidPattern.test(ownerUid) ||
      !id || !v2Id.test(id) || (action && action !== '--rehearse-disable') || extra.length) {
    throw new Error('Usage: node cutover-evidence.cjs PROJECT_ID OWNER_UID V2_ID [--rehearse-disable]');
  }
  const rehearsal = action === '--rehearse-disable';
  const { FIRESTORE_EMULATOR_HOST: firestoreHost, FIREBASE_AUTH_EMULATOR_HOST: authHost } = process.env;
  const emulated = localDemo(projectId);
  if ((firestoreHost || authHost || rehearsal) && !emulated) {
    throw new Error('Rehearsal requires both Firebase services on loopback and a demo project');
  }
  const app = initializeApp({ projectId });
  const db = getFirestore(app);
  try {
    if (!emulated) await app.options.credential.getAccessToken();
    const auth = getAuth(app);
    const candidate = await checkCutover(db, auth, ownerUid, id);
    if (rehearsal) await rehearseCutover(auth, candidate);
    const { v2Id, legacyId, legacyDisabled } = candidate;
    console.log(JSON.stringify({ projectId, v2Id, legacyId, legacyDisabled,
      status: rehearsal ? 'disabled-and-restored-in-emulator' : 'verified-link-and-v2-login' }, null, 2));
  } finally {
    await db.terminate();
    await deleteApp(app);
  }
}

if (require.main === module) main().catch(error => {
  console.error(error.code ? 'Cutover check failed (' + error.code + ')' : error.message);
  process.exitCode = 1;
});

module.exports = { checkCutover, rehearseCutover };
