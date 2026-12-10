'use strict';

const { enrollmentIdentity } = require('./school-attendance.cjs');
const { legacyFamily } = require('./family-migration.cjs');

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const accountId = /^AC[1-9][0-9]{0,8}$/;
const studentId = /^ST[1-9][0-9]{0,8}$/;
const employeeId = /^EMP[1-9][0-9]{0,8}$/;
const legacyStaffId = /^[ATE][1-9][0-9]{0,8}$/;
const staffRoles = { A: 'Admin', T: 'Teacher', E: 'Employee' };
const object = value => value && typeof value === 'object' && !Array.isArray(value);

function conflict(message) {
  const error = new Error(message);
  error.code = 'SCHOOL_DELETE_CONFLICT';
  throw error;
}

function containsReference(value, targets) {
  function textReference(text) {
    if (targets.has(text)) return true;
    if (/^data:[A-Za-z0-9.+/-]+;base64,[A-Za-z0-9+/]*={0,2}$/.test(text)) return false;
    const tokens = text.match(/(?:EMP|AC|ST|TV|PV|A|T|E|O)[1-9][0-9]{0,8}(?:-[FM])?/g) || [];
    return tokens.some(token => targets.has(token) && new RegExp('(^|[^A-Za-z0-9])' + token + '([^A-Za-z0-9]|$)').test(text));
  }
  if (typeof value === 'string') return textReference(value);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => textReference(key) || containsReference(child, targets));
}

function removeKey(dictionary, id) {
  if (dictionary === undefined || dictionary === null) return;
  if (!object(dictionary)) conflict('A school identity field has an unsupported shape');
  delete dictionary[id];
}

function studentBinding(snapshot, familyId, row, binding) {
  if (!accountId.test(familyId) || typeof binding?.sessionId !== 'string' || !binding.sessionId ||
      typeof binding.enrollmentIdentity !== 'string' ||
      enrollmentIdentity(snapshot, binding.sessionId, familyId, row.id) !== binding.enrollmentIdentity) {
    conflict('Student enrollment changed or has no verified deletion binding');
  }
  const student = snapshot.academic?.familyRegistry?.students?.[row.id];
  if (student?.ad !== row.id || student.account !== familyId ||
      typeof student.name !== 'string' || student.name.trim() !== row.name?.trim()) {
    conflict('Student registry does not match the V2 identity');
  }
  for (const session of snapshot.academic.sessions) {
    const enrollment = session.familyEnrollments?.[row.id];
    if (enrollment && enrollment.account !== familyId) conflict('Student has inconsistent historical family links');
    const leave = session.transferLeaves?.students?.[row.id];
    if (leave && leave.account !== familyId) conflict('Student transfer has an inconsistent family link');
  }
}

function purgeStudent(snapshot, id) {
  removeKey(snapshot.academic.familyRegistry.students, id);
  for (const session of snapshot.academic.sessions) {
    removeKey(session.familyEnrollments, id);
    removeKey(session.transferLeaves?.students, id);
    removeKey(session.tossAttendance?.student, id);
    removeKey(session.advanceAttendance?.student, id);
    removeKey(session.yearResults, id);
    if (session.fridayExamResults !== undefined && !object(session.fridayExamResults)) {
      conflict('Friday exam records have an unsupported shape');
    }
    for (const marks of Object.values(session.fridayExamResults || {})) removeKey(marks, id);
  }
}

function purgeFamily(snapshot, row, children) {
  const family = legacyFamily({ snapshot, revision: 0, sha256: '' }, row.id);
  if (!family || family.students.length !== children.length ||
      family.students.some(student => !children.some(child => child.id === student.id))) {
    conflict('Family deletion requires its complete verified student roster');
  }
  if (children.length === 0 && family.name !== row.name?.trim()) {
    conflict('Empty family registry does not match the V2 identity');
  }
  const approval = row.dashboardApproval;
  if (children.length > 0 && (!Array.isArray(approval?.roster) || !Array.isArray(approval.attendance) ||
      approval.roster.length !== children.length || approval.attendance.length !== children.length ||
      new Set(approval.roster).size !== children.length)) {
    conflict('Family deletion requires current school enrollment approval');
  }
  for (const child of children) {
    const index = approval.roster.indexOf(child.internalId);
    studentBinding(snapshot, row.id, child, {
      sessionId: approval.sessionId, enrollmentIdentity: approval.attendance[index]
    });
  }
  removeKey(snapshot.academic.familyRegistry.parents, row.id);
  for (const session of snapshot.academic.sessions) {
    removeKey(session.familyAccounts, row.id);
    removeKey(session.transferLeaves?.parents, row.id);
    if (session.openingLedger !== undefined) {
      if (!Array.isArray(session.openingLedger)) conflict('Opening ledger has an unsupported shape');
      session.openingLedger = session.openingLedger.filter(entry => entry?.account !== row.id);
    }
  }
  for (const child of children) purgeStudent(snapshot, child.id);
}

function anonymizeFeeActor(record, row) {
  if (!record || typeof record !== 'object') return;
  if (!Array.isArray(record)) {
    const exactActor = record.v2ActorInternalId === row.internalId;
    const legacyActor = record.v2ActorInternalId === undefined &&
      [row.id, row.legacyAuth.id].includes(record.by);
    if (exactActor || legacyActor) {
      record.by = 'Deleted employee';
      delete record.v2ActorInternalId;
    }
  }
  for (const child of Object.values(record)) anonymizeFeeActor(child, row);
}

