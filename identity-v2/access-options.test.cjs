'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createIdentityService } = require('./service.cjs');
const { createIdentityHandler } = require('./http.cjs');
const { hashToken } = require('./credentials.cjs');
const { enrollmentIdentity } = require('./school-attendance.cjs');

const employeeId = '00000000-0000-4000-8000-000000000001';
const studentId = '00000000-0000-4000-8000-000000000002';
const familyId = '00000000-0000-4000-8000-000000000003';
const now = new Date('2026-12-10T12:00:00Z').getTime();

function fixture() {
  const source = {
    academic: {
      familyRegistry: { students: { ST1: { account: 'AC1', name: 'Fictional student' } } },
      sessions: [{
        id: 'session-a', name: 'Academic 2026', status: 'Active', start: '2026-01-01', end: '2026-12-31',
        classes: [{ id: 'class-a', name: 'Class One' }, { id: 'class-b', name: 'Class Two' },
          { id: 'inactive', name: 'Inactive class', active: false }],
        familyAccounts: { AC1: {} },
        familyEnrollments: { ST1: { account: 'AC1', classId: 'class-a' } }
      }, { id: 'session-old', status: 'Closed', classes: [{ id: 'old', name: 'Old class' }] }]
    }
  };
  const stored = new Map([
    ['advanceOwnerWorkspace/owner', { revision: 1, snapshot: JSON.stringify(source) }],
    ['tossIdentityV2Records/' + employeeId, { internalId: employeeId, id: 'EMP1', kind: 'EMP', name: 'Fictional employee',
      expiresAt: null, permissions: [], designation: '', adminEqualToOwner: false }],
    ['tossIdentityV2Numbers/ST1', { internalId: studentId }],
    ['tossIdentityV2Records/' + studentId, { internalId: studentId, id: 'ST1', kind: 'ST',
      name: 'Fictional student', familyInternalId: familyId }],
    ['tossIdentityV2Records/' + familyId, { internalId: familyId, id: 'AC1', kind: 'AC',
      dashboardApproval: { roster: [studentId], sessionId: 'session-a',
        attendance: [enrollmentIdentity(source, 'session-a', 'AC1', 'ST1')] } }]
  ]);
  const ref = path => ({ path });
  const db = {
    collection: name => ({ doc: id => ref(name + '/' + id) }),
    runTransaction: async operation => {
      const writes = [];
      const result = await operation({
        get: async reference => ({ exists: stored.has(reference.path),
          data: () => structuredClone(stored.get(reference.path)) }),
        update: (reference, value) => writes.push(() =>
          stored.set(reference.path, { ...stored.get(reference.path), ...structuredClone(value) }))
      });
      writes.forEach(write => write());
      return result;
    }
  };
  const token = 'a'.repeat(43);
  return {
    db, stored,
    session() {
      stored.get('tossIdentityV2Records/' + employeeId).session = { digest: hashToken(token), until: now + 3600000 };
      return employeeId + '.' + token;
    }
  };
}

test('Owner options name runtime-enabled features and current active classes', async () => {
  const { db } = fixture();
  const service = createIdentityService(db, new Set(['students.read', 'fees.write', 'attendance.write']),
    () => now, 'owner');
  assert.deepEqual(await service.accessOptions(), { permissions: [
    { id: 'students.read', label: 'View students' },
    { id: 'fees.write', label: 'Manage fees' },
    { id: 'attendance.write:class-a', label: 'Student attendance · Class One · Academic 2026' },
    { id: 'attendance.write:class-b', label: 'Student attendance · Class Two · Academic 2026' }
  ] });
});

test('base attendance capability grants existing classes and denies unknown or closed class IDs', async () => {
  const data = fixture();
  const service = createIdentityService(data.db, new Set(['attendance.write']), () => now, 'owner');
  const input = { internalId: employeeId, designation: 'Teacher', adminEqualToOwner: false };
  const updated = await service.setEmployeeAccess({ ...input,
    permissions: ['attendance.write:class-a', 'attendance.write:class-b'] });
  assert.deepEqual(updated.permissions, ['attendance.write:class-a', 'attendance.write:class-b']);
  for (const permission of ['attendance.write:missing', 'attendance.write:old', 'attendance.write:inactive',
    'attendance.write', 'fees.write']) {
    await assert.rejects(service.setEmployeeAccess({ ...input, permissions: [permission] }), { status: 400 });
  }
  assert.deepEqual(await service.schoolAttendance(data.session(), { id: 'ST1', date: '2026-12-01' }),
    { id: 'ST1', date: '2026-12-01', mark: '' });

  const restricted = createIdentityService(data.db, new Set(['attendance.write:class-b']), () => now, 'owner');
  assert.deepEqual((await restricted.accessOptions()).permissions,
    [{ id: 'attendance.write:class-b', label: 'Student attendance · Class Two · Academic 2026' }]);
  await assert.rejects(restricted.schoolAttendance(data.session(), { id: 'ST1', date: '2026-12-01' }),
    { status: 403 });
});

test('an absent first-run workspace exposes basic options and rejects class assignment', async () => {
  const data = fixture();
  data.stored.delete('advanceOwnerWorkspace/owner');
  const service = createIdentityService(data.db, new Set(['students.read', 'attendance.write']), () => now, 'owner');
  assert.deepEqual(await service.accessOptions(), { permissions: [{ id: 'students.read', label: 'View students' }] });
  await assert.rejects(service.setEmployeeAccess({ internalId: employeeId, designation: 'Teacher',
    permissions: ['attendance.write:class-a'], adminEqualToOwner: false }), { status: 400 });
});

test('access option endpoint requires recent verified Owner authentication', async () => {
  const origin = 'https://fixture.example';
  const handler = createIdentityHandler({
    service: { accessOptions: async () => ({ permissions: [{ id: 'students.read', label: 'View students' }] }) },
    auth: { verifyIdToken: async token => ({ uid: token === 'owner' ? 'owner' : 'employee',
      aud: 'project', iss: 'https://securetoken.google.com/project',
      auth_time: Math.floor(Date.now() / 1000) }) },
    ownerUid: 'owner', projectId: 'project', origin, resetPage: '/', clientKey: () => 'fixture'
  });
  async function call(token) {
    const res = {
      set() {},
      status(code) { this.code = code; return this; },
      json(body) { return { status: this.code, body }; }
    };
    return handler({ method: 'POST', path: '/owner/access-options', body: {}, is: () => true,
      get: header => ({ Origin: origin, Authorization: token && 'Bearer ' + token })[header] }, res);
  }
  assert.equal((await call()).status, 401);
  assert.equal((await call('employee')).status, 403);
  assert.deepEqual(await call('owner'), { status: 200,
    body: { permissions: [{ id: 'students.read', label: 'View students' }] } });
});
