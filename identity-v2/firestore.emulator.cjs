'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createIdentityService } = require('./service.cjs');

const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!/^127\.0\.0\.1:[0-9]+$/.test(host || '')) throw new Error('A local Firestore emulator is required');
const projectId = 'demo-toss-identity-v2';
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

test('Firestore transaction isolation, concurrent issuance and private documents', async () => {
  const app = initializeApp({ projectId });
  const db = getFirestore(app);
  const service = createIdentityService(db, new Set());
  try {
    const families = await Promise.all([
      service.create({ kind: 'AC', name: 'Fictional family one' }),
      service.create({ kind: 'AC', name: 'Fictional family two' })
    ]);
    assert.deepEqual(families.map(family => family.id).sort(), ['AC1', 'AC2']);
    const [family, other] = families;
    const child = await service.create({ kind: 'ST', name: 'Fictional child', familyInternalId: family.internalId });
    const reset = await service.issueReset(family.internalId);
    const password = 'fictional family password';
    const uses = await Promise.allSettled([
      service.resetPassword({ ...reset, password }),
      service.resetPassword({ ...reset, password })
    ]);
    assert.equal(uses.filter(use => use.status === 'fulfilled').length, 1);
    assert.equal(uses.find(use => use.status === 'rejected').reason.status, 401);
    const login = await service.login({ id: family.id, password }, 'local-fixture');
    assert.deepEqual((await service.profile(login.token)).children, [child]);
    const docsUrl = 'http://' + host + '/v1/projects/' + projectId + '/databases/(default)/documents';
    for (const path of [
      'tossIdentityV2Records/' + family.internalId,
      'tossIdentityV2Numbers/' + family.id,
      'tossIdentityV2Attempts'
    ]) {
      const denied = await fetch(docsUrl + '/' + path);
      assert.equal(denied.status, 403);
    }
    const race = await Promise.allSettled([
      service.remove(family.internalId),
      service.create({ kind: 'ST', name: 'Concurrent child', familyInternalId: family.internalId })
    ]);
    assert.equal(race[0].status, 'fulfilled');
    assert.deepEqual(await service.list(), [other]);
    await assert.rejects(service.profile(login.token), { status: 401 });
    const replacement = await service.create({ kind: 'ST', name: 'Replacement', familyInternalId: other.internalId });
    assert.equal(replacement.id, child.id);
    assert.notEqual(replacement.internalId, child.internalId);
  } finally {
    await db.terminate();
    await deleteApp(app);
  }
});

test('new IDs reserve unmigrated school family numbers until their exact import', async () => {
  const app = initializeApp({ projectId: 'demo-toss-identity-allocation' }, 'allocation-fixture');
  const db = getFirestore(app);
  const ownerUid = 'fixture-owner';
  const snapshot = { academic: { familyRegistry: {
    parents: { AC1: { number: 'AC1', name: 'Existing fictional family' } },
    students: { ST1: { ad: 'ST1', account: 'AC1', name: 'Existing fictional child' } }
  }, sessions: [] } };
  try {
    const root = db.doc('advanceOwnerWorkspace/' + ownerUid);
    await root.set({ revision: 1, snapshot: JSON.stringify(snapshot) });
    const service = createIdentityService(db, new Set(), Date.now, ownerUid);
    const family = await service.create({ kind: 'AC', name: 'New fictional family' });
    const student = await service.create({ kind: 'ST', name: 'New fictional child', familyInternalId: family.internalId });
    assert.equal(family.id, 'AC2');
    assert.equal(student.id, 'ST2');
    const plan = await service.previewLegacyFamily('AC1');
    const imported = await service.importLegacyFamily(plan);
    assert.equal(imported.family.id, 'AC1');
    assert.equal(imported.children[0].id, 'ST1');
    assert.deepEqual(JSON.parse((await root.get()).data().snapshot), snapshot);
  } finally {
    await db.terminate();
    await deleteApp(app);
  }
});
