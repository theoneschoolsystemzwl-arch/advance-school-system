'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createIdentityService } = require('./service.cjs');
const { createIdentityHandler } = require('./http.cjs');

// The fixture serializes transactions. Production retries and rule enforcement require an emulator.
function database() {
  const collections = new Map();
  let tail = Promise.resolve();
  return {
    collection(name) {
      const rows = new Map();
      collections.set(name, rows);
      const snapshot = key => ({ data: () => structuredClone(rows.get(key)) });
      const query = (predicate, maximum = Infinity) => ({
        get: async () => ({ docs: [...rows.keys()].filter(key => predicate(rows.get(key))).slice(0, maximum).map(snapshot) }),
        limit: maximum => query(predicate, maximum)
      });
      return {
        doc: key => ({
          get: async () => snapshot(key),
          create: value => {
            assert(!rows.has(key));
            rows.set(key, structuredClone(value));
          },
          set: value => rows.set(key, structuredClone(value)),
          update: value => rows.set(key, { ...rows.get(key), ...structuredClone(value) }),
          delete: () => rows.delete(key)
        }),
        where: (field, op, value) => {
          assert.equal(op, '==');
          return query(row => row[field] === value);
        },
        ...query(() => true)
      };
    },
    runTransaction(fn) {
      const run = tail.then(async () => {
        const writes = [];
        const tx = { get: ref => ref.get() };
        for (const method of ['create', 'set', 'update', 'delete']) {
          tx[method] = (ref, value) => writes.push(() => ref[method](value));
        }
        const result = await fn(tx);
        writes.forEach(write => write());
        return result;
      });
      tail = run.catch(() => {});
      return run;
    }
  };
}

test('family enrollment, logout, reset replay, deletion and reuse', async () => {
  const service = createIdentityService(database(), new Set());
  const family = await service.create({ kind: 'AC', name: 'Fictional family' });
  const children = await Promise.all(['One', 'Two'].map(name =>
    service.create({ kind: 'ST', name, familyInternalId: family.internalId })));
  assert.deepEqual(children.map(child => child.id), ['ST1', 'ST2']);
  const reset = await service.issueReset(family.internalId);
  const password = 'fictional password';
  await service.resetPassword({ ...reset, password });
  await assert.rejects(service.resetPassword({ ...reset, password }), { status: 401 });
  await assert.rejects(service.login({ id: 'ST1', password }, 'fixture'), { status: 401 });
  const input = { id: 'AC1', password };
  const first = await service.login(input, 'fixture');
  assert.deepEqual((await service.profile(first.token)).children, children);
  await service.logout(first.token);
  await assert.rejects(service.profile(first.token), { status: 401 });
  const second = await service.login(input, 'fixture');
  assert.deepEqual(await service.remove(family.internalId), [family, ...children]);
  assert.deepEqual(await service.list(), []);
  await assert.rejects(service.profile(second.token), { status: 401 });
  const replacement = await service.create({ kind: 'AC', name: 'Another fictional family' });
  assert.equal(replacement.id, family.id);
  assert.notEqual(replacement.internalId, family.internalId);
  const child = await service.create({ kind: 'ST', name: 'New child', familyInternalId: replacement.internalId });
  assert.equal(child.id, 'ST1');
  assert.notEqual(child.internalId, children[0].internalId);
  await assert.rejects(service.resetPassword({ ...reset, password }), { status: 401 });
});

