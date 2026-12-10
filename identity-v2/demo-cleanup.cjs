'use strict';

const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { auditDemo } = require('./migration-audit.cjs');
const { legacyFamily } = require('./family-migration.cjs');

const jsonObject = value => value && typeof value === 'object' && !Array.isArray(value);

function hasPaymentEvidence(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, item]) => {
    if (/payment|receipt|paid$|previousbalance|balancecarried/i.test(key) && item) {
      if (typeof item !== 'object' || Object.keys(item).length > 0) return true;
    }
    return hasPaymentEvidence(item);
  });
}

function hasUnreviewedReference(value, ids) {
  const containsId = text => (text.match(/\b(?:AC|ST)[1-9][0-9]{0,8}(?:-[FM])?\b/g) || [])
    .some(id => ids.has(id));
  if (typeof value === 'string') return containsId(value);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, item]) => containsId(key) || hasUnreviewedReference(item, ids));
}

function prepareDemoCleanup(workspace, projectId, approvedManifest) {
  if (!approvedManifest) throw new Error('Independently verified demo manifest is required');
  const verified = auditDemo(workspace, projectId, approvedManifest);
  if (verified.approvedFamilies === 0) throw new Error('The manifest has no approved demo families');
  if (!Array.isArray(workspace.snapshot.academic.sessions)) throw new Error('Invalid school session registry');

  for (const { id } of approvedManifest.families) {
    if (!legacyFamily(workspace, id)) throw new Error('Demo family has inconsistent school references');
  }

  const cleaned = structuredClone(workspace.snapshot);
  const { familyRegistry, sessions } = cleaned.academic;
  const families = new Set(approvedManifest.families.map(({ id }) => id));
  const students = new Set(approvedManifest.families.flatMap(({ students }) => students));
  const targets = new Set([...families, ...students,
    ...[...families].flatMap(id => [id + '-F', id + '-M'])]);

  const removed = { parents: 0, students: 0, sessionAccounts: 0, enrollments: 0, attendance: 0, exams: 0 };
  function remove(target, id, counter) {
    if (!jsonObject(target) || !Object.hasOwn(target, id)) return;
    if (hasPaymentEvidence(target[id])) throw new Error('A targeted record contains payment or receipt evidence');
    delete target[id];
    removed[counter]++;
  }

  for (const id of families) {
    remove(familyRegistry.parents, id, 'parents');
    for (const session of sessions) remove(session.familyAccounts, id, 'sessionAccounts');
  }
  for (const id of students) {
    remove(familyRegistry.students, id, 'students');
    for (const session of sessions) {
      remove(session.familyEnrollments, id, 'enrollments');
      remove(session.tossAttendance?.student, id, 'attendance');
      remove(session.advanceAttendance?.student, id, 'attendance');
      remove(session.yearResults, id, 'exams');
      for (const date of Object.values(session.fridayExamResults || {})) remove(date, id, 'exams');
    }
  }
  if (hasUnreviewedReference(cleaned, targets)) {
    throw new Error('A targeted ID has references outside the verified cleanup fields');
  }
  return { cleaned, removed };
}

function main() {
  const [projectId, snapshotPath, manifestPath, outputPath, ...extra] = process.argv.slice(2);
  if (!projectId || !snapshotPath || !manifestPath || extra.length) {
    throw new Error('Usage: node demo-cleanup.cjs PROJECT_ID SNAPSHOT_ENVELOPE APPROVED_MANIFEST [NEW_OUTPUT]');
  }
  const envelope = JSON.parse(readFileSync(snapshotPath, 'utf8'));
  const approved = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (envelope.projectId !== projectId || !Number.isSafeInteger(envelope.revision) || envelope.revision < 1 ||
      typeof envelope.snapshot !== 'string') throw new Error('Invalid or mismatched workspace export');
  const source = envelope.snapshot;
  const sha256 = createHash('sha256').update(source, 'utf8').digest('hex');
  const { cleaned, removed } = prepareDemoCleanup({
    snapshot: JSON.parse(source), revision: envelope.revision, sha256
  }, projectId, approved);
  if (outputPath) {
    writeFileSync(outputPath, JSON.stringify({
      projectId, sourceRevision: envelope.revision, sourceSha256: sha256, snapshot: JSON.stringify(cleaned)
    }), { flag: 'wx', mode: 0o600 });
  }
  console.log(JSON.stringify({ projectId, sourceRevision: envelope.revision, removed,
    mode: outputPath ? 'candidate-written' : 'dry-run' }, null, 2));
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.code ? 'Demo cleanup check failed (' + error.code + ')' : error.message);
    process.exitCode = 1;
  }
}

module.exports = { prepareDemoCleanup };
