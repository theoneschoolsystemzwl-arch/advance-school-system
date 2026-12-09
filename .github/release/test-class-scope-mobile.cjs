const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=process.argv[2];
const role=fs.readFileSync(path.join(root,'role-accounts.js'),'utf8');
const css=['styles.css','academic.css','language.css','compact.css'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
const member=role.slice(role.indexOf('function teacherSelfPanel('),role.indexOf('// Scope grants are owner-issued'));
const portal=role.slice(role.indexOf('const scopeModules='),role.indexOf('window.AdvanceClassScopeOwner='));
assert.ok(portal.includes('async function scopePortal'));
const mount=role.match(/if\(p\.role==='Teacher'\)\{dash\.hidden=true;([^}]+)teacherSelfPanel\(box,x,p,nav,sub,panel\);scopePortal\(x,p,box,nav,sub,panel,epoch\);return\}/);
assert.ok(mount,'Scoped navigation must be configured in the real Teacher dashboard');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CONTRAST_CHROME||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:360,height:800}});
  await page.setContent('<html data-app="1"><head><style>'+css+'</style></head><body><div id="root"><div class="navgroups"><button>Owner nav</button></div></div><main id="advance-member-page"><div id="box"><div id="nav" class="navgroups member-teacher-nav"></div><div id="sub" class="subnav numbered-tabs member-teacher-nav"></div><section id="panel"></section></div></main></body></html>');
  assert.equal(await page.getByText('Owner nav').isVisible(),false);
  await page.addScriptTag({content:`
   const E=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
   const B=(text,fn)=>{const e=E('button',text);e.onclick=fn;return e};
   const portalEpoch=1;let portalTimer;const epoch=1;
   const box=document.querySelector('#box'),nav=document.querySelector('#nav'),sub=document.querySelector('#sub'),panel=document.querySelector('#panel');
   const p={id:'T2',role:'Teacher'},g={enabled:true,uid:'teacher',revision:'revision',sessionId:'s1',duty:'Teacher',scopes:['c0'],modules:['exams','friday','studentAttendance','selfAttendance','syllabus','calendar']};
   const d='2026-12-01',acl={classId:'play',students:['ST1'],subjects:{math:25},terms:[0],fridayDates:[d],attendanceDates:[d],syllabusSlots:['slot1'],calendarDates:[d]};
   const data={classId:'play',name:'Play',session:'2026',students:[{roll:1,name:'Student A',id:'ST1',section:'A'}],modules:g.modules,syllabus:[{key:'slot1',label:'Study slot',fields:{classwork:'Old topic'}}],calendarDates:[d],classCalendar:{},calendar:[],subjects:[{id:'math',name:'Math',maximum:25}],terms:[{id:0,label:'Term 1'}],exams:{ST1:[[]]},friday:{[d]:{ST1:null}},attendance:{ST1:{[d]:'P'}},ownAttendanceDates:[d],ownAttendance:{[d]:{checkIn:'08:00',checkOut:'14:00'}}};
   const writes=[];let sequence=0,activated=false,failPendingOnce=true;window.testActivateEdit=()=>{activated=true};if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=>String(++sequence).padStart(32,'0')});
   const x={classScope:g,auth:{currentUser:{uid:'teacher'}},app:{},f:{db:{getFirestore:()=>({}),doc:(db,...parts)=>parts.join('/'),collection:(db,...parts)=>parts.join('/'),where:(...a)=>a,query:(...a)=>a,getDocsFromServer:async()=>{if(failPendingOnce){failPendingOnce=false;throw Object.assign(Error('network interrupted'),{code:'unavailable'})}return {docs:writes.map(({id,record})=>({id,data:()=>record}))}},getDocFromServer:async ref=>({exists:()=>true,data:()=>ref.endsWith('c0')?{revision:g.revision,payload:JSON.stringify(data),acl:activated?acl:undefined}:g}),serverTimestamp:()=>({seconds:100,nanoseconds:0}),writeBatch:()=>{const pending=[];return {set:(ref,record)=>pending.push({id:ref.split('/').at(-1),record}),commit:async()=>{writes.push(...pending)}}}}}};
   window.testWrites=writes;
   async function panelRecord(){return {...data,payroll:[{month:'2026-12',basic:1000,net:1000,paid:500,balance:500,status:'Partial'}]}}
   ${member}
   ${portal}
   ${mount[1]}
   teacherSelfPanel(box,x,p,nav,sub,panel);scopePortal(x,p,box,nav,sub,panel,epoch);
  `});
  await page.getByRole('button',{name:'Play',exact:true}).click({timeout:5000});
  await page.getByText('Student A',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Term examinations',exact:true}).click();
  await page.getByText(/Edit permission is not yet activated/).waitFor();
  await page.evaluate(()=>window.testActivateEdit());
  await page.getByRole('button',{name:'Check Edit Access Again',exact:true}).click();
  await page.getByText(/Could not load your saved edits: unavailable/).waitFor();
  await page.getByRole('button',{name:'Retry edit access',exact:true}).click();
  await page.getByLabel('Math / 25').fill('20');
  await page.getByRole('button',{name:'Save · Student A',exact:true}).click();
  await page.getByText(/Saved successfully/).waitFor();
  await page.getByRole('button',{name:'Friday tests',exact:true}).click();
  await page.getByLabel('Total marks / 100').fill('85');
  await page.getByRole('button',{name:'Save · Student A',exact:true}).click();
  await page.getByText(/Saved successfully/).waitFor();
  await page.getByRole('button',{name:'Student attendance',exact:true}).click();
  await page.getByLabel('Attendance',{exact:true}).selectOption('A');
  await page.getByRole('button',{name:'Save attendance',exact:true}).click();
  await page.getByText(/Saved successfully/).waitFor();
  await page.getByRole('button',{name:'Syllabus',exact:true}).click();
  await page.getByLabel('Classwork',{exact:true}).fill('New topic');
  await page.getByRole('button',{name:'Save syllabus',exact:true}).click();
  await page.getByText(/Saved successfully/).waitFor();
  await page.getByRole('button',{name:'Calendar',exact:true}).click();
  await page.getByLabel('Class event / reminder',{exact:true}).fill('Class quiz');
  await page.getByRole('button',{name:'Save class event',exact:true}).click();
  await page.getByText(/Saved successfully/).waitFor();
  await page.getByRole('button',{name:'Teacher',exact:true}).click();
  await page.getByRole('button',{name:'My attendance',exact:true}).click();
  await page.getByText('08:00',{exact:true}).waitFor();
  await page.getByRole('button',{name:'My pay',exact:true}).click();
  await page.getByRole('cell',{name:'2026-12',exact:true}).waitFor();
  const edits=await page.evaluate(()=>window.testWrites.map(v=>v.record));
  assert.deepEqual(edits.map(v=>[v.module,v.student,v.value]),[['exams','ST1',20],['friday','ST1',85],['studentAttendance','ST1','A'],['syllabus','','New topic'],['calendar','','Class quiz']]);
  assert.ok(edits.every(v=>v.scope==='c0'&&v.classId==='play'&&v.status==='pending'));
  assert.ok(await page.getByRole('button',{name:'Refresh classes',exact:true}).isVisible());
  await page.getByRole('button',{name:'Dashboard',exact:true}).click();
  await page.getByText('My personal overview',{exact:true}).waitFor();
  await page.getByText('My assigned classes',{exact:true}).waitFor();
  console.log('PASS mobile T2 Play class: edit and save marks, Friday tests, attendance, monthly self attendance; Owner navigation unchanged');
  const familyPage=await browser.newPage({viewport:{width:360,height:800}});
  await familyPage.setContent('<html data-app="1"><head><style>'+css+'</style></head><body><main id="advance-member-page"><div id="family-box"></div></main></body></html>');
  const familyTools=role.slice(role.indexOf('function memberDashboardPortrait('),role.indexOf('function memberFamilyOverview('));
  const familyLayout=role.slice(role.indexOf('const familyCalendarKinds='),role.indexOf('window.AdvanceFamilyStaffChat='));
  await familyPage.addScriptTag({content:`
   const E=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
   const B=(text,fn)=>{const e=E('button',text);e.onclick=fn;return e};
   const teacherSchoolDay=()=>({date:'2026-12-09'}),teacherPayMoney=n=>n==null?'—':'PKR '+n/100;window.AdvanceVersionBadge=()=>E('small','Anjum.V.17.2');
   const portalEpoch=1;let portalTimer;const familyDashboardCollection='advanceFamilyDashboards',familyRef=()=>({}),logout=()=>{},familyChat=host=>host.append(E('p','Family thread')),familyPerson=(host,c)=>host.append(E('p',c.name)),familyEditProfile=async host=>host.replaceChildren(E('p','Parent editor')),diaryIdentity=async()=>{},diaryEditor=(host,x,s,c)=>host.append(E('p','Diary for '+c.id));
   const data={parents:[{kind:'father',name:'Father'},{kind:'mother',name:'Mother'}],children:['Ahmad','Ahad','Muntaha'].map((name,i)=>({id:'ST'+(i+1),classId:'class'+i,className:'Class '+i,name,roll:1})),sessionName:'2026',sessionId:'s1',calendar:[{name:'Winter Vacation',kind:'vacation',start:'2026-12-20',end:'2026-12-28',color:'#f8d2a7'}],start:'2026-01-01',end:'2026-12-31',fees:[{month:'2026-12',due:5380000,paid:10000,balance:5370000}]};
   ${portal.slice(portal.indexOf('function scopeTable('),portal.indexOf('function scopeCanEdit('))}
   ${familyTools}
   ${familyLayout}
   familyDashboard(document.querySelector('#family-box'),{auth:{currentUser:{uid:'family'}},f:{db:{getDocFromServer:async()=>({data:()=>({payload:JSON.stringify(data)})})}}},{id:'AC1',name:'Family'},1);
  `});
  await familyPage.getByText('Family fee account',{exact:true}).waitFor();
  const dims=await familyPage.evaluate(()=>{const card=document.querySelector('.family-compact-card'),tabs=document.querySelector('.family-folder-tabs');return {height:card.getBoundingClientRect().height,cardWidth:card.clientWidth,scroll:card.scrollWidth,tabWidth:tabs.clientWidth,tabScroll:tabs.scrollWidth,count:tabs.children.length}});
  assert.ok(dims.height<=350,'Compact family card should fit around half a mobile screen: '+JSON.stringify(dims));assert.ok(dims.scroll<=dims.cardWidth+2&&dims.tabScroll<=dims.tabWidth+2,'Family card and folders must fit on mobile: '+JSON.stringify(dims));assert.equal(dims.count,4);
  await familyPage.locator('.family-folder-tabs button').nth(2).click();await familyPage.getByText('Diary for class1',{exact:true}).waitFor();assert.equal(await familyPage.locator('.family-report-tabs').getByRole('button',{name:'Fees',exact:true}).count(),0);assert.equal(await familyPage.locator('.family-report-tabs').getByRole('button',{name:'Calendar',exact:true}).count(),0);await familyPage.getByText('Student 2',{exact:true}).waitFor();
  await familyPage.getByRole('button',{name:'Contact School',exact:true}).click();await familyPage.getByText('Family thread',{exact:true}).waitFor();
  await familyPage.getByRole('button',{name:'Dashboard',exact:true}).click();await familyPage.getByText('Family fee account',{exact:true}).waitFor();
  await familyPage.getByRole('button',{name:'Calendar',exact:true}).click();await familyPage.getByText('Academic Calendar',{exact:true}).waitFor();
  await familyPage.evaluate(()=>{document.documentElement.dataset.advanceTheme="ruby";document.documentElement.dataset.language="en"});
  const cal=await familyPage.evaluate(()=>{const g=document.querySelector('.family-cal-grid'),b=g.querySelector('.family-cal-day'),n=b.querySelector('.family-cal-date-head b');return {columns:getComputedStyle(g).gridTemplateColumns.split(' ').length,scroll:g.scrollWidth,width:g.clientWidth,numberColor:getComputedStyle(n).color,numberBackground:getComputedStyle(n).backgroundColor,dayHeight:b.offsetHeight}});
  assert.equal(cal.columns,7);assert.ok(cal.scroll<=cal.width+2,JSON.stringify(cal));assert.equal(cal.numberColor,'rgb(18, 43, 54)');assert.equal(cal.numberBackground,'rgb(255, 255, 255)');assert.equal(cal.dayHeight,66);
  await familyPage.getByRole('button',{name:/2026-12-20 ·/}).click();await familyPage.locator('.family-cal-popup').getByText('Winter Vacation',{exact:true}).waitFor();await familyPage.locator('.family-cal-popup').getByRole('button',{name:'Close',exact:true}).click();
  await familyPage.getByRole('button',{name:'Dashboard',exact:true}).click();await familyPage.getByText('Family fee account',{exact:true}).waitFor();assert.ok(await familyPage.locator('.family-shared-calendar').isVisible());
  console.log('PASS compact mobile family top card '+dims.height+'px, shared readable calendar, selected child header, school contact and dashboard tabs');

 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
