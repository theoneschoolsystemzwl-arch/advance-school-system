'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { deleteLegacyIdentity } = require('./legacy-deletion.cjs');

const internalId = '00000000-0000-4000-8000-000000000001';
const otherInternalId = '00000000-0000-4000-8000-000000000002';

function fixture(kind = 'EMP') {
  const ownerUid = 'owner';
  const legacyId = kind === 'EMP' ? 'T1' : 'AC1';
  const role = kind === 'EMP' ? 'Teacher' : 'Parent';
  const row = { internalId, kind, id: kind + '1',
    legacyAuth: { id: legacyId, role, uid: 'legacy-user', ownerUid } };
  const stored = new Map([
    ['tossIdentityV2Records/' + internalId, structuredClone(row)],
    ['tossIdentityV2Numbers/' + row.id, { internalId }],
    ['advanceSparkAccounts/' + legacyId, { uid: 'legacy-user', role, status: 'active' }],
    ['advanceRolePanels/' + legacyId, { uid: 'legacy-user', role, payload: 'private projection' }],
    ['advanceClassGrants/' + legacyId, { uid: 'legacy-user', enabled: true }],
    ['advanceClassGrants/' + legacyId + '/classes/class-a', { payload: 'private class' }],
    ['advanceClassGrants/' + legacyId + '/edits/edit-a', { value: 'private edit' }],
    ['advanceEmploymentPrivate/' + legacyId + '/records/agreement', { value: 'private agreement' }],
    ['advanceTeacherPunches/' + legacyId + '/days/2026-12-10', { value: 'private punch' }],
    ['advanceAnnualIncentive/' + legacyId + '/months/2026-12', { value: 'private month' }],
    ['advanceMonthlyPayPolicies/' + legacyId, { value: 'private policy' }],
    ['advanceSalaryAssessments/' + legacyId, { value: 'private salary' }],
    ['advanceSparkAccounts/T2', { uid: 'other-user', role: 'Teacher', status: 'active' }],
    ['advanceRolePanels/T2', { uid: 'other-user', role: 'Teacher', payload: 'other projection' }],
    ['advanceClassGrants/T2/classes/class-b', { payload: 'other class' }]
  ]);
  if (kind === 'AC') {
    for (const collection of ['advanceFamilyDashboards', 'advanceFamilyProfileEdits', 'advanceDiaryFamilies']) {
      stored.set(collection + '/' + legacyId, { payload: 'private family projection' });
    }
  }
  function ref(path) {
    const parts = path.split('/');
    return { path, id: parts.at(-1), parent: { id: parts.at(-2) } };
  }
  function snapshot(reference) {
    return { ref: reference, id: reference.id, exists: stored.has(reference.path),
      data: () => structuredClone(stored.get(reference.path)) };
  }
  function collection(name) {
    return {
      doc: id => ref(name + '/' + id),
      where: (field, operation, value) => {
        assert.equal(operation, '==');
        return { collection: name, field, value };
      }
    };
  }
  const mutations = [];
  const db = {
    collection,
    async runTransaction(operation) {
      const writes = [];
      const tx = {
        getAll: async (...refs) => refs.map(snapshot),
        get: async query => {
          const docs = [...stored.keys()].filter(path => {
            const parts = path.split('/');
            if (parts.length !== 2 || parts[0] !== query.collection) return false;
            const value = query.field.split('.').reduce((node, field) => node?.[field], stored.get(path));
            return value === query.value;
          }).map(path => snapshot(ref(path)));
          return { size: docs.length, docs };
        },
        update: (reference, value) => writes.push(() => {
          assert(stored.has(reference.path));
          stored.set(reference.path, { ...stored.get(reference.path), ...structuredClone(value) });
          mutations.push(reference.path);
        }),
        delete: reference => writes.push(() => {
          stored.delete(reference.path);
          mutations.push(reference.path);
        })
      };
      const result = await operation(tx);
      writes.forEach(write => write());
      return result;
    },
    async recursiveDelete(reference) {
      for (const path of [...stored.keys()]) {
        if (path === reference.path || path.startsWith(reference.path + '/')) {
          stored.delete(path);
          mutations.push(path);
        }
      }
    }
  };
  const users = new Map([
    ['owner', { uid: 'owner', customClaims: { role: 'Owner' } }],
    ['legacy-user', { uid: 'legacy-user' }],
    ['other-user', { uid: 'other-user' }]
  ]);
  const authActions = [];
  let deleteFailure = false;
  const auth = {
    getUser: async uid => {
      if (!users.has(uid)) throw Object.assign(new Error('Missing user'), { code: 'auth/user-not-found' });
      return structuredClone(users.get(uid));
    },
    revokeRefreshTokens: async uid => {
      assert.equal(stored.get('advanceSparkAccounts/' + legacyId).status, 'deleted');
      authActions.push('revoke:' + uid);
    },
    deleteUser: async uid => {
      if (deleteFailure) throw Object.assign(new Error('Transient Auth outage'), { code: 'auth/internal-error' });
      assert.equal(stored.get('advanceSparkAccounts/' + legacyId).status, 'deleted');
      authActions.push('delete:' + uid);
      users.delete(uid);
    }
  };
  return { row, db, auth, ownerUid, stored, users, mutations, authActions,
    failDelete: value => { deleteFailure = value; } };
}

