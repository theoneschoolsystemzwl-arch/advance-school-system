'use strict';

const { createHash } = require('node:crypto');

const marks = new Set(['P', 'A', 'L', '']);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const classPattern = /^[A-Za-z0-9_-]{1,100}$/;
const schoolDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi',
  year: 'numeric', month: '2-digit', day: '2-digit' });

function enrollmentIdentity(snapshot, sessionId, familyId, studentId) {
  const session = snapshot.academic?.sessions?.find(row => row.id === sessionId);
  const enrollment = session?.familyEnrollments?.[studentId];
  const student = snapshot.academic?.familyRegistry?.students?.[studentId];
  if (!session?.familyAccounts?.[familyId] || enrollment?.account !== familyId || student?.account !== familyId) return null;
  const fields = [sessionId, familyId, studentId, enrollment.classId, enrollment.sectionId, enrollment.roll,
    enrollment.admissionDate, student.admissionDate, student.name, student.dob, student.birthFormNo];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

function attendanceTarget(snapshot, family, student, sessionId, date, now) {
  const session = snapshot.academic?.sessions?.find(row => row.id === sessionId);
  if (!session || session.status === 'Closed' || !session.familyAccounts?.[family.id] ||
      !datePattern.test(date) || date < session.start || date > session.end || date > schoolDate.format(now)) return null;
  const day = new Date(date + 'T12:00:00Z');
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date || day.getUTCDay() === 0 ||
      [...(session.holidays || []), ...Object.values(session.wizardSettings?.step2 || {})]
        .some(holiday => holiday?.start <= date && date <= holiday?.end)) return null;
  const enrollment = session.familyEnrollments?.[student.id];
  const legacy = snapshot.academic?.familyRegistry?.students?.[student.id];
  const name = enrollment?.profile?.name || legacy?.name;
  if (!enrollment || enrollment.account !== family.id || legacy?.account !== family.id ||
      typeof name !== 'string' || name.trim() !== student.name.trim() ||
      /^(leave|inactive|deleted|blocked)$/i.test(enrollment.status || '') ||
      (enrollment.admissionDate && date < enrollment.admissionDate) ||
      !classPattern.test(enrollment.classId || '')) return null;
  const schoolClass = session.classes?.find(row => row.id === enrollment.classId && row.active !== false);
  if (!schoolClass) return null;
  const current = session.tossAttendance?.student?.[student.id] || {};
  const old = session.advanceAttendance?.student?.[student.id]?.[date];
  const mark = Object.hasOwn(current, date) ? current[date] || '' : (marks.has(old) ? old : '');
  if (!marks.has(mark)) return null;
  return { session, classId: schoolClass.id, mark };
}

function patchAttendance(target, id, date, mark) {
  const session = target.session;
  session.tossAttendance ??= {};
  session.tossAttendance.student ??= {};
  session.tossAttendance.student[id] ??= {};
  session.tossAttendance.student[id][date] = mark;
}

function workspaceParts(text, rolling = true) {
  const parts = [];
  let start = 0, count = 0, hash = 0, next = 0;
  for (const point of text) {
    next += point.length;
    count++;
    hash = ((hash << 1) + Math.imul((point.codePointAt(0) ^ 0x9e3779b9) >>> 0, 0x85ebca6b)) >>> 0;
    if (count >= 200000 || (rolling && count >= 90000 && (hash & 65535) === 0)) {
      parts.push(text.slice(start, next));
      start = next;
      count = 0;
      hash = 0;
    }
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts;
}

async function publishAttendanceWorkspace(tx, ref, workspace, updatedAt) {
  const text = JSON.stringify(workspace.snapshot);
  const revision = workspace.revision + 1;
  if (Buffer.byteLength(text) <= 700000) {
    tx.set(ref, { snapshot: text, revision, updatedAt });
    return;
  }
  const rolling = workspaceParts(text);
  const parts = rolling.length <= 160 ? rolling : workspaceParts(text, false);
  if (parts.length < 1 || parts.length > 160) throw new Error('School workspace exceeds its capacity');
  const chunks = new Map();
  const ids = parts.map(content => {
    const id = 'g' + createHash('sha256').update(content).digest('hex').slice(0, 32) + '-0';
    if (chunks.has(id) && chunks.get(id) !== content) throw new Error('School workspace chunk mismatch');
    chunks.set(id, content);
    return id;
  });
  const pending = [...chunks];
  // Each immutable chunk commits separately so a large workspace cannot exceed
  // Firestore's 10 MiB transaction limit. The caller's transaction retains the
  // session and workspace reads and atomically publishes only the new manifest.
  for (let start = 0; start < pending.length; start += 8) {
    const results = await Promise.allSettled(pending.slice(start, start + 8).map(([id, content]) => {
      const chunkRef = ref.collection('chunks').doc(id);
      return ref.firestore.runTransaction(async chunkTx => {
        const previous = await chunkTx.get(chunkRef);
        if (previous.exists) {
          if (previous.data().content !== content) throw new Error('School workspace chunk mismatch');
          return;
        }
        chunkTx.create(chunkRef, { content, createdAt: updatedAt });
      });
    }));
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  }
  tx.set(ref, { format: 3, chunkIds: ids, revision, updatedAt });
}

module.exports = { attendanceTarget, patchAttendance, publishAttendanceWorkspace, enrollmentIdentity, marks };
