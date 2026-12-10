'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { auditAuth, auditDemo, readWorkspace } = require('./migration-audit.cjs');

test('inventory protects Owner UIDs and reports unresolved legacy identities', () => {
  const users = ['owner', 'staff', 'family', 'duplicate', 'unknown', 'other-owner'].map(uid => ({ uid }));
  const links = [
    { uid: 'staff', role: 'Employee' },
    { uid: 'family', role: 'Parent' },
    { uid: 'duplicate', role: 'Teacher' },
    { uid: 'duplicate', role: 'Employee' },
    { uid: 'absent', role: 'Visitor' },
    { uid: 'other-owner', role: 'Owner' },
    { uid: 'owner', role: 'Admin' }
  ];
  assert.deepEqual(auditAuth(users, links, 'owner'), {
    owners: 2, linkedNonOwners: 2, unclassified: 1, ambiguous: 1, linksWithoutAuth: 1
  });
  assert.throws(() => auditAuth(users, links, 'incorrect-owner'), /owner UID is absent/);
});

test('demo inventory requires an approved snapshot and exact family membership', () => {
  const workspace = {
    revision: 10, sha256: 'fixture',
    snapshot: { academic: { familyRegistry: {
      parents: { AC1: { name: 'Demo-looking fixture' }, AC2: { name: 'Separate fixture' } },
      students: { ST1: { account: 'AC1' }, ST2: { account: 'AC1' }, ST3: { account: 'AC2' } }
    } } }
  };
  const project = 'demo-toss-identity-v2';
  assert.deepEqual(auditDemo(workspace, project), {
    status: 'no-approved-manifest', approvedFamilies: 0, approvedStudents: 0
  });
  const manifest = { projectId: project, revision: 10, workspaceSha256: 'fixture',
    families: [{ id: 'AC1', students: ['ST2', 'ST1'] }] };
  assert.deepEqual(auditDemo(workspace, project, manifest), {
    status: 'matched-approved-manifest', approvedFamilies: 1, approvedStudents: 2
  });
  assert.throws(() => auditDemo(workspace, project, { ...manifest, revision: 9 }), /workspace revision/);
  assert.throws(() => auditDemo(workspace, 'another-project', manifest), /workspace revision/);
  assert.throws(() => auditDemo(workspace, project, {
    ...manifest, families: [{ id: 'AC1', students: ['ST1', 'ST3'] }]
  }), /exact linked students/);
});

test('legacy workspace formats reconstruct the same snapshot and detect damaged chunks', async () => {
  const parts = ['{"school":', '{"name":"Fictional"}}'];
  const sha256 = createHash('sha256').update(parts.join('')).digest('hex');
  const format3Ids = parts.map(part => 'g' + createHash('sha256').update(part).digest('hex').slice(0, 32) + '-0');
  const generation = 'g' + 'a'.repeat(32);
  const root = header => ({
    get: async () => ({ data: () => header }),
    collection: name => {
      assert.equal(name, 'chunks');
      return { doc: id => id };
    }
  });
  const db = values => ({ getAll: async (...refs) =>
    refs.map(id => ({ id, data: () => ({ content: values[id] }) })) });
  const data = ids => Object.fromEntries(ids.map((id, index) => [id, parts[index]]));
  const expected = { revision: 5, sha256, snapshot: { school: { name: 'Fictional' } } };
  assert.deepEqual(await readWorkspace(root({ revision: 5, snapshot: parts.join('') })), expected);
  assert.deepEqual(await readWorkspace(root({ revision: 5, format: 2, generation, chunkCount: 2 }),
    db(data([generation + '-0', generation + '-1']))), expected);
  const format3 = root({ revision: 5, format: 3, chunkIds: format3Ids });
  assert.deepEqual(await readWorkspace(format3, db(data(format3Ids))), expected);
  await assert.rejects(readWorkspace(format3, db({ ...data(format3Ids), [format3Ids[0]]: 'tampered' })),
    /invalid owner workspace chunk/);
});
