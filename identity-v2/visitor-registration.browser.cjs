'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createServer: https } = require('node:https');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright-core');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { createServer } = require('./server.cjs');

const projectId = 'demo-toss-identity-v2';
const origin = 'https://127.0.0.1:8684';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (![authHost, process.env.FIRESTORE_EMULATOR_HOST].every(host => /^127\.0\.0\.1:\d+$/.test(host || ''))) {
  throw new Error('Local Auth and Firestore emulators are required');
}

test('visitor self-registration, private credentials, owner deletion and safe ID reuse through browser and emulators', async () => {
  const app = initializeApp({ projectId });
  const db = getFirestore(app);
  const auth = getAuth(app);
  const ownerEmail = 'visitor-test-owner@example.test';
  const ownerPassword = 'fixture owner password';
  const owner = await auth.createUser({ email: ownerEmail, password: ownerPassword });
  const api = createServer({ db, auth, origin, projectId, ownerUid: owner.uid, permissions: [],
    proxyHops: 0, rateKey: 'local-visitor-browser-test-rate-key' });
  const markup = '<!doctype html><meta charset="utf-8"><script type="application/json" id="advance-installed-release">'+
    '{"edition":"master","schoolId":"MASTER"}</script><div id="root"><header class="top"><button data-action="login">Login</button></header></div>'+
    '<script src="/identity-v2-web.js" defer></script>';
  const listener = https({ key: readFileSync(process.env.TOSS_TEST_TLS_KEY),
    cert: readFileSync(process.env.TOSS_TEST_TLS_CERT) }, (req, res) => {
    if (req.url === '/identity-v2-web.js') {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(readFileSync(join(__dirname, 'web.js')));
    } else if (req.url.startsWith('/identity-v2-api/')) api(req, res);
    else { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(markup); }
  });
  let browser;
  try {
    await new Promise((resolve, reject) => listener.listen(8684, '127.0.0.1', resolve).once('error', reject));
    browser = await chromium.launch({ executablePath: process.env.TOSS_CHROMIUM || '/usr/bin/chromium',
      args: ['--no-sandbox'] });
    const page = await browser.newPage({ ignoreHTTPSErrors: true });
    page.setDefaultTimeout(12000);
    await page.goto(origin);
    await page.getByRole('button', { name: 'Universal ID login' }).click();
    await page.getByRole('button', { name: 'Create visitor account' }).click();
    await page.getByLabel('Visitor type').selectOption('TV');
    await page.getByLabel('Full name').fill('Fictional Teacher Visitor');
    const password = 'fictional visitor browser password';
    await page.getByLabel('Password (at least 12 characters)').fill(password);
    await page.getByRole('button', { name: 'Create visitor account' }).click();
    await page.getByText('Your login ID: TV1', { exact: true }).waitFor();
    const alias = (await db.doc('tossIdentityV2Numbers/TV1').get()).data();
    const record = (await db.doc('tossIdentityV2Records/' + alias.internalId).get()).data();
    assert.equal(record.kind, 'TV');
    assert.equal(record.designation, '');
    assert.equal(record.adminEqualToOwner, false);
    assert.deepEqual(record.permissions, []);
    assert.notEqual(record.credential.digest, password);
    assert.equal(record.credential.digest.length, 64);
    const post = (path, data = {}, headers = {}) => page.request.post(origin + '/identity-v2-api' + path,
      { headers: { Origin: origin, ...headers }, data });
    assert.equal((await post('/visitor/register', { kind: 'EMP', name: 'Invalid', password })).status(), 400);
    assert.equal((await post('/visitor/register', { kind: 'PV', name: 'Invalid', password }, { Origin: 'https://invalid.example' })).status(), 403);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByLabel('Universal ID', { exact: true }).fill('TV1');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByText('Fictional Teacher Visitor', { exact: true }).waitFor();
    assert.equal((await post('/owner/list')).status(), 401);
    assert.equal((await post('/school/record', { id: 'EMP1' })).status(), 403);
    const answer = await fetch('http://' + authHost +
      '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ownerEmail, password: ownerPassword, returnSecureToken: true }) });
    const { idToken } = await answer.json();
    assert(idToken);
    const ownerHeaders = { Authorization: 'Bearer ' + idToken };
    const listing = await post('/owner/list', {}, ownerHeaders);
    assert.equal(listing.status(), 200);
    assert((await listing.json()).some(item => item.id === 'TV1'));
    const removed = await post('/owner/delete', { internalId: alias.internalId }, ownerHeaders);
    assert.equal(removed.status(), 200);
    assert.equal((await post('/profile')).status(), 401);
    assert.equal((await db.doc('tossIdentityV2Numbers/TV1').get()).exists, false);
    assert.equal((await db.doc('tossIdentityV2Records/' + alias.internalId).get()).exists, false);
    const fresh = await post('/visitor/register', { kind: 'TV', name: 'Replacement', password });
    assert.equal(fresh.status(), 200);
    assert.equal((await fresh.json()).id, 'TV1');
    assert.notEqual((await db.doc('tossIdentityV2Numbers/TV1').get()).data().internalId, alias.internalId);
    const parent = await post('/visitor/register', { kind: 'PV', name: 'Fictional Parent Visitor', password });
    assert.equal(parent.status(), 200);
    assert.equal((await parent.json()).id, 'PV1');
    const authUsers = await auth.listUsers();
    assert.deepEqual(authUsers.users.map(user => user.uid), [owner.uid]);
  } finally {
    await browser?.close();
    await new Promise(resolve => listener.close(resolve));
    await db.terminate();
    await deleteApp(app);
  }
});
