'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { enrollmentIdentity } = require('./school-attendance.cjs');
const { deleteSchoolIdentity } = require('./school-deletion.cjs');

function fixture() {
  const family = { kind: 'AC', id: 'AC1', internalId: randomUUID(), name: 'First family' };
  const children = [1, 2].map(number => ({ kind: 'ST', id: 'ST' + number, internalId: randomUUID(),
    familyInternalId: family.internalId, name: 'First family student ' + number }));
  const snapshot = {
    school: { owner: 'Owner retained', theme: 'VIP', photo: 'data:image/jpeg;base64,/T1+AC1/' },
    employeeDirectory: { records: { O1: { id: 'O1', role: 'Owner', employeeId: 'EMP1', name: 'Owner retained' },
      T1: { id: 'T1', role: 'Teacher', employeeId: 'EMP2', name: 'Teacher' } },
      accepted: { 'visitor-1': { id: 'T1', type: 'Teacher' } } },
    academic: {
      familyRegistry: { nextAccount: 3, nextAdmission: 4,
        parents: { AC1: { number: 'AC1', name: family.name }, AC2: { number: 'AC2', name: 'Other family' } },
        students: Object.fromEntries([...children.map(child => [child.id, {
          ad: child.id, account: 'AC1', name: child.name, admissionDate: '2026-01-01'
        }]), ['ST3', { ad: 'ST3', account: 'AC2', name: 'Other student' }]]) },
      sessions: [{ id: '2026', start: '2026-01-01', end: '2026-12-31', classes: [{ id: 'class-a' }],
        familyAccounts: { AC1: { number: 'AC1', feeLedgerPayments: [{ receipt: { rows: [{ id: 'ST1' }] }, amount: 50000 }] },
          AC2: { number: 'AC2', feeLedgerPayments: [{ amount: 10000 }] } },
        familyEnrollments: { ST1: { account: 'AC1', classId: 'class-a', roll: 1 },
          ST2: { account: 'AC1', classId: 'class-a', roll: 2 }, ST3: { account: 'AC2', classId: 'class-a', roll: 3 } },
        yearResults: { ST1: [{ obtained: 80 }], ST2: [{ obtained: 90 }], ST3: [{ obtained: 100 }] },
        fridayExamResults: { '2026-12-04': { ST1: [{ obtained: 50 }], ST2: [{ obtained: 60 }], ST3: [{ obtained: 70 }] } },
        tossAttendance: { student: { ST1: { '2026-12-01': 'P' }, ST2: { '2026-12-01': 'A' }, ST3: { '2026-12-01': 'P' } },
          teacher: { T1: { '2026-12-01': { status: 'P' } }, O1: { '2026-12-01': { status: 'P' } } } },
        teacherMembership: { T1: { joiningDate: '2026-01-01' }, O1: { joiningDate: '2026-01-01' } },
        advanceTeacherPunchReceipts: { 'T1|2026-12-01': { status: 'applied' }, 'O1|2026-12-01': { status: 'applied' } },
        openingLedger: [{ account: 'AC1', source: 'previous', amountCents: 100 }, { account: 'AC2', amountCents: 200 }],
        transferLeaves: { parents: { AC1: { source: 'previous' } }, students: { ST1: { account: 'AC1', source: 'previous' } } }
      }]
    }
  };
  family.dashboardApproval = { sessionId: '2026', roster: children.map(child => child.internalId),
    attendance: children.map(child => enrollmentIdentity(snapshot, '2026', family.id, child.id)) };
  return { snapshot, family, children };
}

