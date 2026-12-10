'use strict';

const { createHash } = require('node:crypto');
const { hasOwnerClaim, auditDemo } = require('./migration-audit.cjs');
const { reconcileLegacyVisitors } = require('./legacy-visitor-audit.cjs');

const roles = new Set(['Admin', 'Teacher', 'Employee', 'Visitor', 'Parent', 'Student']);
const ownerRole = role => typeof role === 'string' && role.toLowerCase() === 'owner';
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 128;
const array = value => Array.isArray(value);
const fail = message => { throw new Error(message); };
const hash = value => createHash('sha256').update(value).digest('hex');

// Pure read-only assessment. Exports are prepared by the authorized school owner.
// An approval is bound to the exact project, workspace revision and entire inventory.
// This deliberately cannot mutate Auth, Firestore, release settings or files.
function assessFreshStart(inventory, approval) {
  if (!inventory || !validId(inventory.projectId) || !validId(inventory.ownerUid) ||
      !Number.isSafeInteger(inventory.revision) || inventory.revision < 1 ||
      typeof inventory.snapshot !== 'string' || !array(inventory.users) || !array(inventory.accounts)) {
    fail('Incomplete school inventory');
  }
  const { projectId, ownerUid, revision, users } = inventory;
  const visitorAudit = inventory.legacyVisitors === undefined ? null : reconcileLegacyVisitors({
    ...inventory.legacyVisitors, projectId, ownerUid, users, accounts: inventory.accounts
  });
  const accounts = [...inventory.accounts, ...(visitorAudit?.links || [])];
  const snapshot = JSON.parse(inventory.snapshot);
  const workspaceSha256 = hash(inventory.snapshot);
  const seenUsers = new Map();
  const seenAccounts = new Set();
  const byUid = new Map();
  for (const user of users) {
    if (!validId(user?.uid) || seenUsers.has(user.uid)) fail('Invalid or duplicate Auth UID');
    if (user.customClaims != null && (typeof user.customClaims !== 'object' || array(user.customClaims))) {
      fail('Invalid Auth claims');
    }
    seenUsers.set(user.uid, user);
  }
  if (!seenUsers.has(ownerUid)) fail('Configured Owner missing from Auth');
  for (const account of accounts) {
    if (!validId(account?.id) || !validId(account.uid) || seenAccounts.has(account.id)) {
      fail('Invalid or duplicate account binding');
    }
    seenAccounts.add(account.id);
    const siblings = byUid.get(account.uid) || [];
    siblings.push(account);
    byUid.set(account.uid, siblings);
  }
  // Canonicalize key order so equivalent private inventories have the same digest.
  function canonical(value) {
    if (array(value)) return value.map(canonical);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort()
      .map(key => [key, canonical(value[key])]));
    return value;
  }
  const inventorySha256 = hash(JSON.stringify(canonical({
    projectId, ownerUid, revision, workspaceSha256,
    users: users.slice().sort((a, b) => a.uid.localeCompare(b.uid)),
    accounts: accounts.slice().sort((a, b) => a.id.localeCompare(b.id)),
    legacyVisitors: inventory.legacyVisitors ?? null
  })));
  const protectedUids = new Set([ownerUid]);
  for (const user of users) if (hasOwnerClaim(user.customClaims)) protectedUids.add(user.uid);
  for (const account of accounts) if (ownerRole(account.role)) protectedUids.add(account.uid);

  const result = { scope: 'auth-links-and-workspace-registries-only', projectId, revision, workspaceSha256, inventorySha256, owners: protectedUids.size,
    eligible: 0, unapproved: 0, unclassified: 0, ambiguous: 0, missingAuth: 0,
    approvedFamilies: 0, approvedStudents: 0, unapprovedFamilies: 0, unapprovedStudents: 0,
    unapprovedStaff: 0, visitorEvidence: visitorAudit ? visitorAudit.report : null,
    unresolvedVisitors: visitorAudit?.report.rejected ?? 0, inventoryApproved: false };
  const verified = new Map();
  if (approval) {
    if (approval.inventorySha256 !== inventorySha256 || approval.projectId !== projectId ||
        approval.revision !== revision || approval.workspaceSha256 !== workspaceSha256 ||
        !array(approval.accounts) || !array(approval.families)) fail('Approval is stale or belongs to another school');
    for (const row of approval.accounts) {
      if (!validId(row?.uid) || !validId(row.id) || !roles.has(row.role) ||
          verified.has(row.uid) || protectedUids.has(row.uid) || !seenUsers.has(row.uid)) {
        fail('Approval contains an invalid, duplicate or protected identity');
      }
      const links = byUid.get(row.uid) || [];
      if (links.length !== 1 || links[0].id !== row.id || links[0].role !== row.role) {
        fail('Approval does not match exact current account binding');
      }
      verified.set(row.uid, row);
    }
    const demo = auditDemo({ snapshot, revision, sha256: workspaceSha256 }, projectId, approval);
    result.approvedFamilies = demo.approvedFamilies;
    result.approvedStudents = demo.approvedStudents;
  }
  for (const user of users) {
    if (protectedUids.has(user.uid)) continue;
    const linked = byUid.get(user.uid) || [];
    if (!linked.length) result.unclassified++;
    else if (linked.length !== 1 || !roles.has(linked[0].role)) result.ambiguous++;
    else if (verified.has(user.uid)) result.eligible++;
    else result.unapproved++;
  }
  for (const uid of byUid.keys()) if (!seenUsers.has(uid)) result.missingAuth++;
  const familyRegistry = snapshot?.academic?.familyRegistry;
  const records = snapshot?.employeeDirectory?.records;
  const isMap = value => value && typeof value === 'object' && !array(value);
  if (!isMap(familyRegistry?.parents) || !isMap(familyRegistry?.students) || !isMap(records)) {
    fail('Incomplete workspace registries');
  }
  result.unapprovedFamilies = Object.keys(familyRegistry.parents).length - result.approvedFamilies;
  result.unapprovedStudents = Object.keys(familyRegistry.students).length - result.approvedStudents;
  for (const [id, row] of Object.entries(records)) {
    if (ownerRole(row?.role)) continue;
    if (![...verified.values()].some(item => item.id === id && item.role === row?.role &&
        (!row.uid || row.uid === item.uid))) result.unapprovedStaff++;
  }
  // This is not a deletion authorization: other collections, payment evidence,
  // current release, permissions and update gates require independent checks.
  result.inventoryApproved = Boolean(approval) && result.owners === 1 &&
    ['unapproved', 'unclassified', 'ambiguous', 'missingAuth', 'unapprovedFamilies',
      'unapprovedStudents', 'unapprovedStaff', 'unresolvedVisitors'].every(key => result[key] === 0);
  return result;
}

module.exports = { assessFreshStart };
