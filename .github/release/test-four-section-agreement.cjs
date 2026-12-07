const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{const exe=process.env.CHROME_PATH||process.env.CONTRAST_CHROME||['/usr/bin/google-chrome','/opt/google/chrome/chrome','/usr/lib/chromium/chromium',chromium.executablePath()].find(x=>fs.existsSync(x));const browser=await chromium.launch({headless:true,...(exe?{executablePath:exe}:{}),args:['--no-sandbox']});try{
 const root=process.argv[2],page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<!doctype html><html data-language="en" data-toss-picture-master="true"><body><div id="root"><div id="employee-directory-page"></div></div><dialog id="dialog"></dialog></body></html>');
 const css=['styles.css','academic.css','language.css','compact.css'].map(n=>fs.readFileSync(path.join(root,n),'utf8')).join('\n');await page.addStyleTag({content:css});
 await page.addScriptTag({content:`
 const WORKSPACE='owner',auth={role:'Owner',id:'O1'},S={school:{name:'Test School',owner:'Test Owner'},employeeDirectory:{records:{O1:{id:'O1',role:'Owner',employeeId:'EMP1',name:'Test Owner'}},next:{Teacher:1},accepted:{}}};
 const BOOT={cloud:true,advanceSalaryPolicyRead:async()=>({pointRate:100,revision:0}),advanceSalaryAssessmentRead:async()=>null,advanceEmploymentPrivateRead:async()=>({}),teacherAgreementPrivateRead:async()=>({}),advanceMonthlyPolicyRead:async()=>null};
 let tab=16,group=3,academicContentOpen=true,ownerSettingsOpen=false;
 const owner=()=>true,editor=()=>true,allowed=()=>true,advanceFullAdmin=()=>false,advanceFullTeacher=()=>false,advancePermissionRows=()=>[],today=()=> '2026-12-08',toast=(m)=>{window.lastToast=m;},render=()=>{},current=()=>({id:'s1',name:'2026',start:'2026-01-01',end:'2026-12-31',classes:[{id:'play',name:'Play',active:true}]});
 window.AdvanceTeacherAgreement={session:current,dates:(s,j,m)=>({start:j,min:'2026-01',max:'2026-12',month:m||'2026-12'})};
 `});
 await page.addScriptTag({content:fs.readFileSync(path.join(root,'employee.js'),'utf8')});
 // Open the actual shipped registration route, not a mock layout function.
 await page.evaluate(()=>{window.AdvanceEmployee.resetRegistration();window.AdvanceEmployee.mountDirectory()});
 await page.waitForSelector('[name=motherName]:visible');
 const form=page.locator('form[data-agreement-revision="simple-v2"]');
 assert.equal(await form.count(),1);assert.equal(await form.locator('[data-agreement-section]:visible').count(),4);
 assert.equal(await form.locator('.advance-agreement-version:visible').count(),1);
 assert.equal(await form.locator('[name=employeeRole][value=Teacher]').isChecked(),true);
 assert.equal(await form.locator('[data-agreement-section=A]>h3').textContent(),'A · Teacher Information');
 const personal=await form.locator('[data-agreement-section=A] label :is(input,select):visible').evaluateAll(es=>es.map(e=>e.name));
 assert.deepEqual(personal,['name','cnic','dob','maritalStatus','phone','email','address','photo','fatherName','familyFatherPhone','motherName','brotherCount','sisterCount']);
 const status=await form.locator('[name=maritalStatus] option').allTextContents();assert.deepEqual(status.sort(),['Engaged','Married','Unmarried'].sort());
 await form.locator('[name=maritalStatus]').selectOption('Engaged');assert.equal(await form.locator('[name=marriageDate]:visible').count(),1);await form.locator('[name=maritalStatus]').selectOption('Single');assert.equal(await form.locator('[name=marriageDate]:visible').count(),0);
 assert.equal(await form.locator('[data-agreement-section=B] table:visible').count(),1);
 assert.equal(await form.locator('[data-agreement-section=B] table tr').nth(1).locator('td').first().textContent(),'Teaching experience');
 assert.equal(await form.locator('.advance-sibling-counts [name=brotherCount]').count(),1);assert.equal(await form.locator('.advance-sibling-counts [name=sisterCount]').count(),1);
 assert.equal(await form.locator('.advance-agreement-repeat:visible').count(),0);
 await form.locator('[name=brotherCount]').fill('4');await form.locator('[name=sisterCount]').fill('3');await form.locator('[name=name]').fill('Ayesha');
 assert.equal(await form.locator('[name=teacherPaySystem]:visible,[name=bonusPayRule]:visible,[name=salary]:visible,[name=qualification]:visible,[name=experience]:visible,[name=gender]:visible,[name=department]:visible,[name=age]:visible').count(),0);
 assert.equal(await form.locator('[name=payPackageChoice]:visible').count(),3);assert.equal(await form.locator('[name=agreementPay]:visible').count(),1);
 await form.locator('[name=payPackageChoice][value=gold]').check();assert.equal(await form.locator('[name=overtimeRateMode]:visible').count(),1);
 await form.locator('[name=payMode]').selectOption('Cash');assert.equal(await form.locator('[name=privateBank]:visible').count(),0);
 // Verify real role-switch handler also completely replaces the Teacher-only controls.
 await form.locator('[name=employeeRole][value=Employee]').check();await page.waitForSelector('[data-agreement-section=A]>h3:text("Worker Information")');
 assert.equal(await form.locator('[name=agreementPay]').count(),0);assert.equal(await form.locator('[name=salary]:visible').count(),1);assert.equal(await form.locator('[name=payPackageChoice]:visible').count(),3);
 assert.equal(await form.locator('[name=name]').inputValue(),'Ayesha');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>window.lastToast||''),'');
 const notifier=fs.readFileSync(path.join(root,'developer-release.js'),'utf8').split('// The Master shell can stay open in an APK for hours.')[1].split('// All limits here')[0];
 await page.addScriptTag({content:"(()=>{const installed={edition:'master',releaseNumber:1},valid=()=>true,tag=(n,t)=>{const e=document.createElement(n);if(t!=null)e.textContent=t;return e;},tr=(en)=>en,get=async()=>({edition:'master',releaseNumber:2,softwareVersion:'1.14.3'});"+notifier.slice(notifier.indexOf('let masterUpdateNotice'))+"})()"});
 await page.waitForSelector('#advance-master-update-notice:visible');assert.match(await page.locator('#advance-master-update-notice').textContent(),/1\.14\.3/);assert.equal(await page.locator('#advance-master-update-notice button').count(),1);
 console.log('PASS actual shipped registration route: Teacher default, exact basic/family fields, three marital choices, one salary ledger, one pay package, role switch, mobile width');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
