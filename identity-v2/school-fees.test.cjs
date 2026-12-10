'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { enrollmentIdentity } = require('./school-attendance.cjs');
const { readSchoolFees, readSchoolFeeDashboard, saveSchoolFees, parsePkrAmount } = require('./school-fees.cjs');

function fixture() {
  const family = { id: 'AC1', kind: 'AC', internalId: randomUUID(), name: 'Fictional family' };
  const students = [1, 2].map(number => ({
    id: 'ST' + number, kind: 'ST', internalId: randomUUID(), familyInternalId: family.internalId,
    name: 'Fictional child ' + number
  }));
  const actor = { id: 'EMP1', kind: 'EMP', internalId: randomUUID(), adminEqualToOwner: true };
  const parent = { number: 'AC1', previousBalanceCents: 0, profile: { name: family.name } };
  const registryStudents = Object.fromEntries(students.map(student => [student.id, {
    ad: student.id, account: family.id, name: student.name, admissionDate: '2026-01-01'
  }]));
  const enrollments = Object.fromEntries(students.map((student, index) => [student.id, {
    ad: student.id, account: family.id, classId: 'fictional-class', status: 'Active',
    admissionDate: '2026-01-01', feeReferences: { monthlyFee: index === 0 ? 100000 : 50000 }
  }]));
  const session = {
    id: 'fictional-2026', name: 'Fictional session', status: 'Active',
    start: '2026-01-01', end: '2026-03-31', classes: [{ id: 'fictional-class' }],
    familyAccounts: { AC1: parent, AC2: { number: 'AC2', fixture: 'preserved' } },
    familyEnrollments: enrollments, tossAttendance: { student: { ST1: { '2026-01-02': 'P' } } }
  };
  const snapshot = {
    school: { name: 'Fictional school', theme: 'retained-theme' },
    academic: {
      familyRegistry: { parents: { AC1: { number: 'AC1', name: family.name } }, students: registryStudents },
      sessions: [session]
    }
  };
  const approval = {
    sessionId: session.id, roster: students.map(student => student.internalId),
    attendance: students.map(student => enrollmentIdentity(snapshot, session.id, family.id, student.id))
  };
  const binding = { family, students, approval };
  const now = new Date('2026-01-10T12:00:00Z');
  const input = (values = {}) => ({
    monthKey: '2026-01', amountCents: 10000, discountCents: 1000,
    expected: readSchoolFees(snapshot, binding, '2026-01', now, actor).fingerprint,
    requestId: randomUUID(), ...values
  });
  return { snapshot, binding, parent, session, actor, now, input };
}

test('canonical fee allocation aggregates children, discounts and preserves unrelated workspace state', () => {
  const fixtureData = fixture();
  const { snapshot, binding, parent, session, actor, now, input } = fixtureData;
  const school = structuredClone(snapshot.school);
  const attendance = structuredClone(session.tossAttendance);
  const initial = readSchoolFees(snapshot, binding, '2026-01', now, actor);
  assert.equal(initial.row.tuitionFee, 150000);
  assert.equal(initial.row.balance, 150000);
  const request = input();
  const result = saveSchoolFees(snapshot, binding, request, actor, now);
  assert.equal(result.row.discount, 1000);
  assert.equal(result.row.balance, 139000);
  assert.equal(result.row.totalPaid, 10000);
  assert.equal(result.receipt.delta, 10000);
  assert.equal(result.receipt.paid, 10000);
  assert.equal(result.receipt.parent.accountNo, 'AC1');
  assert.equal(parent.feeLedgerPayments.length, 1);
  assert.deepEqual(snapshot.school, school);
  assert.deepEqual(session.tossAttendance, attendance);
  assert.deepEqual(session.familyAccounts.AC2, { number: 'AC2', fixture: 'preserved' });
  assert.equal(readSchoolFees(snapshot, binding, '2026-02', now, actor).row.previousDue, 139000);
});

test('payment retries return the saved receipt and reject reused IDs or stale views', () => {
  const { snapshot, binding, parent, actor, now, input } = fixture();
  const request = input();
  const result = saveSchoolFees(snapshot, binding, request, actor, now);
  const replay = saveSchoolFees(snapshot, binding, request, actor, now);
  assert.deepEqual(replay, { ...result, changed: false });
  assert.equal(parent.feeLedgerPayments.length, 1);
  assert.throws(() => saveSchoolFees(snapshot, binding, { ...request, amountCents: 15000 }, actor, now), {
    status: 409
  });
  assert.throws(() => saveSchoolFees(snapshot, binding, { ...request, requestId: randomUUID() }, actor, now), {
    status: 409
  });
  assert.equal(parent.feeLedgerPayments.length, 1);
});

