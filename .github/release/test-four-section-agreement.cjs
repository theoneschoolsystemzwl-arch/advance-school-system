const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{const exe=process.env.CHROME_PATH||process.env.CONTRAST_CHROME||['/usr/bin/google-chrome','/opt/google/chrome/chrome','/usr/lib/chromium/chromium',chromium.executablePath()].find(x=>fs.existsSync(x));const browser=await chromium.launch({headless:true,...(exe?{executablePath:exe}:{}),args:['--no-sandbox']});try{
 const root=process.argv[2],page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://agreement.test/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html data-language="en" data-toss-picture-master="true"><body><div id="root"><div id="employee-directory-page"></div></div><dialog id="dialog"></dialog></body></html>'}));await page.goto('http://agreement.test/');
 const css=['styles.css','academic.css','language.css','compact.css'].map(n=>fs.readFileSync(path.join(root,n),'utf8')).join('\n');await page.addStyleTag({content:css});
 await page.addScriptTag({content:`
 const WORKSPACE='owner',auth={role:'Owner',id:'O1'},S={school:{name:'Test School',owner:'Test Owner'},employeeDirectory:{records:{O1:{id:'O1',role:'Owner',employeeId:'EMP1',name:'Test Owner'}},next:{Teacher:1},accepted:{}}};
 const BOOT={cloud:true,advanceStaffIdentity:async(seed,used,role,id,requested,preview)=>{if(!preview)throw Error('Synthetic test must never allocate an actual employee');return {employeeId:'EMP2',next:{ids:{O1:'EMP1'}}}},advanceAgreementDraftScope:()=> 'test-owner-uid',advanceSalaryPolicyRead:async()=>({pointRate:100,revision:0}),advanceSalaryAssessmentRead:async()=>null,advanceEmploymentPrivateRead:async()=>({}),teacherAgreementPrivateRead:async()=>({}),advanceMonthlyPolicyRead:async()=>null};
 let tab=16,group=3,academicContentOpen=true,ownerSettingsOpen=false;
 const owner=()=>true,advanceSchoolOwnerAuthority=()=>owner(),editor=()=>true,allowed=()=>true,advanceFullAdmin=()=>false,advanceFullTeacher=()=>false,advancePermissionRows=()=>[],today=()=> '2026-12-08',toast=(m)=>{window.lastToast=m;},render=()=>{},mockSession=()=>({id:'s1',name:'2026',start:'2026-01-01',end:'2026-12-31',classes:[{id:'play',name:'Play',active:true}]});
 window.AdvanceTeacherAgreement={staffSession:mockSession,session:mockSession,dates:(s,j,m)=>({start:j,min:'2026-01',max:'2026-12',month:m||'2026-12'})};
 `});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'employee.js'),'utf8')});
 await page.evaluate(()=>{window.AdvanceEmployee.resetRegistration();window.AdvanceEmployee.mountDirectory()});
 // The new neutral EMP intake intentionally replaces the legacy role-selection entry.
 // Verify it directly, then exercise the same unchanged agreement via its existing visitor-source route.
 const employeeSource=fs.readFileSync(path.join(root,'employee.js'),'utf8');
 const universal=employeeSource.includes('function basicEmployeeRegistration('),hasDesignation=employeeSource.includes('function appendAdminOwnerAuthority(');
 const openAgreement=()=>page.evaluate(()=>{tab=16;group=3;academicContentOpen=true;window.AdvanceEmployee.agreement('Teacher',null,{},true)});
 if(universal){
   await page.waitForSelector('[name=employeeNumber]:visible');
   assert.equal(await page.locator('[name=designation]:visible').count(),0);
   assert.equal(await page.locator('[name=employeeRole]:visible').count(),hasDesignation?3:0);
   if(hasDesignation)assert.equal(await page.locator('[name=employeeRole][value=Owner]').isDisabled(),true);
   await openAgreement();
 }
 await page.waitForSelector('[name=motherName]:visible');
 const form=page.locator('form[data-agreement-revision="point-skill-v1"]');
 await page.waitForFunction(()=>!document.querySelector('.advance-skill-body input[type=checkbox]').disabled);
 assert.equal(await form.locator('[data-agreement-section]:visible').count(),3);
 assert.equal(await form.locator('.advance-skill-head').count(),9);
 assert.equal(await form.locator('[name=payScale]:visible').count(),0);
 assert.equal(await form.locator('[name=salaryBasis]:visible').count(),0);
 assert.equal(await form.locator('[data-agreement-section=B] [name=agreementDuration]:visible').count(),1);
 assert.equal(await form.locator('[name=payPackageChoice]:visible').count(),3);
 // No global current() exists in production: the academic bridge supplies the selected session.
 assert.equal(await page.evaluate(()=>typeof current),'undefined');
 assert.equal(await form.locator('[name=assignedClass]').count(),0);
 assert.equal(await form.locator('[name=gradeClass]:visible').count(),0);
 const save=form.locator('[data-agreement-save]');
 assert.equal(await save.isEnabled(),true);
 await save.click();
 assert.match(await form.locator('[data-agreement-save-status]').innerText(),/Save failed:.*Full name/);
 assert.equal(await save.isEnabled(),true);
 await form.locator('[name=name]').fill('Test Teacher');
 await form.locator('[name=email]').fill('teacher@example.test');
 await form.locator('[name=phone]').fill('03000000000');
 await form.locator('[name=confirmed]').check();
 await save.click();
 assert.match(await form.locator('[data-agreement-save-status]').innerText(),/Select at least one skill or qualification/);
 assert.equal(await save.isEnabled(),true);

 await form.getByLabel('I know English / English Teacher').check();
 await form.getByLabel('Teaching Experience (Years)').selectOption('3');
 await form.locator('.advance-skill-head').nth(1).click();
 await form.getByLabel('I know Math / Math Teacher').check();
 await form.getByLabel('Teaching Experience (Years)').selectOption('2');
 await form.locator('.advance-skill-head').nth(2).click();
 await form.getByLabel('I know Computer / Computer Teacher').check();
 await form.getByLabel('Teaching Experience (Years)').selectOption('1');
 await form.locator('.advance-skill-head').nth(3).click();
 await form.locator('.advance-skill-body select').first().selectOption('Matric Science');
 await form.getByLabel('Obtained Marks').fill('880');
 assert.match(await form.locator('[data-skill-percent]').innerText(),/80.0%.*10 points/);
 await form.locator('.advance-skill-head').nth(4).click();
 await form.locator('.advance-skill-body select').first().selectOption('ICS');
 await form.getByLabel('Salary Minus (PKR)').fill('600');
 await page.waitForFunction(()=>document.querySelector('[name=agreementPay]').value==='9000');
 // 14 + 11 + 8 + (35 + 10) + 18 = 96 points, less 600.
 assert.equal(await form.locator('[name=agreementPay]').inputValue(),'9000');
 assert.equal(await form.locator('[name=agreementPay]').evaluate(e=>new FormData(e.form).get('agreementPay')),'9000');
 assert.equal(await form.locator('[name=agreementPay]').isEditable(),false);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 // Save unfinished work, including a file, before any required-field validation.
 await form.locator('[name=name]').fill('Draft Teacher');
 await form.locator('.advance-skill-head').nth(3).click();
 await form.getByLabel('Qualification certificate available').check();
 await form.locator('.advance-skill-body input[type=file]').setInputFiles({name:'matric.pdf',mimeType:'application/pdf',buffer:Buffer.from('test certificate')});
 await form.getByRole('button',{name:'Save Step · Matric',exact:true}).click();
 await page.waitForFunction(()=>[...document.querySelectorAll('[data-draft-note]')].some(n=>n.textContent.includes('Matric saved on this device')));
 if(universal)await openAgreement();else await page.evaluate(()=>{window.AdvanceEmployee.resetRegistration();window.AdvanceEmployee.mountDirectory()});
 await page.waitForSelector('form[data-agreement-revision="point-skill-v1"] .advance-skill-head');
 await form.getByRole('button',{name:'Resume Saved Draft',exact:true}).click();
 await page.waitForFunction(()=>[...document.querySelectorAll('[data-draft-note]')].some(n=>n.textContent.includes('Draft restored')));
 assert.equal(await form.locator('[name=name]').inputValue(),'Draft Teacher');
 assert.equal(await form.locator('[name=agreementPay]').inputValue(),'9000');
 assert.match(await form.locator('.advance-skill-body').innerText(),/matric.pdf/);
 assert.equal(await form.getByRole('button',{name:'Save Step · Personal & Family',exact:true}).count(),1);
 assert.equal(await form.getByRole('button',{name:'Save Step · Salary & Agreement',exact:true}).count(),1);
 assert.equal(await form.getByRole('button',{name:'Save Step · Appointment & Documents',exact:true}).count(),1);
 assert.equal(await page.evaluate(()=>Object.keys(S.employeeDirectory.records).length),1);

 // Existing EMP1–EMP5 keep their identity and salary when edited without a new assessment.
 await page.evaluate(()=>{
   const rec=(id,employeeId,role)=>({id,employeeId,role,name:'Existing '+id,email:id+'@example.test',phone:'03000000000',salary:'10000',status:'Agreement saved',terms:'Existing terms',confirmed:true,joiningDate:'2026-01-01',designation:role});
   Object.assign(S.employeeDirectory.records,{O1:rec('O1','EMP1','Owner'),A1:rec('A1','EMP2','Admin'),T1:rec('T1','EMP3','Teacher'),T2:rec('T2','EMP4','Teacher'),E1:rec('E1','EMP5','Employee')});
   S.school.owner='Existing O1';S.school.email='O1@example.test';S.school.phone='03000000000';
   window.AdvanceTeacherAgreement.read=id=>{const r=S.employeeDirectory.records[id];return r?.role==='Teacher'?{...r,sessionId:'s1',sessionName:'2026',agreementPay:'10000',teacherPaySystem:'day',payRuleEffectiveMonth:'2026-01',agreementDuration:'1 Year',agreementType:'Contract',payMode:'Cash',agreementStart:'2026-01-01',agreementEnd:'2026-12-31'}:null};
   window.AdvanceRoles={profileControls:async()=>{}};
   BOOT.advanceSalaryAssessmentRead=async id=>id==='T2'?{revision:1,payload:JSON.stringify({stages:Array.from({length:9},(_,i)=>i===5?{degree:'BSc',year:'2020',percent:'95',board:'Old University',subject:'Science',grade:'A',proof:{id:'old-cert'},certificate:true,jobs:[{school:'Old School',designation:'Teacher',subject:'Math',start:'2021-01-01',end:'2022-01-01',years:1,cert:true,proof:{id:'old-job'}}]}:{jobs:[]})})}:null;
 });
 for(const [tabId,id] of [[43,'O1'],[17,'A1'],[18,'T1'],[18,'T2'],[19,'E1']]){
  await page.evaluate(({tabId})=>{tab=tabId;window.AdvanceEmployee.resetRegistration();window.AdvanceEmployee.mountDirectory()},{tabId});
  await page.locator('.emp-card').filter({hasText:'Existing '+id}).click();
  await page.getByRole('button',{name:'Edit agreement',exact:true}).click();
  await page.waitForSelector('form[data-agreement-revision="point-skill-v1"] .advance-skill-head');
  await page.waitForFunction(()=>!document.querySelector('.advance-skill-body input[type=checkbox]').disabled);
  const pay=id.startsWith('T')?'agreementPay':'salary';
  assert.equal(await form.locator('[name='+pay+']').inputValue(),'10000');
  assert.equal(await form.locator('.advance-skill-head').count(),9);
  assert.equal(await form.locator('[name=payScale]:visible').count(),0);
  assert.equal(await form.locator('[name=name]').inputValue(),'Existing '+id);
  if(id==='T2'){
   await form.locator('.advance-skill-head').nth(5).click();
   assert.equal(await form.locator('.advance-skill-body select').first().inputValue(),'BSc');
   assert.match(await form.locator('[data-skill-percent]').innerText(),/95.0%.*15 points/);
   assert.equal(await form.getByLabel('Obtained Marks').inputValue(),'');
   assert.equal(await form.getByLabel('School Name').inputValue(),'Old School');
   assert.equal(await form.getByLabel('Classes Taught').inputValue(),'Math');
   assert.equal(await form.locator('[data-skill-points="5"]').innerText(),'50 pts');
  }
 }
 
 // Setup failure must leave the button clickable and display the real error on tap.
 await page.evaluate(()=>{window.AdvanceTeacherAgreement.session=()=>{throw Error('Select an open academic session first.')};tab=16;window.AdvanceEmployee.resetRegistration()});
 if(universal)await openAgreement();else await page.evaluate(()=>window.AdvanceEmployee.mountDirectory());
 await page.waitForSelector('[data-agreement-save]');
 assert.equal(await save.isEnabled(),true);
 await save.click();
 assert.match(await form.locator('[data-agreement-save-status]').innerText(),/Select an open academic session first/);
 assert.deepEqual(errors,[]);
 console.log('PASS fixed nine tabs, live 96 points × 100 − 600 = 9000, read-only agreement salary, all five existing employee edit routes and saved pay preserved');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