test('family permanent deletion removes financial and academic records while preserving unrelated data', () => {
  const { snapshot, family, children } = fixture();
  const before = structuredClone(snapshot);
  const cleaned = deleteSchoolIdentity(snapshot, family, children);
  assert.deepEqual(snapshot, before);
  assert.deepEqual(cleaned.school, before.school);
  assert.deepEqual(cleaned.employeeDirectory, before.employeeDirectory);
  assert.equal(cleaned.academic.familyRegistry.nextAccount, 3);
  assert.deepEqual(cleaned.academic.familyRegistry.parents, { AC2: before.academic.familyRegistry.parents.AC2 });
  assert.deepEqual(cleaned.academic.familyRegistry.students, { ST3: before.academic.familyRegistry.students.ST3 });
  const session = cleaned.academic.sessions[0];
  assert.deepEqual(session.familyAccounts, { AC2: before.academic.sessions[0].familyAccounts.AC2 });
  assert.deepEqual(session.familyEnrollments, { ST3: before.academic.sessions[0].familyEnrollments.ST3 });
  assert.deepEqual(session.yearResults, { ST3: [{ obtained: 100 }] });
  assert.deepEqual(session.fridayExamResults, { '2026-12-04': { ST3: [{ obtained: 70 }] } });
  assert.deepEqual(session.tossAttendance.student, { ST3: { '2026-12-01': 'P' } });
  assert.deepEqual(session.openingLedger, [{ account: 'AC2', amountCents: 200 }]);
  assert.deepEqual(session.transferLeaves, { parents: {}, students: {} });
});

test('student deletion requires its current family binding and preserves its family and sibling', () => {
  const { snapshot, family, children } = fixture();
  snapshot.academic.sessions[0].familyAccounts.AC1.feeLedgerPayments = [{ amount: 50000 }];
  const student = { ...children[0], schoolBinding: { familyId: family.id, sessionId: '2026',
    enrollmentIdentity: family.dashboardApproval.attendance[0] } };
  const cleaned = deleteSchoolIdentity(snapshot, student);
  assert.equal(cleaned.academic.familyRegistry.students.ST1, undefined);
  assert.deepEqual(cleaned.academic.familyRegistry.students.ST2, snapshot.academic.familyRegistry.students.ST2);
  assert.deepEqual(cleaned.academic.familyRegistry.parents, snapshot.academic.familyRegistry.parents);
  assert.deepEqual(cleaned.academic.sessions[0].familyAccounts, snapshot.academic.sessions[0].familyAccounts);
  assert.throws(() => deleteSchoolIdentity(snapshot, children[0]), /verified deletion binding/);
});

test('stale enrollment, missing child or unknown references reject the whole candidate', () => {
  const { snapshot, family, children } = fixture();
  assert.throws(() => deleteSchoolIdentity(snapshot, family, children.slice(1)), /complete verified student roster/);
  snapshot.academic.sessions[0].familyEnrollments.ST1.roll = 99;
  assert.throws(() => deleteSchoolIdentity(snapshot, family, children), /enrollment changed/);
  snapshot.academic.sessions[0].familyEnrollments.ST1.roll = 1;
  snapshot.academic.externalDiary = { 'class-a:ST1': { note: 'retained until separately mapped' } };
  const before = structuredClone(snapshot);
  assert.throws(() => deleteSchoolIdentity(snapshot, family, children), /outside the verified deletion fields/);
  assert.deepEqual(snapshot, before);
});

test('employee deletion verifies the legacy link and preserves Owner records and attendance', () => {
  const { snapshot } = fixture();
  const employee = { kind: 'EMP', id: 'EMP2', internalId: randomUUID(), name: 'Teacher',
    legacyAuth: { id: 'T1', role: 'Teacher', uid: 'teacher-uid', ownerUid: 'owner-uid' } };
  const cleaned = deleteSchoolIdentity(snapshot, employee);
  assert.deepEqual(cleaned.employeeDirectory.records, { O1: snapshot.employeeDirectory.records.O1 });
  assert.deepEqual(cleaned.employeeDirectory.accepted, {});
  assert.deepEqual(cleaned.academic.sessions[0].tossAttendance.teacher, { O1: snapshot.academic.sessions[0].tossAttendance.teacher.O1 });
  assert.deepEqual(cleaned.academic.sessions[0].teacherMembership, { O1: snapshot.academic.sessions[0].teacherMembership.O1 });
  assert.deepEqual(cleaned.academic.sessions[0].advanceTeacherPunchReceipts, { 'O1|2026-12-01': { status: 'applied' } });
  assert.throws(() => deleteSchoolIdentity(snapshot, { ...employee, id: 'EMP1', legacyAuth: {
    id: 'O1', role: 'Owner', uid: 'owner-uid', ownerUid: 'owner-uid' } }), /verified non-owner/);
  snapshot.academic.salaryRecord = { teacherId: 'T1', net: 500000 };
  assert.throws(() => deleteSchoolIdentity(snapshot, employee), /outside the verified deletion fields/);
});

