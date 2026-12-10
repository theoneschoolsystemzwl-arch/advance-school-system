'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { assessFreshStart } = require('./fresh-start-audit.cjs');

function fixture() {
  const inventory = { projectId: 'demo-school-a', ownerUid: 'owner', revision: 417,
    snapshot: JSON.stringify({ school: { theme: 'Ocean Blue' },
      academic: { familyRegistry: { parents: {}, students: {} }, sessions: [] },
      employeeDirectory: { records: { O1: { role: 'Owner' }, A1: { role: 'Admin' }, T1: { role: 'Teacher' } } } }),
    users: ['owner', 'a', 't', 'v'].map(uid => ({ uid, customClaims: {} })),
    accounts: [{ id: 'O1', uid: 'owner', role: 'Owner' }, { id: 'A1', uid: 'a', role: 'Admin' },
      { id: 'T1', uid: 't', role: 'Teacher' }, { id: 'TV1', uid: 'v', role: 'Visitor' }] };
  const report = assessFreshStart(inventory);
  const approval = { projectId: inventory.projectId, revision: inventory.revision,
    workspaceSha256: report.workspaceSha256, inventorySha256: report.inventorySha256,
    accounts: inventory.accounts.slice(1), families: [] };
  return { inventory, approval };
}

test('fresh start requires exact independent approval and does not mutate exports', () => {
  const { inventory, approval } = fixture();
  const before = structuredClone(inventory);
  assert.equal(assessFreshStart(inventory).unapproved, 3);
  const report = assessFreshStart(inventory, approval);
  assert.equal(report.eligible, 3);
  assert.equal(report.inventoryApproved, true);
  assert.deepEqual(inventory, before);
  assert.equal(JSON.stringify(report).includes('"uid"'), false);
});

test('a different school or changed inventory invalidates an approval', () => {
  const { inventory, approval } = fixture();
  assert.throws(() => assessFreshStart({ ...inventory, projectId: 'demo-school-b' }, approval), /stale/);
  inventory.revision++;
  assert.throws(() => assessFreshStart(inventory, approval), /stale/);
});

test('Owner UID and any Owner claim cannot be approved', () => {
  const { inventory, approval } = fixture();
  approval.accounts.push(inventory.accounts[0]);
  assert.throws(() => assessFreshStart(inventory, approval), /protected identity/);
  inventory.users[1].customClaims = { owner: true };
  assert.equal(assessFreshStart(inventory).owners, 2);
  approval.inventorySha256 = assessFreshStart(inventory).inventorySha256;
  assert.throws(() => assessFreshStart(inventory, approval), /protected identity/);
});

test('unclassified, ambiguous, unlinked Auth and unapproved staff never pass', () => {
  const { inventory } = fixture();
  inventory.users.push({ uid: 'unlinked' });
  inventory.accounts.push({ id: 'E1', uid: 'a', role: 'Employee' }, { id: 'E2', uid: 'absent', role: 'Employee' });
  const report = assessFreshStart(inventory);
  assert.equal(report.unclassified, 1);
  assert.equal(report.ambiguous, 1);
  assert.equal(report.missingAuth, 1);
  assert.equal(report.inventoryApproved, false);
});

test('partial approval preserves other employees and blocks readiness', () => {
  const { inventory, approval } = fixture();
  approval.accounts = approval.accounts.slice(0, 1);
  const report = assessFreshStart(inventory, approval);
  assert.equal(report.eligible, 1);
  assert.equal(report.unapprovedStaff, 1);
  assert.equal(report.inventoryApproved, false);
});

test('family approval must cover exact linked student records', () => {
  const { inventory, approval } = fixture();
  const snapshot = JSON.parse(inventory.snapshot);
  snapshot.academic.familyRegistry = { parents: { AC1: {} }, students: { ST1: { account: 'AC1' } } };
  inventory.snapshot = JSON.stringify(snapshot);
  const report = assessFreshStart(inventory);
  Object.assign(approval, { inventorySha256: report.inventorySha256, workspaceSha256: report.workspaceSha256 });
  assert.equal(assessFreshStart(inventory, approval).inventoryApproved, false);
  approval.families = [{ id: 'AC1', students: [] }];
  assert.throws(() => assessFreshStart(inventory, approval), /exact linked students/);
  approval.families[0].students.push('ST1');
  assert.equal(assessFreshStart(inventory, approval).inventoryApproved, true);
});

test('separate legacy visitor collections participate in manifest and unresolved links block approval', () => {
  const { inventory, approval } = fixture();
  inventory.accounts.pop();
  const alias = 'visitor-account-ab12@demo-school-a.firebaseapp.com';
  inventory.users.find(row => row.uid === 'v').email = alias;
  inventory.legacyVisitors = { visitorLogins: { tv1: { alias } },
    visitorProfiles: { tv1: { uid: 'v' } }, visitorUids: { v: { id: 'tv1' } } };
  let report = assessFreshStart(inventory);
  assert.equal(report.visitorEvidence.matched, 1);
  approval.inventorySha256 = report.inventorySha256;
  assert.equal(assessFreshStart(inventory, approval).inventoryApproved, true);
  inventory.legacyVisitors.visitorUids.unknown = { id: 'tv1' };
  assert.throws(() => assessFreshStart(inventory, approval), /stale/);
  report = assessFreshStart(inventory);
  assert.equal(report.unresolvedVisitors, 1);
  assert.equal(report.inventoryApproved, false);
});