test('employee permissions and visitor types are isolated', async () => {
  let now = Date.now();
  const service = createIdentityService(database(), new Set(['attendance']), () => now);
  const [employee, teacher, parent] = await Promise.all([
    service.create({ kind: 'EMP', name: 'Employee', designation: 'Ignored' }),
    service.create({ kind: 'TV', name: 'Teacher visitor' }),
    service.create({ kind: 'PV', name: 'Parent visitor' })
  ]);
  assert.deepEqual([employee.id, teacher.id, parent.id], ['EMP1', 'TV1', 'PV1']);
  assert.equal(employee.designation, '');
  const profile = { fatherName: 'Fictional parent', email: '', phone: '03000000000',
    joiningDate: '2026-12-10', salary: '25000' };
  const registered = await service.create({ kind: 'EMP', name: 'Profile fixture', profile });
  assert.deepEqual(registered.profile, profile);
  await assert.rejects(service.create({ kind: 'EMP', name: 'Invalid profile',
    profile: { designation: 'Admin' } }), { status: 400 });
  const access = { designation: 'Admin', permissions: ['attendance'], adminEqualToOwner: true };
  await assert.rejects(service.setEmployeeAccess({ ...access, internalId: teacher.internalId }), { status: 404 });
  await assert.rejects(service.setEmployeeAccess({
    ...access, internalId: employee.internalId, permissions: ['unsupported']
  }), { status: 400 });
  const reset = await service.issueReset(employee.internalId);
  const password = 'another fictional password';
  await service.resetPassword({ ...reset, password });
  const session = (await service.login({ id: employee.id, password }, 'fixture')).token;
  const updated = await service.setEmployeeAccess({ ...access, internalId: employee.internalId });
  assert.equal(updated.adminEqualToOwner, true);
  await assert.rejects(service.profile(session), { status: 401 });
  const visitorReset = await service.issueReset(parent.internalId);
  now += 31 * 60_000;
  await assert.rejects(service.resetPassword({ ...visitorReset, password }), { status: 401 });
  now = teacher.expiresAt;
  await assert.rejects(service.issueReset(teacher.internalId), { status: 401 });
  for (const row of [employee, teacher, parent]) {
    await service.remove(row.internalId);
    const next = await service.create({ kind: row.kind, name: 'Replacement' });
    assert.equal(next.id, row.id);
    assert.notEqual(next.internalId, row.internalId);
  }
});

test('HTTP owner guard and session transport', async () => {
  const origin = 'https://fixture.example';
  const authTime = Math.floor(Date.now() / 1000);
  const handler = createIdentityHandler({
    service: {
      list: async () => [],
      registerVisitor: async (_body, key) => { assert.equal(key, 'fixture'); return { id: 'TV1' }; },
      issueReset: async () => ({ internalId: 'uuid', token: 'fixture' }),
      login: async () => ({ token: 'cookie-only', user: { id: 'EMP1' } })
    },
    auth: { verifyIdToken: async (token, checkRevoked) => {
      assert.equal(checkRevoked, true);
      const project = token === 'foreign' ? 'other' : 'project';
      return { uid: token === 'employee' ? 'employee' : 'owner', aud: project,
        iss: 'https://securetoken.google.com/' + project, auth_time: authTime - (token === 'stale' ? 301 : 0) };
    } },
    ownerUid: 'owner', projectId: 'project', origin, resetPage: '/reset.html', clientKey: () => 'fixture'
  });
  async function call(path, token, requestOrigin = origin) {
    const headers = {};
    let status;
    const req = {
      method: 'POST', path, body: {}, is: () => true,
      get: name => ({ Origin: requestOrigin, Authorization: token && 'Bearer ' + token })[name]
    };
    const res = {
      set: (name, value) => { headers[name] = value; },
      status: code => { status = code; return res; },
      json: body => ({ status, headers, body })
    };
    return handler(req, res);
  }
  assert.equal((await call('/visitor/register')).status, 200);
  assert.equal((await call('/visitor/register', undefined, 'https://other.example')).status, 403);
  assert.equal((await call('/owner/list')).status, 401);
  for (const token of ['employee', 'foreign', 'stale']) {
    assert.equal((await call('/owner/list', token)).status, 403);
  }
  assert.equal((await call('/owner/list', 'owner')).status, 200);
  assert.equal((await call('/owner/list', 'owner', 'https://other.example')).status, 403);
  assert.equal((await call('/owner/reset', 'owner')).body.link,
    origin + '/reset.html#internalId=uuid&token=fixture');
  const login = await call('/login');
  assert.deepEqual(login.body, { user: { id: 'EMP1' } });
  assert.match(login.headers['Set-Cookie'], /Secure; HttpOnly; SameSite=Strict/);
});

