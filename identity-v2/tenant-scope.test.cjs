'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { schoolScopes, validateTenantConfig, configuredTenant } = require('./tenant-scope.cjs');

test('18 distinct projects divide into independently verified account groups', () => {
  assert.equal(schoolScopes.length, 18);
  for (const key of ['schoolId','projectId','origin']) {
    assert.equal(new Set(schoolScopes.map(s => s[key])).size, 18);
  }
  assert.deepEqual(schoolScopes.filter(s => s.accountGroup === 'zwl-1-7').map(s => s.schoolId),
    ['MASTER','S01','S02','S03','S04','S05','S06','S07']);
  assert.deepEqual(schoolScopes.filter(s => s.accountGroup === 'zwl-8-17').map(s => s.schoolId),
    ['S08','S09','S10','S11','S12','S13','S14','S15','S16','S17']);
});
test('every school must match its project, origin and account group', () => {
  for (const school of schoolScopes) {
    const valid = { ...school, ownerUid: 'fixture-owner' };
    assert.deepEqual(validateTenantConfig(valid), valid);
    const other = schoolScopes.find(s => s.schoolId !== school.schoolId);
    for (const [key, value] of [['projectId', other.projectId], ['origin', other.origin],
      ['accountGroup', school.accountGroup === 'zwl-1-7' ? 'zwl-8-17' : 'zwl-1-7'],
      ['ownerUid', ''], ['schoolId','S18']]) {
      assert.throws(() => validateTenantConfig({ ...valid, [key]: value }), /mismatched/);
    }
  }
});
test('existing Master startup remains compatible while children require explicit scope', () => {
  const env = { TOSS_IDENTITY_PROJECT: schoolScopes[0].projectId,
    TOSS_IDENTITY_ORIGIN: schoolScopes[0].origin, TOSS_IDENTITY_OWNER_UID: 'fixture-owner' };
  assert.equal(configuredTenant(env).schoolId, 'MASTER');
  const child = schoolScopes[8];
  const next = { ...env, TOSS_IDENTITY_PROJECT: child.projectId, TOSS_IDENTITY_ORIGIN: child.origin };
  assert.throws(() => configuredTenant(next), /mismatched/);
  assert.equal(configuredTenant({ ...next, TOSS_IDENTITY_SCHOOL_ID: child.schoolId,
    TOSS_IDENTITY_ACCOUNT_GROUP: child.accountGroup }).schoolId, 'S08');
});
test('impostor domains and lookalike project names fail closed', () => {
  const valid = { ...schoolScopes[0], ownerUid: 'fixture-owner' };
  for (const origin of ['http://advance-school-system-zwl-2026.web.app','https://advance-school-system-zwl-2026.web.app.evil.test',
    valid.origin + '/', valid.origin + '?x=1']) {
    assert.throws(() => validateTenantConfig({ ...valid, origin }), /mismatched/);
  }
});
