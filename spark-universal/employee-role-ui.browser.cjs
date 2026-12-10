'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.TOSS_PLAYWRIGHT||'playwright');
const src=fs.readFileSync(process.env.TOSS_SPARK_STAGED_EMPLOYEE||__dirname+'/stage/employee.js','utf8');
const segment=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i);return src.slice(i,j)};
test('actual staged Employee registration and designation UI keep role off form and never show code before save',async()=>{
 const browser=await chromium.launch({executablePath:process.env.TOSS_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage();await page.setContent('<main id="employee-directory-page"><section id="fixture"></section></main>');
  const helpers=segment('function E(tag,t)','let selectedFolder')+segment('function input(form,label','function area(form,label')+segment('function submit(form,label','async function persist()');
  const feature=segment('function employeeRoleWorkspace(records','function agreement(role,existing')+segment('function mountDirectory()','function resetDirectory()');
  await page.addScriptTag({content:`const fixture=document.querySelector('#fixture');let actualOwner=true,failSave=false,d={records:{},next:{}},selectedFolder='',selectedProfile='',unifiedStaffRegistration={},fixtureCalls=[],lastProfile='',tab=16;
    const mountShell=()=>{},S={academic:{sessions:[]}},BOOT={cloud:true,flush:async()=>{}},owner=()=>actualOwner,guard=()=>{},data=()=>d,panel=title=>{fixture.replaceChildren(E('h2',title));return fixture},
    fields=[['name','Full name','text'],['phone','Mobile number','tel'],['joiningDate','Joining date','date'],['designation','Designation','text'],['salary','Salary','number']],
    today=()=> '2026-12-10',imageFile=async()=>'',unifiedStaffAllocate=async()=>({id:'E1',employeeId:'EMP2'}),persist=async()=>{if(failSave)throw Error('Cloud save conflict')},
    ensureDirectory=()=>{},profileView=id=>{lastProfile=id},toast=message=>{fixtureCalls.push(message)};
    window.confirm=()=>true;window.AdvanceRoles={employeeReleasedNumberInventory:async()=>[{employeeId:'EMP7',oldId:'E9'}],ownerCall:async req=>{fixtureCalls.push(req.action);if(req.action==='employeeRoleTransitionStatus')return null;if(req.action==='status')return {status:'not-provisioned'};if(req.action==='create')return {};if(req.action==='employeeReuseNumber'&&req.id==='E9'&&req.employeeId==='EMP7')return {id:'E10',employeeId:'EMP7'};if(req.action==='employeeRoleTransition')return {id:'A1',oldId:'E1',loginId:'EMP2',role:'Admin',password:'SYNTHETIC-CODE'};throw Error(req.action)},employeeCredentials:(section,result)=>section.append(E('strong',result.password))};
    `+helpers+feature+`window.runRegistration=mountDirectory;window.openSettings=employeeIdentitySettings;window.openDesignation=()=>{fixture.replaceChildren();employeeDesignationControls(fixture,d.records.E1)};window.getState=()=>({d,lastProfile,fixtureCalls});window.setFail=v=>failSave=v;window.setOwner=v=>actualOwner=v;`});
  await page.evaluate(()=>window.runRegistration());
  assert.equal(await page.locator('[name=designation]').count(),0);assert.equal(await page.locator('select').count(),0);await page.getByText('Employee ID: EMP number assigned on Save',{exact:true}).waitFor();
  await page.locator('[name=name]').fill('Synthetic Employee');await page.locator('[name=phone]').fill('00000000000');await page.locator('[name=joiningDate]').fill('2026-12-10');
  await page.getByRole('button',{name:'Save Employee'}).click();await page.waitForFunction(()=>window.getState().lastProfile==='E1');
  assert.equal((await page.evaluate(()=>window.getState())).d.records.E1.employeeId,'EMP2');
  await page.evaluate(()=>window.openSettings());
  await page.getByText('EMP2 · Synthetic Employee',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Manage designation'}).click();
  await page.locator('select').selectOption('Employee');await page.getByRole('button',{name:'Save new designation'}).click();await page.getByText('Designation saved: EMP2 · Employee',{exact:true}).waitFor();assert.equal((await page.evaluate(()=>window.getState())).d.records.E1.designation,'Employee');assert.ok(!(await page.evaluate(()=>window.getState())).fixtureCalls.includes('create'));
  await page.evaluate(()=>window.setFail(true));
  await page.locator('select').selectOption('Admin');await page.getByRole('button',{name:'Save new designation'}).click();
  await page.getByText(/Designation not fully saved/).waitFor();assert.equal(await page.getByText('SYNTHETIC-CODE',{exact:true}).count(),0);
  assert.equal((await page.evaluate(()=>window.getState())).d.records.A1.employeeId,'EMP2');
  await page.evaluate(()=>{window.setFail(false);window.openSettings()});
  await page.getByRole('button',{name:'Register new person as EMP7'}).click();
  await page.getByText('Verified released ID: EMP7',{exact:true}).waitFor();
  await page.locator('[name=name]').fill('Different Synthetic Employee');await page.locator('[name=phone]').fill('00000000001');await page.locator('[name=joiningDate]').fill('2026-12-10');
  await page.getByRole('button',{name:'Save Employee'}).click();await page.waitForFunction(()=>window.getState().lastProfile==='E10');
  assert.equal((await page.evaluate(()=>window.getState())).d.records.E10.employeeId,'EMP7');
  await page.evaluate(()=>{window.setOwner(false);window.openDesignation()});assert.equal(await page.getByRole('button',{name:'Save new designation'}).count(),0);
  await page.evaluate(()=>window.runRegistration());await page.getByText('Only the actual Owner may register employee IDs.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Save Employee'}).count(),0);
 }finally{await browser.close()}
});
