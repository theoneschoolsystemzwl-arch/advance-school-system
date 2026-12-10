'use strict';

const { randomUUID } = require('node:crypto');
const credentials = require('./credentials.cjs');
const { readWorkspace } = require('./migration-audit.cjs');
const { attendanceTarget, patchAttendance, publishAttendanceWorkspace, enrollmentIdentity, marks } = require('./school-attendance.cjs');
const { familyDashboard } = require('./family-dashboard.cjs');

const prefixes = new Set(['EMP', 'AC', 'ST', 'TV', 'PV']);
const visitor = kind => kind === 'TV' || kind === 'PV';
const lifetime = { reset: 30 * 60_000, session: 8 * 3600_000, visitor: 24 * 3600_000 };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const displayId = /^(EMP|AC|TV|PV)[1-9][0-9]{0,8}$/;
const recordId = /^(EMP|AC|ST|TV|PV)[1-9][0-9]{0,8}$/;
const recordPermissions = Object.freeze({
  EMP: 'employees.read', AC: 'families.read', ST: 'students.read',
  TV: 'visitors.read', PV: 'visitors.read'
});

class IdentityError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requireCondition(condition, status, message) {
  if (!condition) throw new IdentityError(status, message);
}

function summary(row) {
  const { internalId, id, kind, name, familyInternalId, expiresAt, designation, permissions, adminEqualToOwner } = row;
  return { internalId, id, kind, name, familyInternalId, expiresAt, designation, permissions, adminEqualToOwner };
}

