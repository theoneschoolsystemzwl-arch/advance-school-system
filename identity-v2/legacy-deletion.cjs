'use strict';

const { hasOwnerClaim } = require('./migration-audit.cjs');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const employeeRoles = { A: 'Admin', T: 'Teacher', E: 'Employee' };

class LegacyDeletionError extends Error {
  constructor(message) {
    super(message);
    this.code = 'LEGACY_DELETION_CONFLICT';
    this.status = 409;
  }
}

function requireBinding(condition, message) {
  if (!condition) throw new LegacyDeletionError(message);
}

function validUid(uid) {
  return typeof uid === 'string' && uid.length > 0 && uid.length <= 128;
}

function deletionScope(ownerUid, row) {
  const link = row?.legacyAuth;
  if (!link) return null;
  const family = row.kind === 'AC';
  const role = family ? 'Parent' : employeeRoles[link.id?.[0]];
  requireBinding(validUid(ownerUid) && uuid.test(row.internalId || '') &&
    (family ? /^AC[1-9][0-9]{0,8}$/.test(row.id || '') : row.kind === 'EMP' && /^EMP[1-9][0-9]{0,8}$/.test(row.id || '')) &&
    link.ownerUid === ownerUid && validUid(link.uid) && link.uid !== ownerUid &&
    (family ? link.id === row.id : /^[ATE][1-9][0-9]{0,8}$/.test(link.id || '')) &&
    role && link.role === role, 'Imported identity has an invalid legacy account binding');
  return { internalId: row.internalId, uid: link.uid, ownerUid, legacyId: link.id, role };
}

function sameMarker(value, scope) {
  return value?.internalId === scope.internalId && value.uid === scope.uid &&
    value.ownerUid === scope.ownerUid && value.legacyId === scope.legacyId && value.role === scope.role;
}

async function getNonOwner(auth, uid) {
  try {
    const user = await auth.getUser(uid);
    requireBinding(!hasOwnerClaim(user.customClaims), 'The legacy account carries an Owner claim');
    return user;
  } catch (error) {
    if (error.code === 'auth/user-not-found') return null;
    throw error;
  }
}

async function ignoreMissing(operation) {
  try {
    await operation();
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error;
  }
}

async function deleteLegacyIdentity(db, auth, ownerUid, row) {
  const scope = deletionScope(ownerUid, row);
  if (!scope) return { deleted: false };

  const records = db.collection('tossIdentityV2Records');
  const sourceRef = records.doc(scope.internalId);
  const aliasRef = db.collection('tossIdentityV2Numbers').doc(row.id);
  const accounts = db.collection('advanceSparkAccounts');
  const accountRef = accounts.doc(scope.legacyId);
  const directCollections = ['advanceRolePanels'];
  const recursiveCollections = row.kind === 'EMP'
    ? ['advanceClassGrants', 'advanceEmploymentPrivate', 'advanceTeacherPunches', 'advanceAnnualIncentive']
    : [];
  if (row.kind === 'AC') {
    directCollections.push('advanceFamilyDashboards', 'advanceFamilyProfileEdits', 'advanceDiaryFamilies');
  } else {
    directCollections.push('advanceSalaryAssessments', 'advanceMonthlyPayPolicies');
  }
  const directRefs = directCollections.map(name => db.collection(name).doc(scope.legacyId));
  const recursiveRefs = recursiveCollections.map(name => db.collection(name).doc(scope.legacyId));
  const scopeRefs = [...directRefs, ...recursiveRefs];

  async function verify(tx) {
    const snapshots = await tx.getAll(sourceRef, aliasRef, accountRef, ...scopeRefs);
    const [source, alias, account, ...projections] = snapshots;
    const current = source.data();
    const currentLink = current?.legacyAuth;
    requireBinding(source.exists && current.internalId === row.internalId && current.id === row.id &&
      current.kind === row.kind && alias.data()?.internalId === row.internalId &&
      currentLink?.id === scope.legacyId && currentLink.role === scope.role &&
      currentLink.uid === scope.uid && currentLink.ownerUid === ownerUid,
    'V2 identity changed during legacy deletion');
    const linkedAccounts = await tx.get(accounts.where('uid', '==', scope.uid));
    const linkedIdentities = await tx.get(records.where('legacyAuth.uid', '==', scope.uid));
    requireBinding(linkedIdentities.size === 1 && linkedIdentities.docs[0].id === row.internalId,
      'The legacy UID is shared by multiple V2 identities');
    if (account.exists) {
      const data = account.data();
      requireBinding(data.uid === scope.uid && data.role === scope.role &&
        linkedAccounts.size === 1 && linkedAccounts.docs[0].id === scope.legacyId &&
        (data.status === 'active' || (data.status === 'deleted' && sameMarker(data.identityV2Deletion, scope))),
      'Legacy account binding is shared, inactive or changed');
    } else {
      requireBinding(linkedAccounts.size === 0 && sameMarker(current.legacyAuthDeletion, scope),
        'The legacy account is absent without verified deletion progress');
    }
    for (const projection of projections) {
      if (!projection.exists) continue;
      const data = projection.data();
      const collection = projection.ref.parent.id;
      requireBinding((!Object.hasOwn(data, 'uid') || data.uid === scope.uid) &&
        (collection !== 'advanceRolePanels' || (data.uid === scope.uid && data.role === scope.role)) &&
        (collection !== 'advanceClassGrants' || data.uid === scope.uid),
      'A legacy dashboard belongs to another account');
    }
    return { account, projections };
  }

  // Validate Auth claims before blocking any legacy Firestore access.
  await getNonOwner(auth, scope.uid);
  await db.runTransaction(async tx => {
    const { account, projections } = await verify(tx);
    if (account.exists) tx.update(accountRef, { status: 'deleted', identityV2Deletion: scope });
    tx.update(sourceRef, { legacyAuthDeletion: scope });
    const grant = projections.find(projection => projection.ref.parent.id === 'advanceClassGrants');
    if (grant?.exists) tx.update(grant.ref, { enabled: false, identityV2Deletion: scope });
  });

  // Firestore now denies the old account before Auth tokens and the user are removed.
  if (await getNonOwner(auth, scope.uid)) {
    await ignoreMissing(() => auth.revokeRefreshTokens(scope.uid));
    await getNonOwner(auth, scope.uid);
    await ignoreMissing(() => auth.deleteUser(scope.uid));
  }

  // A missing Auth user is an expected retry state. The V2 deletion marker and
  // exact UID bindings remain mandatory until the V2 row is finally removed.
  for (const ref of recursiveRefs) {
    await db.runTransaction(async tx => { await verify(tx); }, { readOnly: true });
    await db.recursiveDelete(ref);
  }
  await db.runTransaction(async tx => {
    await verify(tx);
    for (const ref of directRefs) tx.delete(ref);
    tx.delete(accountRef);
  });
  return { deleted: true };
}

module.exports = { deleteLegacyIdentity, LegacyDeletionError };
