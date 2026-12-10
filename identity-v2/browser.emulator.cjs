'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createServer: https } = require('node:https');
const { join } = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright-core');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { createServer } = require('./server.cjs');
const { readWorkspace } = require('./migration-audit.cjs');
const { checkCutover, rehearseCutover } = require('./cutover-evidence.cjs');

const projectId = 'demo-toss-identity-v2';
const origin = 'https://127.0.0.1:8683';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (![authHost, process.env.FIRESTORE_EMULATOR_HOST].every(host => /^127\.0\.0\.1:\d+$/.test(host || ''))) {
  throw new Error('Local Auth and Firestore emulators are required');
}

test('Master identity UI enforces family ownership, employee grants and deletion revocation', async () => {
  const firebase = initializeApp({ projectId });
  const db = getFirestore(firebase);
  const auth = getAuth(firebase);
  const ownerEmail = 'fixture-owner@example.test';
  const ownerPassword = 'fixture owner password';
  const owner = await auth.createUser({ email: ownerEmail, password: ownerPassword });
  const server = createServer({
    db, auth, ownerUid: owner.uid, projectId, origin, permissions: ['attendance', 'attendance.write:fixture-class', 'attendance.write:other-class', 'fees.write'],
    proxyHops: 0, rateKey: 'local-browser-test-rate-key-only'
  });
  const fixture = '<!doctype html><meta charset="utf-8"><script type="application/json" id="advance-installed-release">' +
    '{"edition":"master","schoolId":"MASTER"}</script><div id="root"><header class="top">' +
    '<button data-action="login">Login</button></header><section id="owner-settings"></section></div>' +
    '<script src="/fixture.js" defer></script><script src="/identity-v2-web.js" defer></script>';
  const ownerBridge = `
    async function ownerToken(password) {
      const result = await fetch('/fixture-owner-token', {method:'POST', body:password}).then(r => r.json());
      if (!result.idToken) throw Error('Owner authentication failed');
      return result.idToken;
    }
    ownerToken.available = () => !location.search.includes('identityReset');
    window.AdvanceIdentityOwnerToken = ownerToken;
    window.AdvanceIdentityEmployeeFields = [
      ['name','Full name','text',true],['fatherName','Father name','text'],
      ['email','Email','email',true],['phone','Mobile number','tel',true],
      ['cnic','CNIC','text'],['dob','Date of birth','date'],['address','Address','text'],
      ['qualification','Qualification','text'],['experience','Experience','text'],
      ['joiningDate','Joining date','date',true],['salary','Monthly salary (PKR)','number'],
      ['hours','Duty hours','text'],['subject','Subject / responsibility','text']
    ];
  `;
  const listener = https({
    key: readFileSync(process.env.TOSS_TEST_TLS_KEY),
    cert: readFileSync(process.env.TOSS_TEST_TLS_CERT)
  }, async (req, res) => {
    if (req.url === '/fixture.js' || req.url === '/identity-v2-web.js') {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(req.url === '/fixture.js' ? ownerBridge : readFileSync(join(__dirname, 'web.js')));
    } else if (req.url === '/fixture-owner-token') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const token = await fetch('http://' + authHost +
        '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ownerEmail, password: Buffer.concat(chunks).toString(), returnSecureToken: true })
      });
      res.setHeader('Content-Type', 'application/json');
      res.end(await token.text());
    } else if (req.url.startsWith('/identity-v2-api/')) {
      server(req, res);
    } else {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      const markup = req.url.startsWith('/?employeeForm=1')
        ? fixture.replace('<section id="owner-settings"></section>', '<main data-identity-employee-entry></main>')
        : fixture;
      res.end(markup);
    }
  });
  let browser;
  try {
    await new Promise((resolve, reject) => listener.listen(8683, '127.0.0.1', resolve).once('error', reject));
    browser = await chromium.launch({ executablePath: process.env.TOSS_CHROMIUM || '/usr/bin/chromium',
      args: ['--no-sandbox'] });
    const options = { ignoreHTTPSErrors: true };
    const ownerPage = await browser.newPage(options);
    const familyPage = await browser.newPage(options);
    const employeePage = await browser.newPage(options);
    ownerPage.setDefaultTimeout(10_000);
    familyPage.setDefaultTimeout(10_000);
    employeePage.setDefaultTimeout(10_000);
    const familyPassword = 'fictional family password';
    const dialog = ownerPage.getByRole('dialog');
    await ownerPage.goto(origin);
    await ownerPage.getByRole('button', { name: 'Employee Designation & Permissions' }).click();
    await dialog.getByLabel('Owner password').fill(ownerPassword);
    await dialog.getByRole('button', { name: 'Verify Owner' }).click();
    const dashboardRef = db.doc('advanceFamilyDashboards/AC1');
    const sourceDashboard = {
      sessionId: 'fixture-session',
      children: [{ id: 'ST1', name: 'Fictional Browser Child', className: 'Class One',
        attendance: { '2026-12-01': 'P' } }],
      fees: [{ month: '2026-12', due: 150000, paid: 50000, balance: 100000, discount: 0, advance: 0 }],
      parents: [{ name: 'Private fixture parent', phone: 'private phone' }]
    };
    await dashboardRef.set({ payload: JSON.stringify(sourceDashboard) });
    const workspaceRef = db.doc('advanceOwnerWorkspace/' + owner.uid);
    const workspace = {
      school: { name: 'Fixture school', theme: 'fixture-theme' },
      employeeDirectory: { records: {
        T1: { id: 'T1', name: 'Fictional Legacy Teacher', role: 'Teacher', employeeId: 'EMP2' }
      } },
      academic: { familyRegistry: {
        parents: { AC1: { number: 'AC1', name: 'Fictional Browser Family' } },
        students: { ST1: { ad: 'ST1', account: 'AC1', name: 'Fictional Browser Child' } }
      },
        sessions: [{ id: 'fixture-session', status: 'Active', start: '2026-01-01', end: '2026-12-31',
          classes: [{ id: 'fixture-class', name: 'Class One', active: true }, { id: 'other-class', name: 'Other Class', active: true }],
          familyAccounts: { AC1: { number: 'AC1', balanceCents: 120000, previousBalanceCents: 0 } },
          familyEnrollments: { ST1: { ad: 'ST1', account: 'AC1', classId: 'fixture-class', status: 'Active', feeReferences: { monthlyFee: 150000 } } },
          tossAttendance: { student: { ST1: { '2026-12-01': 'P' } } }
        }] }
    };
    const legacySnapshot = JSON.stringify(workspace);
    await workspaceRef.set({ revision: 1, snapshot: legacySnapshot });
    const legacyFamily = await auth.createUser({ uid: 'fixture-legacy-family' });
    await db.doc('advanceSparkAccounts/AC1').set({ uid: legacyFamily.uid, role: 'Parent', status: 'active' });

    const review = async () => {
      await dialog.getByLabel('Existing family ID').fill('AC1');
      await dialog.getByRole('button', { name: 'Review family import' }).click();
      await dialog.getByRole('button', { name: 'Import AC1 into V2' }).waitFor();
    };
    await dialog.getByText('Import existing family', { exact: true }).click();
    await review();
    await workspaceRef.set({ revision: 2, snapshot: legacySnapshot });
    await dialog.getByRole('button', { name: 'Import AC1 into V2' }).click();
    await dialog.getByText('Owner workspace changed; review the family again', { exact: true }).waitFor();
    await review();
    await dialog.getByRole('button', { name: 'Import AC1 into V2' }).click();
    await dialog.getByText('Imported AC1 with 1 student record(s)', { exact: true }).waitFor();
    assert.deepEqual((await workspaceRef.get()).data(), { revision: 2, snapshot: legacySnapshot });
    const familyNumber = (await db.doc('tossIdentityV2Numbers/AC1').get()).data();
    const studentNumber = (await db.doc('tossIdentityV2Numbers/ST1').get()).data();
    assert.notEqual(familyNumber.internalId, studentNumber.internalId);
    const importedStudent = (await db.doc('tossIdentityV2Records/' + studentNumber.internalId).get()).data();
    assert.equal(importedStudent.familyInternalId, familyNumber.internalId);
    assert.equal(importedStudent.credential, null);
    await dialog.getByText('Import existing family', { exact: true }).click();
    await review();
    await dialog.getByRole('button', { name: 'Import AC1 into V2' }).click();
    await dialog.getByText('A family or student number already exists in V2', { exact: true }).waitFor();
    const family = dialog.locator('details').filter({ has: ownerPage.locator('summary').filter({
      hasText: 'AC1 · Fictional Browser Family'
    }) });
    await family.locator('summary').click();

    await family.getByRole('button', { name: 'Review school dashboard' }).click();
    await family.getByRole('button', { name: 'Approve this dashboard for AC1' }).click();
    await dialog.getByText('Dashboard approved for AC1', { exact: true }).waitFor();
    await family.getByRole('button', { name: 'Generate password reset link' }).click();
    const reset = family.getByLabel('Password reset link');
    await reset.waitFor();
    const link = await reset.inputValue();
    assert.match(link, /\?identityReset=1#internalId=/);
    await familyPage.goto(link);
    assert.equal(new URL(familyPage.url()).hash, '');
    await familyPage.getByLabel('New password', { exact: false }).fill(familyPassword);
    await familyPage.getByRole('button', { name: 'Save password' }).click();
    await familyPage.getByText('Password saved.', { exact: true }).waitFor();
    await familyPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await familyPage.getByLabel('Universal ID', { exact: true }).fill('ac1');
    await familyPage.getByLabel('Password', { exact: true }).fill(familyPassword);
    await familyPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await familyPage.getByText('ST1 · Fictional Browser Child', { exact: true }).waitFor();
    const familyProof = await checkCutover(db, auth, owner.uid, 'AC1');
    assert.deepEqual(familyProof, { v2Id: 'AC1', legacyId: 'AC1', uid: legacyFamily.uid, legacyDisabled: false });
    const childRecord = await familyPage.request.post(origin + '/identity-v2-api/school/record', {
      headers: { Origin: origin }, data: { id: 'ST1' }
    });
    assert.equal(childRecord.status(), 200);
    assert.equal((await childRecord.json()).name, 'Fictional Browser Child');
    await familyPage.getByRole('button', { name: 'Fees and attendance' }).click();
    await familyPage.getByText('Family fees', { exact: true }).waitFor();
    const dashboardResponse = await familyPage.request.post(origin + '/identity-v2-api/family/dashboard', {
      headers: { Origin: origin }, data: { id: 'AC2' }
    });
    assert.equal(dashboardResponse.status(), 200);
    const published = await dashboardResponse.json();
    assert.deepEqual(published.children[0].attendance, [['2026-12-01', 'P']]);
    assert.equal(published.fees.find(row => row.month === '2026-12').balance, 1800000);
    assert.equal(published.parents, undefined);
    await dashboardRef.update({ payload: JSON.stringify({
      ...sourceDashboard, fees: [{ ...sourceDashboard.fees[0], balance: 90000 }]
    }) });
    await familyPage.getByRole('button', { name: 'Fees and attendance' }).click();
    await familyPage.getByText('Family fees', { exact: true }).waitFor();
    const cookies = await familyPage.context().cookies();
    const session = cookies.find(cookie => cookie.name === '__session');
    assert(session?.httpOnly && session.secure && session.sameSite === 'Strict');

    const legacyEmployee = await auth.createUser({ uid: 'fixture-legacy-employee' });
    await db.doc('advanceStaffRegistry/identity').set({ ids: { O1: 'EMP1', T1: 'EMP2' } });
    await db.doc('advanceSparkAccounts/T1').set({ uid: legacyEmployee.uid, role: 'Teacher', status: 'active' });
    await dialog.getByText('Import existing employee', { exact: true }).click();
    await dialog.getByLabel('Legacy employee ID').fill('T1');
    await dialog.getByRole('button', { name: 'Review employee import' }).click();
    await dialog.getByRole('button', { name: 'Import EMP2 into V2' }).click();
    await dialog.getByText('Imported EMP2', { exact: true }).waitFor();
    const migratedAlias = (await db.doc('tossIdentityV2Numbers/EMP2').get()).data();
    const migrated = (await db.doc('tossIdentityV2Records/' + migratedAlias.internalId).get()).data();
    assert.deepEqual([migrated.designation, migrated.permissions, migrated.credential], ['Teacher', [], null]);
    assert.equal((await auth.getUser(legacyEmployee.uid)).uid, legacyEmployee.uid);

    await assert.rejects(checkCutover(db, auth, owner.uid, 'EMP2'), /V2 sign-in has not been verified/);
    const migratedDetails = dialog.locator('details').filter({ hasText: 'EMP2 · Fictional Legacy Teacher' });
    await migratedDetails.locator('summary').click();
    await migratedDetails.getByRole('button', { name: 'Generate password reset link' }).click();
    const migrationResetField = migratedDetails.getByLabel('Password reset link');
    await migrationResetField.waitFor();
    const migrationReset = new URLSearchParams(new URL(await migrationResetField.inputValue()).hash.slice(1));
    const migratedPassword = 'fictional legacy migration password';
    const migratedPost = (path, data) => employeePage.request.post(origin + '/identity-v2-api' + path, {
      headers: { Origin: origin }, data
    });
    assert.equal((await migratedPost('/reset', { ...Object.fromEntries(migrationReset), password: migratedPassword })).status(), 200);
    assert.equal((await migratedPost('/login', { id: 'EMP2', password: migratedPassword })).status(), 200);
    const employeeProof = await checkCutover(db, auth, owner.uid, 'EMP2');
    assert.deepEqual(employeeProof, { v2Id: 'EMP2', legacyId: 'T1', uid: legacyEmployee.uid, legacyDisabled: false });
    await db.doc('advanceSparkAccounts/A99').set({ uid: legacyEmployee.uid, role: 'Admin', status: 'active' });
    await assert.rejects(checkCutover(db, auth, owner.uid, 'EMP2'), /ambiguous/);
    await db.doc('advanceSparkAccounts/A99').delete();
    await auth.setCustomUserClaims(legacyEmployee.uid, { role: 'Owner' });
    await assert.rejects(checkCutover(db, auth, owner.uid, 'EMP2'), /Owner claim/);
    await auth.setCustomUserClaims(legacyEmployee.uid, null);
    await rehearseCutover(auth, employeeProof);
    assert.equal((await auth.getUser(legacyEmployee.uid)).disabled, false);
    assert.equal((await migratedPost('/profile', {})).status(), 200);

    await dialog.getByLabel('Record type').selectOption('EMP');
    const createForm = dialog.locator('form').filter({ has: ownerPage.getByRole('button', { name: 'Create identity' }) });
    assert.equal(await createForm.getByLabel('Designation', { exact: true }).count(), 0);
    await dialog.getByLabel('Name', { exact: true }).fill('Fictional Browser Employee');
    await dialog.getByRole('button', { name: 'Create identity' }).click();
    await dialog.getByText('Created EMP1', { exact: true }).waitFor();
    const employee = dialog.locator('details').filter({ hasText: 'EMP1 · Fictional Browser Employee' });
    await employee.locator('summary').click();
    await employee.getByLabel('Designation', { exact: true }).fill('Administrator');
    await employee.getByRole('checkbox', { name: 'View students', exact: true }).check();
    await employee.getByLabel('Admin Equal to Owner').check();
    await employee.getByRole('button', { name: 'Save permissions' }).click();
    await dialog.getByText('Access saved for EMP1', { exact: true }).waitFor();
    await employee.locator('summary').click();
    assert.equal(await employee.getByLabel('Designation', { exact: true }).inputValue(), 'Administrator');
    assert.equal(await employee.getByLabel('Admin Equal to Owner').isChecked(), true);
    await employee.getByRole('button', { name: 'Generate password reset link' }).click();
    const employeeReset = employee.getByLabel('Password reset link');
    await employeeReset.waitFor();
    await employeePage.goto(await employeeReset.inputValue());
    const employeePassword = 'fictional employee password';
    await employeePage.getByLabel('New password', { exact: false }).fill(employeePassword);
    await employeePage.getByRole('button', { name: 'Save password' }).click();
    await employeePage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await employeePage.getByLabel('Universal ID', { exact: true }).fill('EMP1');
    await employeePage.getByLabel('Password', { exact: true }).fill(employeePassword);
    await employeePage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await employeePage.getByLabel('School record ID').fill('emp1');
    await employeePage.getByRole('button', { name: 'Find record' }).click();
    await employeePage.getByText('EMP1 · Fictional Browser Employee · Administrator', { exact: true }).waitFor();
    const ownerOnly = await employeePage.request.post(origin + '/identity-v2-api/owner/list', {
      headers: { Origin: origin }, data: {}
    });
    assert.equal(ownerOnly.status(), 401);
    await employeePage.getByText('Student attendance', { exact: true }).click();
    await employeePage.getByLabel('Attendance student ID').fill('ST1');
    await employeePage.getByLabel('Attendance date').fill('2026-12-01');
    await employeePage.getByRole('button', { name: 'Load attendance' }).click();
    await employeePage.getByLabel('Attendance mark').selectOption('A');
    workspace.academic.sessions[0].familyAccounts.AC1.balanceCents = 95000;
    await workspaceRef.set({ revision: 3, snapshot: JSON.stringify(workspace) });
    await employeePage.getByRole('button', { name: 'Save attendance' }).click();
    await employeePage.getByText('Attendance saved for ST1 on 2026-12-01', { exact: true }).waitFor();
    const persisted = (await workspaceRef.get()).data();
    const resulting = JSON.parse(persisted.snapshot);
    assert.equal(persisted.revision, 4);
    assert.equal(resulting.academic.sessions[0].tossAttendance.student.ST1['2026-12-01'], 'A');
    assert.equal(resulting.academic.sessions[0].familyAccounts.AC1.balanceCents, 95000);
    assert.deepEqual(resulting.school, workspace.school);
    const staleEdit = await employeePage.request.post(origin + '/identity-v2-api/school/attendance/save', {
      headers: { Origin: origin }, data: { id: 'ST1', date: '2026-12-01', expected: 'P', mark: 'L' }
    });
    assert.equal(staleEdit.status(), 409);

    const setClassGrant = async classId => {
      for (const control of await employee.locator('input[name="permission"]').all()) await control.uncheck();
      await employee.locator('input[name="permission"][value="attendance.write:' + classId + '"]').check();
      await employee.getByLabel('Admin Equal to Owner').uncheck();
      await employee.getByRole('button', { name: 'Save permissions' }).click();
      await dialog.getByText('Access saved for EMP1', { exact: true }).waitFor();
      const login = await employeePage.request.post(origin + '/identity-v2-api/login', {
        headers: { Origin: origin }, data: { id: 'EMP1', password: employeePassword }
      });
      assert.equal(login.status(), 200);
      await employee.locator('summary').click();
    };
    await setClassGrant('other-class');
    const wrongClass = await employeePage.request.post(origin + '/identity-v2-api/school/attendance/save', {
      headers: { Origin: origin }, data: { id: 'ST1', date: '2026-12-01', expected: 'A', mark: 'L' }
    });
    assert.equal(wrongClass.status(), 403);

    await setClassGrant('fixture-class');
    const largeWorkspace = { ...resulting, fixtureLargeRecord: 'آ'.repeat(360000) };
    await workspaceRef.set({ revision: 5, snapshot: JSON.stringify(largeWorkspace) });
    const chunkedSave = await employeePage.request.post(origin + '/identity-v2-api/school/attendance/save', {
      headers: { Origin: origin }, data: { id: 'ST1', date: '2026-12-01', expected: 'A', mark: 'L' }
    });
    assert.equal(chunkedSave.status(), 200);
    const chunked = await readWorkspace(workspaceRef, db);
    assert.equal(chunked.revision, 6);
    assert.equal(chunked.snapshot.academic.sessions[0].tossAttendance.student.ST1['2026-12-01'], 'L');
    assert.equal(chunked.snapshot.fixtureLargeRecord, largeWorkspace.fixtureLargeRecord);
    assert.equal((await workspaceRef.get()).data().format, 3);

    const feesDenied = await employeePage.request.post(origin + '/identity-v2-api/school/fees/read', {
      headers: { Origin: origin }, data: { id: 'AC1', monthKey: '2026-12' }
    });
    assert.equal(feesDenied.status(), 403);
    for (const control of await employee.locator('input[name="permission"]').all()) await control.uncheck();
    await employee.getByRole('checkbox', { name: 'Manage fees', exact: true }).check();
    await employee.getByRole('button', { name: 'Save permissions' }).click();
    await dialog.getByText('Access saved for EMP1', { exact: true }).waitFor();
    await employee.locator('summary').click();
    await employeePage.goto(origin);
    await employeePage.getByRole('button', { name: 'Universal ID login' }).click();
    await employeePage.getByLabel('Universal ID', { exact: true }).fill('EMP1');
    await employeePage.getByLabel('Password', { exact: true }).fill(employeePassword);
    await employeePage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await employeePage.getByText('Family fee payment', { exact: true }).click();
    await employeePage.getByLabel('Fee family ID').fill('AC1');
    await employeePage.getByLabel('Fee month').fill('2026-12');
    await employeePage.getByRole('button', { name: 'Load fees' }).click();
    let savedPayment;
    employeePage.on('request', request => {
      if (new URL(request.url()).pathname.endsWith('/school/fees/save')) savedPayment = request.postDataJSON();
    });
    let lostPaymentResponse = false;
    await employeePage.route('**/identity-v2-api/school/fees/save', async route => {
      if (lostPaymentResponse) return route.continue();
      lostPaymentResponse = true;
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      await route.abort('failed');
    });
    await employeePage.getByLabel('Amount PKR', { exact: true }).fill('123.45');
    await employeePage.getByText(/Retry Save payment to confirm the same request/).waitFor();
    const ambiguousRequestId = savedPayment.requestId;
    await employeePage.reload();
    await employeePage.getByRole('button', { name: 'Universal ID login' }).click();
    await employeePage.getByText('Family fee payment', { exact: true }).click();
    await employeePage.getByLabel('Fee family ID').fill('AC1');
    await employeePage.getByLabel('Fee month').fill('2026-12');
    await employeePage.getByRole('button', { name: 'Load fees' }).click();
    await employeePage.getByText('Retry Save payment to confirm the pending request', { exact: true }).waitFor();
    await employeePage.getByRole('button', { name: 'Save payment' }).click();
    await employeePage.getByText(/Payment saved · Balance/).waitFor();
    assert.equal(savedPayment.requestId, ambiguousRequestId);
    assert(savedPayment?.requestId);
    const feeWorkspace = await readWorkspace(workspaceRef, db);
    const savedAccount = feeWorkspace.snapshot.academic.sessions[0].familyAccounts.AC1;
    assert.equal(savedAccount.feeLedgerPayments.length, 1);
    assert.equal(savedAccount.feeLedgerPayments[0].amountCents, 12345);
    assert.equal(savedAccount.balanceCents, 95000);
    assert.equal(feeWorkspace.snapshot.academic.sessions[0].tossAttendance.student.ST1['2026-12-01'], 'L');
    const replayPayment = await employeePage.request.post(origin + '/identity-v2-api/school/fees/save', {
      headers: { Origin: origin }, data: savedPayment
    });
    assert.equal(replayPayment.status(), 200);
    assert.equal((await replayPayment.json()).changed, false);
    const changedReplay = await employeePage.request.post(origin + '/identity-v2-api/school/fees/save', {
      headers: { Origin: origin }, data: { ...savedPayment, amount: '123.46' }
    });
    assert.equal(changedReplay.status(), 409);

    ownerPage.once('dialog', confirmation => confirmation.accept());
    await employee.getByRole('button', { name: 'Permanently delete' }).click();
    await dialog.getByText('Deleted EMP1', { exact: true }).waitFor();
    const migratedEmployee = dialog.locator('details').filter({ hasText: 'EMP2 · Fictional Legacy Teacher' });
    await migratedEmployee.locator('summary').click();
    ownerPage.once('dialog', confirmation => confirmation.accept());
    await migratedEmployee.getByRole('button', { name: 'Permanently delete' }).click();
    await dialog.getByText('Deleted EMP2', { exact: true }).waitFor();
    await assert.rejects(auth.getUser(legacyEmployee.uid), { code: 'auth/user-not-found' });
    assert.equal((await db.doc('advanceSparkAccounts/T1').get()).exists, false);
    assert.equal((await readWorkspace(workspaceRef, db)).snapshot.employeeDirectory.records.T1, undefined);
    await family.locator('summary').click();
    ownerPage.once('dialog', confirmation => confirmation.accept());
    await family.getByRole('button', { name: 'Permanently delete' }).click();
    await dialog.getByText('Deleted AC1', { exact: true }).waitFor();
    await assert.rejects(auth.getUser(legacyFamily.uid), { code: 'auth/user-not-found' });
    assert.equal((await db.doc('advanceSparkAccounts/AC1').get()).exists, false);
    const cleanWorkspace = await readWorkspace(workspaceRef, db);
    assert.equal(cleanWorkspace.snapshot.academic.familyRegistry.parents.AC1, undefined);
    assert.equal(cleanWorkspace.snapshot.academic.familyRegistry.students.ST1, undefined);
    assert.equal(cleanWorkspace.snapshot.academic.sessions[0].familyAccounts.AC1, undefined);
    assert.deepEqual(cleanWorkspace.snapshot.school, workspace.school);
    assert.equal((await auth.getUser(owner.uid)).disabled, false);
    assert.equal(await dialog.getByText('ST1 · Fictional Browser Child', { exact: true }).count(), 0);
    const profile = await familyPage.request.post(origin + '/identity-v2-api/profile', {
      headers: { Origin: origin }, data: {}
    });
    assert.equal(profile.status(), 401);

    const registration = await browser.newPage(options);
    await registration.goto(origin + '/?employeeForm=1');
    await registration.getByLabel('Owner password', { exact: true }).fill(ownerPassword);
    await registration.getByRole('button', { name: 'Verify Owner', exact: true }).click();
    await registration.getByLabel('Full name', { exact: true }).fill('Fictional Normal Entry');
    await registration.getByLabel('Father name', { exact: true }).fill('Fictional Father');
    await registration.getByLabel('Mobile number', { exact: true }).fill('03000000000');
    await registration.getByLabel('Joining date', { exact: true }).fill('2026-12-10');
    assert.equal(await registration.getByLabel('Designation', { exact: true }).count(), 0);
    await registration.getByRole('button', { name: 'Create Employee', exact: true }).click();
    await registration.getByText('Created EMP1 · Fictional Normal Entry', { exact: true }).waitFor();
    const nextNumber = (await db.doc('tossIdentityV2Numbers/EMP1').get()).data();
    const nextEmployee = (await db.doc('tossIdentityV2Records/' + nextNumber.internalId).get()).data();
    assert.notEqual(nextNumber.internalId, migratedAlias.internalId);
    assert.equal(nextEmployee.profile.fatherName, 'Fictional Father');
    assert.equal(nextEmployee.profile.phone, '03000000000');
    assert.equal(nextEmployee.designation, '');

  } finally {
    await browser?.close();
    await new Promise(resolve => listener.close(resolve));
    await db.terminate();
    await deleteApp(firebase);
  }
});