test('legacy deletion fences access, deletes one Auth user and removes its scoped private records', async () => {
  const data = fixture();
  await deleteLegacyIdentity(data.db, data.auth, data.ownerUid, data.row);
  assert.deepEqual(data.authActions, ['revoke:legacy-user', 'delete:legacy-user']);
  assert(data.users.has('owner'));
  assert(data.users.has('other-user'));
  assert(!data.users.has('legacy-user'));
  assert(data.stored.has('tossIdentityV2Records/' + internalId));
  assert(!data.stored.has('advanceSparkAccounts/T1'));
  for (const path of data.stored.keys()) assert(!path.includes('/T1'), path);
  assert(data.stored.has('advanceClassGrants/T2/classes/class-b'));

  await deleteLegacyIdentity(data.db, data.auth, data.ownerUid, data.row);
  assert.deepEqual(data.authActions, ['revoke:legacy-user', 'delete:legacy-user']);
});

test('a partial Auth failure leaves blocked access and safely retries to completion', async () => {
  const data = fixture();
  data.failDelete(true);
  await assert.rejects(deleteLegacyIdentity(data.db, data.auth, data.ownerUid, data.row), /Transient Auth outage/);
  assert.equal(data.stored.get('advanceSparkAccounts/T1').status, 'deleted');
  assert.equal(data.stored.get('advanceClassGrants/T1').enabled, false);
  assert(data.users.has('legacy-user'));
  data.failDelete(false);
  await deleteLegacyIdentity(data.db, data.auth, data.ownerUid, data.row);
  assert(!data.users.has('legacy-user'));
  assert(!data.stored.has('advanceSparkAccounts/T1'));
});

test('shared legacy UIDs, shared V2 bindings, Owner claims and mismatched panels cause no mutation', async () => {
  const cases = [
    data => data.stored.set('advanceSparkAccounts/A2', { uid: 'legacy-user', role: 'Admin', status: 'active' }),
    data => data.stored.set('tossIdentityV2Records/' + otherInternalId,
      { internalId: otherInternalId, legacyAuth: { uid: 'legacy-user' } }),
    data => data.users.set('legacy-user', { uid: 'legacy-user', customClaims: { role: 'Owner' } }),
    data => data.stored.set('advanceRolePanels/T1', { uid: 'other-user', role: 'Teacher' }),
    data => { data.row.legacyAuth.uid = 'owner'; }
  ];
  for (const corrupt of cases) {
    const data = fixture();
    corrupt(data);
    await assert.rejects(deleteLegacyIdentity(data.db, data.auth, data.ownerUid, data.row));
    assert.equal(data.mutations.length, 0);
    assert.deepEqual(data.authActions, []);
    assert(data.users.has('owner'));
    assert(data.users.has('legacy-user'));
  }
});

test('missing Auth users remain retryable and AC cleanup removes the exact family projections', async () => {
  const data = fixture('AC');
  data.users.delete('legacy-user');
  await deleteLegacyIdentity(data.db, data.auth, data.ownerUid, data.row);
  assert(!data.stored.has('advanceSparkAccounts/AC1'));
  for (const collection of ['advanceFamilyDashboards', 'advanceFamilyProfileEdits', 'advanceDiaryFamilies']) {
    assert(!data.stored.has(collection + '/AC1'));
  }
  assert.deepEqual(data.authActions, []);
  await deleteLegacyIdentity(data.db, data.auth, data.ownerUid, data.row);
});

test('unmigrated V2 identities require no legacy Auth operation', async () => {
  const data = fixture();
  const result = await deleteLegacyIdentity(data.db, data.auth, data.ownerUid,
    { internalId, id: 'EMP1', kind: 'EMP' });
  assert.deepEqual(result, { deleted: false });
  assert.equal(data.mutations.length, 0);
  assert.deepEqual(data.authActions, []);
});
