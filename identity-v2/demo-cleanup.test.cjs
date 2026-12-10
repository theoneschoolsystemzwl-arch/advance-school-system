'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { prepareDemoCleanup } = require('./demo-cleanup.cjs');

function fixture() {
  const snapshot = {
    school: { name: 'School', owner: 'Retained', theme: { palette: 'green' } },
    employeeDirectory: { records: { E1: { name: 'Retained employee' } } },
    academic: {
      familyRegistry: {
        nextAccount: 3, nextAdmission: 3,
        parents: { AC1: { number: 'AC1', name: 'Verified fixture' }, AC2: { number: 'AC2', name: 'Original family' } },
        students: {
          ST1: { ad: 'ST1', account: 'AC1', name: 'Verified student' },
          ST2: { ad: 'ST2', account: 'AC2', name: 'Original student' }
        }
      },
      sessions: [{
        id: '2026', classes: [{ id: 'class-1' }], wizardSettings: { theme: 'custom' },
        familyAccounts: { AC1: { feeLedgerPayments: [] }, AC2: { feeLedgerPayments: [{ amount: 5000 }] } },
        familyEnrollments: { ST1: { account: 'AC1' }, ST2: { account: 'AC2' } },
        tossAttendance: { student: { ST1: { '2026-12-01': 'P' }, ST2: { '2026-12-01': 'A' } } },
        yearResults: { ST1: [{ score: 77 }], ST2: [{ score: 94 }] },
        fridayExamResults: { '2026-12-04': { ST1: [{ score: 83 }], ST2: [{ score: 75 }] } }
      }]
    }
  };
  const revision = 10;
  const projectId = 'demo-toss-cleanup';
  const manifest = () => ({ projectId, revision,
    workspaceSha256: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'),
    families: [{ id: 'AC1', students: ['ST1'] }] });
  return { snapshot, projectId, prepare(approved = manifest()) {
    return prepareDemoCleanup({ snapshot, revision, sha256: manifest().workspaceSha256 }, projectId, approved);
  } };
}

test('candidate removes only verified family records and preserves the source and school settings', () => {
  const { snapshot, prepare } = fixture();
  const original = structuredClone(snapshot);
  const { cleaned, removed } = prepare();
  assert.deepEqual(snapshot, original);
  assert.deepEqual(removed, { parents: 1, students: 1, sessionAccounts: 1, enrollments: 1, attendance: 1, exams: 2 });
  assert.deepEqual(cleaned.school, snapshot.school);
  assert.deepEqual(cleaned.employeeDirectory, snapshot.employeeDirectory);
  assert.equal(cleaned.academic.familyRegistry.nextAccount, 3);
  assert.deepEqual(cleaned.academic.familyRegistry.students, { ST2: snapshot.academic.familyRegistry.students.ST2 });
  const session = cleaned.academic.sessions[0];
  assert.deepEqual(session.familyAccounts, { AC2: snapshot.academic.sessions[0].familyAccounts.AC2 });
  assert.deepEqual(session.tossAttendance.student, { ST2: { '2026-12-01': 'A' } });
  assert.deepEqual(session.yearResults, { ST2: [{ score: 94 }] });
  assert.deepEqual(session.wizardSettings, snapshot.academic.sessions[0].wizardSettings);
});

test('candidate fails closed on stale approval, unknown references or payment evidence', () => {
  const { snapshot, prepare } = fixture();
  assert.throws(() => prepare(null), /verified demo manifest/);
  assert.throws(() => prepare({ projectId: 'another-school', revision: 10, families: [] }), /workspace revision/);
  snapshot.academic.sessions[0].familyAccounts.AC1.feeLedgerPayments.push({ amount: 100 });
  assert.throws(() => prepare(), /payment or receipt/);
  snapshot.academic.sessions[0].familyAccounts.AC1.feeLedgerPayments = [];
  snapshot.academic.sessions[0].externalReceiptIndex = { 'receipt:ST1': 'fixture' };
  assert.throws(() => prepare(), /outside the verified cleanup fields/);
});