function createIdentityService(db, allowedPermissions, clock = Date.now, ownerUid) {
  const records = db.collection('tossIdentityV2Records');
  const numbers = db.collection('tossIdentityV2Numbers');
  const attempts = db.collection('tossIdentityV2Attempts');
  const legacyFamilyDashboards = db.collection('advanceFamilyDashboards');
  const ownerWorkspace = ownerUid ? db.collection('advanceOwnerWorkspace').doc(ownerUid) : null;
  const get = async (tx, ref) => (await tx.get(ref)).data();

  function recordRef(internalId) {
    requireCondition(typeof internalId === 'string' && uuid.test(internalId), 400, 'Invalid internal ID');
    return records.doc(internalId);
  }

  async function rateLimit(key) {
    const ref = attempts.doc(credentials.hashToken(key));
    await db.runTransaction(async tx => {
      const previous = await get(tx, ref);
      const now = clock();
      const count = previous?.until > now ? previous.count : 0;
      requireCondition(count < 8, 429, 'Try again later');
      const until = count ? previous.until : now + 15 * 60_000;
      tx.set(ref, { count: count + 1, until, cleanupAt: new Date(until) });
    });
  }

  function requireActive(row) {
    requireCondition(row && (row.expiresAt === null || row.expiresAt > clock()), 401, 'Invalid or expired credentials');
  }

  async function linkedStudents(tx, family) {
    const snapshot = await tx.get(records.where('familyInternalId', '==', family.internalId));
    return snapshot.docs.map(doc => doc.data()).sort((a, b) => a.id.localeCompare(b.id));
  }

  async function prepareDashboard(tx, family) {
    const projection = await get(tx, legacyFamilyDashboards.doc(family.id));
    const prepared = familyDashboard(projection?.payload);
    requireCondition(prepared, 404, 'No compatible school dashboard has been published for this family');
    const students = await linkedStudents(tx, family);
    const projected = prepared.dashboard.children;
    requireCondition(students.length > 0 && students.length === projected.length &&
      students.every((student, index) => student.id === projected[index].id &&
        student.name.trim() === projected[index].name.trim()), 409, 'The V2 and school dashboard student rosters differ');
    const roster = students.map(student => student.internalId);
    const digest = credentials.hashToken(JSON.stringify([family.internalId, prepared.digest, roster]));
    return { dashboard: prepared.dashboard, digest, roster };
  }

  async function prepareDashboardApproval(tx, family) {
    const prepared = await prepareDashboard(tx, family);
    let attendance = [];
    if (ownerWorkspace) {
      const { snapshot } = await readWorkspace(ownerWorkspace, db, tx);
      attendance = prepared.dashboard.children.map(student =>
        enrollmentIdentity(snapshot, prepared.dashboard.sessionId, family.id, student.id));
    }
    return { ...prepared, attendance,
      reviewDigest: credentials.hashToken(JSON.stringify([prepared.digest, attendance])) };
  }

  return {
    async create({ kind, name, familyInternalId }) {
      requireCondition(prefixes.has(kind), 400, 'Invalid identity type');
      requireCondition(typeof name === 'string' && name.trim().length > 0 && name.length <= 160, 400, 'Invalid name');
      const internalId = randomUUID();
      return db.runTransaction(async tx => {
        const familyRef = kind === 'ST' ? recordRef(familyInternalId) : null;
        if (familyRef) {
          const family = await get(tx, familyRef);
          requireCondition(family?.kind === 'AC', 400, 'A valid family is required');
        }
        const allocator = numbers.doc('allocator-' + kind);
        const allocation = await get(tx, allocator);
        const used = await tx.get(numbers.where('kind', '==', kind));
        const occupied = new Set(used.docs.map(doc => doc.data().number));
        let number = 1;
        while (occupied.has(number)) number++;
        const id = kind + number;
        const row = {
          id, kind, internalId, name: name.trim(),
          familyInternalId: kind === 'ST' ? familyInternalId : null,
          expiresAt: visitor(kind) ? clock() + lifetime.visitor : null,
          designation: '', permissions: [], adminEqualToOwner: false,
          credential: null, reset: null, session: null
        };
        if (familyRef) tx.update(familyRef, { childrenUpdatedAt: clock() });
        tx.set(allocator, { revision: (allocation?.revision ?? 0) + 1 });
        tx.create(numbers.doc(id), { internalId, kind, number });
        tx.create(records.doc(internalId), row);
        return summary(row);
      });
    },

    async list() {
      const snapshot = await records.get();
      return snapshot.docs.map(doc => summary(doc.data()));
    },

    async setEmployeeAccess({ internalId, designation, permissions, adminEqualToOwner }) {
      requireCondition(typeof designation === 'string' && designation.length <= 100, 400, 'Invalid designation');
      requireCondition(Array.isArray(permissions) && permissions.length <= allowedPermissions.size &&
        permissions.every(permission => allowedPermissions.has(permission)), 400, 'Invalid permissions');
      requireCondition(typeof adminEqualToOwner === 'boolean', 400, 'Invalid administrative access');
      return db.runTransaction(async tx => {
        const ref = recordRef(internalId);
        const row = await get(tx, ref);
        requireCondition(row?.kind === 'EMP', 404, 'Employee not found');
        const changes = { designation: designation.trim(), permissions: [...new Set(permissions)], adminEqualToOwner };
        tx.update(ref, { ...changes, session: null });
        return summary({ ...row, ...changes });
      });
    },

    async remove(internalId) {
      return db.runTransaction(async tx => {
        const target = await get(tx, recordRef(internalId));
        requireCondition(target && prefixes.has(target.kind), 404, 'Identity not found');
        const children = target.kind === 'AC'
          ? (await tx.get(records.where('familyInternalId', '==', internalId))).docs.map(doc => doc.data())
          : [];
        const deleted = [target, ...children];
        requireCondition(deleted.length <= 250, 409, 'Family exceeds transaction capacity');
        for (const row of deleted) {
          tx.delete(records.doc(row.internalId));
          tx.delete(numbers.doc(row.id));
        }
        return deleted.map(summary);
      });
    },

    async issueReset(internalId) {
      const token = credentials.newToken();
      await db.runTransaction(async tx => {
        const ref = recordRef(internalId);
        const row = await get(tx, ref);
        requireActive(row);
        requireCondition(row.kind !== 'ST', 400, 'Students use their family login');
        tx.update(ref, { reset: { digest: credentials.hashToken(token), until: clock() + lifetime.reset }, session: null });
      });
      return { internalId, token };
    },

    async resetPassword({ internalId, token, password }) {
      requireCondition(credentials.validToken(token) && credentials.validPassword(password), 400, 'Invalid token or password');
      const ref = recordRef(internalId);
      const digest = credentials.hashToken(token);
      const checkReset = row => {
        requireActive(row);
        requireCondition(row.reset?.digest === digest && row.reset.until > clock(), 401, 'Invalid or expired reset link');
      };
      checkReset((await ref.get()).data());
      const credential = await credentials.hashPassword(password);
      await db.runTransaction(async tx => {
        checkReset(await get(tx, ref));
        tx.update(ref, { credential, reset: null, session: null });
      });
    },

    async login({ id, password }, clientKey) {
      requireCondition(typeof id === 'string' && displayId.test(id) && credentials.validPassword(password), 401, 'Invalid or expired credentials');
      await rateLimit('client:' + clientKey);
      await rateLimit('login:' + id);
      const alias = (await numbers.doc(id).get()).data();
      const ref = alias && records.doc(alias.internalId);
      const row = ref && (await ref.get()).data();
      const credential = row?.credential;
      const passwordMatches = await credentials.verifyPassword(password, credential);
      requireCondition(passwordMatches, 401, 'Invalid or expired credentials');
      const token = credentials.newToken();
      const user = await db.runTransaction(async tx => {
        const current = await get(tx, ref);
        requireActive(current);
        requireCondition(current.credential?.digest === credential.digest && !current.reset, 401, 'Invalid or expired credentials');
        const until = Math.min(clock() + lifetime.session, current.expiresAt ?? Infinity);
        tx.update(ref, { session: { digest: credentials.hashToken(token), until } });
        return summary(current);
      });
      return { user, token: user.internalId + '.' + token };
    },

    async withSession(session, operation) {
      const [internalId, token, extra] = typeof session === 'string' ? session.split('.') : [];
      requireCondition(!extra && uuid.test(internalId) && credentials.validToken(token), 401, 'Invalid session');
      const ref = recordRef(internalId);
      return db.runTransaction(async tx => {
        const row = await get(tx, ref);
        requireActive(row);
        requireCondition(row.session?.digest === credentials.hashToken(token) && row.session.until > clock(), 401, 'Invalid session');
        return operation(tx, ref, row);
      });
    },

    async previewFamilyDashboard(internalId) {
      return db.runTransaction(async tx => {
        const family = await get(tx, recordRef(internalId));
        requireCondition(family?.kind === 'AC', 404, 'Family not found');
        const { dashboard, reviewDigest } = await prepareDashboardApproval(tx, family);
        return { id: family.id, name: family.name, dashboard, digest: reviewDigest };
      });
    },

    async approveFamilyDashboard({ internalId, digest }) {
      requireCondition(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest), 400, 'Invalid dashboard fingerprint');
      return db.runTransaction(async tx => {
        const ref = recordRef(internalId);
        const family = await get(tx, ref);
        requireCondition(family?.kind === 'AC', 404, 'Family not found');
        const prepared = await prepareDashboardApproval(tx, family);
        requireCondition(prepared.reviewDigest === digest, 409, 'School dashboard changed; review the new version');
        tx.update(ref, { dashboardApproval: { digest: prepared.digest, roster: prepared.roster,
          sessionId: prepared.dashboard.sessionId, attendance: prepared.attendance } });
        return { ok: true };
      });
    },

    async readFamilyDashboard(session) {
      return this.withSession(session, async (tx, _ref, family) => {
        requireCondition(family.kind === 'AC', 403, 'Family session required');
        const approval = family.dashboardApproval;
        requireCondition(approval, 404, 'School dashboard is awaiting Owner review');
        const prepared = await prepareDashboard(tx, family);
        requireCondition(prepared.digest === approval.digest &&
          JSON.stringify(prepared.roster) === JSON.stringify(approval.roster),
        409, 'School dashboard changed and is awaiting Owner review');
        return prepared.dashboard;
      });
    },

    async schoolAttendance(session, input, write = false) {
      const { id, date, expected, mark } = input;
      requireCondition(typeof id === 'string' && /^ST[1-9][0-9]{0,8}$/.test(id) &&
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        (!write || (marks.has(expected) && marks.has(mark))), 400, 'Invalid attendance request');
      requireCondition(ownerWorkspace, 503, 'School workspace is unavailable');
      return this.withSession(session, async (tx, _ref, actor) => {
        requireCondition(actor.kind === 'EMP' &&
          (actor.adminEqualToOwner === true || actor.permissions.some(permission =>
            permission.startsWith('attendance.write:') && allowedPermissions.has(permission))),
        403, 'Attendance access denied');
        const alias = await get(tx, numbers.doc(id));
        const student = alias && await get(tx, recordRef(alias.internalId));
        requireCondition(student?.kind === 'ST' && student.id === id, 404, 'Student not found');
        const family = await get(tx, recordRef(student.familyInternalId));
        const approval = family?.dashboardApproval;
        const rosterIndex = approval?.roster.indexOf(student.internalId) ?? -1;
        const approvedEnrollment = approval?.attendance?.[rosterIndex];
        requireCondition(family?.kind === 'AC' && approval?.sessionId && approvedEnrollment,
          409, 'The student enrollment needs Owner review');
        const workspace = await readWorkspace(ownerWorkspace, db, tx);
        requireCondition(enrollmentIdentity(workspace.snapshot, approval.sessionId, family.id, id) === approvedEnrollment,
          409, 'The student enrollment changed; Owner review is required');
        const now = new Date(clock());
        const target = attendanceTarget(workspace.snapshot, family, student, approval.sessionId, date, now);
        requireCondition(target, 409, 'Student, class or date is not editable in the linked school session');
        const permission = 'attendance.write:' + target.classId;
        requireCondition(actor.adminEqualToOwner === true ||
          (allowedPermissions.has(permission) && actor.permissions.includes(permission)), 403, 'Class access denied');
        if (!write || target.mark === mark) return { id, date, mark: target.mark };
        requireCondition(target.mark === expected, 409, 'Attendance changed elsewhere; reload before saving');
        patchAttendance(target, id, date, mark);
        await publishAttendanceWorkspace(tx, ownerWorkspace, workspace, now);
        return { id, date, mark };
      });
    },

    async readSchoolRecord(session, id) {
      const match = typeof id === 'string' && recordId.exec(id);
      requireCondition(match, 400, 'Invalid school record ID');
      const kind = match[1];
      return this.withSession(session, async (tx, _ref, actor) => {
        const permission = recordPermissions[kind];
        const employeeAccess = actor.kind === 'EMP' && (actor.adminEqualToOwner === true ||
          (allowedPermissions.has(permission) && actor.permissions.includes(permission)));
        const familyAccess = actor.kind === 'AC' && kind === 'ST';
        requireCondition(employeeAccess || familyAccess, 403, 'Record access denied');

        const alias = await get(tx, numbers.doc(id));
        const target = alias && await get(tx, recordRef(alias.internalId));
        requireCondition(target?.id === id && target.kind === kind &&
          (!familyAccess || target.familyInternalId === actor.internalId), 404, 'School record not found');
        return {
          id: target.id, kind: target.kind, name: target.name,
          designation: target.designation, expiresAt: target.expiresAt
        };
      });
    },

    async profile(session) {
      return this.withSession(session, async (tx, _ref, row) => {
        const children = row.kind === 'AC'
          ? (await tx.get(records.where('familyInternalId', '==', row.internalId))).docs.map(doc => summary(doc.data()))
          : [];
        return { user: summary(row), children };
      });
    },

    async logout(session) {
      await this.withSession(session, (tx, ref) => tx.update(ref, { session: null }));
    }
  };
}

module.exports = { createIdentityService, IdentityError, schoolRecordPermissions: Object.values(recordPermissions) };
