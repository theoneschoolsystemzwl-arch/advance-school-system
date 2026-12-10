'use strict';

const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');

const legacyRoles = new Set(['Admin', 'Teacher', 'Employee', 'Student', 'Parent', 'Visitor']);
const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');
const object = value => value && typeof value === 'object' && !Array.isArray(value);

async function readWorkspace(root, db, transaction) {
  const header = (transaction ? await transaction.get(root) : await root.get()).data();
  const reader = transaction || db;
  if (!header || !Number.isSafeInteger(header.revision) || header.revision < 1) {
    throw new Error('No valid owner workspace revision');
  }
  let text = header.snapshot;
  if (typeof text !== 'string') {
    let ids;
    if (header.format === 2 && /^g[a-f0-9]{32}$/.test(header.generation) &&
        Number.isInteger(header.chunkCount) && header.chunkCount > 0 && header.chunkCount <= 160) {
      ids = Array.from({ length: header.chunkCount }, (_, index) => header.generation + '-' + index);
    } else if (header.format === 3 && Array.isArray(header.chunkIds) &&
        header.chunkIds.length > 0 && header.chunkIds.length <= 160 &&
        header.chunkIds.every(id => typeof id === 'string' && /^g[a-f0-9]{32}-0$/.test(id))) {
      ids = header.chunkIds;
    } else {
      throw new Error('Invalid owner workspace manifest');
    }
    const unique = [...new Set(ids)];
    const contents = new Map();
    for (let start = 0; start < unique.length; start += 12) {
      const snapshots = await reader.getAll(...unique.slice(start, start + 12).map(id => root.collection('chunks').doc(id)));
      for (const snap of snapshots) {
        const content = snap.data()?.content;
        if (typeof content !== 'string' || (header.format === 3 && 'g' + digest(content).slice(0, 32) + '-0' !== snap.id)) {
          throw new Error('Missing or invalid owner workspace chunk');
        }
        contents.set(snap.id, content);
      }
    }
    text = ids.map(id => contents.get(id)).join('');
  }
  const snapshot = JSON.parse(text);
  if (!object(snapshot)) throw new Error('Invalid owner workspace data');
  return { snapshot, revision: header.revision, sha256: digest(text) };
}

function hasOwnerClaim(claims) {
  return Object.entries(claims || {}).some(([key, value]) =>
    (key.toLowerCase().includes('owner') && value) ||
    (typeof value === 'string' && value.toLowerCase() === 'owner'));
}

function auditAuth(users, links, ownerUid) {
  const counts = { owners: 0, linkedNonOwners: 0, unclassified: 0, ambiguous: 0, linksWithoutAuth: 0 };
  const grouped = new Map();
  for (const link of links) {
    if (typeof link.uid !== 'string' || !link.uid) continue;
    const entries = grouped.get(link.uid) || [];
    entries.push(link.role);
    grouped.set(link.uid, entries);
  }
  const ids = new Set(users.map(user => user.uid));
  if (!ids.has(ownerUid)) throw new Error('Configured owner UID is absent in Firebase Authentication');
  for (const { uid, customClaims } of users) {
    const roles = grouped.get(uid) || [];
    if (uid === ownerUid || hasOwnerClaim(customClaims) || roles.some(role => /^owner$/i.test(role))) counts.owners++;
    else if (!roles.length) counts.unclassified++;
    else if (roles.length !== 1 || !legacyRoles.has(roles[0])) counts.ambiguous++;
    else counts.linkedNonOwners++;
  }
  for (const uid of grouped.keys()) if (!ids.has(uid)) counts.linksWithoutAuth++;
  return counts;
}

function auditDemo(workspace, projectId, approved) {
  if (!approved) return { status: 'no-approved-manifest', approvedFamilies: 0, approvedStudents: 0 };
  if (approved.projectId !== projectId || approved.workspaceSha256 !== workspace.sha256 ||
      approved.revision !== workspace.revision || !Array.isArray(approved.families)) {
    throw new Error('Approved demo manifest does not match this project and workspace revision');
  }
  const registry = workspace.snapshot.academic?.familyRegistry;
  if (!object(registry?.parents) || !object(registry?.students)) throw new Error('Missing family registry');
  const seen = new Set();
  let approvedStudents = 0;
  for (const { id, students } of approved.families) {
    if (typeof id !== 'string' || !/^AC[1-9]\d*$/.test(id) || seen.has(id) ||
        !Object.hasOwn(registry.parents, id) || !Array.isArray(students) ||
        students.some(student => typeof student !== 'string' || !/^ST[1-9]\d*$/.test(student))) {
      throw new Error('Invalid approved demo family');
    }
    const actual = Object.entries(registry.students)
      .filter(([, row]) => row?.account === id).map(([studentId]) => studentId).sort();
    if (JSON.stringify(actual) !== JSON.stringify(students.slice().sort())) {
      throw new Error('Approved demo family does not cover its exact linked students');
    }
    approvedStudents += actual.length;
    seen.add(id);
  }
  return { status: 'matched-approved-manifest', approvedFamilies: seen.size, approvedStudents };
}

async function main() {
  const { initializeApp } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  const { getFirestore } = require('firebase-admin/firestore');
  const [projectId, ownerUid, manifestPath, ...extra] = process.argv.slice(2);
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId || '') ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(ownerUid || '') || extra.length) {
    throw new Error('Usage: node migration-audit.cjs PROJECT_ID OWNER_UID [APPROVED_DEMO_MANIFEST]');
  }
  const approved = manifestPath ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
  const { FIRESTORE_EMULATOR_HOST: firestoreHost, FIREBASE_AUTH_EMULATOR_HOST: authHost } = process.env;
  const testMode = Boolean(firestoreHost || authHost);
  if (testMode && (!projectId.startsWith('demo-') ||
      ![firestoreHost, authHost].every(host => /^127\.0\.0\.1:\d+$/.test(host || '')))) {
    throw new Error('Inventory emulator mode requires both services on loopback and a demo project');
  }
  const app = initializeApp({ projectId });
  if (!testMode) {
    try {
      await app.options.credential.getAccessToken();
    } catch {
      throw new Error('Authenticated Google Application Default Credentials are required for the live inventory');
    }
  }
  const db = getFirestore(app);
  const auth = getAuth(app);
  const root = db.collection('advanceOwnerWorkspace').doc(ownerUid);
  const workspace = await readWorkspace(root, db);
  const accounts = await db.collection('advanceSparkAccounts').select('uid', 'role').get();
  const users = [];
  let token;
  do {
    const page = await auth.listUsers(1000, token);
    users.push(...page.users.map(({ uid, customClaims }) => ({ uid, customClaims })));
    token = page.pageToken;
  } while (token);
  if ((await root.get()).data()?.revision !== workspace.revision) {
    throw new Error('Owner workspace revision changed during inventory; rerun the audit');
  }
  const report = {
    projectId,
    workspaceRevision: workspace.revision,
    workspaceSha256: workspace.sha256,
    auth: auditAuth(users, accounts.docs.map(account => account.data()), ownerUid),
    demo: auditDemo(workspace, projectId, approved)
  };
  console.log(JSON.stringify(report, null, 2));
}

if (require.main === module) main().catch(error => {
  // Cloud SDK errors may include deployment configuration. Emit only the status code.
  console.error(error.code ? 'Migration inventory failed (' + error.code + ')' : error.message);
  process.exitCode = 1;
});

module.exports = { auditAuth, auditDemo, readWorkspace, hasOwnerClaim };
