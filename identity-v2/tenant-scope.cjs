'use strict';

const schoolWords = Object.freeze(['one','two','three','four','five','six','seven','eight',
  'nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen']);
const schoolScopes = Object.freeze([
  Object.freeze({ schoolId: 'MASTER', projectId: 'advance-school-system-zwl-2026',
    accountGroup: 'zwl-1-7', origin: 'https://advance-school-system-zwl-2026.web.app' }),
  ...schoolWords.map((word, index) => Object.freeze({
    schoolId: 'S' + String(index + 1).padStart(2, '0'), projectId: 'toss-school-' + word,
    accountGroup: index < 7 ? 'zwl-1-7' : 'zwl-8-17', origin: 'https://toss-school-' + word + '.web.app'
  }))
]);

// Only the trusted runtime configuration selects the tenant; never accept any
// tenant identifier, Firebase project, owner UID or origin from the HTTP body.
function validateTenantConfig({ schoolId, projectId, accountGroup, origin, ownerUid }) {
  const tenant = schoolScopes.find(school => school.schoolId === schoolId);
  if (!tenant || tenant.projectId !== projectId || tenant.origin !== origin ||
      tenant.accountGroup !== accountGroup || typeof ownerUid !== 'string' ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(ownerUid)) {
    throw new Error('Invalid or mismatched school project configuration');
  }
  return Object.freeze({ ...tenant, ownerUid });
}

// Use only an explicitly supplied trusted configuration. The existing Master
// runtime is compatible with default Master scope; children never inherit it.
function configuredTenant(env) {
  const projectId = env.TOSS_IDENTITY_PROJECT;
  const isMaster = projectId === 'advance-school-system-zwl-2026';
  return validateTenantConfig({
    schoolId: env.TOSS_IDENTITY_SCHOOL_ID ?? (isMaster ? 'MASTER' : undefined),
    accountGroup: env.TOSS_IDENTITY_ACCOUNT_GROUP ?? (isMaster ? 'zwl-1-7' : undefined),
    projectId,
    origin: env.TOSS_IDENTITY_ORIGIN,
    ownerUid: env.TOSS_IDENTITY_OWNER_UID
  });
}
module.exports = { schoolScopes, validateTenantConfig, configuredTenant };
