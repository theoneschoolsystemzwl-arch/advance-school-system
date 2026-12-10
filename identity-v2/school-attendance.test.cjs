'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { attendanceTarget, patchAttendance, enrollmentIdentity } = require('./school-attendance.cjs');

test('attendance applies canonical date, holiday and enrollment rules without changing fee data', () => {
  const student = { id: 'ST1', name: 'Fictional student' };
  const family = { id: 'AC1' };
  const session = {
    id: 'fictional', status: 'Active', start: '2026-01-01', end: '2026-12-31',
    holidays: [{ start: '2026-12-02', end: '2026-12-02' }],
    classes: [{ id: 'class-a' }], familyAccounts: { AC1: { balanceCents: 12000 } },
    familyEnrollments: { ST1: { account: 'AC1', classId: 'class-a', admissionDate: '2026-11-01' } },
    advanceAttendance: { student: { ST1: { '2026-12-01': 'A' } } }
  };
  const snapshot = { academic: { sessions: [session],
    familyRegistry: { students: { ST1: { account: 'AC1', name: student.name } } } } };
  const lookup = date => attendanceTarget(snapshot, family, student, session.id, date, new Date('2026-12-10T12:00:00Z'));
  const enrolled = enrollmentIdentity(snapshot, session.id, family.id, student.id);
  assert.equal(lookup('2026-12-01').mark, 'A');
  for (const date of ['2026-02-30', '2026-10-30', '2026-12-02', '2026-12-06', '2026-12-11']) {
    assert.equal(lookup(date), null, date);
  }
  patchAttendance(lookup('2026-12-01'), student.id, '2026-12-01', 'P');
  assert.equal(lookup('2026-12-01').mark, 'P');
  assert.equal(session.familyAccounts.AC1.balanceCents, 12000);
  assert.equal(enrollmentIdentity(snapshot, session.id, family.id, student.id), enrolled);
  session.familyEnrollments.ST1.classId = 'other-class';
  assert.notEqual(enrollmentIdentity(snapshot, session.id, family.id, student.id), enrolled);
  assert.equal(lookup('2026-12-01'), null);
});
