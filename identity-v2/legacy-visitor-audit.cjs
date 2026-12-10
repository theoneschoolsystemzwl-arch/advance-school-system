'use strict';

const { hasOwnerClaim } = require('./migration-audit.cjs');

const visitorId = /^(tv|pv)[1-9][0-9]{0,8}$/;
const validUid = uid => typeof uid === 'string' && uid.length > 0 && uid.length <= 128;
const map = value => value && typeof value === 'object' && !Array.isArray(value);

// Read-only: reconcile the three existing visitor collections against Auth.
// All four inputs must be complete exports of the same project, read by an
// authorized inventory process. Missing or ambiguous references never qualify.
function reconcileLegacyVisitors({ projectId, ownerUid, users, accounts, visitorLogins, visitorProfiles, visitorUids }) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId || '') || !validUid(ownerUid) ||
      !Array.isArray(users) || !Array.isArray(accounts) ||
      ![visitorLogins, visitorProfiles, visitorUids].every(map)) {
    throw new Error('Incomplete visitor inventory');
  }
  const userMap = new Map();
  const aliasCounts = new Map();
  const staffUids = new Set(accounts.map(row => row.uid));
  for (const user of users) {
    if (!validUid(user?.uid) || userMap.has(user.uid)) throw new Error('Invalid or duplicate Auth UID');
    userMap.set(user.uid, user);
    const email = typeof user.email === 'string' ? user.email.toLowerCase() : '';
    if (email) aliasCounts.set(email, (aliasCounts.get(email) || 0) + 1);
  }
  if (!userMap.has(ownerUid)) throw new Error('Configured Owner missing');
  const ids = new Set([...Object.keys(visitorLogins), ...Object.keys(visitorProfiles),
    ...Object.values(visitorUids).map(row => row?.id)]);
  const linkCounts = new Map();
  const profileCounts = new Map();
  for (const row of Object.values(visitorUids)) {
    linkCounts.set(row?.id, (linkCounts.get(row?.id) || 0) + 1);
  }
  for (const row of Object.values(visitorProfiles)) {
    profileCounts.set(row?.uid, (profileCounts.get(row?.uid) || 0) + 1);
  }
  const loginAliases = new Map();
  for (const row of Object.values(visitorLogins)) {
    const alias = typeof row?.alias === 'string' ? row.alias.toLowerCase() : '';
    loginAliases.set(alias, (loginAliases.get(alias) || 0) + 1);
  }
  const links = [];
  const rejected = [];
  for (const id of ids) {
    const profile = visitorProfiles[id];
    const login = visitorLogins[id];
    const uid = profile?.uid;
    const alias = typeof login?.alias === 'string' ? login.alias.toLowerCase() : '';
    const expectedDomain = '@' + projectId + '.firebaseapp.com';
    const user = userMap.get(uid);
    const valid = typeof id === 'string' && visitorId.test(id) && validUid(uid) &&
      user && uid !== ownerUid && !hasOwnerClaim(user.customClaims) && !staffUids.has(uid) &&
      visitorUids[uid]?.id === id && linkCounts.get(id) === 1 && profileCounts.get(uid) === 1 &&
      alias.endsWith(expectedDomain) && /^visitor-account-[a-f0-9]+$/.test(alias.slice(0, -expectedDomain.length)) &&
      typeof user.email === 'string' && user.email.toLowerCase() === alias && aliasCounts.get(alias) === 1 && loginAliases.get(alias) === 1;
    if (!valid) rejected.push(id);
    else links.push({ id: id.toUpperCase(), uid, role: 'Visitor' });
  }
  return { links, report: { projectId, matched: links.length, rejected: rejected.length,
    teacherVisitors: links.filter(row => row.id.startsWith('TV')).length,
    parentVisitors: links.filter(row => row.id.startsWith('PV')).length } };
}

module.exports = { reconcileLegacyVisitors };