test('school record access follows current grants and internal family ownership', async () => {
  const service = createIdentityService(database(), new Set(['students.read']));
  const family = await service.create({ kind: 'AC', name: 'First family' });
  const other = await service.create({ kind: 'AC', name: 'Second family' });
  const child = await service.create({ kind: 'ST', name: 'First child', familyInternalId: family.internalId });
  const otherChild = await service.create({ kind: 'ST', name: 'Other child', familyInternalId: other.internalId });
  const employee = await service.create({ kind: 'EMP', name: 'School employee' });
  const visitor = await service.create({ kind: 'TV', name: 'Visiting teacher' });
  const password = 'fictional record access password';
  async function enroll(row) {
    await service.resetPassword({ ...await service.issueReset(row.internalId), password });
    return (await service.login({ id: row.id, password }, row.internalId)).token;
  }

  const parentSession = await enroll(family);
  assert.deepEqual(await service.readSchoolRecord(parentSession, child.id), {
    id: child.id, kind: 'ST', name: 'First child', designation: '', expiresAt: null
  });
  await assert.rejects(service.readSchoolRecord(parentSession, otherChild.id), { status: 404 });
  await assert.rejects(service.readSchoolRecord(parentSession, other.id), { status: 403 });
  await service.remove(child.internalId);
  const reused = await service.create({ kind: 'ST', name: 'Reused number', familyInternalId: other.internalId });
  assert.equal(reused.id, child.id);
  await assert.rejects(service.readSchoolRecord(parentSession, reused.id), { status: 404 });

  const visitorSession = await enroll(visitor);
  await assert.rejects(service.readSchoolRecord(visitorSession, otherChild.id), { status: 403 });

  const firstSession = await enroll(employee);
  await assert.rejects(service.readSchoolRecord(firstSession, otherChild.id), { status: 403 });
  const access = { internalId: employee.internalId, designation: 'Staff', permissions: ['students.read'] };
  await service.setEmployeeAccess({ ...access, adminEqualToOwner: false });
  await assert.rejects(service.readSchoolRecord(firstSession, otherChild.id), { status: 401 });
  const staffSession = (await service.login({ id: employee.id, password }, employee.internalId)).token;
  assert.equal((await service.readSchoolRecord(staffSession, otherChild.id)).id, otherChild.id);
  await assert.rejects(service.readSchoolRecord(staffSession, visitor.id), { status: 403 });
  await service.setEmployeeAccess({ ...access, adminEqualToOwner: true });
  const adminSession = (await service.login({ id: employee.id, password }, employee.internalId)).token;
  assert.equal((await service.readSchoolRecord(adminSession, visitor.id)).kind, 'TV');
  await service.setEmployeeAccess({ ...access, adminEqualToOwner: false });
  await assert.rejects(service.readSchoolRecord(adminSession, visitor.id), { status: 401 });
});

test('permanent deletion completes for a family exceeding a single transaction batch', async () => {
  const service = createIdentityService(database(), new Set());
  const family = await service.create({ kind: 'AC', name: 'Large fictional family' });
  for (let index = 0; index < 251; index++) {
    await service.create({ kind: 'ST', name: 'Fictional child ' + index, familyInternalId: family.internalId });
  }
  const deleted = await service.remove(family.internalId);
  assert.equal(deleted.length, 252);
  assert.deepEqual(await service.list(), []);
  const next = await service.create({ kind: 'AC', name: 'Replacement family' });
  const child = await service.create({ kind: 'ST', name: 'Replacement child', familyInternalId: next.internalId });
  assert.equal(next.id, 'AC1');
  assert.equal(child.id, 'ST1');
  assert.notEqual(next.internalId, family.internalId);
});


test('visitor self registration cannot grant staff access; expiry and reuse are safe', async () => {
  let now = Date.now();
  const service = createIdentityService(database(), new Set(['fees.write']), () => now);
  const password = 'synthetic visitor password';
  for (const kind of ['EMP', 'AC', 'ST', 'OWNER']) {
    await assert.rejects(service.registerVisitor({ kind, name: 'Test', password }, 'fixture'), { status: 400 });
  }
  const first = await service.registerVisitor({ kind: 'TV', name: 'Synthetic visitor', password,
    designation: 'Admin', permissions: ['fees.write'], adminEqualToOwner: true }, 'fixture');
  assert.equal(first.id, 'TV1');
  const second = await service.registerVisitor({ kind: 'PV', name: 'Synthetic parent', password }, 'fixture');
  assert.equal(second.id, 'PV1');
  const login = await service.login({ id: first.id, password }, 'fixture');
  const row = (await service.profile(login.token)).user;
  assert.equal(row.designation, '');
  assert.equal(row.adminEqualToOwner, false);
  assert.deepEqual(row.permissions, []);
  now = first.expiresAt;
  await assert.rejects(service.profile(login.token), { status: 401 });
  await service.remove(row.internalId);
  const replacement = await service.registerVisitor({ kind: 'TV', name: 'Replacement', password }, 'fixture');
  assert.equal(replacement.id, 'TV1');
  const next = await service.login({ id: replacement.id, password }, 'fixture');
  assert.notEqual(next.user.internalId, row.internalId);
  await assert.rejects(service.profile(login.token), { status: 401 });
});
