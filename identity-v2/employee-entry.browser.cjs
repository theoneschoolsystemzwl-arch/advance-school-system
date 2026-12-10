'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const { chromium } = require('playwright-core');

const fields = [
  ['name', 'Full name', 'text', true], ['fatherName', 'Father name', 'text'], ['email', 'Email', 'email', true],
  ['phone', 'Mobile number', 'tel', true], ['cnic', 'CNIC', 'text'], ['dob', 'Date of birth', 'date'],
  ['address', 'Address', 'text'], ['qualification', 'Qualification', 'text'], ['experience', 'Experience', 'text'],
  ['designation', 'Designation', 'text'], ['joiningDate', 'Joining date', 'date', true],
  ['salary', 'Monthly salary (PKR)', 'number'], ['hours', 'Duty hours', 'text'],
  ['subject', 'Subject / responsibility', 'text']
];

// Use the original entry signatures to exercise the builder's two normal-entry patches.
const employee = `const fields=${JSON.stringify(fields).replaceAll('"', "'")};
const guard=()=>{};
function folder(){guard();unifiedStaffRegistration={role:unifiedStaffStartRole(),existing:null,source:null};agreement(unifiedStaffRegistration.role)}
function mountDirectory(){const host=document.querySelector('#employee-directory-page');if(!host)return;mountShell(host);if(tab===16){const q=unifiedStaffRegistration;return agreement(q.role||unifiedStaffStartRole(),q.existing,q.source,true)}}
window.AdvanceEmployee={folder,mountDirectory};`;

function fixture(stagedIndex) {
  return stagedIndex.replace('</head>', '<script>' + `
    var tab=0,group=3,academicContentOpen=true,ownerSettingsOpen=false;
    var unifiedStaffRegistration={role:'',existing:null,source:null};
    var legacyCalls=[];
    function unifiedStaffStartRole(){return 'Owner'}
    function agreement(...args){legacyCalls.push(args)}
    function mountShell(host){host.replaceChildren()}
    function render(){window.AdvanceEmployee.mountDirectory()}
    window.AdvanceIdentityOwnerToken=async password=>{
      if(password!=='fixture-owner-password')throw Error('Owner authentication failed');
      return 'fixture-owner-token';
    };
    window.AdvanceIdentityOwnerToken.available=()=>true;
  ` + '</script></head>').replace('</body>', `
    <div id="root"><button id="normal-add">Add Employee</button><section id="employee-directory-page"></section></div>
    <script src="/employee.js"></script>
    <script>document.getElementById('normal-add').onclick=()=>window.AdvanceEmployee.folder()</script>
    </body>`);
}

test('normal Employee registration retains canonical profile fields and sends a Universal EMP request', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'toss-employee-entry-'));
  let browser;
  try {
    const info = { edition: 'master', schoolId: 'MASTER', version: 'a'.repeat(40) };
    const index = '<!doctype html><html><head><meta charset="utf-8"><script type="application/json" id="advance-installed-release">' +
      JSON.stringify(info) + '</script></head><body></body></html>';
    writeFileSync(join(directory, 'index.html'), index);
    writeFileSync(join(directory, 'bootstrap.js'), 'window.AdvanceFirebase={};');
    writeFileSync(join(directory, 'employee.js'), employee);
    const stage = spawnSync('python3', [join(__dirname, 'stage-master.py'), directory], { encoding: 'utf8' });
    assert.equal(stage.status, 0, stage.stderr);
    const assets = {
      '/': fixture(readFileSync(join(directory, 'index.html'), 'utf8')),
      '/employee.js': readFileSync(join(directory, 'employee.js'), 'utf8'),
      '/identity-v2-web.js': readFileSync(join(directory, 'identity-v2-web.js'), 'utf8')
    };
    browser = await chromium.launch({ executablePath: process.env.TOSS_CHROMIUM || '/usr/bin/chromium',
      args: ['--no-sandbox'] });
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    let available = true;
    let create;
    await page.route('https://normal-entry.example/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/identity-v2-api/owner/list') {
        assert.equal(route.request().headers().authorization, 'Bearer fixture-owner-token');
        return route.fulfill({ status: available ? 200 : 503, contentType: 'application/json',
          body: JSON.stringify(available ? [] : { error: 'Identity service unavailable' }) });
      }
      if (path === '/identity-v2-api/owner/create') {
        create = route.request().postDataJSON();
        return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ ...create, id: 'EMP1' }) });
      }
      return route.fulfill({ status: assets[path] ? 200 : 404,
        contentType: path.endsWith('.js') ? 'text/javascript' : 'text/html', body: assets[path] || '' });
    });
    await page.goto('https://normal-entry.example/');
    await page.getByRole('button', { name: 'Add Employee', exact: true }).click();
    const host = page.locator('#employee-directory-page');
    await host.getByLabel('Owner password').fill('fixture-owner-password');
    await host.getByRole('button', { name: 'Verify Owner' }).click();
    await host.getByLabel('Full name', { exact: true }).waitFor();
    for (const [name, label] of fields.filter(([name]) => name !== 'designation')) {
      assert.equal(await host.getByLabel(label, { exact: true }).count(), 1, name);
    }
    assert.equal(await host.getByLabel('Designation', { exact: true }).count(), 0);
    assert.equal(await host.locator('[name=employeeRole]').count(), 0);
    await host.getByLabel('Full name', { exact: true }).fill('Fictional Universal Employee');
    await host.getByLabel('Father name', { exact: true }).fill('Fictional father');
    await host.getByLabel('Mobile number', { exact: true }).fill('03000000000');
    await host.getByLabel('Joining date', { exact: true }).fill('2026-12-01');
    await host.getByLabel('Monthly salary (PKR)', { exact: true }).fill('45000');
    assert.deepEqual(await host.locator('input').evaluateAll(inputs => inputs.filter(input => !input.validity.valid).map(input => [input.name,input.validationMessage])), []);
    await host.getByRole('button', { name: 'Create Employee', exact: true }).click();
    await host.getByText('Created EMP1 · Fictional Universal Employee', { exact: true }).waitFor();
    assert.equal(create.kind, 'EMP');
    assert.equal(create.name, 'Fictional Universal Employee');
    assert.equal(create.profile.fatherName, 'Fictional father');
    assert.equal(create.profile.salary, '45000');
    assert.equal(create.profile.designation, undefined);
    assert.deepEqual(await page.evaluate(() => legacyCalls), []);

    available = false;
    await page.reload();
    await page.getByRole('button', { name: 'Add Employee', exact: true }).click();
    await host.getByLabel('Owner password').fill('fixture-owner-password');
    await host.getByRole('button', { name: 'Verify Owner' }).click();
    await host.getByText('Identity service unavailable', { exact: true }).waitFor();
    assert.equal(await host.getByRole('button', { name: 'Create Employee', exact: true }).count(), 0);
    assert.deepEqual(await page.evaluate(() => legacyCalls), []);

    await page.evaluate(() => {
      unifiedStaffRegistration={role:'Teacher',existing:'T1',source:null};
      tab=16;
      window.AdvanceEmployee.mountDirectory();
    });
    assert.deepEqual(await page.evaluate(() => legacyCalls[0].slice(0, 2)), ['Teacher', 'T1']);
  } finally {
    await browser?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