function anonymizeSchoolFeeActors(session, row) {
  if (session.familyAccounts === undefined) return;
  if (!object(session.familyAccounts)) conflict('School family accounts have an unsupported shape');
  for (const account of Object.values(session.familyAccounts)) {
    if (!object(account)) conflict('A school fee account has an unsupported shape');
    const { feeLedgerPayments, feeLedgerLocks, feeLedgerLockAudit, feeLedgerV2Requests } = account;
    if ((feeLedgerPayments !== undefined && !Array.isArray(feeLedgerPayments)) ||
        (feeLedgerLocks !== undefined && !object(feeLedgerLocks)) ||
        (feeLedgerLockAudit !== undefined && !Array.isArray(feeLedgerLockAudit)) ||
        (feeLedgerV2Requests !== undefined && !object(feeLedgerV2Requests))) {
      conflict('Employee fee audit metadata has an unsupported shape');
    }
    for (const record of feeLedgerPayments || []) anonymizeFeeActor(record, row);
    for (const record of Object.values(feeLedgerLocks || {})) anonymizeFeeActor(record, row);
    for (const record of feeLedgerLockAudit || []) anonymizeFeeActor(record, row);
    for (const request of Object.values(feeLedgerV2Requests || {})) {
      if (object(request)) anonymizeFeeActor(request.result, row);
    }
  }
}

function purgeEmployee(snapshot, row) {
  const link = row.legacyAuth;
  const roleId = link?.id;
  const staff = snapshot.employeeDirectory?.records?.[roleId];
  if (!legacyStaffId.test(roleId || '') || !link.uid || !link.ownerUid || link.uid === link.ownerUid ||
      link.role !== staffRoles[roleId[0]] || staff?.id !== roleId || staff.role !== link.role ||
      (staff.employeeId && staff.employeeId !== row.id) ||
      typeof staff.name !== 'string' || staff.name.trim() !== row.name?.trim()) {
    conflict('Employee deletion requires its verified non-owner legacy identity');
  }
  removeKey(snapshot.employeeDirectory.records, roleId);
  const accepted = snapshot.employeeDirectory.accepted;
  if (accepted !== undefined && !object(accepted)) conflict('Employee application links have an unsupported shape');
  for (const [requestId, acceptedRecord] of Object.entries(accepted || {})) {
    if (acceptedRecord?.id === roleId && acceptedRecord.type === link.role) delete accepted[requestId];
  }
  for (const session of snapshot.academic?.sessions || []) {
    anonymizeSchoolFeeActors(session, row);
    removeKey(session.teacherMembership, roleId);
    removeKey(session.tossAttendance?.teacher, roleId);
    removeKey(session.advanceAttendance?.teacher, roleId);
    const punches = session.advanceTeacherPunchReceipts;
    if (punches !== undefined && !object(punches)) conflict('Employee punch receipts have an unsupported shape');
    for (const key of Object.keys(punches || {})) if (key.startsWith(roleId + '|')) delete punches[key];
  }
}

function deleteSchoolIdentity(snapshot, row, children = []) {
  if (!object(snapshot) || !object(row) || !uuid.test(row.internalId || '') ||
      !Array.isArray(children) || (row.kind !== 'AC' && children.length)) {
    conflict('Invalid school identity deletion request');
  }
  const patterns = { AC: accountId, ST: studentId, EMP: employeeId };
  if (!patterns[row.kind]?.test(row.id || '')) conflict('Unsupported school identity type');
  if (children.some(child => child?.kind !== 'ST' || !studentId.test(child.id || '') ||
      !uuid.test(child.internalId || '') || child.familyInternalId !== row.internalId) ||
      new Set(children.map(child => child.id)).size !== children.length ||
      new Set(children.map(child => child.internalId)).size !== children.length) {
    conflict('Family deletion contains inconsistent V2 children');
  }

  const targets = new Set([row.id, row.internalId, ...children.flatMap(child => [child.id, child.internalId])]);
  if (row.kind === 'AC') for (const suffix of ['-F', '-M']) targets.add(row.id + suffix);
  if (row.kind === 'EMP' && row.legacyAuth?.id) targets.add(row.legacyAuth.id);
  const candidate = structuredClone(snapshot);
  if (row.kind === 'EMP' && !row.legacyAuth) return candidate;
  const legacyPresent = containsReference(candidate, targets);
  if (!legacyPresent) return candidate;
  if (row.kind === 'EMP') {
    purgeEmployee(candidate, row);
  } else {
    if (!object(candidate.academic?.familyRegistry?.parents) || !object(candidate.academic.familyRegistry.students) ||
        !Array.isArray(candidate.academic.sessions)) conflict('School family registry is unavailable');
    if (row.kind === 'AC') purgeFamily(candidate, row, children);
    else {
      studentBinding(candidate, row.schoolBinding?.familyId, row, row.schoolBinding);
      purgeStudent(candidate, row.id);
    }
  }
  if (containsReference(candidate, targets)) conflict('Identity has references outside the verified deletion fields');
  return candidate;
}

module.exports = { deleteSchoolIdentity };
