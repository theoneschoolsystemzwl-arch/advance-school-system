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
    db, auth, ownerUid: owner.uid, projectId, origin, permissions: ['attendance'],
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
      res.end(fixture);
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
    ownerPage.setDefaultTimeout(10_000);
    familyPage.setDefaultTimeout(10_000);
    const familyPassword = 'fictional family password';
    const dialog = ownerPage.getByRole('dialog');
    await ownerPage.goto(origin);
    await ownerPage.getByRole('button', { name: 'Universal ID settings' }).click();
    await dialog.getByLabel('Owner password').fill(ownerPassword);
    await dialog.getByRole('button', { name: 'Verify Owner' }).click();
    await dialog.getByLabel('Record type').selectOption('AC');
    await dialog.getByLabel('Name', { exact: true }).fill('Fictional Browser Family');
    await dialog.getByRole('button', { name: 'Create identity' }).click();
    await dialog.getByText('Created AC1', { exact: true }).waitFor();

    await dialog.getByLabel('Record type').selectOption('ST');
    await dialog.getByLabel('Family', { exact: true }).selectOption({ label: 'AC1 · Fictional Browser Family' });
    await dialog.getByLabel('Name', { exact: true }).fill('Fictional Browser Child');
    await dialog.getByRole('button', { name: 'Create identity' }).click();
    await dialog.getByText('Created ST1', { exact: true }).waitFor();

    const family = dialog.locator('details').filter({ hasText: 'AC1 · Fictional Browser Family' });
    await family.locator('summary').click();
    const dashboardRef = db.doc('advanceFamilyDashboards/AC1');
    const sourceDashboard = {
      sessionId: 'fixture-session',
      children: [{ id: 'ST1', name: 'Fictional Browser Child', className: 'Class One',
        attendance: { '2026-12-01': 'P' } }],
      fees: [{ month: '2026-12', due: 150000, paid: 50000, balance: 100000, discount: 0, advance: 0 }],
      parents: [{ name: 'Private fixture parent', phone: 'private phone' }]
    };
    await dashboardRef.set({ payload: JSON.stringify(sourceDashboard) });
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
    assert.equal(published.fees[0].balance, 100000);
    assert.equal(published.parents, undefined);
    await dashboardRef.update({ payload: JSON.stringify({
      ...sourceDashboard, fees: [{ ...sourceDashboard.fees[0], balance: 90000 }]
    }) });
    await familyPage.getByRole('button', { name: 'Fees and attendance' }).click();
    await familyPage.getByText('School dashboard changed and is awaiting Owner review', { exact: true }).waitFor();
    const cookies = await familyPage.context().cookies();
    const session = cookies.find(cookie => cookie.name === '__session');
    assert(session?.httpOnly && session.secure && session.sameSite === 'Strict');

    ownerPage.once('dialog', confirmation => confirmation.accept());
    await family.getByRole('button', { name: 'Permanently delete' }).click();
    await dialog.getByText('Deleted AC1', { exact: true }).waitFor();
    assert.equal(await dialog.getByText('ST1 · Fictional Browser Child', { exact: true }).count(), 0);
    const profile = await familyPage.request.post(origin + '/identity-v2-api/profile', {
      headers: { Origin: origin }, data: {}
    });
    assert.equal(profile.status(), 401);

    await dialog.getByLabel('Record type').selectOption('EMP');
    assert.equal(await dialog.getByLabel('Designation', { exact: true }).count(), 0);
    await dialog.getByLabel('Name', { exact: true }).fill('Fictional Browser Employee');
    await dialog.getByRole('button', { name: 'Create identity' }).click();
    await dialog.getByText('Created EMP1', { exact: true }).waitFor();
    const employee = dialog.locator('details').filter({ hasText: 'EMP1 · Fictional Browser Employee' });
    await employee.locator('summary').click();
    await employee.getByLabel('Designation', { exact: true }).fill('Administrator');
    await employee.getByLabel('Permission IDs', { exact: false }).fill('attendance');
    await employee.getByLabel('Admin Equal to Owner').check();
    await employee.getByRole('button', { name: 'Save permissions' }).click();
    await dialog.getByText('Access saved for EMP1', { exact: true }).waitFor();
    await employee.locator('summary').click();
    assert.equal(await employee.getByLabel('Designation', { exact: true }).inputValue(), 'Administrator');
    assert.equal(await employee.getByLabel('Admin Equal to Owner').isChecked(), true);
    await employee.getByRole('button', { name: 'Generate password reset link' }).click();
    const employeeReset = employee.getByLabel('Password reset link');
    await employeeReset.waitFor();
    await familyPage.goto(await employeeReset.inputValue());
    const employeePassword = 'fictional employee password';
    await familyPage.getByLabel('New password', { exact: false }).fill(employeePassword);
    await familyPage.getByRole('button', { name: 'Save password' }).click();
    await familyPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await familyPage.getByLabel('Universal ID', { exact: true }).fill('EMP1');
    await familyPage.getByLabel('Password', { exact: true }).fill(employeePassword);
    await familyPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await familyPage.getByLabel('School record ID').fill('emp1');
    await familyPage.getByRole('button', { name: 'Find record' }).click();
    await familyPage.getByText('EMP1 · Fictional Browser Employee · Administrator', { exact: true }).waitFor();
    const ownerOnly = await familyPage.request.post(origin + '/identity-v2-api/owner/list', {
      headers: { Origin: origin }, data: {}
    });
    assert.equal(ownerOnly.status(), 401);
    ownerPage.once('dialog', confirmation => confirmation.accept());
    await employee.getByRole('button', { name: 'Permanently delete' }).click();
    await dialog.getByText('Deleted EMP1', { exact: true }).waitFor();
  } finally {
    await browser?.close();
    await new Promise(resolve => listener.close(resolve));
    await db.terminate();
    await deleteApp(firebase);
  }
});