test('new identities without any legacy references preserve the school workspace', () => {
  const { snapshot } = fixture();
  const fresh = { kind: 'AC', id: 'AC99', internalId: randomUUID(), name: 'New family' };
  const cleaned = deleteSchoolIdentity(snapshot, fresh);
  assert.notEqual(cleaned, snapshot);
  assert.deepEqual(cleaned, snapshot);
  const employee = { kind: 'EMP', id: 'EMP1', internalId: randomUUID(), name: 'New V2 employee' };
  assert.deepEqual(deleteSchoolIdentity(snapshot, employee), snapshot);
});

test('employee deletion anonymizes known fee actor metadata and preserves financial amounts', () => {
  const { snapshot } = fixture();
  const employee = { kind: 'EMP', id: 'EMP2', internalId: randomUUID(), name: 'Teacher',
    legacyAuth: { id: 'T1', role: 'Teacher', uid: 'teacher-uid', ownerUid: 'owner-uid' } };
  const account = snapshot.academic.sessions[0].familyAccounts.AC2;
  const actor = { by: 'EMP2', v2ActorInternalId: employee.internalId };
  const unrelatedActor = { by: 'Owner', v2ActorInternalId: randomUUID() };
  account.feeLedgerPayments = [
    { ...actor, amountCents: 5000, receipt: { receiptNo: 'fixture-receipt', delta: 5000 } },
    { ...unrelatedActor, amountCents: 1000 }
  ];
  account.feeLedgerLocks = { '2026-12': { at: 'fixture', by: 'EMP2' } };
  account.feeLedgerLockAudit = [{ at: 'fixture', by: 'T1', paymentDelta: -100, previousDiscount: 0 }];
  account.feeLedgerV2Requests = { request1: { payload: 'a'.repeat(64), result: {
    amountCents: 5000, receipt: { ...actor, receiptNo: 'fixture-receipt', balance: 25000 }
  } } };
  const before = structuredClone(snapshot);
  const cleaned = deleteSchoolIdentity(snapshot, employee);
  assert.deepEqual(snapshot, before);
  const fees = cleaned.academic.sessions[0].familyAccounts.AC2;
  assert.deepEqual(fees.feeLedgerPayments[0], {
    by: 'Deleted employee', amountCents: 5000, receipt: { receiptNo: 'fixture-receipt', delta: 5000 }
  });
  assert.deepEqual(fees.feeLedgerPayments[1], account.feeLedgerPayments[1]);
  assert.deepEqual(fees.feeLedgerLocks, { '2026-12': { at: 'fixture', by: 'Deleted employee' } });
  assert.deepEqual(fees.feeLedgerLockAudit, [{ at: 'fixture', by: 'Deleted employee', paymentDelta: -100, previousDiscount: 0 }]);
  assert.deepEqual(fees.feeLedgerV2Requests, { request1: { payload: 'a'.repeat(64), result: {
    amountCents: 5000, receipt: { by: 'Deleted employee', receiptNo: 'fixture-receipt', balance: 25000 }
  } } });
});

test('empty imported family can be deleted when its parent identity and complete empty roster agree', () => {
  const { snapshot, family, children } = fixture();
  const noChildren = deleteSchoolIdentity(snapshot, family, children);
  noChildren.academic.familyRegistry.parents.AC1 = { number: 'AC1', name: family.name };
  noChildren.academic.sessions[0].familyAccounts.AC1 = { number: 'AC1', balanceCents: 1500,
    feeLedgerPayments: [{ amountCents: 2500 }] };
  const row = { ...family };
  delete row.dashboardApproval;
  const cleaned = deleteSchoolIdentity(noChildren, row, []);
  assert.equal(cleaned.academic.familyRegistry.parents.AC1, undefined);
  assert.equal(cleaned.academic.sessions[0].familyAccounts.AC1, undefined);
  assert.deepEqual(cleaned.academic.familyRegistry.students, noChildren.academic.familyRegistry.students);
  assert.throws(() => deleteSchoolIdentity(noChildren, { ...row, name: 'Different family' }, []), /does not match the V2/);
});
