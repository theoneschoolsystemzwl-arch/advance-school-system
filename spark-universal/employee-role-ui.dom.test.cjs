'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require(process.env.TOSS_JSDOM||'jsdom');
const src=fs.readFileSync(process.env.TOSS_SPARK_STAGED_EMPLOYEE||__dirname+'/stage/employee.js','utf8');
const segment=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i);return src.slice(i,j)};
const wait=async(fn)=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,10))}throw Error('Fixture did not settle')};
test('actual staged Employee registration and designation DOM omit designation and withhold code on failed save',async()=>{
 const dom=new JSDOM('<main id="fixture"></main>',{runScripts:'outside-only'}),win=dom.window;
 try{
  const helpers=segment('function E(tag,t)','let selectedFolder')+segment('function input(form,label','function area(form,label')+segment('function submit(form,label','async function persist()');
  const feature=segment('function employeeRoleWorkspace(records','function agreement(role,existing');
  win.eval(`const fixture=document.querySelector('#fixture');let actualOwner=true,failSave=false,d={records:{},next:{}},selectedFolder='',selectedProfile='',unifiedStaffRegistration={},fixtureCalls=[],lastProfile='';
    const S={academic:{sessions:[]}},BOOT={cloud:true,flush:async()=>{}},owner=()=>actualOwner,guard=()=>{},data=()=>d,panel=title=>{fixture.replaceChildren(E('h2',title));return fixture},
    fields=[['name','Full name','text'],['phone','Mobile number','tel'],['joiningDate','Joining date','date'],['designation','Designation','text'],['salary','Salary','number']],
    today=()=> '2026-12-10',imageFile=async()=>'',unifiedStaffAllocate=async()=>({id:'E1',employeeId:'EMP2'}),persist=async()=>{if(failSave)throw Error('Cloud save conflict')},
    ensureDirectory=()=>{},profileView=id=>{lastProfile=id},toast=message=>{fixtureCalls.push(message)};
    window.confirm=()=>true;window.AdvanceRoles={employeeReleasedNumberInventory:async()=>[{employeeId:'EMP7',oldId:'E9'}],ownerCall:async req=>{fixtureCalls.push(req.action);if(req.action==='employeeRoleTransitionStatus')return null;if(req.action==='status')return {status:'not-provisioned'};if(req.action==='create')return {};if(req.action==='employeeReuseNumber'&&req.id==='E9'&&req.employeeId==='EMP7')return {id:'E10',employeeId:'EMP7'};if(req.action==='employeeRoleTransition')return {id:'A1',oldId:'E1',loginId:'EMP2',role:'Admin',password:'SYNTHETIC-CODE'};throw Error(req.action)},employeeCredentials:(section,result)=>section.append(E('strong',result.password))};
    `+helpers+feature+`window.runRegistration=basicEmployeeRegistration;window.openSettings=employeeIdentitySettings;window.openDesignation=()=>{fixture.replaceChildren();employeeDesignationControls(fixture,d.records.E1)};window.getState=()=>({d,lastProfile,fixtureCalls});window.setFail=v=>failSave=v;window.setOwner=v=>actualOwner=v;`);
  win.runRegistration();
  const doc=win.document;
  assert.equal(doc.querySelectorAll('[name=designation]').length,0);assert.equal(doc.querySelectorAll('select').length,0);
  doc.querySelector('[name=name]').value='Synthetic Employee';doc.querySelector('[name=phone]').value='00000000000';doc.querySelector('[name=joiningDate]').value='2026-12-10';
  doc.querySelector('form').dispatchEvent(new win.Event('submit',{cancelable:true}));await wait(()=>win.getState().lastProfile==='E1');
  assert.equal(win.getState().d.records.E1.employeeId,'EMP2');
  win.openSettings();
  assert.ok(doc.body.textContent.includes('EMP2 · Synthetic Employee'));
  assert.ok(doc.body.textContent.includes('Designation not assigned'));
  [...doc.querySelectorAll('button')].find(b=>b.textContent==='Manage designation').click();
  await wait(()=>!!doc.querySelector('select'));
  win.setFail(true);
  doc.querySelector('select').value='Admin';[...doc.querySelectorAll('button')].find(b=>b.textContent==='Save new designation').click();
  await wait(()=>doc.body.textContent.includes('Designation not fully saved'));assert.equal(doc.body.textContent.includes('SYNTHETIC-CODE'),false);
  assert.equal(win.getState().d.records.A1.employeeId,'EMP2');
  win.setFail(false);win.openSettings();
  await wait(()=>doc.body.textContent.includes('Register new person as EMP7'));
  [...doc.querySelectorAll('button')].find(b=>b.textContent==='Register new person as EMP7').click();
  await wait(()=>doc.body.textContent.includes('Verified released ID: EMP7'));
  doc.querySelector('[name=name]').value='Different Synthetic Employee';doc.querySelector('[name=phone]').value='00000000001';doc.querySelector('[name=joiningDate]').value='2026-12-10';
  doc.querySelector('form').dispatchEvent(new win.Event('submit',{cancelable:true}));await wait(()=>win.getState().lastProfile==='E10');
  assert.equal(win.getState().d.records.E10.employeeId,'EMP7');assert.equal(win.getState().d.records.E10.name,'Different Synthetic Employee');
  win.setOwner(false);win.openDesignation();assert.equal(doc.body.textContent.includes('Save new designation'),false);
 }finally{win.close()}
});
