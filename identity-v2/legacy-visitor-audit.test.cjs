'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { reconcileLegacyVisitors } = require('./legacy-visitor-audit.cjs');

function fixture() {
  const projectId = 'demo-school-a';
  const email = name => 'visitor-account-' + name + '@' + projectId + '.firebaseapp.com';
  return { projectId, ownerUid: 'owner',
    users: [{ uid: 'owner', email: 'owner@example.test' }, { uid: 'v1', email: email('ab12') },
      { uid: 'v2', email: email('cd34') }],
    accounts: [], visitorLogins: { tv1: { alias: email('ab12') }, pv10: { alias: email('cd34') } },
    visitorProfiles: { tv1: { uid: 'v1' }, pv10: { uid: 'v2' } },
    visitorUids: { v1: { id: 'tv1' }, v2: { id: 'pv10' } } };
}
test('exact three-collection references match separate TV and PV and do not mutate inputs', () => {
  const inventory = fixture(), before = structuredClone(inventory);
  const result = reconcileLegacyVisitors(inventory);
  assert.deepEqual(result.report, { projectId: inventory.projectId, matched: 2, rejected: 0,
    teacherVisitors: 1, parentVisitors: 1 });
  assert.deepEqual(result.links, [{ id: 'TV1', uid: 'v1', role: 'Visitor' }, { id: 'PV10', uid: 'v2', role: 'Visitor' }]);
  assert.deepEqual(inventory, before);
});
test('cross-project aliases are rejected', () => {
  const inventory = fixture();
  inventory.projectId = 'demo-school-b';
  assert.equal(reconcileLegacyVisitors(inventory).report.matched, 0);
});
test('owner or staff UID cannot be treated as visitor', () => {
  const inventory = fixture();
  inventory.users[1].customClaims = { owner: true };
  inventory.accounts.push({ id: 'A1', uid: 'v2' });
  assert.equal(reconcileLegacyVisitors(inventory).report.matched, 0);
});
test('missing or conflicting mapping fails closed', () => {
  const inventory = fixture();
  delete inventory.visitorUids.v1;
  inventory.visitorUids.unknown = { id: 'pv10' };
  assert.equal(reconcileLegacyVisitors(inventory).report.rejected, 2);
});
test('duplicate alias and shared profile UID fail closed', () => {
  const inventory = fixture();
  inventory.visitorLogins.pv10.alias = inventory.visitorLogins.tv1.alias;
  inventory.visitorProfiles.pv10.uid = 'v1';
  assert.equal(reconcileLegacyVisitors(inventory).report.matched, 0);
});
test('unlinked records and absent Auth users are not considered matched', () => {
  const inventory = fixture();
  delete inventory.visitorProfiles.tv1;
  inventory.users.pop();
  assert.equal(reconcileLegacyVisitors(inventory).report.matched, 0);
});
test('incomplete inventory is not an empty successful audit', () => {
  const inventory = fixture();
  delete inventory.visitorProfiles;
  assert.throws(() => reconcileLegacyVisitors(inventory), /Incomplete/);
});