test('advance carry and refunds use the canonical allocation and protect failed operations', () => {
  const { snapshot, binding, parent, actor, now, input } = fixture();
  const first = saveSchoolFees(snapshot, binding, input({ amountCents: 200000, discountCents: 0 }), actor, now);
  assert.equal(first.row.advance, 50000);
  assert.equal(first.row.balance, -50000);
  assert.equal(readSchoolFees(snapshot, binding, '2026-02', now, actor).row.previousDue, -50000);
  const refund = saveSchoolFees(snapshot, binding, input({ amountCents: -10000, discountCents: 0 }), actor, now);
  assert.equal(refund.row.advance, 40000);
  assert.equal(refund.row.balance, -40000);
  assert.equal(refund.receipt.receiptNo, first.receipt.receiptNo);
  assert.equal(refund.receipt.delta, -10000);
  const before = JSON.stringify(snapshot);
  assert.throws(() => saveSchoolFees(snapshot, binding, input({ amountCents: -300000 }), actor, now), { status: 400 });
  assert.equal(JSON.stringify(snapshot), before);
  assert.equal(parent.feeLedgerPayments.length, 2);
});

test('family binding rejects new internal identities, changed enrollments and malformed money', () => {
  const { snapshot, binding, parent, session, actor, now, input } = fixture();
  const request = input();
  const swapped = { ...binding, family: { ...binding.family, internalId: randomUUID() } };
  assert.throws(() => saveSchoolFees(snapshot, swapped, request, actor, now), { status: 409 });
  session.familyEnrollments.ST1.classId = 'another-class';
  assert.throws(() => readSchoolFees(snapshot, binding, '2026-01', now, actor), { status: 409 });
  session.familyEnrollments.ST1.classId = 'fictional-class';
  session.familyEnrollments.ST1.feeReferences.monthlyFee = 1.5;
  assert.throws(() => readSchoolFees(snapshot, binding, '2026-01', now, actor), { status: 409 });
  assert.equal(parent.feeLedgerPayments, undefined);
});

test('past saved months and future months follow the existing lock rules', () => {
  const { snapshot, binding, actor, now, input } = fixture();
  saveSchoolFees(snapshot, binding, input(), actor, now);
  const february = new Date('2026-02-10T00:00:00Z');
  const saved = readSchoolFees(snapshot, binding, '2026-01', february, actor);
  assert.equal(saved.lockedReason, 'Previous month locked');
  assert.throws(() => saveSchoolFees(snapshot, binding, input({ expected: saved.fingerprint }), actor, february), {
    status: 409
  });
  const correction = saveSchoolFees(snapshot, binding, input({
    expected: saved.fingerprint, correction: true, amountCents: -1000
  }), actor, february);
  assert.equal(correction.changed, true);
  assert.equal(readSchoolFees(snapshot, binding, '2026-03', february, actor).lockedReason, 'Future month locked');
});

test('PKR parsing uses exact paisa and validates range and decimal precision', () => {
  assert.equal(parsePkrAmount('1234.56'), 123456);
  assert.equal(parsePkrAmount('-0.01'), -1);
  assert.equal(parsePkrAmount('90071992547409.91'), Number.MAX_SAFE_INTEGER);
  for (const value of ['1.001', '1e3', '', ' 1', 'NaN', '90071992547409.92']) {
    assert.throws(() => parsePkrAmount(value), { status: 400 });
  }
});


test('family fee dashboard uses the current canonical balance and excludes private payment evidence', () => {
  const { snapshot, binding, parent, actor, now, input } = fixture();
  assert.deepEqual(readSchoolFeeDashboard(snapshot, binding)[0], {
    month: '2026-01', due: 150000, paid: 0, balance: 150000, discount: 0, advance: 0
  });
  saveSchoolFees(snapshot, binding, input({ amountCents: 20000, discountCents: 500 }), actor, now);
  assert.equal(parent.feeLedgerPayments.length, 1);
  const dashboard = readSchoolFeeDashboard(snapshot, binding);
  assert.deepEqual(dashboard[0], {
    month: '2026-01', due: 150000, paid: 20000, balance: 129500, discount: 500, advance: 0
  });
  assert.equal(dashboard[1].due, 279500);
  assert.equal(dashboard[1].balance, 279500);
  assert.equal(JSON.stringify(dashboard).includes(actor.internalId), false);
  assert.equal(JSON.stringify(dashboard).includes(parent.feeLedgerPayments[0].id), false);
  assert.deepEqual(Object.keys(dashboard[0]), ['month', 'due', 'paid', 'balance', 'discount', 'advance']);
  const newFamily = { ...binding, family: { ...binding.family, internalId: randomUUID() } };
  assert.throws(() => readSchoolFeeDashboard(snapshot, newFamily), { status: 409 });
});
