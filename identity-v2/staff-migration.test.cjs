'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { legacyEmployee } = require('./staff-migration.cjs');

test('legacy staff migration requires agreement between the directory, aliases and active Auth link', () => {
  const workspace = { sha256: 'fixture', revision: 1, snapshot: { employeeDirectory: { records: {
    T1: { id: 'T1', role: 'Teacher', employeeId: 'EMP2', name: 'Fictional teacher' }
  } } } };
  const registry = { ids: { O1: 'EMP1', T1: 'EMP2' } };
  const account = { uid: 'legacy-teacher', role: 'Teacher', status: 'active' };
  assert.equal(legacyEmployee(workspace, registry, account, 'T1', 'owner').id, 'EMP2');
  assert.equal(legacyEmployee(workspace, registry, account, 'O1', 'owner'), null);
  assert.equal(legacyEmployee(workspace, registry, { ...account, uid: 'owner' }, 'T1', 'owner'), null);
  assert.equal(legacyEmployee(workspace, registry, { ...account, status: 'blocked' }, 'T1', 'owner'), null);
  assert.equal(legacyEmployee(workspace, registry, { ...account, role: 'Admin' }, 'T1', 'owner'), null);
  assert.equal(legacyEmployee(workspace, { ids: { ...registry.ids, E1: 'EMP2' } }, account, 'T1', 'owner'), null);
});
