'use strict';

const { randomUUID } = require('node:crypto');
const credentials = require('./credentials.cjs');
const { readWorkspace } = require('./migration-audit.cjs');
const { attendanceTarget, patchAttendance, publishAttendanceWorkspace, enrollmentIdentity, marks } = require('./school-attendance.cjs');
const { readSchoolFees, readSchoolFeeDashboard, saveSchoolFees, parsePkrAmount } = require('./school-fees.cjs');
const { deleteSchoolIdentity } = require('./school-deletion.cjs');
const { deleteLegacyIdentity } = require('./legacy-deletion.cjs');
const { legacyEmployee } = require('./staff-migration.cjs');
const { legacyFamily } = require('./family-migration.cjs');
const { familyDashboard } = require('./family-dashboard.cjs');

const employeeProfileFields = new Set(['fatherName', 'email', 'phone', 'cnic', 'dob', 'address',
  'qualification', 'experience', 'joiningDate', 'salary', 'hours', 'subject']);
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
  const { internalId, id, kind, name, familyInternalId, expiresAt, designation, permissions, adminEqualToOwner, profile } = row;
  return { internalId, id, kind, name, familyInternalId, expiresAt, designation, permissions, adminEqualToOwner, profile };
}

function createIdentityService(db, allowedPermissions, clock = Date.now, ownerUid, auth) {
  const records = db.collection('tossIdentityV2Records');
  const numbers = db.collection('tossIdentityV2Numbers');
  const attempts = db.collection('tossIdentityV2Attempts');
  const legacyFamilyDashboards = db.collection('advanceFamilyDashboards');
  const ownerWorkspace = ownerUid ? db.collection('advanceOwnerWorkspace').doc(ownerUid) : null;
  const staffRegistry = db.collection('advanceStaffRegistry').doc('identity');
  const legacyAccounts = db.collection('advanceSparkAccounts');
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
    requireCondition(row && !row.deleting && (row.expiresAt === null || row.expiresAt > clock()), 401, 'Invalid or expired credentials');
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

  function newRecord(kind, id, name, internalId, familyInternalId = null) {
    return { id, kind, internalId, name, familyInternalId,
      expiresAt: visitor(kind) ? clock() + lifetime.visitor : null,
      designation: '', permissions: [], adminEqualToOwner: false,
      credential: null, reset: null, session: null };
  }

  function verifiedLegacyLink(id, role, account) {
    if (account?.role !== role || account.status !== 'active' ||
        typeof account.uid !== 'string' || !account.uid || account.uid === ownerUid) return null;
    return { id, role, uid: account.uid, ownerUid };
  }

  async function legacyFamilyPlan(tx, id) {
    requireCondition(typeof id === 'string' && /^AC[1-9][0-9]{0,8}$/.test(id), 400, 'Invalid family ID');
    requireCondition(ownerWorkspace, 503, 'School workspace is unavailable');
    const plan = legacyFamily(await readWorkspace(ownerWorkspace, db, tx), id);
    requireCondition(plan, 409, 'Legacy family or student links could not be verified');
    requireCondition(plan.students.length <= 248, 409, 'Legacy family exceeds transaction capacity');
    const legacyAuth = verifiedLegacyLink(id, 'Parent', await get(tx, legacyAccounts.doc(id)));
    return { ...plan, legacyAuth, digest: credentials.hashToken(JSON.stringify([plan.digest, legacyAuth])) };
  }

  async function legacyEmployeePlan(tx, roleId) {
    requireCondition(typeof roleId === 'string' && /^[ATE][1-9][0-9]{0,8}$/.test(roleId), 400, 'Invalid legacy employee ID');
    requireCondition(ownerWorkspace, 503, 'School workspace is unavailable');
    const workspace = await readWorkspace(ownerWorkspace, db, tx);
    const registry = await get(tx, staffRegistry);
    const account = await get(tx, legacyAccounts.doc(roleId));
    const plan = legacyEmployee(workspace, registry, account, roleId, ownerUid);
    requireCondition(plan, 409, 'Legacy employee identity could not be verified');
    return { ...plan, legacyAuth: verifiedLegacyLink(roleId, plan.role, account) };
  }

  const attendancePermission = /^attendance\.write:([A-Za-z0-9_-]{1,100})$/;
  const permissionLabels = {
    'employees.read': 'View employees',
    'families.read': 'View families',
    'students.read': 'View students',
    'visitors.read': 'View visitors',
    'fees.write': 'Manage fees'
  };

  function configuredPermission(permission) {
    if (typeof permission !== 'string') return false;
    if (attendancePermission.test(permission)) {
      return allowedPermissions.has('attendance.write') || allowedPermissions.has(permission);
    }
    return permission !== 'attendance.write' && allowedPermissions.has(permission);
  }

  function attendanceOptions(snapshot) {
    const classes = new Map();
    for (const session of snapshot?.academic?.sessions || []) {
      if (['Closed', 'Historical'].includes(session.status)) continue;
      for (const schoolClass of session.classes || []) {
        const permission = 'attendance.write:' + schoolClass.id;
        if (schoolClass.active === false || !attendancePermission.test(permission) ||
            !configuredPermission(permission)) continue;
        const label = String(schoolClass.name || schoolClass.id) + ' · ' +
          String(session.name || session.year || session.id);
        const labels = classes.get(permission) || [];
        if (!labels.includes(label)) labels.push(label);
        classes.set(permission, labels);
      }
    }
    return [...classes].map(([id, labels]) => ({ id, label: 'Student attendance · ' + labels.join(' / ') }));
  }

  async function permissionWorkspace(tx) {
    if (!ownerWorkspace || !(await tx.get(ownerWorkspace)).exists) return null;
    return (await readWorkspace(ownerWorkspace, db, tx)).snapshot;
  }

  return {
    async create({ kind, name, familyInternalId, profile }) {
      requireCondition(prefixes.has(kind), 400, 'Invalid identity type');
      requireCondition(typeof name === 'string' && name.trim().length > 0 && name.length <= 160, 400, 'Invalid name');
      if (profile !== undefined) {
        requireCondition(kind === 'EMP' && profile && typeof profile === 'object' && !Array.isArray(profile) &&
          Object.entries(profile).every(([key, value]) => employeeProfileFields.has(key) &&
            typeof value === 'string' && value.length <= (key === 'address' || key === 'experience' ? 2000 : 300)),
        400, 'Invalid employee profile');
      }
      const internalId = randomUUID();
      return db.runTransaction(async tx => {
        const familyRef = kind === 'ST' ? recordRef(familyInternalId) : null;
        if (familyRef) {
          const family = await get(tx, familyRef);
          requireCondition(family?.kind === 'AC' && !family.deleting, 400, 'A valid family is required');
        }
        const allocator = numbers.doc('allocator-' + kind);
        const allocation = await get(tx, allocator);
        const used = await tx.get(numbers.where('kind', '==', kind));
        const occupied = new Set(used.docs.map(doc => doc.data().number));
        if (ownerWorkspace && ['AC', 'ST'].includes(kind)) {
          const root = await tx.get(ownerWorkspace);
          if (root.exists) {
            const { snapshot } = await readWorkspace(ownerWorkspace, db, tx);
            const registry = snapshot.academic?.familyRegistry || {};
            const legacyIds = Object.keys(kind === 'AC' ? registry.parents || {} : registry.students || {});
            for (const id of legacyIds) {
              if (new RegExp('^' + kind + '[1-9][0-9]{0,8}$').test(id)) occupied.add(Number(id.slice(2)));
            }
          }
        }
        let number = 1;
        while (occupied.has(number)) number++;
        const id = kind + number;
        const row = newRecord(kind, id, name.trim(), internalId, kind === 'ST' ? familyInternalId : null);
        if (kind === 'EMP') row.profile = Object.fromEntries(Object.entries(profile || {}).map(([key, value]) =>
          [key, value.trim()]));
        if (familyRef) tx.update(familyRef, { childrenUpdatedAt: clock() });
        tx.set(allocator, { revision: (allocation?.revision ?? 0) + 1 });
        tx.create(numbers.doc(id), { internalId, kind, number });
        tx.create(records.doc(internalId), row);
        return summary(row);
      });
    },

    // Public registration is restricted to temporary visitor accounts. Never accept
    // a designation, permission, existing ID, family link or owner credential.
    async registerVisitor({ kind, name, password }, clientKey) {
      requireCondition(visitor(kind), 400, 'Choose a visitor type');
      requireCondition(typeof name === 'string' && name.trim().length > 0 && name.length <= 160 &&
        credentials.validPassword(password), 400, 'Invalid visitor name or password');
      requireCondition(typeof clientKey === 'string' && clientKey.length > 0, 503, 'Registration unavailable');
      await rateLimit('visitor-registration:' + clientKey);
      const credential = await credentials.hashPassword(password);
      const internalId = randomUUID();
      return db.runTransaction(async tx => {
        const allocator = numbers.doc('allocator-' + kind);
        const allocation = await get(tx, allocator);
        const used = await tx.get(numbers.where('kind', '==', kind));
        // Bound the unauthenticated registration surface until the Owner removes expired records.
        requireCondition(used.docs.length < 1000, 429, 'Visitor registration temporarily unavailable');
        const occupied = new Set(used.docs.map(doc => doc.data().number));
        let number = 1;
        while (occupied.has(number)) number++;
        const id = kind + number;
        const row = newRecord(kind, id, name.trim(), internalId);
        row.credential = credential;
        tx.set(allocator, { revision: (allocation?.revision ?? 0) + 1 });
        tx.create(numbers.doc(id), { internalId, kind, number });
        tx.create(records.doc(internalId), row);
        return { id, expiresAt: row.expiresAt };
      });
    },

    async previewLegacyFamily(id) {
      return db.runTransaction(async tx => {
        const { legacyAuth, ...preview } = await legacyFamilyPlan(tx, id);
        return preview;
      });
    },

    async importLegacyFamily({ id, digest }) {
      requireCondition(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest), 400, 'Invalid import fingerprint');
      return db.runTransaction(async tx => {
        const plan = await legacyFamilyPlan(tx, id);
        requireCondition(plan.digest === digest, 409, 'Owner workspace changed; review the family again');
        const allocatorRefs = ['AC', 'ST'].map(kind => numbers.doc('allocator-' + kind));
        const ids = [id, ...plan.students.map(student => student.id)];
        const aliasRefs = ids.map(displayId => numbers.doc(displayId));
        const reads = await tx.getAll(...allocatorRefs, ...aliasRefs);
        const [familyAllocator, studentAllocator, ...aliases] = reads;
        requireCondition(aliases.every(alias => !alias.exists), 409, 'A family or student number already exists in V2');
        const family = newRecord('AC', id, plan.name, randomUUID());
        if (plan.legacyAuth) family.legacyAuth = plan.legacyAuth;
        family.importedFromLegacy = true;
        const children = plan.students.map(student => newRecord('ST', student.id, student.name, randomUUID(), family.internalId));
        for (const [index, row] of [family, ...children].entries()) {
          tx.create(aliasRefs[index], { internalId: row.internalId, kind: row.kind, number: Number(row.id.slice(2)) });
          tx.create(records.doc(row.internalId), row);
        }
        tx.set(allocatorRefs[0], { revision: (familyAllocator.data()?.revision ?? 0) + 1 });
        tx.set(allocatorRefs[1], { revision: (studentAllocator.data()?.revision ?? 0) + 1 });
        return { family: summary(family), children: children.map(summary) };
      });
    },

    async previewLegacyEmployee(roleId) {
      return db.runTransaction(async tx => {
        const { legacyAuth, ...preview } = await legacyEmployeePlan(tx, roleId);
        return preview;
      });
    },

    async importLegacyEmployee({ roleId, digest }) {
      requireCondition(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest), 400, 'Invalid import fingerprint');
      return db.runTransaction(async tx => {
        const plan = await legacyEmployeePlan(tx, roleId);
        requireCondition(plan.digest === digest, 409, 'Legacy employee changed; review the account again');
        const allocatorRef = numbers.doc('allocator-EMP');
        const aliasRef = numbers.doc(plan.id);
        const allocator = await get(tx, allocatorRef);
        requireCondition(!(await tx.get(aliasRef)).exists, 409, 'The employee number already exists in V2');
        const row = newRecord('EMP', plan.id, plan.name, randomUUID());
        row.designation = plan.role;
        row.legacyAuth = plan.legacyAuth;
        row.importedFromLegacy = true;
        tx.create(aliasRef, { internalId: row.internalId, kind: row.kind, number: Number(row.id.slice(3)) });
        tx.create(records.doc(row.internalId), row);
        tx.set(allocatorRef, { revision: (allocator?.revision ?? 0) + 1 });
        return summary(row);
      });
    },

    async list() {
      const snapshot = await records.get();
      return snapshot.docs.map(doc => summary(doc.data()));
    },

    async accessOptions() {
      return db.runTransaction(async tx => {
        const snapshot = await permissionWorkspace(tx);
        const permissions = Object.entries(permissionLabels)
          .filter(([id]) => allowedPermissions.has(id))
          .map(([id, label]) => ({ id, label }));
        permissions.push(...attendanceOptions(snapshot));
        return { permissions };
      }, { readOnly: true });
    },

    async setEmployeeAccess({ internalId, designation, permissions, adminEqualToOwner }) {
      requireCondition(typeof designation === 'string' && designation.length <= 100, 400, 'Invalid designation');
      requireCondition(Array.isArray(permissions) &&
        permissions.every(configuredPermission), 400, 'Invalid permissions');
      requireCondition(typeof adminEqualToOwner === 'boolean', 400, 'Invalid administrative access');
      return db.runTransaction(async tx => {
        const ref = recordRef(internalId);
        const row = await get(tx, ref);
        requireCondition(row?.kind === 'EMP' && !row.deleting, 404, 'Employee not found');
        const attendance = permissions.filter(permission => attendancePermission.test(permission));
        if (attendance.length) {
          const options = attendanceOptions(await permissionWorkspace(tx));
          const available = new Set(options.map(option => option.id));
          requireCondition(attendance.every(permission => available.has(permission)), 400,
            'Choose an active class from the current school workspace');
        }
        const changes = { designation: designation.trim(), permissions: [...new Set(permissions)], adminEqualToOwner };
        tx.update(ref, { ...changes, session: null, lastSuccessfulLoginAt: null });
        return summary({ ...row, ...changes });
      });
    },

    async remove(internalId) {
      const ref = recordRef(internalId);
      const target = await db.runTransaction(async tx => {
        const row = await get(tx, ref);
        requireCondition(row && prefixes.has(row.kind), 404, 'Identity not found');
        if (row.deleting) return row;
        const children = row.kind === 'AC' ? await linkedStudents(tx, row) : [];
        requireCondition(children.every(child => !child.deleting), 409, 'A child deletion is still in progress');
        let schoolBinding;
        if (row.kind === 'ST') {
          const family = await get(tx, recordRef(row.familyInternalId));
          requireCondition(!family?.deleting, 409, 'Family deletion is in progress');
          const approval = family?.dashboardApproval;
          const index = approval?.roster.indexOf(row.internalId) ?? -1;
          if (index >= 0) schoolBinding = { familyId: family.id, sessionId: approval.sessionId,
            enrollmentIdentity: approval.attendance?.[index] };
        }
        const boundRow = schoolBinding ? { ...row, schoolBinding } : row;
        if (ownerWorkspace && ['AC', 'ST', 'EMP'].includes(row.kind)) {
          const workspace = await readWorkspace(ownerWorkspace, db, tx);
          deleteSchoolIdentity(workspace.snapshot, boundRow, children);
        }
        const changes = { deleting: true, session: null, reset: null, lastSuccessfulLoginAt: null };
        if (schoolBinding) changes.schoolBinding = schoolBinding;
        tx.update(ref, changes);
        return { ...boundRow, ...changes };
      });
      if (target.legacyAuth) {
        requireCondition(auth, 503, 'Legacy authentication cleanup is unavailable');
        await deleteLegacyIdentity(db, auth, ownerUid, target);
      }
      if (ownerWorkspace && ['AC', 'ST', 'EMP'].includes(target.kind)) {
        await db.runTransaction(async tx => {
          const row = await get(tx, ref);
          if (!row || row.schoolDeleted) return;
          const children = row.kind === 'AC' ? await linkedStudents(tx, row) : [];
          const workspace = await readWorkspace(ownerWorkspace, db, tx);
          const candidate = deleteSchoolIdentity(workspace.snapshot, row, children);
          if (JSON.stringify(candidate) !== JSON.stringify(workspace.snapshot)) {
            await publishAttendanceWorkspace(tx, ownerWorkspace, { ...workspace, snapshot: candidate }, new Date(clock()));
          }
          tx.update(ref, { schoolDeleted: true });
        });
      }
      const removed = [];
      if (target.kind === 'AC') {
        let batch;
        do {
          batch = await db.runTransaction(async tx => {
            const family = await get(tx, ref);
            requireCondition(family?.deleting, 409, 'Family deletion changed');
            const children = (await tx.get(records.where('familyInternalId', '==', internalId).limit(200)))
              .docs.map(doc => doc.data());
            for (const child of children) {
              tx.delete(records.doc(child.internalId));
              tx.delete(numbers.doc(child.id));
            }
            return children.map(summary);
          });
          removed.push(...batch);
        } while (batch.length > 0);
      }
      await db.runTransaction(async tx => {
        const row = await get(tx, ref);
        if (!row) return;
        requireCondition(row.deleting, 409, 'Identity deletion changed');
        if (row.kind === 'ST') {
          const familyRef = recordRef(row.familyInternalId);
          const family = await get(tx, familyRef);
          const approval = family?.dashboardApproval;
          const index = approval?.roster.indexOf(row.internalId) ?? -1;
          if (index >= 0) {
            tx.update(familyRef, { dashboardApproval: { ...approval,
              roster: approval.roster.filter((_id, position) => position !== index),
              attendance: approval.attendance.filter((_id, position) => position !== index) } });
          }
        }
        tx.delete(ref);
        tx.delete(numbers.doc(row.id));
      });
      return [summary(target), ...removed];
    },

    async issueReset(internalId) {
      const token = credentials.newToken();
      await db.runTransaction(async tx => {
        const ref = recordRef(internalId);
        const row = await get(tx, ref);
        requireActive(row);
        requireCondition(row.kind !== 'ST', 400, 'Students use their family login');
        tx.update(ref, { reset: { digest: credentials.hashToken(token), until: clock() + lifetime.reset }, session: null, lastSuccessfulLoginAt: null });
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
        tx.update(ref, { credential, reset: null, session: null, lastSuccessfulLoginAt: null });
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
        tx.update(ref, { session: { digest: credentials.hashToken(token), until }, lastSuccessfulLoginAt: clock() });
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
        requireCondition(family?.kind === 'AC' && !family.deleting, 404, 'Family not found');
        const { dashboard, reviewDigest } = await prepareDashboardApproval(tx, family);
        return { id: family.id, name: family.name, dashboard, digest: reviewDigest };
      });
    },

    async approveFamilyDashboard({ internalId, digest }) {
      requireCondition(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest), 400, 'Invalid dashboard fingerprint');
      return db.runTransaction(async tx => {
        const ref = recordRef(internalId);
        const family = await get(tx, ref);
        requireCondition(family?.kind === 'AC' && !family.deleting, 404, 'Family not found');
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
        if (!ownerWorkspace) {
          const prepared = await prepareDashboard(tx, family);
          requireCondition(JSON.stringify(prepared.roster) === JSON.stringify(approval.roster),
            409, 'Family enrollment changed and needs Owner review');
          return prepared.dashboard;
        }
        const workspace = await readWorkspace(ownerWorkspace, db, tx);
        const students = await linkedStudents(tx, family);
        const binding = { family, students, approval };
        const fees = readSchoolFeeDashboard(workspace.snapshot, binding);
        const schoolSession = workspace.snapshot.academic.sessions.find(row => row.id === approval.sessionId);
        const children = students.map(child => {
          const enrollment = schoolSession.familyEnrollments[child.id];
          const schoolClass = schoolSession.classes?.find(row => row.id === enrollment.classId);
          const attendance = { ...schoolSession.advanceAttendance?.student?.[child.id],
            ...schoolSession.tossAttendance?.student?.[child.id] };
          return { id: child.id, name: child.name, className: schoolClass?.name || enrollment.classId,
            attendance: Object.entries(attendance)
              .filter(([date, mark]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && ['P','A','L','H','S',''].includes(mark))
              .sort(([a], [b]) => b.localeCompare(a)) };
        });
        return { sessionId: schoolSession.id, fees, children };
      });
    },

    async schoolFees(session, input, write = false) {
      requireCondition(typeof input.id === 'string' && /^AC[1-9][0-9]{0,8}$/.test(input.id),
        400, 'Invalid fee family ID');
      requireCondition(ownerWorkspace, 503, 'School workspace is unavailable');
      return this.withSession(session, async (tx, _ref, actor) => {
        requireCondition(actor.kind === 'EMP' && (actor.adminEqualToOwner === true ||
          (allowedPermissions.has('fees.write') && actor.permissions.includes('fees.write'))),
        403, 'Fee access denied');
        const alias = await get(tx, numbers.doc(input.id));
        const family = alias && await get(tx, recordRef(alias.internalId));
        requireCondition(family?.kind === 'AC' && !family.deleting && family.id === input.id, 404, 'Family not found');
        const students = await linkedStudents(tx, family);
        const binding = { family, students, approval: family.dashboardApproval };
        const workspace = await readWorkspace(ownerWorkspace, db, tx);
        const now = new Date(clock());
        if (!write) return readSchoolFees(workspace.snapshot, binding, input.monthKey, now, actor);
        const values = { ...input, amountCents: parsePkrAmount(input.amount),
          discountCents: parsePkrAmount(input.discount) };
        const result = saveSchoolFees(workspace.snapshot, binding, values, actor, now);
        if (result.changed) await publishAttendanceWorkspace(tx, ownerWorkspace, workspace, now);
        return result;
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
            attendancePermission.test(permission) && configuredPermission(permission))),
        403, 'Attendance access denied');
        const alias = await get(tx, numbers.doc(id));
        const student = alias && await get(tx, recordRef(alias.internalId));
        requireCondition(student?.kind === 'ST' && !student.deleting && student.id === id, 404, 'Student not found');
        const family = await get(tx, recordRef(student.familyInternalId));
        const approval = family?.dashboardApproval;
        const rosterIndex = approval?.roster.indexOf(student.internalId) ?? -1;
        const approvedEnrollment = approval?.attendance?.[rosterIndex];
        requireCondition(family?.kind === 'AC' && !family.deleting && approval?.sessionId && approvedEnrollment,
          409, 'The student enrollment needs Owner review');
        const workspace = await readWorkspace(ownerWorkspace, db, tx);
        requireCondition(enrollmentIdentity(workspace.snapshot, approval.sessionId, family.id, id) === approvedEnrollment,
          409, 'The student enrollment changed; Owner review is required');
        const now = new Date(clock());
        const target = attendanceTarget(workspace.snapshot, family, student, approval.sessionId, date, now);
        requireCondition(target, 409, 'Student, class or date is not editable in the linked school session');
        const permission = 'attendance.write:' + target.classId;
        requireCondition(actor.adminEqualToOwner === true ||
          (configuredPermission(permission) && actor.permissions.includes(permission)), 403, 'Class access denied');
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

