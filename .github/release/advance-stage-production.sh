#!/usr/bin/env bash
set -euo pipefail
python3 .release-input/.github/release/advance-dashboard-compact.py
node .release-input/.github/release/test-session-landing.cjs
python3 .release-input/.github/release/advance-branding-fees.py
python3 .release-input/.github/release/advance-school-directory.py
node .release-input/.github/release/test-branding-fees.cjs .release-input/.github/release/developer-release.js
# Add reusable session tests to the existing annual calendar (owner/full Admin).
python3 - <<'PY'
from pathlib import Path
p=Path('academic.js')
s=p.read_text()
def once(a,b):
    global s
    assert s.count(a)==1, (a,s.count(a))
    s=s.replace(a,b,1)
helper=r'''
/* BEGIN ADVANCE CALENDAR TESTS */
let advanceTestSelection={session:'',id:'',armed:false,open:false}, advanceTestBusy=false, advanceTestSaveVersion=0, advanceTestSaveStatus='';
function advanceTestCanWrite(s){
 return !!(s&&wizardLiveStep===11&&wizardLiveSession()?.id===s.id&&wizardLiveEditable()&&BOOT.cloud);
}
function advanceTestTypes(s){
 return Array.isArray(s.calendarTests)?s.calendarTests:[];
}
function advanceTestState(s){
 if(advanceTestSelection.session!==s.id)advanceTestSelection={session:s.id,id:'',armed:false,open:false};
 if(!advanceTestTypes(s).some(t=>t.id===advanceTestSelection.id)){advanceTestSelection.id='';advanceTestSelection.armed=false;}
 return advanceTestSelection;
}
function advanceTestControls(s){
 if(!advanceTestCanWrite(s))return '';
 const state=advanceTestState(s), tests=advanceTestTypes(s), selected=tests.find(t=>t.id===state.id);
 return '<section class="advance-test-panel"><button type="button" class="primary advance-test-toggle" data-advance-test-action="toggle" aria-expanded="'+state.open+'">Create Test</button>'+
 (state.open?'<div class="advance-test-tools"><label for="advance-test-name">Test Name</label><div class="advance-test-input-row"><input id="advance-test-name" maxlength="80" placeholder="e.g. Friday Test, Talent Test"><button type="button" data-advance-test-action="add">+ Add New Test</button></div><div class="advance-test-list" aria-label="Select Test">'+tests.map(t=>'<button type="button" data-advance-test-select="'+esc(t.id)+'" aria-pressed="'+(t.id===state.id)+'" class="'+(t.id===state.id?'primary':'')+'">'+esc(t.name)+'</button>').join('')+'</div><div class="advance-test-input-row"><button type="button" data-advance-test-action="arm" '+(!selected?'disabled':'')+' aria-pressed="'+state.armed+'">'+(state.armed?'Cancel Date Selection':'Select Date in the Calendar')+'</button></div><p class="advance-test-hint" aria-live="polite">'+(state.armed?'Tap a date to add '+esc(selected.name)+'. Tap again to remove it. Keep tapping other dates.':selected?'Selected: '+esc(selected.name):'Add a test name, then select the test.')+'</p><div class="advance-test-save-row"><small data-advance-test-status aria-live="polite">'+esc(advanceTestSaveStatus)+'</small><button type="button" data-advance-test-action="retry" '+(advanceTestSaveStatus.startsWith('Save failed')?'':'hidden')+'>Retry Save</button></div></div>':'')+'</section>';
}
function advanceTestDateAttributes(s,date){
 if(!advanceTestCanWrite(s))return '';
 return ' data-advance-test-date="'+esc(date)+'"'+(advanceTestState(s).armed?' role="button" tabindex="0"':'');
}
async function advanceTestPersist(s,field,next){
 if(!advanceTestCanWrite(s)||advanceTestBusy)return false;
 const had=Object.prototype.hasOwnProperty.call(s,field),prior=s[field];
 advanceTestBusy=true;
 try{
  s[field]=next;
  if(!save())throw Error('Calendar test could not be saved.');
  await BOOT.flush();
  return true;
 }catch(err){
  if(s[field]===next){if(had)s[field]=prior;else delete s[field];}
  toast(err?.message||'Calendar test could not be saved. Please try again.');
  return false;
 }finally{advanceTestBusy=false;}
}
async function advanceTestAdd(s,raw){
 if(!advanceTestCanWrite(s)||advanceTestBusy)return;
 const name=String(raw||'').trim().replace(/\s+/g,' ');
 if(!name||name.length>80){toast('Enter a test name (1–80 characters).');return;}
 const tests=advanceTestTypes(s),existing=tests.find(t=>t.name.toLowerCase()===name.toLowerCase());
 if(existing){Object.assign(advanceTestState(s),{id:existing.id,armed:true});advanceTestUpdateControls(s);toast('Existing test selected.');return;}
 const test={id:sid(),name};
 if(await advanceTestPersist(s,'calendarTests',[...tests,test])){
  if(advanceTestCanWrite(s)){Object.assign(advanceTestState(s),{id:test.id,armed:true});advanceTestUpdateControls(s);}
  toast('Test created. Select a date in the calendar.');
 }
}
function advanceTestUpdateControls(s){
 if(!advanceTestCanWrite(s))return;
 const panel=document.querySelector?.('.advance-test-panel');
 if(panel)panel.outerHTML=advanceTestControls(s);
 const armed=advanceTestState(s).armed;
 for(const tile of document.querySelectorAll?.('[data-advance-test-date]')||[]){
  if(armed){tile.setAttribute('role','button');tile.setAttribute('tabindex','0');}
  else{tile.removeAttribute('role');tile.removeAttribute('tabindex');}
 }
}
function advanceTestRefreshTile(s,date){
 const tile=document.querySelector?.('[data-advance-test-date="'+date+'"]');
 if(!tile)return;
 const items=advanceCalendarEvents(s).filter(e=>e.start<=date&&date<=e.end),term=items.find(e=>e.kind==='term');
 const events=items.filter(e=>e.kind!=='term');
 if(new Date(date+'T12:00:00Z').getUTCDay()===0)events.push({kind:'sunday',name:'Sunday Holiday',color:advanceCalendarKinds.sunday[1]});
 const rank=['vacation','holiday','sunday','result','exam','sheet','test','event'];
 events.sort((a,b)=>rank.indexOf(a.kind)-rank.indexOf(b.kind));
 const fill=events[0]?.color||term?.color||'#e7ecef';
 tile.style.setProperty('--day-fill',fill);tile.style.setProperty('--day-ink',advanceCalInk(fill));
 const list=tile.querySelector('.advance-cal-events');
 if(list)list.innerHTML=events.map((e,k)=>'<span class="advance-cal-event '+(k===0?'advance-cal-main-event':'')+'" style="--event-fill:'+e.color+';--event-ink:'+advanceCalInk(e.color)+'">'+esc(e.name)+(e.detail?'<small>'+esc(e.detail)+'</small>':'')+'</span>').join('');
}
function advanceTestSetStatus(message){
 advanceTestSaveStatus=message;
 const el=document.querySelector?.('[data-advance-test-status]'),retry=document.querySelector?.('[data-advance-test-action="retry"]');
 if(el)el.textContent=message;
 if(retry)retry.hidden=!message.startsWith('Save failed');
}
function advanceTestQueueSave(){
 const version=++advanceTestSaveVersion;
 if(!save()){advanceTestSetStatus('Save failed – retry');return null;}
 advanceTestSetStatus('Saving…');
 // Persist immediately using the existing ordered Firebase write queue, without blocking subsequent taps.
 return BOOT.flush().then(()=>{
  if(version===advanceTestSaveVersion)advanceTestSetStatus('Auto saved ✓');
  return true;
 }).catch(err=>{
  if(version===advanceTestSaveVersion){advanceTestSetStatus('Save failed – retry');toast(err?.message||'Calendar save failed. Retry before leaving.');}
  return false;
 });
}
async function advanceTestSchedule(s,date){
 if(!advanceTestCanWrite(s)||advanceTestBusy)return;
 const state=advanceTestState(s), test=advanceTestTypes(s).find(t=>t.id===state.id);
 if(!state.armed||!test||! /^\d{4}-\d{2}-\d{2}$/.test(date)||date<s.start||date>s.end)return;
 const parsed=new Date(date+'T12:00:00Z');
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return;
 const prior=s.events,events=Array.isArray(prior)?prior:[];
 const matches=e=>e.testId===test.id&&e.start===date&&e.end===date;
 s.events=events.some(matches)?events.filter(e=>!matches(e)):[...events,{id:sid(),testId:test.id,name:test.name,start:date,end:date,color:'#f6d365'}];
 advanceTestRefreshTile(s,date);
 const saving=advanceTestQueueSave();
 if(!saving){if(prior===undefined)delete s.events;else s.events=prior;advanceTestRefreshTile(s,date);toast('Calendar test could not be queued. Please try again.');return;}
 await saving;
}
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-advance-test-action],[data-advance-test-select],[data-advance-test-date]');
 if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 const s=wizardLiveSession();
 if(!advanceTestCanWrite(s)||advanceTestBusy)return;
 const state=advanceTestState(s);
 if(b.dataset.advanceTestDate){if(state.armed)await advanceTestSchedule(s,b.dataset.advanceTestDate);return;}
 if(b.dataset.advanceTestSelect){
  if(advanceTestTypes(s).some(t=>t.id===b.dataset.advanceTestSelect)){state.id=b.dataset.advanceTestSelect;state.armed=true;advanceTestUpdateControls(s);}
  return;
 }
 switch(b.dataset.advanceTestAction){
  case 'toggle':state.open=!state.open;state.armed=false;advanceTestUpdateControls(s);break;
  case 'add':await advanceTestAdd(s,document.getElementById('advance-test-name')?.value);break;
  case 'arm':if(state.id){state.armed=!state.armed;advanceTestUpdateControls(s);}break;
  case 'retry':await advanceTestQueueSave();break;
 }
},true);
document.addEventListener('keydown',e=>{
 if(!['Enter',' '].includes(e.key))return;
 const tile=e.target.closest?.('[data-advance-test-date]');
 if(tile&&tile===e.target){e.preventDefault();tile.click();return;}
 if(e.key==='Enter'&&e.target.id==='advance-test-name'){e.preventDefault();document.querySelector('[data-advance-test-action="add"]')?.click();}
},true);
/* END ADVANCE CALENDAR TESTS */
'''
once('function advanceCalendarPanel(s){',helper+'\nfunction advanceCalendarPanel(s){')
once("event:['School event','#cceeea']","event:['School event','#cceeea'],test:['Test','#f6d365']")
once("for(const e of s.events||[])add('event',e.name||'School event',e.start,e.end||e.start,e.color);","for(const e of s.events||[])add(e.testId?'test':'event',e.name||'School event',e.start,e.end||e.start,e.color);")
once("'result','exam','sheet','event'],months=[];","'result','exam','sheet','test','event'],months=[];")
once('aria-label="\'+esc(date)+\'"><div class="advance-cal-date-head">','aria-label="\'+esc(date)+\'"\'+advanceTestDateAttributes(s,date)+\'><div class="advance-cal-date-head">')
once("esc(s.name||s.year)+'</strong></div>'+months.join('')","esc(s.name||s.year)+'</strong></div>'+advanceTestControls(s)+months.join('')")
p.write_text(s)
PY
node --check academic.js
cat >> compact.css <<'ADVANCE_CALENDAR_TEST_CSS'
.advance-test-panel{padding:8px;margin:0 0 8px;border:1px solid #bda34c;border-radius:10px;background:#13334b;color:#fff;box-sizing:border-box}
.advance-test-panel .advance-test-toggle{width:100%;min-height:38px;font-weight:800}
.advance-test-panel .advance-test-tools{display:grid;gap:7px;padding-top:7px}
.advance-test-panel label,.advance-test-panel .advance-test-hint{color:#fff!important;margin:0;font-size:12px;line-height:1.3}
.advance-test-panel .advance-test-input-row{display:flex;gap:5px;flex-wrap:wrap}
.advance-test-panel input{flex:1;min-width:130px;background:#fff!important;color:#172b36!important}
.advance-test-panel .advance-test-list{display:flex;gap:5px;flex-wrap:wrap}
.advance-test-panel button[aria-pressed=true]{outline:2px solid #f6d365;outline-offset:-2px}
.advance-year-calendar .advance-cal-tile[data-advance-test-date],.advance-year-calendar .advance-cal-tile[data-advance-test-date] *{user-select:none!important;-webkit-user-select:none!important;-webkit-touch-callout:none;touch-action:manipulation}
.advance-cal-tile[data-advance-test-date][role=button]{cursor:pointer}
.advance-test-save-row{display:flex;align-items:center;justify-content:space-between;gap:4px;color:#fff!important}
.advance-test-save-row [hidden]{display:none!important}
.advance-cal-tile[data-advance-test-date][role=button]:focus-visible{outline:3px solid #224aa9!important;outline-offset:1px}
ADVANCE_CALENDAR_TEST_CSS

node <<'ADVANCE_CALENDAR_TEST_JS'
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
(async()=>{
 const session={id:'s1',name:'2026',start:'2026-12-01',end:'2026-12-31',status:'Active',terms:[],exams:[],holidays:[{name:'School holiday',start:'2026-12-04',end:'2026-12-04'}],events:[{id:'old',name:'School event',start:'2026-12-06',end:'2026-12-06'}]};
 let count=0,writes=0,renders=0,waiters=[],defer=false,queued=true,flushFailure=false;
 const html={},tile=date=>({style:{setProperty(){}},querySelector:()=>({set innerHTML(v){html[date]=v}})});
 const c={wizardLiveStep:11,wizardLiveSession:()=>session,wizardLiveEditable:()=>c.edit,edit:true,BOOT:{cloud:true,flush:()=>flushFailure?Promise.reject(Error('blocked')):defer?new Promise(resolve=>waiters.push(resolve)):Promise.resolve()},save:()=>{writes++;return queued},sid:()=>String(++count),render(){renders++},toast(){},esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),document:{addEventListener(){},querySelector(selector){const m=selector.match(/^\[data-advance-test-date="([^"]+)"\]$/);return m?tile(m[1]):null}}};
 vm.createContext(c);const source=fs.readFileSync('academic.js','utf8');
 const kinds=source.match(/const advanceCalendarKinds=\{[^\n]+\};/)[0];
 const calendar=source.slice(source.indexOf('function advanceCalendarEvents(s){'),source.indexOf('function wizardLivePanel(s,header){'));
 vm.runInContext(kinds+'\n'+calendar,c);
 const run=expr=>vm.runInContext(expr,c);c.session=session;
 assert.match(run('advanceCalendarPanel(session)'),/Create Test/);
 run('advanceTestState(session).open=true');
 await run("advanceTestAdd(session,' Friday Test ')");await run("advanceTestAdd(session,'Talent <Test>')");
 assert.equal(session.calendarTests.length,2);
 assert.match(run('advanceCalendarPanel(session)'),/Talent &lt;Test>/);
 await run("advanceTestAdd(session,'friday test')");assert.equal(session.calendarTests.length,2);
 assert.equal(run('advanceTestState(session).armed'),true);
 assert.match(run('advanceCalendarPanel(session)'),/data-advance-test-date="2026-12-04" role="button"/);
 defer=true;
 const p1=run("advanceTestSchedule(session,'2026-12-04')"),p2=run("advanceTestSchedule(session,'2026-12-11')"),p3=run("advanceTestSchedule(session,'2026-12-04')");
 assert.equal(writes,5,'Every rapid tap queues a save immediately');
 assert.equal(session.events.length,2);assert.equal(session.events[0].id,'old');
 assert.match(html['2026-12-11'],/Friday Test/);assert.doesNotMatch(html['2026-12-04'],/Friday Test/);assert.match(html['2026-12-04'],/School holiday/);
 assert.equal(renders,0,'Never re-render the calendar when tapping dates');
 assert.equal(run('advanceTestSaveStatus'),'Saving…');
 waiters.forEach(resolve=>resolve());await Promise.all([p1,p2,p3]);defer=false;assert.equal(run('advanceTestSaveStatus'),'Auto saved ✓');
 await run("advanceTestSchedule(session,'2027-01-01')");assert.equal(writes,5);
 c.edit=false;assert.doesNotMatch(run('advanceCalendarPanel(session)'),/Create Test|data-advance-test-date/);await run("advanceTestSchedule(session,'2026-12-12')");assert.equal(session.events.length,2);
 c.edit=true; queued=false;await run("advanceTestSchedule(session,'2026-12-12')");assert.equal(session.events.length,2);queued=true;
 flushFailure=true;await run("advanceTestSchedule(session,'2026-12-12')");assert.equal(session.events.length,3);assert.match(run('advanceTestSaveStatus'),/Save failed/);
 flushFailure=false;await run('advanceTestQueueSave()');assert.equal(run('advanceTestSaveStatus'),'Auto saved ✓');
 assert.equal(renders,0);console.log('PASS: instant calendar tile toggle, rapid touches queued, no calendar re-render, existing events and holidays preserved, permissions and retry');
})().catch(e=>{console.error(e);process.exitCode=1});

ADVANCE_CALENDAR_TEST_JS
for f in *.js; do node --check "$f"; done
mkdir -p hosting-public
cp .release-input/.github/release/holiday-catalog.json hosting-public/holiday-catalog.json
python3 -m json.tool hosting-public/holiday-catalog.json >/dev/null
for f in *.html *.js *.css *.jpg *.jpeg *.png *.svg *.webp *.ico *.webmanifest; do
  [ -f "$f" ] || continue
  cp "$f" hosting-public/
done
cp -R school-gallery hosting-public/school-gallery
test -s hosting-public/school-gallery/main-trio.jpg
test -s hosting-public/school-gallery/admin-original.jpg
for i in $(seq -w 1 10); do test -s "hosting-public/school-gallery/banner-$i.jpg"; done
test -f hosting-public/index.html
test -f hosting-public/bootstrap.js
test -f hosting-public/app.js
grep -q 'Registered Owner email' hosting-public/app.js
grep -q 'Owner Settings Dashboard' hosting-public/app.js
grep -q "'Admin','Teacher','Employee','Student','Parent','Visitor'" hosting-public/employee.js
grep -Fq "NAMES[16]='Admin';NAMES[17]='Teacher';NAMES[18]='Employee';NAMES[19]='Visitor'" hosting-public/app.js
grep -q 'employee-directory-page' hosting-public/app.js
grep -q 'Profile complete:' hosting-public/employee.js
test -s hosting-public/profile-pdf.js
grep -Fq "NAMES[15]='Add Employee'" hosting-public/app.js
grep -q 'class="module-strip"' hosting-public/app.js
grep -q 'visitor-entry' hosting-public/app.js
grep -q "radio.name='employeeRole'" hosting-public/employee.js
grep -q "Employee:'E'" hosting-public/employee.js
grep -q 'academicContentOpen' hosting-public/app.js
grep -q 'AdvanceRoles.afterAgreement' hosting-public/employee.js
grep -q 'advanceSparkAccounts' hosting-public/role-accounts.js
grep -q 'AdvanceUpdateReady' hosting-public/bootstrap.js
grep -q 'release-version.json' hosting-public/install-app.js
cat >> hosting-public/compact.css <<'ADVANCE_3D_CSS'
/* advance-3d-glow-v1: styling only; preserve dimensions, scroll, RTL and functionality */
@media screen {
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button,html body [role=tab] {
 --face:#d9f2e5;--edge:#8cbca4;--glow:#4cb994;
 background:linear-gradient(145deg,#fff,var(--face))!important;color:#183b36!important;
 border:1px solid var(--edge)!important;border-radius:10px!important;
 box-shadow:inset 0 1px 0 #fff,0 2px 0 var(--edge),0 4px 9px #193f4529!important;
 transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease!important;
}
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button:nth-child(6n+2){--face:#e0ecff;--edge:#a2b9e9;--glow:#6498e8}
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button:nth-child(6n+3){--face:#fff0c8;--edge:#d9ba68;--glow:#e9b83c}
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button:nth-child(6n+4){--face:#f0e5ff;--edge:#c0a5e3;--glow:#ae85ee}
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button:nth-child(6n+5){--face:#ffe5ed;--edge:#e0a4b9;--glow:#e57da5}
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button:nth-child(6n){--face:#dff5fb;--edge:#8dc4d4;--glow:#52b9d8}
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button:is(.active,.selected,.primary,[aria-selected=true],[aria-current=page]),html body [role=tab][aria-selected=true]{
 background:linear-gradient(140deg,#228d76,#174d43)!important;color:#fff!important;border-color:#e3c16c!important;
 box-shadow:inset 0 1px 0 #ffffff80,0 2px 0 #103d34,0 0 10px #36c8a578!important;
}
html body :is(.panel,.banner,.ad-block,.smallhero,.owner,.stat-card,.dashboard-card,.metric-card,.feature-card){
 border-radius:12px!important;box-shadow:inset 0 1px 0 #ffffff80,0 3px 0 #8eaaae35,0 6px 16px #25494d24!important;
 transition:box-shadow .18s ease,transform .18s ease!important;
}
html body :is(.hero,.smallhero){box-shadow:inset 0 1px 0 #ffffff65,0 3px 0 #244c4260,0 9px 19px #244c4233!important}
html body .banner:not(.filled){background-image:linear-gradient(145deg,#ffffff90,#e0f2ed90)!important}
html body button:not(:disabled){transition:transform .16s ease,box-shadow .16s ease!important}
html body button:is(.primary,.gold,.danger):not(:disabled){box-shadow:inset 0 1px 0 #ffffff70,0 2px 0 #30484250,0 5px 10px #30484225!important}
@media(hover:hover) and (pointer:fine){
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button:not(:disabled):hover,html body [role=tab]:not(:disabled):hover,html body :is(.banner,.feature-card,.dashboard-card):hover{
 transform:translateY(-2px)!important;
 box-shadow:inset 0 1px 0 #ffffffb0,0 4px 0 #31596235,0 7px 13px #25494d35,0 0 12px var(--glow,#58c8b0)!important;
}
}
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button:not(:disabled):active,html body [role=tab]:not(:disabled):active,html body button:is(.primary,.gold,.danger):not(:disabled):active{
 transform:translateY(1px)!important;box-shadow:inset 0 2px 4px #274e4938,0 0 8px var(--glow,#58c8b0)!important;
}
html body button:focus-visible{outline:2px solid #c49e43!important;outline-offset:2px!important}
@media(prefers-reduced-motion:reduce){html body :is(button,.banner,.panel,.feature-card,.dashboard-card){transition:none!important;transform:none!important}}
}
/* advance-family-layout-v4: compact account header, 3 student cards per row */
@media screen {
html body .ad-family{display:grid!important;grid-template-columns:minmax(0,1fr)!important;align-items:start!important;gap:8px!important;padding:7px!important;min-width:0!important;max-width:100%!important;overflow:visible!important;box-sizing:border-box!important}
html body .ad-family .ad-parent{display:grid!important;grid-template-columns:minmax(40px,.44fr) minmax(0,1fr) minmax(0,1fr)!important;align-items:center!important;gap:6px!important;min-width:0!important;width:100%!important;max-width:100%!important;padding:2px!important;border:0!important;box-sizing:border-box!important;direction:ltr!important}
html body .ad-family .ad-parent>div{flex:initial!important;min-width:0!important}
html body .ad-family-number{display:flex;flex-direction:column;gap:3px;line-height:1.2;align-items:flex-start}
html body .ad-family-number strong{font-size:14px;font-weight:800}
html body .ad-family-number small{font-size:9px!important;color:#39725e;overflow-wrap:anywhere}
html body .ad-parent-person{display:grid!important;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:4px;min-width:0}
html body .ad-parent-person .ad-photo{width:30px!important;height:30px!important;flex:none;object-fit:cover}
html body .ad-parent-person>div{min-width:0;overflow-wrap:anywhere}
html body .ad-parent-person strong{display:block;font-size:11px!important;line-height:1.25}
html body .ad-parent-person small{display:block;font-size:10px!important;line-height:1.3;overflow-wrap:anywhere}
html body .ad-parent-balance{grid-column:1/-1;font-size:10px!important;overflow-wrap:anywhere;line-height:1.25}
html body .ad-family .ad-family-actions{grid-column:1/-1;display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;width:100%!important;min-width:0!important}
html body .ad-family .ad-family-actions button{width:100%;min-width:0!important;min-height:29px!important;padding:4px 2px!important;font-size:11px!important;line-height:1.25!important;white-space:normal!important}
html body .ad-family .ad-family-children{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important;align-content:start!important;min-width:0!important;width:100%!important;max-width:100%!important;box-sizing:border-box!important;border-top:1px solid #c6dfd2;padding-top:6px;direction:ltr!important}
html body .ad-family .ad-family-children .ad-student{display:flex!important;flex-direction:column!important;align-items:center!important;text-align:center!important;gap:3px!important;padding:5px 2px!important;min-width:0!important;width:auto!important;max-width:100%!important;box-sizing:border-box!important;justify-content:flex-start!important}
html body .ad-family .ad-student .ad-photo{width:32px!important;height:32px!important;object-fit:cover}
html body .ad-family .ad-student>div{min-width:0!important;width:100%!important;overflow-wrap:anywhere!important}
html body .ad-family .ad-student strong{font-size:11px!important;line-height:1.25}
html body .ad-family .ad-student p{font-size:10px!important;line-height:1.25!important;margin:2px 0!important}
html body .ad-family .ad-student small{font-size:9px!important;line-height:1.2;display:block}
html body .ad-family .ad-student .pill{display:inline-block!important;max-width:100%;padding:2px 5px!important;white-space:normal!important}
html body .ad-family .ad-student button[data-action="ac-ad-edit"]{display:none!important}
html body .ad-family-expanded{min-width:0;max-width:100%;overflow-wrap:anywhere}
html body .ad-family-expanded>.panel{margin:0!important}
@media(min-width:760px){html body .ad-family .ad-parent{grid-template-columns:minmax(90px,.35fr) minmax(0,1fr) minmax(0,1fr)!important}html body .ad-family .ad-parent-person .ad-photo{width:42px!important;height:42px!important}html body .ad-family .ad-parent-person strong{font-size:14px!important}html body .ad-family .ad-parent-person small{font-size:12px!important}html body .ad-family .ad-family-children .ad-student{display:grid!important;grid-template-columns:auto minmax(0,1fr);text-align:start!important;padding:9px!important}html body .ad-family .ad-student .ad-photo{width:42px!important;height:42px!important}}
}
/* advance-family-layout-v5: compact golden family cards */
@media screen {
html body .ad-family{gap:5px!important;padding:6px!important;border:3px solid #c79b37!important;border-radius:12px!important;background:linear-gradient(135deg,#fffdf4,#f7edce)!important;box-shadow:0 3px 0 #ab813b,0 5px 12px #8c67182b,inset 0 1px 1px #fff!important}
html body .ad-family .ad-parent{grid-template-columns:auto minmax(0,1fr) minmax(0,1fr)!important;align-items:stretch!important;gap:4px!important;padding:0!important}
html body .ad-family-number{align-items:center;justify-content:center;line-height:1.15;padding:2px}
html body .ad-family-number strong{font-size:12px;font-weight:800;color:#765219}
html body .ad-parent-person{gap:3px;min-width:0;padding:3px!important;border:2px solid #c79b37;border-radius:8px;background:linear-gradient(145deg,#f7fff7,#dbf2e3);box-shadow:0 2px 0 #d3b36e}
html body .ad-parent-person:nth-of-type(3){background:linear-gradient(145deg,#fff5f9,#f9dbe8)}
html body .ad-parent-person .ad-photo{width:27px!important;height:27px!important;border:2px solid #c79b37!important;box-sizing:border-box}
html body .ad-parent-person strong{font-size:10px!important;line-height:1.2;color:#183b32}
html body .ad-parent-person small{font-size:9px!important;line-height:1.15;color:#465c53}
html body .ad-family-summary{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:2px 5px;line-height:1.2}
html body .ad-family-summary small{font-size:9px!important;color:#765219;overflow-wrap:anywhere}
html body .ad-family .ad-family-actions{gap:5px}
html body .ad-family .ad-family-actions button{min-height:27px!important;padding:3px 2px!important;font-size:10px!important;line-height:1.2!important;border:2px solid #c79b37!important;box-shadow:0 2px 0 #a78337!important}
html body .ad-family .ad-family-actions button:first-child{background:linear-gradient(145deg,#fff9e6,#f6e3a8)!important;color:#6a4a15!important}
html body .ad-family .ad-family-children{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:4px!important;border-top:0;padding-top:0}
html body .ad-family .ad-family-children .ad-student{display:flex!important;flex-direction:column!important;align-items:center!important;text-align:center!important;gap:2px!important;padding:4px 2px!important;border:2px solid #c79b37!important;border-radius:8px!important;background:linear-gradient(145deg,#f6f9ff,#dceaff)!important;box-shadow:0 2px 0 #c2a05d,0 3px 5px #78551c20!important;transition:box-shadow .18s,transform .18s}
html body .ad-family .ad-family-children .ad-student:nth-child(6n+2){background:linear-gradient(145deg,#fcf5ff,#eadcf8)!important}
html body .ad-family .ad-family-children .ad-student:nth-child(6n+3){background:linear-gradient(145deg,#fffaf0,#ffedc4)!important}
html body .ad-family .ad-family-children .ad-student:nth-child(6n+4){background:linear-gradient(145deg,#fff6f9,#fadde8)!important}
html body .ad-family .ad-family-children .ad-student:nth-child(6n+5){background:linear-gradient(145deg,#f5fff7,#dff2e5)!important}
html body .ad-family .ad-family-children .ad-student:nth-child(6n+6){background:linear-gradient(145deg,#f3ffff,#d9f1f3)!important}
html body .ad-family .ad-student .ad-photo{width:30px!important;height:30px!important;border:2px solid #c79b37!important;box-sizing:border-box}
html body .ad-family .ad-student strong{font-size:10px!important;line-height:1.15;display:block}
html body .ad-family .ad-student p{font-size:9px!important;line-height:1.2!important;margin:1px 0!important}
html body .ad-family .ad-student small{font-size:8px!important;line-height:1.15;display:block}
html body .ad-family .ad-student .pill{padding:1px 3px!important}
html body .ad-family .ad-student:active,html body .ad-parent-person:active{box-shadow:0 0 10px #e7b63d,inset 0 1px 4px #c79b3744!important}
@media(hover:hover){html body .ad-family .ad-student:hover,html body .ad-parent-person:hover{box-shadow:0 3px 0 #ba9544,0 0 12px #e4b333!important}}
html body .ad-family-expanded>.panel{padding:5px!important;border:2px solid #c79b37!important;background:#fffaf0!important}
html body .ad-golden-detail>h3,html body .ad-golden-detail>p{font-size:11px!important;margin:2px 0!important}
html body .ad-golden-profiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
html body .ad-golden-profiles .ad-block{min-width:0;border:2px solid #c79b37!important;border-radius:8px!important;padding:5px!important;box-shadow:0 2px 0 #c6a04b!important}
html body .ad-golden-profiles .father{background:linear-gradient(145deg,#f4fff7,#dff2e4)!important}
html body .ad-golden-profiles .mother{background:linear-gradient(145deg,#fff6f9,#f9e0e9)!important}
html body .ad-golden-profiles h3{font-size:11px!important;margin:0 0 3px!important}
html body .ad-golden-profiles .ad-photo{width:32px!important;height:32px!important;border:2px solid #c79b37!important}
html body .ad-golden-profiles .ad-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:3px!important}
html body .ad-golden-profiles .ad-grid>div{min-width:0;overflow-wrap:anywhere}
html body .ad-golden-profiles .ad-grid small{font-size:8px!important;line-height:1.15}
html body .ad-golden-profiles .ad-grid p{font-size:10px!important;margin:1px 0!important;line-height:1.2}
html body .ad-golden-detail-actions{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}
@media(min-width:760px){html body .ad-parent-person .ad-photo{width:36px!important;height:36px!important}html body .ad-parent-person strong{font-size:13px!important}html body .ad-parent-person small{font-size:11px!important}html body .ad-family .ad-student .ad-photo{width:38px!important;height:38px!important}html body .ad-family .ad-student strong{font-size:12px!important}html body .ad-family .ad-student p{font-size:11px!important}html body .ad-family .ad-student small{font-size:10px!important}}
}
/* advance-family-profiles-v6: only parent photo size, individual profile and export UI */
@media screen {
html body .ad-family .ad-parent-person .ad-photo{width:40.5px!important;height:40.5px!important}
html body .ad-family .ad-parent-person{cursor:pointer}
html body .ad-family-address{grid-column:1/-1;display:flex;justify-content:space-between;flex-wrap:wrap;gap:2px 6px;font-size:10px;color:#765219}
html body .ad-family-address small{overflow-wrap:anywhere;font-size:9px!important}
html body .ad-family .ad-student,html body .ad-students .ad-student{cursor:pointer}
html body [data-action="ac-ad-profile"]:focus-visible{outline:2px solid #90671c;outline-offset:2px}
html body .ad-profile-tools{display:flex;flex-wrap:wrap;gap:4px;margin:5px 0}
html body .ad-profile-tools button{font-size:11px!important;min-height:30px!important;padding:4px 6px!important;border:2px solid #c79b37!important}
html body .ad-tree-parents{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
html body .ad-tree-connector{text-align:center;font-size:18px;font-weight:bold;color:#b38930;line-height:1}
html body .ad-tree-students{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
html body .ad-individual-profile,html body .ad-person-profile{padding:6px!important;min-width:0;max-width:100%;border:2px solid #c79b37!important;border-radius:9px!important;background:linear-gradient(145deg,#fffdf5,#fff1cb)!important;box-sizing:border-box}
html body .ad-person-profile.father{background:#e3f4e9!important}html body .ad-person-profile.mother{background:#fce7ef!important}html body .ad-person-profile.student{background:#e8f0ff!important}
html body .ad-profile-ident{display:flex;align-items:center;gap:5px;overflow-wrap:anywhere;margin-bottom:4px}
html body .ad-profile-ident .ad-photo{width:35px!important;height:35px!important;border:2px solid #c79b37!important}
html body .ad-person-profile h3{font-size:11px!important;margin:2px 0!important}
html body .ad-person-profile .ad-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:4px!important}
html body .ad-person-profile .ad-grid>div{min-width:0;overflow-wrap:anywhere}
html body .ad-person-profile .ad-grid small{font-size:9px!important;line-height:1.15}
html body .ad-person-profile .ad-grid p{font-size:11px!important;margin:2px 0!important;line-height:1.2}
html body .ad-students-single{grid-template-columns:minmax(0,1fr)!important}
html body .ad-students-single .ad-student{width:100%!important;box-sizing:border-box;min-width:0;align-items:center}
html body .ad-students-single .ad-student>div{flex:1;min-width:0}
@media(min-width:760px){html body .ad-family .ad-parent-person .ad-photo{width:54px!important;height:54px!important}}
}
/* advance-golden-theme-v7: compact student directory and unified gold accents */
@media screen {
html body .ad-students-single{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:6px!important}
html body .ad-students-single .ad-student-compact{display:grid!important;grid-template-columns:auto minmax(0,1fr) minmax(0,.95fr)!important;align-items:center!important;gap:6px!important;min-height:0!important;height:auto!important;padding:5px 6px!important;width:100%!important;border:2px solid #c79b37!important;border-radius:9px!important;background:linear-gradient(145deg,#f6f9ff,#e0edff)!important;box-shadow:0 2px 0 #c2a05d,0 3px 7px #78551c20!important;box-sizing:border-box!important;direction:ltr!important;transition:box-shadow .18s,transform .18s}
html body .ad-students-single .ad-student-compact:nth-of-type(6n+2){background:linear-gradient(145deg,#fcf5ff,#eadcf8)!important}
html body .ad-students-single .ad-student-compact:nth-of-type(6n+3){background:linear-gradient(145deg,#fffaf0,#ffedc4)!important}
html body .ad-students-single .ad-student-compact:nth-of-type(6n+4){background:linear-gradient(145deg,#fff6f9,#fadde8)!important}
html body .ad-students-single .ad-student-compact:nth-of-type(6n+5){background:linear-gradient(145deg,#f5fff7,#dff2e5)!important}
html body .ad-students-single .ad-student-compact:nth-of-type(6n+6){background:linear-gradient(145deg,#f3ffff,#d9f1f3)!important}
html body .ad-students-single .ad-student-compact .ad-photo{width:43px!important;height:43px!important;border:2px solid #c79b37!important;box-sizing:border-box}
html body .ad-students-single .ad-student-compact>div{min-width:0!important;overflow-wrap:anywhere!important;line-height:1.15}
html body .ad-students-single .ad-student-compact strong{display:block;font-size:12px!important;line-height:1.2}
html body .ad-students-single .ad-student-compact p{font-size:10px!important;line-height:1.2;margin:2px 0!important}
html body .ad-students-single .ad-student-compact small{font-size:10px!important;display:block;line-height:1.2}
html body .ad-students-single .ad-student-father{border-inline-start:1px solid #c79b3770;padding-inline-start:5px}
html body .ad-students-single .ad-student-father .pill{display:inline-block!important;font-size:9px!important;padding:1px 4px!important;line-height:1.1!important;margin:2px 0 0!important}
html body .ad-students-single .ad-student-compact:active{box-shadow:0 0 12px #e7b63d!important}
@media(hover:hover){html body .ad-students-single .ad-student-compact:hover{box-shadow:0 2px 0 #ba9544,0 0 12px #e4b333!important}}
html body .ad-counts .ac-metrics{grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important;margin:7px 0!important}
html body .ad-counts .ac-metrics>div{padding:5px 6px!important;min-width:0!important;overflow-wrap:anywhere}
html body .ad-counts .ac-metrics strong{margin-top:2px!important;font-size:18px!important}
html body .ad-counts .ac-metrics small{font-size:11px!important}
html body .ad-person-profile .ad-profile-ident .ad-photo,html body .ad-golden-profiles .ad-person-profile .ad-profile-ident .ad-photo{width:70px!important;height:70px!important;border:3px solid #c79b37!important;box-sizing:border-box}
html body :is(.panel,.banner,.hero,.module-strip,.ad-block,.ac-metrics>div,.family-card,.dialog-card,.employee-card,.staff-card,.ad-students:not(.ad-students-single)>.ad-student){border-color:#c79b37!important;border-style:solid!important;border-width:2px!important;box-shadow:0 2px 0 #c3a25d,0 5px 12px #78551c20!important}
html body .ac-metrics>div{background:linear-gradient(145deg,#fffdf6,#e4f4e9)!important;border-radius:9px!important}
html body .ac-metrics>div:nth-child(3n+2){background:linear-gradient(145deg,#fffdf5,#e0eaff)!important}
html body .ac-metrics>div:nth-child(3n){background:linear-gradient(145deg,#fffdf4,#f9e6c0)!important}
html body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters,.family-session-list) button{border:2px solid #c79b37!important;box-shadow:0 2px 0 #c09a50,0 4px 8px #78551c25,inset 0 1px 0 #fff7!important}
html body button:is(.primary,.gold,.danger):not(:disabled){border-color:#c79b37!important;box-shadow:0 2px 0 #aa8539,0 4px 8px #78551c25!important}
html body :is(.navgroups,.subnav,.bottom,.role-tabs,.ad-class-filters) button:is(.active,.selected,.primary){border-color:#d7b358!important;box-shadow:0 2px 0 #a98132,0 0 8px #dfb94f70!important}
html body .ad-family{border-width:3px!important}
html body .ad-family .ad-family-children .ad-student{border-width:2px!important}
@media(min-width:760px){html body .ad-students-single .ad-student-compact .ad-photo{width:54px!important;height:54px!important}html body .ad-person-profile .ad-profile-ident .ad-photo{width:76px!important;height:76px!important}}
}
/* advance-leave-v8: non-scrolling class filters and separate leave lists */
@media screen {
html body .ad-class-filters{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr))!important;gap:4px!important;overflow:visible!important;max-width:100%!important;min-width:0!important;padding:0 0 3px!important;margin:7px 0!important}
html body .ad-class-filters button{width:100%!important;min-width:0!important;white-space:normal!important;overflow-wrap:anywhere!important;line-height:1.15!important;font-size:10px!important;padding:4px 2px!important;min-height:29px!important}
html body .sticky-tabs .numbered-tabs:has(button[data-i="10"]){grid-template-columns:repeat(4,minmax(0,1fr))!important}
html body .sticky-tabs .numbered-tabs button[data-i="9"]{display:none!important}
html body .ad-leave-switch{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
html body .ad-leave-switch button{border:2px solid #c79b37!important;box-shadow:0 2px 0 #c09a50!important}
html body .ad-leave-tabs{margin-bottom:8px}
html body .ad-students-single .ad-student-compact.ad-leave{background:linear-gradient(145deg,#fff1f3,#f8dce2)!important}
html body .ad-student.ad-leave .pill,html body .ad-family.ad-leave .ad-family-summary small:first-child{background:#f6dbe0!important;color:#9b283d!important}
@media(min-width:760px){html body .ad-class-filters{grid-template-columns:repeat(7,minmax(0,1fr))!important}html body .ad-class-filters button{font-size:12px!important}}
}
/* advance-shell-v9: single-row controls and bottom-only main navigation */
@media screen {
html[data-language] body .compact-top{display:block!important;padding:4px 5px 6px!important;background:linear-gradient(135deg,#063e33,#07584a)!important}
html[data-language] body .compact-top .actions{display:grid!important;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);align-items:stretch;gap:4px!important;width:100%!important;min-width:0!important;margin:0!important;flex-wrap:nowrap!important}
html[data-language] body .compact-top .actions button{min-width:0!important;width:100%!important;min-height:28px!important;padding:4px 2px!important;font-size:clamp(9px,2.65vw,12px)!important;white-space:normal!important;overflow-wrap:normal;line-height:1.15!important;border-radius:7px!important;border:1px solid #d5b15c!important;box-shadow:0 2px 0 #95722c!important}
html[data-language] body .hero.smallhero{background:radial-gradient(ellipse at 95% 10%,#18837280,transparent 55%),linear-gradient(145deg,#073e34,#086b59)!important;border:2px solid #c79b37!important;border-radius:14px!important;gap:7px!important;padding:10px!important}
html[data-language] body .hero.smallhero h1{font-size:clamp(21px,5.4vw,42px)!important;line-height:1.18!important;color:#ffe3a0!important;text-shadow:0 1px #ce9a37,0 2px #a66d22,0 4px #674717,0 6px 10px #0005!important}
html[data-language] body .hero.smallhero .owner{gap:12px!important;padding:7px!important;align-items:center!important;min-width:0!important;border:1px solid #e8c974!important;background:linear-gradient(145deg,#ffffff10,#ffffff04)!important}
html[data-language] body .hero.smallhero .owner .avatar{width:clamp(116px,34vw,240px)!important;height:clamp(116px,34vw,240px)!important;max-width:43%!important;aspect-ratio:1;object-fit:cover!important;border:3px solid #e9c978!important}
html[data-language] body .hero.smallhero .owner>div:last-child{min-width:0!important;flex:1;overflow-wrap:anywhere}
html[data-language] body .hero.smallhero .owner small{font-size:clamp(11px,3vw,15px)!important;line-height:1.3!important}
html body #root>.bottom,html[data-app] body #root>.bottom{display:flex!important;position:fixed!important;left:0!important;right:0!important;bottom:0!important;gap:4px!important;padding:4px 4px 4px!important;padding-bottom:max(4px,min(8px,env(safe-area-inset-bottom,0px)))!important;align-items:stretch!important;box-sizing:border-box!important;background:#fff!important;z-index:5!important}
html body #root>.bottom button,html[data-app] body #root>.bottom button{margin:0!important;flex:1 1 0!important;min-width:0!important;min-height:39px!important;padding:3px 1px!important;gap:1px!important;line-height:1.1!important}
html body #root:has(>.bottom)>.wrap,html[data-app] body #root:has(>.bottom)>.wrap{padding-bottom:calc(var(--bottom-nav-height,48px) + 10px)!important}
html body .sticky-tabs{padding-top:3px!important;padding-bottom:5px!important;margin-top:5px!important}
html body .sticky-tabs .numbered-tabs{grid-template-columns:repeat(5,minmax(0,1fr))!important;margin-top:4px!important}
html body .sticky-tabs .numbered-tabs:has(button[data-i="10"]){grid-template-columns:repeat(4,minmax(0,1fr))!important}
html body .sticky-tabs .navgroups{display:none!important}
@media(min-width:760px){html body #root>.bottom,html[data-app] body #root>.bottom{padding-inline:max(4px,calc((100vw - 760px)/2))!important}}
}
#root:has(>#developer-startup){min-height:100dvh;padding:5px;box-sizing:border-box;background:#fff1f5}#developer-startup{min-height:calc(100dvh - 10px);box-sizing:border-box;max-width:540px;margin:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px 9px;border:5px solid #c49a35;border-radius:20px;background:radial-gradient(ellipse at top,#fff8e5,#fff0f4 68%,#f7e4b2);box-shadow:inset 0 0 0 2px #fff4b9,inset 0 0 14px #b58c3e60,0 3px 7px #9a752f60;color:#103f34;font-family:Arial,sans-serif;text-align:center}#developer-startup .dev-emblem{font-size:28px;font-weight:900;color:#a27619;text-shadow:0 1px #fff4b2,0 2px #80591d}#developer-startup h1,#developer-startup .dev-name{width:100%;box-sizing:border-box;border:3px solid #d5ad47;border-radius:13px;background:linear-gradient(160deg,#086554,#033c32);color:#ffe39a;box-shadow:0 3px 0 #a77b24,0 5px 10px #74511640;text-shadow:0 1px #f3c85a,0 2px #87541a,0 4px 4px #0006;margin:0;padding:7px 3px;font-size:clamp(22px,7vw,36px);font-weight:900;line-height:1.2}#developer-startup .dev-photo{width:min(26vw,105px);aspect-ratio:1;overflow:hidden;border:4px solid #d4aa40;border-radius:3px;box-shadow:0 3px 0 #9c7227,0 5px 12px #835e3050;background:#fff2d7}#developer-startup .dev-photo img{display:block;width:100%;height:100%;object-fit:contain!important;object-position:center!important;border-radius:0!important;clip-path:none!important}#developer-startup .dev-name strong{display:block;font-size:clamp(24px,7vw,37px);line-height:1.5}#developer-startup .dev-name b{font-size:clamp(15px,4.3vw,23px);display:block;line-height:1.2}#developer-startup h2{font-size:clamp(18px,5vw,25px);font-weight:900;color:#946914;margin:0}#developer-startup .dev-school{font-size:15px;font-weight:800}#developer-startup dl{display:grid;gap:5px;width:100%;margin:3px 0}#developer-startup dl>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);align-items:center;gap:4px;text-align:left;padding:6px;border:2px solid #d6b35d;border-radius:8px;background:linear-gradient(150deg,#fffdfa,#fae8bc);box-shadow:0 2px 0 #c1a061}#developer-startup dt{font-weight:900;font-size:12px}#developer-startup dd{margin:0;font-size:12px;font-weight:700;overflow-wrap:anywhere}#developer-startup a{color:#064d3f;text-decoration:none}#developer-startup #developer-status{font-size:12px;font-weight:700;overflow-wrap:anywhere}#developer-startup button{font-size:12px;padding:6px 10px;border:2px solid #c79b37;color:#fff;background:#075447;border-radius:8px} @media(max-height:700px){#developer-startup{gap:5px;padding:7px}#developer-startup .dev-photo{width:min(21.5vw,77.5px)}}
/* advance individual admission paper forms */
@media screen {
html body .ad-fee-lines{margin-top:8px;border-top:2px solid #c79b37;padding-top:5px}
html body .ad-fee-lines .ad-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:6px!important}
html body .ad-person-actions{display:flex;gap:5px;justify-content:flex-end;margin:4px 0}
html body .ad-person-actions button{font-size:11px!important;min-height:30px!important;border:2px solid #c79b37!important}
html body .ad-tree-parents,html body .ad-tree-students,html body .ad-golden-profiles.ad-tree-parents{grid-template-columns:minmax(0,1fr)!important}
html body .ad-person-entry{min-width:0}
html body .ad-paper-form.ad-person-profile{background:linear-gradient(145deg,#fffdf9,#fff7e5)!important;padding:9px!important;border:2px solid #c79b37!important}
html body .ad-paper-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:2px solid #c79b37;padding:0 0 7px;margin-bottom:4px;direction:ltr}
html body .ad-paper-heading>div{min-width:0;overflow-wrap:anywhere}
html body .ad-paper-heading>div>strong{font-size:15px;font-weight:850;color:#0b5143}
html body .ad-paper-heading h3{font-size:13px!important;margin:3px 0!important;color:#91691d}
html body .ad-paper-heading b{font-size:12px;color:#173e35}
html body .ad-paper-heading .ad-photo{width:76px!important;height:76px!important;object-fit:cover;border:2px solid #c79b37!important;flex:none}
html body .ad-paper-lines{display:grid;grid-template-columns:minmax(0,1fr);gap:0}
html body .ad-form-line{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:6px;padding:5px 0;border-bottom:1px solid #d4bc83;align-items:start;overflow-wrap:anywhere}
html body .ad-form-line span{font-size:11px;color:#536b61;font-weight:600}
html body .ad-form-line strong{font-size:12px;color:#173e35;font-weight:750}
html body .ad-paper-fee-title{margin:9px 0 3px!important;color:#90671c;font-size:13px!important}
@media(min-width:760px){html body .ad-paper-lines{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:12px}}
}
/* TOSS fee structure adapted to Advance golden theme */
@media screen {
html body .fee-structure-page h2{font-size:16px;margin:3px 0}
html body .fee-overall,html body .fee-selected-card{border:2px solid #c79b37;border-radius:10px;padding:9px;margin:8px 0;background:linear-gradient(145deg,#fffdfa,#fff0cd);box-shadow:0 2px 0 #b79345}
html body .fee-overall small{font-size:11px}
html body .fee-gold-progress{display:block;width:100%;height:10px;margin:6px 0;accent-color:#138259;border-radius:8px}
html body .fee-bulk-panel{display:grid;gap:5px;border:1px solid #c79b37;border-radius:9px;background:#fff8e4;padding:7px;margin:8px 0}
html body .fee-bulk-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}@media(min-width:760px){html body .fee-bulk-fields{grid-template-columns:repeat(6,minmax(0,1fr))}}
html body .fee-bulk-fields>div{min-width:0}html body .fee-bulk-fields label{display:flex;flex-direction:column;font-size:10px;line-height:1.15;gap:3px;min-width:0}html body .fee-bulk-fields input{width:100%;min-width:0;box-sizing:border-box;padding:5px 2px;font-size:13px;text-align:center}
html body .fee-bulk-panel>button{width:100%;min-height:30px}html body .fee-bulk-panel>small{font-size:10px}
html body .fee-class-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:8px 0}
html body .fee-class-grid button{min-width:0;min-height:35px;padding:5px 2px;font-size:11px;line-height:1.2;white-space:normal;border:2px solid #c79b37;border-radius:8px;background:linear-gradient(145deg,#fffdf5,#f5e3b8);box-shadow:0 2px 0 #b79345;color:#173e35}
html body .fee-class-grid button[data-complete="true"]{background:linear-gradient(145deg,#dff6e6,#b4e4c5);color:#15563d}
html body .fee-class-grid button[aria-pressed="true"]{background:linear-gradient(145deg,#0d7863,#075447);color:#fff;box-shadow:0 2px 0 #b79345,0 0 7px #dbb64c80}
html body .fee-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
html body .fee-fields>div{min-width:0}
html body .fee-fields input{width:100%;min-width:0;border:1px solid #d5b56d;box-sizing:border-box}
html body .fee-fields input[readonly]{background:#e5f3e9}
html body .fee-fields small{font-size:10px;color:#536b61}
html body .fee-class-form fieldset>button{width:100%;margin-top:7px;border:2px solid #c79b37}
@media(min-width:760px){html body .fee-class-grid{grid-template-columns:repeat(6,minmax(0,1fr))}html body .fee-fields{grid-template-columns:repeat(3,minmax(0,1fr))}}
}
/* Compact owner dashboard; existing public and other role layouts unchanged. */
html body .advance-owner-header{display:flex!important;flex-direction:column!important;gap:5px!important;margin:0 0 5px!important;min-width:0}
html body .advance-owner-header>.row{margin:0!important;padding:2px 0!important;gap:4px!important;flex-wrap:nowrap!important;min-width:0}
html body .advance-owner-header>.row>div:first-child{min-width:0;font-size:clamp(11px,3.2vw,15px);overflow-wrap:anywhere}
html body .advance-owner-header>.row .actions{flex-shrink:0}
html body .advance-owner-header>.row .actions button{min-height:32px!important;padding:5px 8px!important;font-size:12px!important;white-space:nowrap}
html[data-language] body .advance-owner-header .hero.smallhero.advance-compact-owner,html body .advance-owner-header .hero.smallhero.advance-compact-owner{display:flex!important;flex-direction:column!important;gap:5px!important;padding:7px!important;margin:0!important;min-width:0}
html body .advance-compact-owner .advance-school-title{width:100%;text-align:center}
html[data-language] body .advance-compact-owner .advance-school-title h1,html body .advance-compact-owner .advance-school-title h1{font-size:clamp(17px,4.8vw,34px)!important;line-height:1.12!important;margin:0!important;text-align:center!important;text-transform:capitalize}
html[data-language] body .advance-compact-owner .owner,html body .advance-compact-owner .owner{display:flex!important;flex-direction:row!important;gap:7px!important;padding:5px!important;width:100%;box-sizing:border-box;min-width:0}
html[data-language] body .advance-compact-owner .owner .avatar,html body .advance-compact-owner .owner .avatar{width:clamp(70px,24vw,160px)!important;height:clamp(70px,24vw,160px)!important;max-width:32%!important;flex-shrink:0}
html body .advance-compact-owner .owner>div:last-child{min-width:0;flex:1;overflow-wrap:anywhere}
html body .advance-compact-owner .owner strong{font-size:clamp(16px,4.4vw,25px)!important;line-height:1.12!important}
html[data-language] body .advance-compact-owner .owner small,html body .advance-compact-owner .owner small{font-size:clamp(10px,2.9vw,14px)!important;line-height:1.22!important;margin:0!important;display:block}
html body .advance-owner-header button.advance-owner-session-line{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:5px!important;box-sizing:border-box;width:100%!important;min-height:0!important;height:36px!important;margin:0!important;padding:3px 7px!important;border:2px solid #c9a044!important;border-radius:10px!important;background:linear-gradient(135deg,#064e3b,#08765b)!important;color:#fff!important;box-shadow:0 2px 0 #ad832c!important;white-space:nowrap!important;line-height:1!important;direction:ltr}
html body .advance-owner-header button.advance-owner-session-line .advance-owner-session-year{color:#ffe08a!important;font-size:clamp(17px,5vw,24px)!important;text-shadow:none!important;margin:0!important}
html body .advance-owner-header button.advance-owner-session-line .advance-owner-session-state{display:inline-flex!important;align-items:center;gap:4px;font-size:clamp(10px,3vw,14px)!important;color:#e1ffce!important}
html body .advance-owner-header button.advance-owner-session-line .advance-owner-session-state i{width:8px;height:8px;border-radius:50%;background:#8aff79;box-shadow:0 0 7px 2px #66ff75;display:inline-block;flex-shrink:0}
html body .advance-owner-header button.advance-owner-session-line small{font-size:clamp(9px,2.8vw,13px)!important;color:#fff!important;white-space:nowrap!important;margin:0!important}
html body .advance-owner-header .family-global-search{margin:1px 0 0!important;padding:0!important;gap:4px!important}

/* Remove duplicate owner row and empty search spacing. */
html body #root>.wrap:has(>.advance-owner-header),html[data-app] body #root>.wrap:has(>.advance-owner-header){padding-top:3px!important}
html body .advance-owner-header{gap:4px!important;margin-bottom:0!important}
html body .advance-compact-owner .owner .advance-owner-id{color:#ffe7a2!important;font-size:clamp(10px,2.9vw,13px)!important;font-weight:800!important;margin:0 0 2px!important}
html body .advance-compact-owner .owner .advance-owner-settings{display:flex;justify-content:flex-end;margin:3px 0 0!important;min-width:0}
html body .advance-compact-owner .owner .advance-owner-settings button{margin:0!important;padding:4px 8px!important;min-height:27px!important;line-height:1.2!important;font-size:clamp(10px,2.9vw,13px)!important;border:1px solid #e9c978!important;white-space:nowrap;background:#064b40!important;color:#fff!important;border-radius:7px!important}
html body .advance-owner-header .family-global-search .error:empty{display:none!important}
html body .advance-owner-header .family-global-search{margin:0!important;padding:0!important;row-gap:0!important}
html body .advance-owner-header .family-global-search label{margin:0!important;padding:0!important}
html body .advance-owner-header~.sticky-tabs{margin-top:3px!important;padding-top:0!important}
html body .advance-owner-header~.sticky-tabs>.module-strip{margin-top:0!important}

/* Tab 11: colour-coded, read-only session calendar. */
html body .advance-academic-nav button[data-wizard-settings-tab="11"]{grid-column:1/-1!important;height:42px!important;min-height:42px!important;max-height:42px!important;flex-direction:row!important;gap:7px!important}
html body .advance-session-calendar{padding:8px!important;background:#fffdf5!important;border:2px solid #c9a044!important}
.advance-session-calendar>h3{display:flex;justify-content:space-between;align-items:center;gap:6px;background:#06594b;color:white!important;padding:9px;border-radius:8px;border:1px solid #d7b34e;margin:0 0 8px}
.advance-session-calendar>h3 span{color:#ffe8a8}
.advance-cal-toolbar{display:flex;align-items:center;justify-content:space-between;gap:4px;margin:5px 0}
.advance-cal-toolbar strong{flex:1;text-align:center;font-size:14px}
.advance-cal-toolbar input{width:105px;min-width:0;padding:4px;font-size:11px}
.advance-cal-toolbar button{padding:4px 10px;min-height:32px}
.advance-cal-legend{display:flex;flex-wrap:wrap;gap:4px 8px;margin:7px 0;font-size:10px}
.advance-cal-legend span{display:inline-flex;align-items:center;gap:3px}
.advance-cal-legend i,.advance-cal-entry i{display:inline-block;width:12px;height:12px;border:1px solid #9b936b;border-radius:3px;flex:none}
.advance-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;direction:ltr}
.advance-cal-weekday{text-align:center;color:#06594b;font-size:11px;padding:3px 0}
html body .advance-cal-grid button.advance-cal-day{display:flex;flex-direction:column;align-items:center;justify-content:start;gap:2px;min-width:0;min-height:58px;padding:4px 1px;border:1px solid #b7ad87;border-radius:6px;background:var(--day-fill)!important;color:#173e35!important;white-space:normal;box-shadow:none!important}
.advance-cal-day b{font-size:15px}
.advance-cal-day small{font-size:8px;line-height:1.05;text-align:center;overflow-wrap:anywhere}
.advance-cal-marks{display:flex;flex-wrap:wrap;justify-content:center;gap:2px}
.advance-cal-marks i{width:7px;height:7px;border:1px solid #81795f;border-radius:2px}
html body .advance-cal-grid button.advance-cal-day[aria-pressed=true]{outline:2px solid #06594b;outline-offset:-2px}
html body .advance-cal-grid button.advance-cal-today{border:2px solid #c39321!important}
.advance-cal-day:disabled{opacity:.35}
.advance-cal-entry{display:flex;gap:7px;align-items:flex-start;padding:5px 2px;border-bottom:1px solid #e8ddbf}
.advance-cal-entry div{min-width:0}
.advance-cal-entry b{font-size:12px;display:block}
.advance-cal-entry small{font-size:10px;display:block;color:#536b61}
.advance-session-calendar h4{margin:12px 0 4px;color:#06594b}

/* Six equal settings tabs per row; compact search and module title share one row. */
html body .advance-module-row{display:flex!important;align-items:stretch!important;gap:4px!important;min-width:0;margin:0 0 3px!important;padding:0!important}
html body .advance-module-row>.module-strip{flex:1 1 0!important;display:flex!important;align-items:center!important;justify-content:center!important;box-sizing:border-box!important;min-width:0;margin:0!important;padding:3px 4px!important;height:36px!important;min-height:36px!important;font-size:clamp(12px,3.6vw,17px)!important;line-height:1.1!important}
html body .advance-module-row>.family-global-search{flex:1 1 0!important;display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:3px!important;min-width:0!important;margin:0!important;padding:0!important}
html body .advance-module-row>.family-global-search label{flex:1 1 0!important;min-width:0!important;display:block!important;margin:0!important;padding:0!important;font-size:0!important;line-height:0!important}
html body .advance-module-row>.family-global-search input{display:block!important;box-sizing:border-box!important;width:100%!important;min-width:0!important;height:36px!important;min-height:36px!important;margin:0!important;padding:3px 5px!important;font-size:12px!important;line-height:1.2!important}
html body .advance-module-row>.family-global-search button{flex:0 0 auto!important;height:36px!important;min-height:36px!important;margin:0!important;padding:3px 6px!important;font-size:11px!important;line-height:1!important;white-space:nowrap!important}
html body .advance-module-row>.family-global-search .error:empty{display:none!important}
html body .advance-module-row>.family-global-search .error:not(:empty){font-size:11px;line-height:1.2}
html body .advance-owner-header~.sticky-tabs{margin-top:4px!important;padding-top:0!important}
html body .sticky-tabs .subnav.numbered-tabs:has(.advance-academic-nav){margin-top:4px!important;margin-bottom:0!important;padding:0!important}
html body .subnav.numbered-tabs .advance-academic-nav{grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:4px 3px!important;padding:0 0 3px!important}
html body .subnav.numbered-tabs .advance-academic-nav button[data-wizard-settings-tab],html body .subnav.numbered-tabs .advance-academic-nav button[data-wizard-settings-tab="11"]{grid-column:auto!important;display:flex!important;flex-direction:column!important;justify-content:center!important;align-items:center!important;min-width:0!important;height:42px!important;min-height:42px!important;max-height:42px!important;gap:1px!important;padding:2px 1px!important;line-height:1.05!important;border-radius:9px!important}
html body .advance-academic-nav .advance-tab-icon{display:none!important}
html body .advance-academic-nav .advance-tab-number{font-size:6px!important;line-height:1!important}
html body .advance-academic-nav .advance-tab-label{font-size:12px!important;line-height:1.05!important;overflow-wrap:normal!important;hyphens:auto;text-align:center;font-weight:750}
@media(max-width:350px){html body .advance-academic-nav .advance-tab-label{font-size:11px!important}}

/* Annual calendar: tall event tiles, original saved colours, no creation panel. */
html body .wrap:has(.advance-year-calendar)>.page-head{display:none!important}
html body .advance-session-calendar.advance-year-calendar{padding:0!important;margin:5px 0 12px!important;background:transparent!important;border:0!important;box-shadow:none!important;min-width:0}
.advance-cal-session-heading{display:flex;align-items:center;justify-content:space-between;background:#0d304c;color:#fff;padding:8px 10px;border:1px solid #c9a044;border-radius:9px;margin-bottom:7px;font-weight:750}
.advance-cal-session-heading strong{color:#ffe2a0}
html body .advance-cal-month{background:#0d2944!important;color:#e8f2ff!important;border:1px solid #355674;border-radius:15px;padding:10px 6px 9px;margin:0 0 12px;min-width:0}
.advance-cal-month>header{display:flex;align-items:center;justify-content:space-between;padding:2px 5px 10px;border-bottom:1px solid #25445c;margin:0 0 9px;background:transparent;color:inherit}
html body .advance-cal-month>header h3{font-size:clamp(19px,5vw,28px)!important;line-height:1.2!important;font-weight:650;margin:0!important;padding:0!important;color:#e8f2ff!important}
.advance-cal-month>header>span{font-size:11px;padding:5px 9px;border:1px solid #36546b;border-radius:16px;color:#d0e2f4}
.advance-cal-term-pills{display:flex;flex-wrap:wrap;gap:5px;margin:0 3px 10px}
.advance-cal-term-pills>span{padding:6px 8px;border-radius:16px;font-size:11px;font-weight:650}
html body .advance-year-calendar .advance-cal-grid{gap:4px;grid-template-columns:repeat(7,minmax(0,1fr));align-items:stretch}
html body .advance-year-calendar .advance-cal-weekday{color:#bed2e3!important;font-size:10px;line-height:1.2;padding:5px 0}
.advance-cal-tile{box-sizing:border-box;display:flex;flex-direction:column;min-width:0;min-height:clamp(100px,24vw,150px);padding:4px 3px 4px;gap:5px;border:1px solid #466179;border-top:4px solid var(--term-fill);border-radius:9px;background:var(--day-fill);color:var(--day-ink);overflow-wrap:anywhere}
.advance-cal-date-head{display:flex;align-items:center;justify-content:space-between;gap:1px;min-width:0}
.advance-cal-date-head>b{display:grid;place-items:center;border-radius:50%;background:#ffffffe0;color:#20313b;font-size:12px;width:22px;height:22px;flex:none}
.advance-cal-date-head>span{font-size:9px;padding:2px 3px;line-height:1.2;border-radius:8px;background:var(--term-fill);color:var(--term-ink)}
.advance-cal-events{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
.advance-cal-event{display:block;padding:4px 2px;font-size:clamp(9px,2.65vw,13px);line-height:1.2;border-radius:4px;background:var(--event-fill);color:var(--event-ink);overflow-wrap:anywhere;white-space:normal}
.advance-cal-main-event{font-weight:700}
.advance-cal-event small{display:block;font-size:9px;line-height:1.2;color:inherit;margin-top:2px}
.advance-cal-tile.advance-cal-today{outline:2px solid #f6d56b;outline-offset:-2px}
@media(min-width:760px){.advance-cal-month{padding:14px!important}.advance-cal-tile{padding:6px;min-height:145px}.advance-cal-date-head>b{width:28px;height:28px;font-size:15px}}
ADVANCE_3D_CSS
cat .release-input/.github/release/advance-calendar-theme.css .release-input/.github/release/advance-settings-help.css >> hosting-public/compact.css
cat >> hosting-public/compact.css <<'ADVANCE_SMALL_SETTINGS'
/* Compact all twelve Settings tiles; keep six columns. */
html body .subnav.numbered-tabs .advance-academic-nav{grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:3px!important;padding:0 0 2px!important}
html body .subnav.numbered-tabs .advance-academic-nav button[data-wizard-settings-tab],html body .subnav.numbered-tabs .advance-academic-nav button[data-wizard-settings-tab="11"],html body .subnav.numbered-tabs .advance-academic-nav button[data-wizard-settings-tab="12"]{grid-column:auto!important;box-sizing:border-box!important;height:36px!important;min-height:36px!important;max-height:36px!important;padding:2px 1px!important;gap:1px!important;border-radius:7px!important;display:flex!important;flex-direction:column!important;justify-content:center!important;align-items:center!important;line-height:1!important}
html body .subnav.numbered-tabs .advance-academic-nav .advance-tab-number{font-size:6px!important;line-height:1!important;flex-shrink:0}
html body .subnav.numbered-tabs .advance-academic-nav .advance-tab-label{font-size:10px!important;line-height:1.02!important;white-space:normal!important;overflow-wrap:normal!important;max-width:100%;text-align:center}
html body .subnav.numbered-tabs .advance-academic-nav button[data-wizard-settings-tab="12"] .advance-tab-label{font-size:8.5px!important;line-height:1!important}
@media(max-width:350px){html body .subnav.numbered-tabs .advance-academic-nav .advance-tab-label{font-size:9px!important}html body .subnav.numbered-tabs .advance-academic-nav button[data-wizard-settings-tab="12"] .advance-tab-label{font-size:8px!important}}
ADVANCE_SMALL_SETTINGS
cat >> hosting-public/compact.css <<'ADVANCE_COMPACT_MODULES'
/* Shared dashboard title row and two-line numbered tabs. No duplicate page header. */
html body #root .advance-module-row>.module-strip{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:3px!important;flex:1 1 0!important;padding:3px 4px!important}
html body #root .advance-module-row .advance-module-title{min-width:0;flex:1 1 auto;text-align:center;font-size:clamp(11px,3.3vw,17px)!important;overflow-wrap:anywhere}
html body #root .advance-module-row .advance-module-access{flex:0 0 auto;font-size:clamp(8px,2.25vw,11px)!important;padding:3px 4px!important;white-space:nowrap;line-height:1.15!important}
html body #root .sticky-tabs .numbered-tabs:empty{display:none!important;margin:0!important;padding:0!important}
html body #root .advance-compact-subtab{display:flex!important;flex-direction:column!important;justify-content:center!important;align-items:center!important;min-width:0!important;min-height:36px!important;height:36px!important;padding:2px 1px!important;gap:1px!important;border-radius:7px!important;line-height:1!important;box-sizing:border-box!important}
html body #root .advance-compact-subtab .advance-tab-number{font-size:6px!important;line-height:1!important;flex-shrink:0}
html body #root .advance-compact-subtab .advance-tab-label{font-size:10px!important;line-height:1.05!important;font-weight:750;white-space:normal!important;overflow-wrap:anywhere;text-align:center;max-width:100%}
html body #root .sticky-tabs .numbered-tabs:has(>.advance-compact-subtab){grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:3px!important;margin:3px 0!important;padding:0!important}
html body #root .sticky-tabs .numbered-tabs:has(>.advance-compact-subtab):not(:has(>:nth-child(6))){grid-template-columns:repeat(auto-fit,minmax(0,1fr))!important}
html body #root .advance-exam .advance-exam-modes .advance-compact-subtab{height:54px!important;min-height:54px!important}
html body #root .advance-exam-modes .advance-compact-subtab .advance-tab-label{font-size:11px!important}
html body #root .ta-main .advance-compact-subtab{height:39px!important;min-height:39px!important}
html body #root .ta-main .advance-compact-subtab .advance-tab-label{font-size:11px!important}
html body #root .advance-owner-session-line[data-session-status="Closed"]{background:#5b3940!important}
html body #root .advance-owner-session-line[data-session-status="Upcoming"]{background:#695516!important}
.advance-session-choices{display:grid;gap:5px}
.advance-session-choices button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;text-align:left;padding:7px}
.advance-session-choices button small{grid-column:1/-1}
html body #root #wizard-session-manager .advance-session-create-toggle{width:100%!important;min-height:38px!important;margin-top:7px!important;font-weight:850!important}
html body #root .advance-session-manager-row strong{display:flex;align-items:center;flex-wrap:wrap;gap:3px}
html body #root .advance-session-state{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
html body #root .advance-session-state i{display:inline-block;flex:0 0 8px;width:8px;height:8px;border-radius:50%;background:#9aa0a7}
html body #root .advance-session-manager-row[data-session-status="Active"] .advance-session-state i{background:#4dff77;box-shadow:0 0 5px 2px #39ff65;animation:advance-session-led-pulse 1.6s ease-in-out infinite}
html body #root .advance-session-manager-row[data-session-status="Upcoming"] .advance-session-state i{background:#ffd16b}
@keyframes advance-session-led-pulse{0%,100%{opacity:1}50%{opacity:.65}}
@media(prefers-reduced-motion:reduce){html body #root .advance-session-manager-row .advance-session-state i{animation:none!important}}
/* Compact startup, school identity and fee lock. */
html body #developer-startup{background:linear-gradient(155deg,#0e2135,#172b3e)!important;color:#fff!important;justify-content:space-between!important;align-items:stretch!important;border:1px solid #c9a650;border-radius:16px;padding:12px!important}
#developer-startup .startup-school-intro{display:grid;gap:12px}
#developer-startup .startup-school-heading{display:flex;align-items:flex-start;gap:10px}
#developer-startup .startup-school-heading h1{color:#f7d476!important;text-align:left;font-size:clamp(20px,6vw,28px)!important;margin:0!important}
#developer-startup .startup-school-heading p{margin:3px 0!important;color:#edf3fb!important}
#developer-startup .startup-school-heading img{width:76px;height:76px;object-fit:contain}
#developer-startup .startup-owner{display:flex;align-items:center;gap:10px;border-top:1px solid #bba55d;padding:10px 0}
#developer-startup .startup-owner img{width:85px;height:85px;object-fit:cover;border:2px solid #e8c96d;border-radius:50%}
#developer-startup .startup-owner strong,#developer-startup .startup-owner small{display:block;color:#fff!important}
#developer-startup .startup-progress{text-align:center}
#developer-startup .startup-developer{display:flex;align-items:center;gap:8px;min-height:66px;max-height:1.5in;padding:8px;border:1px solid #c4a353;border-radius:8px;background:#172f47}
#developer-startup .startup-developer img{display:block!important;width:44px!important;height:56px!important;max-width:44px!important;flex:0 0 44px!important;object-fit:contain!important;object-position:center!important;border-radius:3px!important;clip-path:none!important;box-sizing:border-box!important}
#developer-startup .startup-developer :is(strong,small,a){color:#fff!important;display:block;font-size:11px;line-height:1.25}
#developer-startup .startup-developer strong{color:#f7d476!important;font-size:13px;font-weight:800}
.advance-school-title,.advance-public-brand-title{display:flex!important;align-items:center;gap:6px;min-width:0}
.advance-school-title h1,.advance-public-brand-title h1{flex:1;min-width:0}
.advance-school-logo,.advance-school-logo-placeholder{width:46px!important;height:46px!important;flex:0 0 46px;object-fit:contain;border-radius:7px;display:grid;place-items:center;font-size:24px}
.advance-school-logo-placeholder{background:#193249;color:#f6d176;border:1px solid #bd9f58}
.advance-fee-lock{display:flex;align-items:center;justify-content:space-between;gap:5px;padding:6px;border:1px solid #b69d65;border-radius:8px}
.toss-school-tabs{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}
.toss-school-tabs button{min-width:0;display:grid;justify-items:center;gap:2px;padding:4px 1px;font-size:10px;line-height:1.1;overflow-wrap:anywhere}
.toss-school-tabs small{font-size:8px}
.toss-contract-dot{width:8px;height:8px;border-radius:50%;background:#9aa0a7}
.toss-contract-dot.green{background:#24e768;box-shadow:0 0 5px #24e768}
.toss-contract-dot.amber{background:#e8ae42}.toss-contract-dot.red{background:#df3e41}
.toss-activation-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:8px 0}
.toss-activation-form :is(input,select){width:100%;min-width:0}
.toss-activation-form p{grid-column:1/-1}
ADVANCE_COMPACT_MODULES
grep -q 'advance-3d-glow-v1' hosting-public/compact.css
export RELEASE="$GITHUB_SHA"
python3 - <<'PY'
import json, os, re
from pathlib import Path
p=Path('hosting-public')
release=os.environ['RELEASE']
index=p/'index.html'
html=index.read_text()
html=html.replace('</head>', '<meta name="advance-release" content="'+release+'"></head>', 1)
html=re.sub(r'((?:src|href)="/[^"?]+\.(?:js|css|webmanifest))(?:\?[^"]*)?"',lambda m:m[1]+'?v='+release+'"',html)
index.write_text(html)
bootstrap=p/'bootstrap.js'
js=bootstrap.read_text()
js=re.sub(r"(/(?:app|academic|employee|role-accounts|profile-pdf)\.js)(?:\?[^']*)?'",lambda m:m[1]+'?v='+release+"'",js)
bootstrap.write_text(js)
(p/'release-version.json').write_text(json.dumps({'version':release})+'\n')
PY
printf '%s\n' '{"hosting":{"site":"advance-school-system-zwl-2026","public":"hosting-public","ignore":["**/.*","**/node_modules/**"],"headers":[{"source":"**/*.js","headers":[{"key":"Cache-Control","value":"no-cache"}]},{"source":"**/*.css","headers":[{"key":"Cache-Control","value":"no-cache"}]},{"source":"**/*.html","headers":[{"key":"Cache-Control","value":"no-cache"}]},{"source":"/release-version.json","headers":[{"key":"Cache-Control","value":"no-store"}]}]}}' > firebase.json
cat >> hosting-public/compact.css <<'CSS'
.toss-school-tabs .toss-online-state{font-size:8px;line-height:1.15}.toss-school-tabs .toss-online-state.online{color:#20d86b!important;font-weight:900}
CSS

# Royal 3D live school dashboard (shared verified release)
python3 - <<'PYROYAL'
from pathlib import Path
root=Path("hosting-public")
a=root/"app.js"
s=a.read_text()
anchor="+(tab>0&&academicContentOpen?page(tab):'')"
assert s.count(anchor)==1, "Royal dashboard anchor drift"
s=s.replace(anchor,"+((group<0&&!ownerSettingsOpen&&window.AdvanceRoyalDashboard)?window.AdvanceRoyalDashboard():'')"+anchor,1)
a.write_text(s)
p=root/"academic.js"
s=p.read_text()
assert "window.AdvanceRoyalDashboard=" not in s
scope_anchor='const prevPage=page;'
assert s.count(scope_anchor)==1 and s.index('const active=')<s.index(scope_anchor), 'Academic closure anchor drift'
p.write_text(s.replace(scope_anchor,'/* TOSS Royal 3D dashboard — read only, local school records. */\n(()=>{\nlet queue=[],cursor=0,timer=null;\nconst E=v=>esc(String(v??\'—\')),num=v=>Number(v)||0,valid=r=>r&&![\'leave\',\'deleted\',\'inactive\',\'disabled\',\'blocked\'].includes(String(r.status||\'\').toLowerCase());\nconst money=v=>\'PKR \'+ledgerMoney(num(v)),pct=(a,b)=>b?Math.round(1000*a/b)/10+\'%\':\'—\';\nconst photo=p=>String(p||\'\').match(/^data:image\\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/)?p:\'\';\nconst portrait=(p,name)=>photo(p)?\'<img alt="" src="\'+E(p)+\'">\':\'<span>\'+E(String(name||\'TOSS\').trim().slice(0,1))+\'</span>\';\nconst card=s=>\'<div class="royal-motion" data-tone="\'+E(s.tone||\'gold\')+\'"><div class="royal-ribbon">\'+E(s.cat)+\'</div><div class="royal-face"><div class="royal-portrait">\'+portrait(s.photo,s.name)+\'</div><div class="royal-text"><span>\'+E(s.sub||\'\')+\'</span><strong>\'+E(s.title)+\'</strong><b>\'+E(s.name||\'\')+\'</b><small>\'+E(s.detail||\'\')+\'</small></div></div><div class="royal-result">\'+E(s.result||\'SCHOOL RECORD\')+\'</div><div class="royal-progress"></div></div>\';\nfunction tick(){const node=document.getElementById(\'royal-motion-stage\');if(!node||!advanceDashboardOverviewAllowed()){queue=[];cursor=0;clearInterval(timer);timer=null;return}if(queue.length){cursor=(cursor+1)%queue.length;node.innerHTML=card(queue[cursor]);}}\nfunction table(head,rows){return \'<div class="royal-table"><div>\'+head.map(v=>\'<b>\'+E(v)+\'</b>\').join(\'\')+\'</div>\'+rows.map(r=>\'<div>\'+r.map((v,i)=>\'<span\'+(i===2?\' class="royal-green"\':i===3?\' class="royal-red"\':\'\')+\'>\'+E(v)+\'</span>\').join(\'\')+\'</div>\').join(\'\')+\'</div>\'}\nconst panel=(title,body)=>\'<section class="royal-panel"><h3>\'+E(title)+\'</h3>\'+body+\'</section>\';\nconst kpi=(label,value,tone=\'\')=>\'<div class="royal-kpi \'+tone+\'"><small>\'+E(label)+\'</small><strong>\'+E(value)+\'</strong></div>\';\nwindow.AdvanceRoyalDashboard=function(){\n if(!advanceDashboardOverviewAllowed())return \'\';\n try{\n const x=active(),d=taToday(),month=d.slice(0,7),classes=(x?.classes||[]).filter(c=>c.active!==false),working=!!(x&&x.start<=d&&d<=x.end&&!taAuto(x,d));\n const canStudent=allowed(8),canAttend=allowed(21),canExam=allowed(26),canFee=allowed(12),canParents=allowed(7),canCalendar=allowed(1);\n const people=Object.entries(x?.familyEnrollments||{}).filter(([id,r])=>valid(r)&&classes.some(c=>c.id===r.classId)&&(!r.admissionDate||r.admissionDate<=d)).map(([id,r])=>{const p=r.profile||registry.students?.[r.ad||id]||{},c=classes.find(c=>c.id===r.classId);return {id,r,p,c,name:p.name||r.ad||id,gender:String(p.gender||r.gender||\'\').toLowerCase(),mark:working&&canAttend?taStatus(x,id,d):\'\'}});\n const groups=[people.filter(p=>[\'male\',\'m\',\'boy\'].includes(p.gender)),people.filter(p=>[\'female\',\'f\',\'girl\'].includes(p.gender)),people];\n const att=arr=>[arr.length,working&&canAttend?arr.filter(p=>p.mark===\'P\').length:\'—\',working&&canAttend?arr.filter(p=>p.mark===\'A\').length:\'—\',working&&canAttend?arr.filter(p=>p.mark===\'L\').length:\'—\'];\n const staff=Object.entries(S.employeeDirectory?.records||{}).filter(([id,r])=>valid(r)&&(!r.joiningDate||r.joiningDate<=d)).map(([id,r])=>{let key=String(r.role||\'\').toLowerCase(),row=x?.tossAttendance?.[key]?.[id]?.[d]||x?.advanceAttendance?.[key]?.[id]?.[d],m=String(typeof row===\'string\'?row:row?.status||row?.mark||\'\').toLowerCase();return {id,r,mark:working&&canAttend?([\'a\',\'absent\'].includes(m)?\'A\':[\'l\',\'leave\'].includes(m)?\'L\':[\'p\',\'present\'].includes(m)||row?.checkIn?\'P\':\'\'):\'\',at:row?.checkIn||\'\'}});\n const slides=[],add=(cat,title,name,sub,detail,result,tone,photo)=>slides.push({cat,title,name,sub,detail,result,tone,photo});\n const student=(p,cat,title,detail,result,tone)=>add(cat,title,p.name,p.c.name+\' · Roll \'+(p.r.roll??\'—\')+\' · \'+(p.r.ad||p.id),detail,result,tone,canStudent?p.p.photo:\'\');\n const terms=x?.terms||[],examStats=[];\n const ranks=(c,read,label,cat)=>{let candidates=people.filter(p=>p.c.id===c.id).map(p=>{const rows=read(p.id);const subjects=(c.subjects||[]).filter(s=>s.name&&Number(s.marks)>0);if(!subjects.length||!Array.isArray(rows))return null;const by=new Map(rows.map(v=>[String(v.subject),v]));const vals=subjects.map(s=>by.get(String(s.id||s.name)));if(vals.some(v=>!v||v.obtained==null||v.obtained===\'\'||!Number.isFinite(Number(v.obtained))||!Number.isFinite(Number(v.maximum))||Number(v.maximum)<=0||Number(v.obtained)<0||Number(v.obtained)>Number(v.maximum)))return null;return {p,obtained:vals.reduce((n,v)=>n+Number(v.obtained),0),total:vals.reduce((n,v)=>n+Number(v.maximum),0)}}).filter(Boolean);candidates.sort((a,b)=>b.obtained/b.total-a.obtained/a.total);for(const q of candidates){let pos=1+candidates.filter(v=>v.obtained*q.total>q.obtained*v.total).length;if(pos<=3)student(q.p,cat+\' · \'+label,[\'\',\'FIRST POSITION\',\'SECOND POSITION\',\'THIRD POSITION\'][pos],\'Marks \'+q.obtained+\' / \'+q.total,\'Grade \'+advanceExamGrade(q.obtained/q.total*100)+\' · \'+pct(q.obtained,q.total),\'gold\')}return candidates};\n if(canExam&&canStudent&&x){const term=terms.map((t,i)=>({t,i})).filter(({i})=>Object.values(x.yearResults||{}).some(r=>Array.isArray(r?.[i])&&r[i].length)).at(-1);if(term){for(const c of classes)examStats.push(...ranks(c,id=>x.yearResults?.[id]?.[term.i],term.t.label||\'Term \'+(term.i+1),\'EXAM RESULT\'))}const friday=Object.keys(x.fridayExamResults||{}).filter(k=>k<=d).sort().at(-1);if(friday)for(const c of classes)ranks(c,id=>x.fridayExamResults?.[friday]?.[id],friday,\'FRIDAY TEST\')}\n let fee={today:0,month:0,due:0,total:0,received:0},feeOk=canFee&&!!x;\n if(feeOk)try{const seen=new Set(),fmt=new Intl.DateTimeFormat(\'en-CA\',{timeZone:\'Asia/Karachi\',year:\'numeric\',month:\'2-digit\',day:\'2-digit\'}),tf=new Intl.DateTimeFormat(\'en-GB\',{timeZone:\'Asia/Karachi\',hour:\'2-digit\',minute:\'2-digit\'});let pending=[],overdue=[];\n for(const [id,p] of Object.entries(x.familyAccounts||{})){if(!p)continue;const q=p.profile||registry.parents?.[id]||{},name=q.father?.name||q.name||id,ph=canParents?q.father?.photo||q.photo:\'\';\n for(const v of p.feeLedgerPayments||[]){const time=new Date(v.at);if(!v.at||!Number.isFinite(time.getTime())||!Number.isFinite(Number(v.amountCents)))continue;const key=v.id?id+\'|\'+v.id:\'\';if(key&&seen.has(key))continue;if(key)seen.add(key);const day=fmt.format(time),a=Number(v.amountCents);if(day>d)continue;if(day===d){fee.today+=a;if(a>0)add(\'TODAY FEE COLLECTION\',\'FEE RECEIVED\',name,id,day+\' · \'+tf.format(time),money(a),\'green\',ph)}if(day.slice(0,7)===month)fee.month+=a}\n const rows=advanceLedgerPreview(x,p.number||id)?.months||[],row=rows.find(m=>m.monthKey===month),last=rows.filter(m=>m.monthKey<=month).at(-1),prev=rows.filter(m=>m.monthKey<month).at(-1);fee.due+=Math.max(0,num(last?.balance??p.previousBalanceCents));if(row){fee.total+=num(row.total);fee.received+=num(row.totalPaid);if(row.balance>0)pending.push([\'MONTHLY PENDING FEES\',\'PAYMENT DUE\',name,id,month,money(row.balance),\'red\',ph])}if(prev?.balance>0)overdue.push([\'OVERDUE ACCOUNTS\',\'PREVIOUS MONTH DUE\',name,id,prev.monthKey,money(prev.balance),\'red\',ph]);}\n pending.forEach(a=>add(...a));overdue.forEach(a=>add(...a));\n }catch(e){feeOk=false}\n if(canStudent){for(const p of people.filter(p=>p.r.admissionDate===d))student(p,\'ADMISSION UPDATE\',\'NEW ADMISSION\',d,\'WELCOME\',\'green\')}\n if(canAttend){for(const role of [\'Teacher\',\'Admin\',\'Employee\'])if(role===\'Teacher\'||allowed(role===\'Admin\'?17:19))for(const mark of [\'P\',\'A\',\'L\'])for(const p of staff.filter(p=>p.r.role===role&&p.mark===mark))add(role.toUpperCase()+\' ATTENDANCE\',mark===\'P\'?\'PRESENT\':mark===\'A\'?\'ABSENT\':\'ON LEAVE\',p.r.name||p.id,p.r.id||p.id,p.at?\'Attendance \'+p.at:d,mark===\'P\'?\'PRESENT\':mark===\'A\'?\'ABSENT\':\'LEAVE\',mark===\'P\'?\'green\':mark===\'A\'?\'red\':\'gold\',p.r.photo);\n if(canStudent){for(const mark of [\'P\',\'A\',\'L\'])for(const p of people.filter(p=>p.mark===mark))student(p,\'STUDENT ATTENDANCE\',mark===\'P\'?\'PRESENT\':mark===\'A\'?\'ABSENT TODAY\':\'ON LEAVE\',d,mark===\'P\'?\'PRESENT\':mark===\'A\'?\'ABSENT\':\'LEAVE\',mark===\'P\'?\'green\':mark===\'A\'?\'red\':\'gold\');\n for(const p of people){const marks=Object.entries(x?.tossAttendance?.student?.[p.id]||{}).filter(([k])=>k.startsWith(month)&&k<=d).map(([,m])=>m).filter(m=>[\'P\',\'A\',\'L\'].includes(m));if(marks.length&&marks.every(m=>m===\'P\'))student(p,\'ATTENDANCE ACHIEVEMENT\',\'PERFECT RECORDED ATTENDANCE\',month,\'100% OF MARKED DAYS\',\'gold\')}\n }}\n if(canStudent&&canAttend&&working){for(const p of people){const row=x?.tossAttendance?.student?.[p.id]?.[d],at=row?.checkIn,open=taTiming(x,d)?.schoolOpen;if(typeof at===\'string\'&&taMinutes(at)!==null&&taMinutes(open)!==null&&taMinutes(at)>taMinutes(open))student(p,\'STUDENT LATE ARRIVAL\',\'LATE ARRIVAL\',\'Attendance \'+at,(taMinutes(at)-taMinutes(open))+\' MIN LATE\',\'red\')}}\n if(allowed(20))for(const p of staff.filter(p=>p.r.role===\'Visitor\'&&p.at))add(\'VISITOR RECORD\',\'VISITOR CHECK-IN\',p.r.name||p.id,p.r.id||p.id,\'Attendance \'+p.at,\'CHECKED IN\',\'green\',p.r.photo);\n if(canCalendar&&x)for(const n of (Array.isArray(x.notices)?x.notices:[]))if(n&&n.title&&(!n.date||n.date<=d)&&(!n.end||n.end>=d))add(\'SCHOOL NOTICE\',\'IMPORTANT NOTICE\',n.title,n.date||d,n.message||\'\',\'NOTICE\',\'gold\',\'\');\n if(canStudent)for(const p of people.filter(p=>String(p.p.dob||\'\').slice(5)===d.slice(5)))student(p,\'STUDENT BIRTHDAY\',\'HAPPY BIRTHDAY\',d,\'BEST WISHES\',\'gold\');\n let events=[];if(x&&canCalendar)try{events=advanceCalendarEvents(x).filter(e=>e.kind!==\'term\'&&e.end>=d);for(const e of events)add(e.kind===\'test\'?(/talent/i.test(e.name)?\'TALENT TEST\':/friday/i.test(e.name)?\'FRIDAY TEST\':\'SCHOOL TEST\'):e.kind===\'exam\'?\'UPCOMING EXAM\':\'SCHOOL ACTIVITIES\',e.name,e.start,e.kind.toUpperCase(),e.end!==e.start?\'Until \'+e.end:\'\',e.start===d?\'TODAY\':\'UPCOMING\',\'gold\',\'\')}catch(e){}\n const totalAtt=att(people),staffRows=[\'Admin\',\'Teacher\',\'Employee\'].map(role=>{const arr=staff.filter(p=>p.r.role===role);return [role+\'s\',arr.length,working&&canAttend&&(role===\'Teacher\'||arr.some(p=>p.mark))?arr.filter(p=>p.mark===\'P\').length:\'—\',working&&canAttend&&(role===\'Teacher\'||arr.some(p=>p.mark))?arr.filter(p=>p.mark===\'A\').length:\'—\']});\n if(!slides.length)add(\'SCHOOL OVERVIEW\',\'LIVE SCHOOL RECORDS\',x?.name||\'No active session\',d,\'Updates appear when records are available\',people.length+\' STUDENTS\',\'gold\');\n queue=slides;cursor%=queue.length;if(!timer)timer=setInterval(tick,5000);\n const families=Object.values(x?.familyAccounts||{}).filter(valid).length,newAdmissions=people.filter(p=>p.r.admissionDate===d).length,left=Object.values(x?.familyEnrollments||{}).filter(p=>String(p?.status).toLowerCase()===\'leave\').length;\n const students=panel(\'STUDENT INTELLIGENCE\',\'<div class="royal-hero"><div class="royal-ring" style="--present:\'+Math.max(0,Math.min(100,people.length&&typeof totalAtt[1]===\'number\'?100*totalAtt[1]/people.length:0))+\'%"><strong>\'+E(typeof totalAtt[1]===\'number\'?pct(totalAtt[1],people.length):\'—\')+\'</strong><small>Today present</small></div><div class="royal-enrol">\'+kpi(\'Total students\',people.length)+ \'<div class="royal-grid2">\'+kpi(\'Boys\',groups[0].length,\'royal-blue\')+kpi(\'Girls\',groups[1].length,\'royal-pink\')+\'</div></div></div>\'+table([\'Today\',\'Total\',\'Present\',\'Absent\',\'Leave\'],[[\'Boys\',...att(groups[0])],[\'Girls\',...att(groups[1])],[\'Total\',...totalAtt]])+(!working?\'<small>No working school day</small>\':\'\'));\n const finance=feeOk?panel(\'FINANCIAL INTELLIGENCE\',\'<div class="royal-finance">\'+kpi(\'Monthly fee ledger total\',money(fee.total))+\'<div class="royal-grid2">\'+kpi(\'Collected this month\',money(fee.month),\'royal-green\')+kpi(\'Outstanding to date\',money(fee.due),\'royal-red\')+kpi(\'Today collected\',money(fee.today),\'royal-green\')+kpi(\'Monthly ledger paid\',money(fee.received))+\'</div></div>\'):\'\';\n const classPanel=panel(\'CLASS POPULATION\',\'<div class="royal-classes">\'+classes.map(c=>{const n=people.filter(p=>p.c.id===c.id).length;return \'<div><b>\'+n+\'</b><i style="height:\'+Math.max(3,Math.round(35*n/Math.max(1,...classes.map(z=>people.filter(p=>p.c.id===z.id).length))))+\'px"></i><small>\'+E(c.name)+\'</small></div>\'}).join(\'\')+\'</div>\');\n const academics=canExam?panel(\'ACADEMIC PERFORMANCE\',\'<div class="royal-grid2">\'+kpi(\'Recorded term results\',examStats.length)+kpi(\'Average marks\',pct(examStats.reduce((n,v)=>n+v.obtained,0),examStats.reduce((n,v)=>n+v.total,0)))+\'</div>\'):\'\';\n const services=panel(\'SCHOOL SERVICES\',\'<div class="royal-grid3">\'+kpi(\'Transport users\',people.filter(p=>num(p.r.feeReferences?.transport)>0).length)+kpi(\'Staff records\',staff.length)+kpi(\'Visitors registered\',staff.filter(p=>p.r.role===\'Visitor\').length)+\'</div>\');\n const activities=canCalendar?panel(\'SCHOOL ACTIVITIES\',events.length?events.slice(0,8).map(e=>\'<div class="royal-event"><b>\'+E(e.name)+\'</b><span>\'+E(e.start)+\'</span></div>\').join(\'\'):\'<small>No upcoming events recorded</small>\'):\'\';\n return \'<section class="royal-dashboard"><div class="royal-gallery"><div class="royal-gallery-head"><b>✦ LIVE SCHOOL GALLERY</b><span>● AUTO PLAY</span></div><div id="royal-motion-stage">\'+card(queue[cursor])+\'</div></div><div class="royal-intro"><b>SCHOOL INTELLIGENCE</b><span>\'+E(x?.name||\'No active session\')+\' · \'+E(d)+\'</span></div>\'+students+panel(\'HUMAN RESOURCES\',table([\'Staff\',\'Total\',\'Present\',\'Absent\'],staffRows))+finance+panel(\'ADMISSIONS & SCHOOL RECORD\',\'<div class="royal-grid3">\'+kpi(\'Families\',families)+kpi(\'New today\',newAdmissions,\'royal-green\')+kpi(\'Students left\',left,\'royal-red\')+\'</div>\')+classPanel+academics+services+activities+\'</section>\';\n }catch(e){console.warn(\'TOSS dashboard records unavailable\',e);return \'<section class="royal-dashboard"><p>Dashboard records are temporarily unavailable.</p></section>\'}\n};\n})();\n'+"\n"+scope_anchor,1))
p=root/"compact.css"
p.write_text(p.read_text()+"\n"+'/* TOSS Royal premium dashboard, scoped and responsive. */\n.royal-dashboard{direction:ltr;text-align:left;display:grid;gap:8px;margin:8px 0;padding:8px;border-radius:14px;background:linear-gradient(145deg,#dce9e1,#eef4f0 50%,#d8e4ec)!important;color:#173b37!important;min-width:0;font-family:inherit}\n.royal-dashboard *{box-sizing:border-box;min-width:0}\n.royal-dashboard .royal-gallery{background:radial-gradient(ellipse at top,#294d78,#07101f 80%)!important;border-radius:14px;padding:8px;overflow:hidden;color:white!important;box-shadow:0 5px 9px #112c4044}\n.royal-gallery-head{display:flex;justify-content:space-between;font-size:10px;letter-spacing:.7px;color:#ffe1a0!important;margin-bottom:5px}.royal-gallery-head span{color:#68ffba!important}\n#royal-motion-stage{perspective:850px;overflow:hidden;padding:3px 0 8px}\n.royal-motion{--dark:#10203e;--light:#2a5084;overflow:hidden;border-radius:13px;border:2px solid #e4c27b;background:linear-gradient(125deg,var(--dark),var(--light),var(--dark))!important;box-shadow:inset 0 0 15px #ffffff20,0 4px #805a24,0 8px 10px #0008;color:#fff!important;animation:royal-arrive .6s cubic-bezier(.16,.85,.25,1) both}\n.royal-motion[data-tone=green]{--dark:#082e2b;--light:#17694e}.royal-motion[data-tone=red]{--dark:#411924;--light:#8c343c}\n@keyframes royal-arrive{from{transform:translateX(110%) rotateY(-40deg) scale(.96);opacity:.3}to{transform:translateX(0) rotateY(0) scale(1);opacity:1}}\n.royal-ribbon{padding:5px 3px;text-align:center;background:linear-gradient(#fff2ba,#c38d3a)!important;color:#271908!important;font-size:11px;font-weight:900;letter-spacing:.8px}\n.royal-face{display:flex;align-items:center;gap:10px;padding:8px;min-height:111px}\n.royal-portrait{width:76px;height:92px;border:3px solid #e9c477;border-radius:9px;flex:0 0 76px;display:grid;place-items:center;background:linear-gradient(140deg,#e4f1ff,#829db4)!important;color:#15384e!important;font-size:37px;font-weight:900;box-shadow:4px 5px 0 #0006;overflow:hidden}\n.royal-portrait img{width:100%;height:100%;object-fit:cover}\n.royal-text{display:grid;gap:3px;flex:1;overflow-wrap:anywhere}.royal-text>span{font-size:10px;color:#ffdf9b!important;font-weight:800}.royal-text>strong{font-size:clamp(16px,4.5vw,27px);line-height:1.05;color:#fff!important;text-shadow:0 2px #0007}.royal-text>b{font-size:14px;color:#fff!important}.royal-text>small{font-size:11px;color:#e6effa!important}\n.royal-result{padding:6px 8px;border-top:1px solid #ffffff33;background:#0003!important;color:#ffe6a7!important;letter-spacing:.5px;font-size:12px;font-weight:850;text-align:right}.royal-progress{display:none!important;height:3px;background:linear-gradient(90deg,#d7a646,#fff4bc)!important;animation:royal-progress 5s linear forwards}\n@keyframes royal-progress{from{width:0}to{width:100%}}\n.royal-intro{background:linear-gradient(125deg,#092f37,#176e65 70%,#3a9b87)!important;color:#ffdf95!important;border-radius:10px;padding:9px;display:flex;flex-wrap:wrap;gap:4px;justify-content:space-between;align-items:center;box-shadow:0 3px #104941}.royal-intro span{font-size:10px;color:#d5f7ec!important}\n.royal-dashboard .royal-panel{background:linear-gradient(145deg,#fff,#f1f6f2)!important;color:#173b37!important;border:1px solid #fff!important;border-radius:11px;padding:9px;box-shadow:0 3px #b8cfc8,0 5px 10px #204b3920}\n.royal-dashboard .royal-panel h3{color:#286456!important;font-size:11px;letter-spacing:.5px;margin:0 0 6px!important;padding:0!important;background:transparent!important;text-shadow:none!important}\n.royal-hero{display:flex;align-items:center;gap:8px}.royal-ring{width:93px;height:93px;border-radius:50%;flex:0 0 93px;background:radial-gradient(circle,#fafdfa 51%,transparent 52%),conic-gradient(#27b78b var(--present),#d6e2de 0)!important;box-shadow:0 4px #a9c5b8,0 5px 9px #0002;display:grid;align-content:center;justify-items:center;color:#173b37!important}.royal-ring strong{font-size:20px;color:#173b37!important}.royal-dashboard small{font-size:10px;color:#546c67!important}.royal-enrol{flex:1}.royal-kpi{display:grid;gap:2px;padding:4px;text-align:center;overflow-wrap:anywhere;color:#173b37!important}.royal-kpi strong{font-size:clamp(14px,4.5vw,23px);line-height:1.15;color:inherit!important;font-weight:900}.royal-kpi small{font-size:10px;line-height:1.2;color:inherit!important}\n.royal-grid2,.royal-grid3{display:grid;gap:4px;grid-template-columns:repeat(2,minmax(0,1fr))}.royal-grid3{grid-template-columns:repeat(3,minmax(0,1fr))}\n.royal-dashboard .royal-green{color:#00815e!important}.royal-dashboard .royal-red{color:#b33846!important}.royal-dashboard .royal-blue{color:#3268c0!important}.royal-dashboard .royal-pink{color:#b34286!important}\n.royal-table{margin-top:5px}.royal-table>div{display:flex;align-items:center;border-bottom:1px solid #d2e4da;padding:5px 0;gap:2px;color:#173b37!important}.royal-table>div>*{flex:1;text-align:center;font-size:11px;overflow-wrap:anywhere;color:inherit}.royal-table>div>:first-child{text-align:left;flex:1.4}.royal-table>div:first-child>*{font-size:9px;color:#476e64!important}.royal-table>div:last-child{border:0}\n.royal-finance{background:linear-gradient(135deg,#14373a,#205950)!important;padding:7px;border-radius:8px;color:#fff!important;box-shadow:0 3px #123d36}.royal-finance .royal-kpi{color:#ffe2a4!important}.royal-finance .royal-green{color:#8bffd0!important}.royal-finance .royal-red{color:#ffbdc2!important}\n.royal-classes{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;align-items:end}.royal-classes>div{display:grid;justify-items:center;gap:3px;font-size:11px;color:#173b37!important}.royal-classes i{width:56%;background:linear-gradient(90deg,#1b806b,#78d8bc)!important;border-radius:4px 4px 1px 1px;box-shadow:3px 0 #0f6757}.royal-classes small{overflow-wrap:anywhere;text-align:center}\n.royal-event{display:flex;justify-content:space-between;gap:4px;border-bottom:1px solid #d2e4da;padding:5px 0;font-size:11px;color:#173b37!important}.royal-event:last-child{border:none}\nhtml body #root .royal-dashboard~.s17-led{display:none!important}\n@media(prefers-reduced-motion:reduce){.royal-motion,.royal-progress{animation:none}}\n@media(min-width:850px){.royal-dashboard{grid-template-columns:repeat(2,minmax(0,1fr))}.royal-gallery,.royal-intro{grid-column:1/-1}}\n')
PYROYAL
node --check hosting-public/app.js
node --check hosting-public/academic.js


# Shared public version manifest verification enabled across all school hosting pipelines.

# School birthdays: scoped to existing authenticated records and private dashboard.
python3 .release-input/.github/release/advance-birthday-build.py hosting-public
node --check hosting-public/app.js
node --check hosting-public/academic.js
node .release-input/.github/release/test-advance-birthday.cjs hosting-public

# Compact authenticated identity and configurable five-lane dashboard (all school editions).
python3 - <<'PYFIVE'
from pathlib import Path
root=Path('hosting-public')
p=root/'academic.js';s=p.read_text()
def once(a,b):
 global s
 assert s.count(a)==1,(a[:150],s.count(a))
 s=s.replace(a,b,1)
once('let queue=[],cursor=0,timer=null;', '''let lanes=[],positions=[0,0,0,0,0],timer=null;
const laneOptions={session:'Session dates & countdown',parents:'Parent accounts',admissions:'New admissions',leavers:'Left families / students',exam:'Term results — top 3',friday:'Friday tests',talent:'Talent tests',tests:'Other school tests',teacher:'Teacher attendance',teachersummary:'Teacher totals',teacherlate:'Late teachers',teachertop:'Top attendance teachers',staff:'Other staff attendance',fees:'Fee summary',paid:'Today fees received',pending:'Monthly pending fees',overdue:'Overdue accounts',students:'Student counts',attendance:'Student attendance',achievement:'Attendance achievements',late:'Late students',birthday:'Birthdays',activities:'School activities / notices',visitors:'Visitors',upcoming:'Upcoming exams'};
const laneDefaults=[['session','parents','admissions','leavers'],['exam','friday','talent','tests','upcoming'],['teachersummary','teacher','teacherlate','teachertop','staff'],['fees','paid','pending','overdue'],['students','attendance','achievement','late','birthday','activities','visitors']];
const styles=['fly','flip','zoom','fade'];
const laneConfig=()=>laneDefaults.map((categories,i)=>{const v=S.dashboardLaneConfig?.[i];return {categories:Array.isArray(v?.categories)?[...new Set(v.categories.filter(k=>Object.hasOwn(laneOptions,k)))]:categories,style:styles.includes(v?.style)?v.style:'fly'}});
function category(s){const c=s.cat;return s.category||(/EXAM RESULT/.test(c)?'exam':/FRIDAY TEST/.test(c)?'friday':/TALENT TEST/.test(c)?'talent':/UPCOMING EXAM/.test(c)?'upcoming':/SCHOOL TEST/.test(c)?'tests':/TODAY FEE/.test(c)?'paid':/MONTHLY PENDING/.test(c)?'pending':/OVERDUE/.test(c)?'overdue':/ADMISSION UPDATE/.test(c)?'admissions':/TEACHER ATTENDANCE/.test(c)?'teacher':/STUDENT ATTENDANCE/.test(c)?'attendance':/ATTENDANCE ACHIEVEMENT/.test(c)?'achievement':/LATE ARRIVAL/.test(c)?'late':/BIRTHDAY/.test(c)?'birthday':/VISITOR/.test(c)?'visitors':/STAFF|ADMIN ATTENDANCE|EMPLOYEE ATTENDANCE/.test(c)?'staff':'activities')}
const canConfigure=()=>owner()||advanceFullAdmin();
window.AdvanceFiveSettings=()=>{if(!canConfigure())return;const cfg=laneConfig();showDialog('Dashboard slides · Settings','<form data-five-settings class="form"><p>Choose any categories for each independent slide and its motion. Changes apply to this school only.</p>'+cfg.map((v,i)=>'<fieldset class="five-config"><legend>Slide '+(i+1)+'</legend><label>Animation<select name="style'+i+'">'+styles.map(st=>'<option '+(v.style===st?'selected':'')+' value="'+st+'">'+st.toUpperCase()+'</option>').join('')+'</select></label><details><summary>Categories · '+v.categories.length+' selected</summary>'+Object.entries(laneOptions).map(([k,label])=>'<label class="five-check"><input type="checkbox" name="lane'+i+'" value="'+k+'" '+(v.categories.includes(k)?'checked':'')+'> '+E(label)+'</label>').join('')+'</details></fieldset>').join('')+'<button type="submit" class="primary">Save</button><p role="status"></p></form>',true)};
document.addEventListener('submit',async e=>{const f=e.target.closest?.('[data-five-settings]');if(!f)return;e.preventDefault();e.stopImmediatePropagation();if(!canConfigure()||!BOOT.cloud||f.dataset.busy)return;const d=new FormData(f),old=S.dashboardLaneConfig,b=f.querySelector('button'),status=f.querySelector('[role=status]');f.dataset.busy='1';b.disabled=true;try{S.dashboardLaneConfig=laneDefaults.map((_,i)=>({categories:d.getAll('lane'+i).filter(k=>Object.hasOwn(laneOptions,k)),style:styles.includes(d.get('style'+i))?d.get('style'+i):'fly'}));if(!save())throw Error('Could not save settings');await BOOT.flush();status.textContent='Saved ✓';render()}catch(err){if(old===undefined)delete S.dashboardLaneConfig;else S.dashboardLaneConfig=old;status.textContent=err.message||'Save failed'}finally{delete f.dataset.busy;b.disabled=false}},true);
function jump(e){const b=e.target.closest?.('[data-five-jump]');if(!b||!advanceDashboardOverviewAllowed())return;if(e.type==='keydown'&&!['Enter',' '].includes(e.key))return;e.preventDefault();document.getElementById('five-detail-'+b.dataset.fiveJump)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})}
document.addEventListener('click',jump);document.addEventListener('keydown',jump);''')
start=s.index('const card=s=>',s.index('/* TOSS Royal 3D dashboard'))
end=s.index('function table(',start)
s=s[:start]+'''const card=(s,style,i)=>'<div class="five-slide five-'+E(style)+'" data-tone="'+E(s.tone||'gold')+'" '+(s.category==='empty'?'':'role="button" tabindex="0" data-five-jump="'+E(category(s))+'"')+'><div class="five-portrait">'+portrait(s.photo,s.name||s.cat)+'</div><div class="five-copy"><small>'+E(s.cat)+'</small><strong>'+E(s.title)+'</strong><b>'+E(s.name||'')+'</b><span>'+E([s.sub,s.detail].filter(Boolean).join(' · '))+'</span></div><div class="five-value">'+E(s.result||'')+'</div></div>';
function laneCard(i){const l=lanes[i];return card(l.items[positions[i]%l.items.length],l.style,i)}
function tick(){const node=document.getElementById('royal-motion-stage');if(!node||!advanceDashboardOverviewAllowed()){lanes=[];positions=[0,0,0,0,0];clearInterval(timer);timer=null;return}for(let i=0;i<lanes.length;i++){const el=node.querySelector('[data-five-lane="'+i+'"]');if(el&&lanes[i].items.length>1&&!el.contains(document.activeElement)){positions[i]=(positions[i]+1)%lanes[i].items.length;el.innerHTML=laneCard(i)}}}
'''+s[end:]
once("term.t.label||'Term '+(term.i+1)","(['FIRST TERM','SECOND TERM','THIRD TERM','FOURTH TERM'][term.i]||term.t.label||'Term '+(term.i+1))")
once(' queue=slides;cursor%=queue.length;if(!timer)timer=setInterval(tick,5000);', ''' const addCategory=(category,cat,title,name,sub,detail,result,tone,ph)=>{add(cat,title,name,sub,detail,result,tone,ph);slides.at(-1).category=category};
 const next=A.sessions.filter(q=>q.status==='Upcoming'&&q.start>d).sort((a,b)=>a.start.localeCompare(b.start))[0];
 if(x){const remaining=Math.max(0,Math.ceil((Date.parse(x.end)-Date.parse(d))/86400000));addCategory('session','SESSION STATUS','Session '+(x.name||x.year), 'Ends '+x.end,next?'Next '+next.name+' starts '+next.start:'No upcoming session recorded','',Number.isFinite(remaining)?remaining+' DAYS LEFT':'—','green')}
 if(canParents&&x){const accounts=Object.entries(x.familyAccounts||{}),current=accounts.filter(([,p])=>valid(p)),leftAccounts=accounts.filter(([,p])=>String(p?.status).toLowerCase()==='leave'),newAccounts=current.filter(([,p])=>p.admissionDate===d);addCategory('parents','PARENT ACCOUNTS','Active '+current.length,'Total '+accounts.length,'New today '+newAccounts.length,'Left '+leftAccounts.length,'ACCOUNTS','gold');for(const [id,p] of newAccounts){const q=p.profile||registry.parents?.[id]||{};addCategory('admissions','NEW PARENT ACCOUNT','NEW ADMISSION',q.father?.name||q.name||id,id,p.admissionDate,'WELCOME','green',q.father?.photo||q.photo)}for(const [id,p] of leftAccounts){const q=p.profile||registry.parents?.[id]||{};addCategory('leavers','LEFT FAMILY','LEFT ACCOUNT',q.father?.name||q.name||id,id,p.leaveDate||'','LEFT','red',q.father?.photo||q.photo)}}
 if(canStudent&&x)for(const [id,r] of Object.entries(x.familyEnrollments||{})){if(String(r?.status).toLowerCase()!=='leave')continue;const p=r.profile||registry.students?.[r.ad||id]||{};addCategory('leavers','LEFT STUDENT','LEFT SCHOOL',p.name||r.ad||id,classes.find(c=>c.id===r.classId)?.name||'',r.leaveDate||'','LEFT','red',p.photo)}
 if(canAttend){const teachers=staff.filter(p=>p.r.role==='Teacher');addCategory('teachersummary','TEACHER SUMMARY','Total teachers '+teachers.length,'Present '+(working?teachers.filter(p=>p.mark==='P').length:'—'),'Absent '+(working?teachers.filter(p=>p.mark==='A').length:'—'),'Leave '+(working?teachers.filter(p=>p.mark==='L').length:'—'),'TODAY','green');const open=x&&taTiming(x,d)?.schoolOpen;for(const p of teachers){if(working&&taMinutes(p.at)!==null&&taMinutes(open)!==null&&taMinutes(p.at)>taMinutes(open))addCategory('teacherlate','TEACHER LATE ARRIVAL','LATE',p.r.name||p.id,p.id,'Check-in '+p.at,(taMinutes(p.at)-taMinutes(open))+' MIN LATE','red',p.r.photo)}
 const ranked=teachers.map(p=>{const rows=Object.entries(x?.tossAttendance?.teacher?.[p.id]||{}).filter(([k])=>k.startsWith(month)&&k<=d).map(([,r])=>{const m=String(typeof r==='string'?r:r?.status||r?.mark||'').toLowerCase();return ['a','absent','l','leave'].includes(m)?'A':['p','present'].includes(m)||r?.checkIn?'P':''}).filter(Boolean);return {p,total:rows.length,n:rows.filter(v=>v==='P').length}}).filter(v=>v.total).sort((a,b)=>b.n/b.total-a.n/a.total||b.n-a.n||a.p.id.localeCompare(b.p.id));ranked.slice(0,3).forEach((v,i)=>addCategory('teachertop','TOP TEACHERS · ATTENDANCE',['FIRST','SECOND','THIRD'][i]+' POSITION',v.p.r.name||v.p.id,v.p.id,month+' · '+v.n+'/'+v.total+' marked days',pct(v.n,v.total),'gold',v.p.r.photo))}
 if(feeOk)addCategory('fees','FEE SUMMARY','Monthly total '+money(fee.total),'Month received '+money(fee.month),'Today received '+money(fee.today),'Outstanding '+money(fee.due),'FEES','green');
 if(canStudent)addCategory('students','STUDENT SUMMARY','Total students '+people.length,'Boys '+groups[0].length+' · Girls '+groups[1].length,'Present '+totalAtt[1]+' · Absent '+totalAtt[2],'','TODAY','green');
 const grouped={};for(const slide of slides){const k=category(slide);(grouped[k]??=[]).push(slide)}
 lanes=laneConfig().map((l,i)=>{const items=l.categories.flatMap(k=>grouped[k]||[]);return {style:l.style,items:items.length?items:[{category:'empty',cat:'SLIDE '+(i+1),title:'No recorded updates',name:'',detail:'Selected categories have no available records',tone:'gold'}]}});
 if(!timer)timer=setInterval(tick,5000);
 const detailGroups=Object.keys(laneOptions).filter(k=>grouped[k]?.length).map(k=>'<section class="royal-panel five-detail" id="five-detail-'+k+'"><h3>'+E(laneOptions[k])+'</h3>'+grouped[k].map(v=>'<div class="five-detail-row"><div class="five-detail-photo">'+portrait(v.photo,v.name)+'</div><div><b>'+E(v.title)+' · '+E(v.name)+'</b><small>'+E([v.sub,v.detail].filter(Boolean).join(' · '))+'</small></div><strong>'+E(v.result||'')+'</strong></div>').join('')+'</section>').join('');''')
once("'<div id=\"royal-motion-stage\">'", "'<div id=\"royal-motion-stage\">'") if False else None
once("'+card(queue[cursor])+'","'+lanes.map((l,i)=>'<div class=\"five-lane\" data-five-lane=\"'+i+'\">'+laneCard(i)+'</div>').join('')+'")
once("+classPanel+academics+services+activities+'</section>'","+classPanel+academics+services+activities+detailGroups+'</section>'")
p.write_text(s)
p=root/'app.js';s=p.read_text()
once("+button('install-app','Install App')+(auth?", "+(auth?'':button('install-app','Install App'))+(auth?")
# Place school brand in the owner information, inside the single card.
for expr in ['S.school','p']:
 brand='<div class="advance-school-title">'+ "'+advanceSchoolLogo("+expr+")+'<h1 dir=\"auto\">'+esc("+expr+".name)+'</h1></div>"
 # only the compact banner, not public page
 if expr=='S.school':
  once(brand+'<div class="owner">\'+photo+\'<div>', '<div class="owner">\'+photo+\'<div>'+brand)
 else:
  once(brand+'<div class="owner"><img', '<div class="owner"><img')
  once('alt="Owner photo"><div><small class="advance-owner-id">','alt="Owner photo"><div>'+brand+'<small class="advance-owner-id">')
once("button('admin-visitors','Visitor Folder')+button('banners','Public Page Settings')","button('admin-visitors','Visitor Folder')+button('banners','Public Page Settings')+button('five-dashboard-settings','Dashboard Settings')+button('install-app','Install App')")
once("button('birthday-dashboard-settings','Dashboard Settings')","button('birthday-dashboard-settings','Birthday Settings')+button('five-dashboard-settings','Dashboard Settings')+button('install-app','Install App')")
once("case 'birthday-dashboard-settings':","case 'five-dashboard-settings':window.AdvanceFiveSettings?.();break;\ncase 'birthday-dashboard-settings':")
p.write_text(s)
p=root/'compact.css'
p.write_text(p.read_text()+r'''
/* TOSS five independently rotating private dashboard lanes */
html body .advance-compact-owner{padding:5px!important;margin-block:4px!important}
html[data-language] body .advance-compact-owner .owner,html body .advance-compact-owner .owner{padding:3px!important;border:0!important;box-shadow:none!important;align-items:center!important;gap:6px!important}
html[data-language] body .advance-compact-owner .owner .avatar,html body .advance-compact-owner .owner .avatar{width:clamp(58px,19vw,100px)!important;height:clamp(58px,19vw,100px)!important;max-width:26%!important;object-fit:cover}
html body .advance-compact-owner .owner .advance-school-title{display:flex!important;align-items:center!important;justify-content:flex-start!important;gap:5px!important;margin:0 0 2px!important;padding:0!important;border:0!important}
html body .advance-compact-owner .owner .advance-school-title :is(.advance-school-logo,.advance-school-logo-placeholder){width:27px!important;height:27px!important;min-width:27px!important;font-size:16px!important;object-fit:contain}
html[data-language] body .advance-compact-owner .owner .advance-school-title h1,html body .advance-compact-owner .owner .advance-school-title h1{font-size:clamp(13px,4.2vw,22px)!important;line-height:1.1!important;text-align:start!important}
html body .advance-compact-owner .owner strong{font-size:clamp(13px,3.7vw,20px)!important}
html body .advance-compact-owner .owner small{font-size:clamp(9px,2.6vw,12px)!important;line-height:1.15!important}
html body .advance-compact-owner .owner .advance-owner-settings{margin:1px 0!important}
html body #royal-motion-stage{display:grid;gap:5px;overflow:hidden;padding:2px}
html body #royal-motion-stage .five-lane{min-width:0;perspective:750px;overflow:hidden;padding:1px 1px 4px}
html body #royal-motion-stage .five-slide{display:grid;grid-template-columns:38px minmax(0,1fr) minmax(50px,25%);align-items:center;gap:7px;min-height:67px;padding:5px 7px;box-sizing:border-box;border:1px solid #e9ce92;border-radius:10px;box-shadow:0 3px #9c752f,inset 0 1px #ffffff80,0 5px 7px #0005;background:linear-gradient(120deg,#14354c,#235a72 58%,#11293b)!important;color:#fff!important;cursor:pointer;transform-origin:center}
html body #royal-motion-stage .five-slide[data-tone="green"]{background:linear-gradient(120deg,#0c4b44,#147565,#123b36)!important;box-shadow:0 3px #0d5544,inset 0 1px #ffffff80,0 5px 7px #0004}
html body #royal-motion-stage .five-slide[data-tone="red"]{background:linear-gradient(120deg,#51223c,#87404d,#411c2e)!important;box-shadow:0 3px #743040,inset 0 1px #ffffff80,0 5px 7px #0004}
html body #royal-motion-stage .five-portrait{width:38px;height:42px;display:grid;place-items:center;overflow:hidden;border:1px solid #f4d99a;border-radius:7px;background:#102c3b;color:#ffe9a4;font-weight:900;font-size:20px}
html body #royal-motion-stage .five-portrait img{width:100%;height:100%;object-fit:cover}
html body #royal-motion-stage .five-copy{display:grid;gap:1px;line-height:1.1;min-width:0}
html body #royal-motion-stage .five-copy small{color:#ffe4a1!important;font-size:9px!important;font-weight:900;letter-spacing:.35px;line-height:1.1}
html body #royal-motion-stage .five-copy strong{color:#fff!important;font-size:clamp(12px,3.6vw,17px)!important;line-height:1.12!important;overflow-wrap:anywhere}
html body #royal-motion-stage .five-copy b{color:#fff!important;font-size:11px!important;overflow-wrap:anywhere}
html body #royal-motion-stage .five-copy span{color:#d9eaf2!important;font-size:9px!important;overflow-wrap:anywhere}
html body #royal-motion-stage .five-value{color:#ffe3a3!important;text-align:end;font-size:11px;font-weight:900;overflow-wrap:anywhere}
html body #royal-motion-stage .five-fly{animation:five-fly .45s cubic-bezier(.18,.8,.2,1)}
html body #royal-motion-stage .five-flip{animation:five-flip .55s ease-out}
html body #royal-motion-stage .five-zoom{animation:five-zoom .5s ease-out}
html body #royal-motion-stage .five-fade{animation:five-fade .5s ease-out}
@keyframes five-fly{from{transform:translateX(105%);opacity:.4}to{transform:translateX(0);opacity:1}}
@keyframes five-flip{from{transform:rotateX(-85deg);opacity:0}to{transform:rotateX(0);opacity:1}}
@keyframes five-zoom{from{transform:scale(.78);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes five-fade{from{opacity:0}to{opacity:1}}
.five-detail{scroll-margin-top:18px}
.five-detail-row{display:grid;grid-template-columns:29px minmax(0,1fr) 26%;gap:6px;align-items:center;border-bottom:1px solid #bdcfc5;padding:5px 0}
.five-detail-row:last-child{border:0}
.five-detail-photo{width:29px;height:32px;display:grid;place-items:center;overflow:hidden;border-radius:5px;background:#d7e6db;color:#153d34;font-size:15px;font-weight:bold}
.five-detail-photo img{width:100%;height:100%;object-fit:cover}
.five-detail-row b,.five-detail-row strong{font-size:11px;overflow-wrap:anywhere}
.five-detail-row small{display:block;overflow-wrap:anywhere}
.five-detail-row strong{text-align:right}
.five-config{border:1px solid #bba368;border-radius:8px;padding:6px;margin:3px 0;min-width:0}
.five-config summary{cursor:pointer;padding:7px 3px;font-weight:700}
.five-config .five-check{display:flex!important;align-items:center;gap:8px;text-align:start;padding:3px;min-height:26px}
.five-config .five-check input{width:16px!important;height:16px!important;min-width:16px!important;margin:0!important}
@media(prefers-reduced-motion:reduce){html body #royal-motion-stage .five-slide{animation:none!important}}
''')
p=root/'app.js';s=p.read_text()
# External UI modules may mount account actions after render. Keep the original handler,
# but expose owner messages via settings and not as an extra header button.
s+="""
;(()=>{const root=document.getElementById('root');if(!root)return;let queued=false;function mount(){const host=root.querySelector('#owner-settings');const actions=root.querySelector('header.top .actions');if(!actions)return;for(const b of actions.querySelectorAll('button')){const name=(b.textContent||'').trim();if(b.dataset.advanceSelfPassword||/^(Change Password|پاس ورڈ تبدیل کریں|Reset Password|پاس ورڈ ری سیٹ)$/i.test(name)){b.hidden=true;b.style.setProperty('display','none','important');continue}if(!/^(Owner Messages|اونر پیغامات|مالک کے پیغامات)$/i.test(name))continue;b.hidden=true;b.style.setProperty('display','none','important');if(host&&!host.querySelector('[data-five-owner-messages]')){const proxy=document.createElement('button');proxy.type='button';proxy.dataset.fiveOwnerMessages='1';proxy.textContent=name;proxy.addEventListener('click',()=>b.click());host.append(proxy)}}}new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;mount()})}}).observe(root,{childList:true,subtree:true});mount()})();
"""
p.write_text(s)

PYFIVE
node --check hosting-public/app.js
node --check hosting-public/academic.js
node <<'JSFIVE'
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const a=fs.readFileSync('hosting-public/academic.js','utf8');const start=a.indexOf('/* TOSS Royal 3D dashboard'),end=a.indexOf('const prevPage=page;',start);
const x={id:'2026',name:'2026',start:'2026-01-01',end:'2026-12-31',status:'Active',classes:[{id:'c',name:'Play',subjects:[{id:'m',name:'Math',marks:100}]}],familyEnrollments:{ST1:{ad:'ST1',classId:'c',profile:{name:'Student A',gender:'male'},admissionDate:'2026-12-05'}},familyAccounts:{AC1:{status:'Active',admissionDate:'2026-12-05',profile:{father:{name:'Parent A'}},feeLedgerPayments:[]}},terms:[{label:'Term 1'},{label:'Term 2'},{label:'Term 3'}],yearResults:{ST1:[null,null,[{subject:'m',maximum:100,obtained:90}]]},tossAttendance:{teacher:{T1:{'2026-12-05':{status:'P',checkIn:'08:00'}}}}};
let permitted=true,allowedAll=true,callback,settings='';
const ctx={window:{},document:{addEventListener(){},getElementById(){return null}},S:{employeeDirectory:{records:{T1:{role:'Teacher',name:'Teacher A'}}}},A:{sessions:[x,{name:'2027',status:'Upcoming',start:'2027-01-01'}]},advanceDashboardOverviewAllowed:()=>permitted,owner:()=>true,advanceFullAdmin:()=>false,esc:v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),active:()=>x,taToday:()=> '2026-12-05',taAuto:()=>false,allowed:()=>allowedAll,registry:{students:{},parents:{}},taStatus:()=> 'P',advanceExamGrade:()=> 'A',ledgerMoney:v=>v,advanceLedgerPreview:()=>({months:[]}),advanceBirthdayAccess:()=>false,advanceCalendarEvents:()=>[],taTiming:()=>({schoolOpen:'07:45'}),taMinutes:v=>/^\d\d:\d\d$/.test(v||'')?Number(v.slice(0,2))*60+Number(v.slice(3)):null,setInterval:fn=>{callback=fn;return 1},clearInterval(){},console,showDialog:(t,h)=>settings=h};
vm.createContext(ctx);vm.runInContext(a.slice(start,end),ctx);
let html=ctx.window.AdvanceRoyalDashboard();assert.equal((html.match(/data-five-lane=/g)||[]).length,5);assert.match(html,/THIRD TERM/);assert.match(html,/26 DAYS LEFT/);assert.match(html,/2027 starts 2027-01-01/);assert.match(html,/Teacher A/);assert.match(html,/Parent A/);assert.match(html,/five-detail-exam/);assert.match(html,/five-detail-teachertop/);ctx.window.AdvanceFiveSettings();assert.equal((settings.match(/<fieldset/g)||[]).length,5);assert.match(settings,/FLIP/);ctx.S.dashboardLaneConfig=[{style:'zoom',categories:['exam']}];html=ctx.window.AdvanceRoyalDashboard();assert.match(html,/five-zoom/);allowedAll=false;html=ctx.window.AdvanceRoyalDashboard();assert.doesNotMatch(html,/Parent A|Student A|Teacher A/);permitted=false;assert.equal(ctx.window.AdvanceRoyalDashboard(),'');callback();console.log('PASS five lanes, real records, term, upcoming session, click destinations, settings, permissions');

JSFIVE

# Restore original TOSS branding only when the school has no custom logo.
python3 - <<'PYTOSSLOGO'
import base64
from pathlib import Path
root=Path("hosting-public")
(root/"toss-original-logo.webp").write_bytes(base64.b64decode("UklGRg4qAABXRUJQVlA4WAoAAAAQAAAA/wAAZQAAQUxQSEIbAAAF8Ift/zop/f9d98dzNugOUdqWDkFkAUEwsYPubpSwg1AQFWnElhKDDpESRJAUXiZh0KB0bM08H/c/njGzu+9PxxERE8D/h79obrk3zVWPGEEFVYOqETAqjloREbUqBiGGMSIoasQaAUeSDk7KbNfCqosiJiKqEVRFRLL+PfjLL5cTUq7ydRVKFkuxCqiDilhco2KwxlgVwSpGMKoiakXEUWsFi4gDFgRVVaNiVEVQRUQQ6xqjvsYR9/XdueThTwuSp7MfWvXIvBQSnb1vyez98dx4133VSibx38Ixo6K54965RV1AQRKlIB4JUED8VExGl8+bfV7KRTwanxhOz5x4NoRzd49mRcEqAmgYRcIpEkriUkmEABqgIIwapeTKu+YVdwElZ0DCoAgBRoa+U2N5eVfw17gAh82d/wxo/HwroxZA8FePSiKQEEJY9ZAoBVFAQczol8idaV+VcgmjSALQeBRAfDBvDauwtKaLjxKsSAhwfm7/H0/hZwYWtIpvgJJjQrzhBA0TWhHz5kibOxp+cY1LHEgI0QBRIYQCAoqA+aBX8UWNXQBBCYV4BAVwfmx5Bqq+20ItgR4FUAlA/BRESZASmEOKmAkjlVxZe1FFlxCI4pWAuH2UQEFxVj7hzn3EJYFBwc6kp+wNX90SE+JXREUFi4QJlDgUUJCcEBRQxEx+OkauvGXh9S6AIj7+QmgFBFDEowQKqPPdo6en9HeJXwWvggSYy7XSV9Z2VVRAxaMIKHhAUUFACR2fQgDiiVtQPGKmDo2RK69dWN0FUHICBRAPIKB+iDq/3Hdo1AuWkAqCAglwFnSf3zomKIkUUOJXRACEYBVVBAUEr8QXbD7on0WurLSwdkwAxSuqiEeIV33QANRHMH+2/nXQRKyE8xVAEVTwqjinaz80xYV4VBRBCCOgQQZfCYESgHiQRJnpQ6Lkygpf1o8JXvWEDKMCKAghRQl0zjz8XcdZKRYU8VFCoQDiAWfC2zvLecIrggoIilfwBokAgoZRQoAASEJE5vTMJFeWWdgoJvhrgKAI/ioKCKgQUggyGe0Xt/yysEscookxZ+sOGOaioB7x83r8RX2UYL+QCkpoSZj5qF8mubLE/JYx/JQ4xQ9QnwQLg6bVWVTBJayCGjQIFK+AM+fp3eUsqAIqoVDxERQEFEEBUUQ0jAKKv4AigPioABpkvuycTq4sNvcectT1CevExxsjq668nhy0GoTgPJy8ICYoFgEEQYxfAtUqilcQxE/xKuAIrqIGseARvIIqCDK/1xVyZcro7tlYjAtWjSrqxVprwUbLltU4ZN9+xHUFK7iuqMv+saWW3Xr2+GUVAUQUUBURK4qmlC4nMUH9zIWaozq7KCFwouu3XYhZK1HXjUlMYuramIu1al3XiCpinYm1rUfFo3gj/3z07SUrRFSsRRSMsSAGqwB2Tzq50yltwSIWVAVFsQooCurO6OKGE3l0EeQ3IuoICIJb4oPKY9eeiqng9fGKAphCd4+q6IJ6iOy6Z301FxT1AXOmzyIlx29bXVDxVxQBzN9P7OS/hfm31IzDnKl9lNofJ4MY8UUK/dbuEDnaYFlJG7Rk4N6i1g8EcAZNJedTv25qCQUY22k+gaL/laWtSdJwzvIHLZ90IvyRxodJuCjAmOfdoPembs0XAsE5eevRXNB3uishFK/zT62TAQL6X9jzY1zieP41rvuhmAUV8TPPvU5Ot1hlVNRn4pzvkxXwUcE5XP/fnCu3pWKQSoga/wSA/BfmrGsah7h3bmLYBBeEQHPhtt/iKpj/nzgarUsKmjFlR34bBIj74Nc5985gVwgAP6HXhyH+K6+yo5gN5xy89ZxZ1coS1uxonB1Xl7oD43jwKxTfyIJBP5dyQ6mzr+/W7Byqs6GQgiKgAOrBnHnx6wuqYtQaERVFjVFFERBjs9Ltfwlt57nE8dVjVNleIo5pA4g3/4ab6/8erucsN2jr3RtrhUOT0g+czXatsRbBuqhVFcHV6PljB3/8C+erB13xIOEw5tRFVMRaB1GDqiOq4lFjbNal/Ts37bF5bnrfmMQx/hk6fupKGJFOs+NqP1smPhXu+TExAAHnVLWxvUKJgjHk4OltsyILjAqg+CuAoOAIOZ2xeerKWN4quKV6HCKtVzC7g5+ooJgr9X+Lp9C3dfTkrUdDTe3vA4hpLcus4qsgKCBB6iMqoCCISOxiEYhP8IhKGEmIQb9+bk+earQ+yYYRzKk6x4vurGoBwV9+apgez5OfWcyLY0ItfDiIyIJe2250QfEXDxIPiqCCV8QieNUP9UERQicGRE4PWJCXRo6LgQQImBUP2GZrHAUBUMDM7UCc+VY1dUUO3X48hNl8WwhzqUHz6S5KAgUFFAEQwvuhiAKoT/wSRpEAMBnd5+cds+LuGCA+AuoMf5PXnrUg+Ihi+s6Mp81sA+q88mqIQjtuCEHk3UGbGsTIHSqgEgeaA0iC1Llw/+Y8U2VbCTecRO/8LnlTA4sQqCY9bXccxdfVcgV1jjf+K6j89rKuBpmMltHVxVzR+BBPoKCABwHEB/XLQQkSghWcXc0v5pXOH8cIEsD8Ue989a0F4vi1fnocwybEBMCZPtAGVN+a33pEQXD+06z57HwxcqcEIH4gaDiVcIhfaAUxPT7IK+9390GCvnycftMsAqgAipndifDOmjtcfA40OBfQbB2qoh4BnFWP3zezmKuhBA2hSAhfCYEioKH8VQKQ+EBxtjbPzBsFdt4Y17C3WPiwj+Ir0ndmHJG1TV0ExTnY8ExA+zkugIJH1FnavubkOriA+gihEipBaGKUEEg4FRQw0bTteaPh+mRQUQEEwG26teTOih4lILPRnjic1S08qLOv0dmAEeN9QBEEJL3uvqJDOlcC1w/JRUawGoeCR8UHSQROvxl544XRMcFfUHD+qH/u3uUoogSaXxpcieeb5j6Y3xudC5g4xCqIBwHMytYWyjx2b92Sjl8irQ0jCIFyck/1ciaOhKoCSkjn7afzhPP1nXF9+TjjRlrCLXqEOCNrmgXsa3Q24NOOFvWggqfTbHzLV6lcLh8qgiIurjFuzFhwk2+8u6gbRgg2UweWve76kimqAmLUikpMjXFjqi6KMeJqnUdSVZRQczvkiarbi1m8Avj0nSlrm1vCn9zyx6+/7Lsc5ps7Avbffjpg1d0eBBQBc6j+v3452uKz4jZACCHZzX4gNz75UYoS7vMn80T72VYllMlI211idwWPaIAagfS/t6/c+E/A6uYBvzc+45PS+MMKFhRB8Zk0hNz4acdYAtT5tmUsMYKGk+9vc+P4sHuemNUzhiAEqrP3towGm5J9UB/FawSOrJ6zSQHnm+au4Pm1iafgI73rRxR/H7mQ9nOuGD/CIyoQAmk/n9y54t543hiZF/JtrelBQszqzZOfWTxKKEAM0VWT1vshnt/SzsBDL9TFKhLKfNCDXLn8viBBxc/8mHYld5TYVjWevjNzSDQht22IqCAEq9NxDiPHuULYAAHFSPbnL//prGvqUZx9jc5WGvukY0EBBFQAudj451zx4Pxk9YAH8aH7x+TOt4e6CKB+Em26LUcEEjNyXAwRQsqlW/fxzuA4QEHwVzGHRnyxMc2DOvvrN5l4rVWJy0zvTy5Mbj3pKksIFFEQ7fWR5obKT/UDJazze8MLOZJos6qVC6HM7oZRPukUjwphFSc2s1k1P3P4q775XASP4FUEc6Tx0Z4V1BVrHRNTqxgQwBG14orgCsXqN4i4AAIIKP6SueWEY1w1xnUxEePGFEGNihh1MQYVW6ZGaauioID4vN+TPFhhZyk/Rfxm9YYPu8ahQnhFjAse1Cap4qtCSNNvRpv55EJXQdQjBIiCEXKli1cJEB5YkRc6zHZBUBD8Os2GCcMs4ZBwoAKoBxVCKwKKs+6eqzZWiiGoj4KKAAJoGATwCCi+ogLqo0HiUQHER318FUAAnN1NL+eF93rEI5fq74c+M+IREuoXrwoozpm79nzaLiYQgILgpwQK/ooIAYJX8VcfAZWcEXy6fEIeLLjtZhcQgs2OtCyotTm/hsr1oj0+en60xV89/irhED8QUEBUSJRXQUAAJVgRFQDBrHwkKy/U/T5ZQYNUzKQhQGR9ms1FKvGITHzqwc+SrcSlIIgSSsUj+AigAoqvElIUUQAhvOL1wTlzx0/kxeFvWEIr5tFFAG3nqYJoGNE4VEIACqISYOZ3rLeorIuoeFA/BRDCi4/gIwTGpSAEimiA4iv4m2j3OeTJlfe4EqACmHO3HvQkL77HxoXmgOIvgMiyJ69bVMUFJU6PEFrwFeJVUPGoeBRRED8EBAUlDofhb5Inq2wvrqiE2tko6uH6NRUsCVeAUEoIdZjX/aavKscEJY8ovkqg4g1C4hB8nYxXJmjeaD/HgiKggte8MxT/e+YXsYlSQCVICe9Ex7/UcH7FGEGKAIqvkADBX8VPARTxUfFTCYHgqwjBzul+X5BHP+5sUYJUkEcWB3DXrAo2MQoKgniU8Eb2Pb2i85slYwIBaKIE9QhxKIAS3gOJEAIdlr+wlzxaaPuNFhX8FczZOoeDuOXNu7EJUFQUEASU0A4XPh0Vfa23cRFQwitCnIJXCK2ioMSvfgIKQrxG2DFtXpS8WndTfktIBWdDSzcESV2G3AyKSpACCqCCB1AB1AgcWzjz10dH3ayWQBVFAgR/RUKB+KgHUEAlDgVUEEHxF4+KIHDh2y8WXyHvDn+DuMe+QPgidz1469UphgR6QscyTu1ZveLf5kPvJlgFBQRF8KqAIuqX8yoBgCIkMBZNP7Z388Z95OkmtUURiyOoawR0xYE4gKJVSua3jlFRQAEF1IpjxPUx6mrGiSMX4Opa+bNFVFBV1CgqKljBoGJVEEVQERUBjKgoAq5gEVVjHKzrqFXjqiOioiogrgiiWMQoCiKom3Hh1L/p/F8VnWuSVEDESvaRMgX18kkgqbzh5OXipSyiRtFTF4NK3VD0wsETnsJl9ORlwJRPcU+kFy/uEcg4bn1SbykVPbZPfSLXX8OJfdlQtDRnTwOli/DveSD5hnIc/y0WUPCGstG/DnhKlODMmVBVqySd+eN0pKLYY1lA2YJcPik3VrInD16RKkmKWkCPlCwAYlHn9NmrCumRTL+SxTh7JgeuWVPaIp7I/uYzWvN1G+DaDQVMt4XDX4wiKmCem+539aAnK4g9sWr8QegwTb/teAkKbbguo9M3Lz4VE4DIT/dc9rR+sUYKF7Z9sDgbHh1YuzDpeyd/bgeP4t0RwOTOPD8VnhhaIz/pOycu9qR063tDMue3j9sArw7Vt18NUW7cfcWJHlv8ycSavDMKKq4o53b7e/zthUnfP2P5mgpRxRU1Wa1ebRETsUrKG2O/bMnsgeopu/R6mTAmB6r+nErg4WqfPsSaVsBNu1PpMPflV1TwfWm0T/XPbsb3z7bb6fYBzOqjFP6xin1kyZtPqw8H6l4CWizNj/do/ZOR0SMMvu889eKrzOgHfNCNkW9ERo1w8LqjX4UCHz2Ob8bIKbz1FOOfCSq4pDm+/c7P40yj/Uztz6bey67Fe/m++eUIrD+uhQreaQNWt8JtvwAwH3SBcc/mQNm3iurVNXF3nosc7v/ZQ3x9D3DDzoK0/eylV/XS+ixjrHy8wlNkdQO1O/6uWD/Cr81Pdf3QQq8PKLK7SuzRpROG6eFdYqz88XwW8Pnjds/Kgg3rvjqW/lOtObEzu05l3hr+/GimDQDe68Ez43vOUjm0I7VBKWLtvuClV63Zv7v4rUXJbv3NxCGMezbogSV6+dNj1Vudb3R2ZUtm9W64Nn92q4bj9fBs99Zmnw+cVkpvrsCpPRIdNuMO/fkPDLL4w9WtrPkz7Ti0+9SoGf9MDngfXsjlxnuBZfez4n6g/G8FaLPgxVH8Wt0ScvA7Gh3yfjTp8WmFzZgXu79v1Vxut7zoj5ViD6146ylm9SY4aXc1er6P3PbzxdI/VGZ9zz8p/eyhSfrsa0wZBMzszdPv7rmWlb2Oce17zfi9frktxWXKy+eo8VEdNrScMDTU0LfZ3SBGlbJbuHVdwfT7nmrNu30+6sJH3aDuiePAG8OZ2wEiGxvRcQ5eWd/MYt7vSfnvKlrMGyNz6MHFAUse0D/nRa1zVfeItFnw/Bj9d1I6Ro99oYBZ05z57QDeGM5PNbt+YEU4etffv1WIPbRi4hC2z7cizorfAbOmuf6zbsuWH+GBReZ82s/4D5ugu5dZK4/UkqE/r+GfRn8ADdbl544bZ+rBeheBe5YkXa7ZZ3io9nOs3bZ20+7zwMzeHCmVeqjJ4dEv2PS1m7/fGQMYP4KPuoGz8Xa+2IrImXnR9c2s0VibhR93VrHmrWF+ApqQhxeSnrYbWPiwNXgtxmNFAHY2igLFdlWmw1zPXavk1HWPf8CB2E3s6LK8cuzBle8MtgZv+3kAbeYJkLVt7DfPvsbGOzRg5DjXwWvNEJ3EN3cBRLbUp9+1TzGnI0CxveX1rpbDGftCUKn11VTg8KfjrlB2w41Y8/Tb3LKuDBD7z9iFwLiRzOkIzreNrQE4VPvc2hb23xKR3z8eY9JjRSQUmqCMtF3AooesSMCTn4fYluazuxJtP/PcsU6O3/D4h3wzamFpvr2pjPuARwRFnvjCI32GVQE43+ze11jTisBnX3NFBFR9Vt7n811DBlcdxOxOnkL/qWTvu/NpRr8URLW301IBZgxQ7fy+MT82Pw9Nx9dJQiW77UJ4/RnmtwOzsbEVROVg/fPftGRcvTtVVEY1a8L4Z/yQBD24SDKa7PRh92hUK0xIkTYLnh/DyZHnETmzWQFn4+3M7Ot55nV21ev2AWta3f9ZflH0oWXvDGb1NOs6yduOe6DI7Q0a35bsvPbzPI7XOxEwchzL3k3CDm7O4IMrOFbvJHDD1qLS6oYp/HRrJtB0dUp6na4jGfNiCKh9W8M7y5iztY5QYNstdP8QIFKnSdM7Up1V91smDGNBG3A23s6k1Qa9vMXd0JQe274vrLL60RVNwyA5t/RBoPwvhWiz4MVR7LvFJeRLr9pLXRZD07nl5M3hvd5lzb2xZ19TFR5ZPHEIkwcTMrXV2nSY15b5I3eV4pPBFygw8txERozn7aeBmb156tOfy/LJwEsUmdmGI7XLbSnA+JezqTC/ETtuHzs8XMMrP0GrZcnR+ntJ2VxPH/8KuPv3v2H0C+y8PZvxI/j8SYhsuo328/Ca9U3pP33kOE4227exCeOeDRCURD72BZlNdgBLW7O8NXDdzkLSft5Lr+rFpZnGqLNqgeeaDdeSvvpA+XuLcLTpn/2msenOaNKsLlb0kSVTBtjfv3PUyL9jLwF9p+9Z9MtVQ6rI+GfGPmfNrvVOk3q8PWLEa0weDLzbi2fGvzDamh3rk5rXsmbYWzK9j5VNmwu3rqT6+MIJw+zPW3Aia+YDlTYUXfptxkOPm3O1DpPyXX2f21dfWPZDpE8dWfqQMmEYXzwBke8a6vc/G4h8O2djGgOnps5vOfS9yPq0MIl+7Auym2wDlt3P6ruBa3cVpvOnL7+igu/7PT2kfVYO37Odl9N/KpubRym6NA19ZPHU/ip4z1Y7AYU31sL33xY/FfrkYfw/7vHsaGb2BWb25rnXUz9oh/+nPbMp9VUavnbsyzphmDUAH/QAnhuL/6ShSsrmeh6Z2xbfrIdXEWJzA2vwzun4XWOemkjhcgfc5A2NeGNkDj30mWa03AV82ZpvWgOVtxZxus597hWrilqSpj3tw00jHygGl74duw16TrdrH3DhxhXls9qsmNQvqopI5EijU2DqPt2ihJC9+/n1UGBQr4qC/WvKu5nDxzLlaWByH0ZOJLV/n8oO+ufUmZlAiQHdrjFE977xBYwblg1o0ozBQKnuHa9LgtMzxqVDyroG0bZLoGqfJ6826IEXvgBGj+CzzpC0oYGrKqpJ7w7c0FiHTcYb+bqJvvFiDhUuj/07A6hQSC4dApKqRJzD50tdBRasyplTfnBdzWLp//kJoPg19sIRgGuKR49cvrqExSPZB2N4K1UvnX1gTybeUrUqxg7vOQslr+KfU0DZknLyX6BYrSp6+Mcz+JepUSG2f286cFUZF0BOH8dbuHrV1H/2/gVgKheKHboEULZ6RXtozxmA0qXl3FGQqgVUVVBOn6xS0B4/60OlQvrPPzn0f27eeUe2OhnvnQlqX276laCSXfNFzMVpVwJS+5z9NETBbkUkc8vmgKID/pgvXfUj2pWfcTHosZunnAtyuuebkf3fJyOGZ6WWuFzjr4Cbfij8yKKgGj9mnnP+vud8QOulF+sdCCq3u8Q/xZzuc/xSdpS4scivWTfG9h2/LSug5M6KvWcFpewocf2V/yaJIGIwxok4TiQlyUlOjkgkKTkpY2OWT0q+pOmPPj3JBkzsl7XxQRu09+0xJvMK/mZF06R3hgddtfv7ztW/2Xq3+vDM63eWncPDZzY9M57AoW+m/9o0M2hrkerpQfVKZWVn25iblRWNuRqLqloXbN6R/PnzJ6emJuVLTY4k50tJikSS8yX5RlKSHRNJSnKSkpIixjGOYxzHGDGOnKh7wgdeeXnCCAIr7vry0CvNvw+ovvPwvsjU5QGN171WrUndowFld//6Us13ljyB/y3bvypRw9l2sluDPQHFtv++9u3HFgV9X7RGkKxuGXNdtTbmuq5qLDMai12JaSwrKyvqWo1Gs2MxNxqLZmdkZUWzYtlZWZnZWVnpsRwoWLBg/oKFU/PlT0ktkJKamlowJdUpkBJJTo1EkkWciJMkxH+qznG/Hu/O70DwS69+8u+wT7oE1Nxx6Gcza0XA7A6TKjw8YkJAmW3XuMl/PLo3wPkmzRnD81m7m0cDun2w5KfnNtwdC9hc9AYbtO4OEmljGrM2FnWz07PTM7OyMq5kZ6ZnZGVkXrxw+VJ6ZsaVaOISHHHEOMZJMk5ycr5CSfmSU1MiKckpKampBVKSk1Lyne5zzue+zzNeORVdd8mn+Jbyp2wx0n71q7Pr1VcIrrEpdjl21V+NLgbs2Tfuw/NNTgcwZGJWA+eHpAHT8E9ZV/+oFirWcmPA9xWfzoitv+BhQsP0WHZWVmZWdlZWdkZWZjQ7M9PNSI9mx9xotuu6GnOV/2a+3zUzybnUYJ9P12kj5toWc955zq/WDy+PDzGh16O7tNfLHRf6ldq+pX27D6YPtwE3bfmxZdLmcvWPBbRYOvEtW3fR/D4B6xqIXE77j89/X1YtBTb6W6ZPxSK/ZyPVor/7pd5y/ESI65J+hXzXnT7uF7np0t+mRvbvQaba+cNUTf2FwDLlDlyGatkH1MfcVBAb3Zfx3yH/13ZWUDggpg4AAFA+AJ0BKgABZgA+SSKNRSKiIRIszdAoBISyIdSoK0qV/hmstKdIXi+vsfN8sz+X/Fv9U5H+rfM65w/NntO/yn/X/xnuv/T3sB/qj+r/uE/23q/8xH7Uft771vok/rXqAf3r/gdYx6AHlu/uV8Kf9v/6f7n+1l6gH/114Dt8/zHSz+lPcLK2vt/Or/UeHvx8yb8COAT8281uaUqvUAPEk/6/9J6D/qz2D/5v/a/+l1+/3K9mT9gGTd5He0U09GoBwR1C7s4EC8gqHQHAx/wi5BpuhYST8DivitmBLP7qtwzjugCogvFGY6KmpdvPR6TaYeJ/7mxJjQW5hTREVCyqAWRGFW+rmF0ro3tOJS1UH4la3JSFJNByjYZvUNWDqXbSVCJ2pSBsjmbbSGJLfUDco0PFiEo5cqjDfVr0ZUyUzk0jcjJfrVUktLgBiIujLF5H3pV2ecTCGAIW2NfekKKEGIYYfjIXgD/L11AHYy8zM4tse4nR+TEezLGi3oO/2LFzeo2eCBs/gHBZ4EEKtU97xeAZsBDGA7vPL9bzomKrpiWstMNN+SIh3pJGogPlhOXjudrZApI60xQa+s3rXVLxJZZigdSF0+OGGmRgYbd/hBJoJaNxtMi1uJB99y9FgnPdRVvQkjlbZZXYiPbh+T1crbNAveNyPy/T6ET7QAD+8Oms/7h9f/1j5UAoqgYOydfKr9tlord4OatEkjKCb1kPk+TM5DzOl0ySfY68xM4TgFabc+tSJ7dwcGx2UNQWPWk/xrDpCOK//63SQOIAkw6x3TO8ZEKGGQHju0y4hF0hvn/q33v4kl2neTqVBYK2lYYwaZdXGMt+lMAUF9e91z/xw5vdAyahjFkybf+3ak3abrCYrxF/1F0yObFm31GeTz3j1kTmAUBzJnarx57RfGjQ/qIOWyeMvmZgvD3cPfN3U2j3dxaRiCrGOo46Xpj/CiW5wKN7qyw4ErfeS+ptSJSh+Nw4puH0x01YNOCUsHjhpMEN7AwdjXI6XLShysdv4/I9abjOoh/ZLy2DPC1TPvJItcOEuAJE0LOXCgGCPTm85gRicoXsx1APRmL6tu3qdP5JVLlI/eIxj8xp3IEpJ4djckLXAeaT54Gx5iRBPvbtWOGhrhfB5Q6kbmL4ajGk0gPzRpUx0N3aXwaZypRNAsvi17Wch6v7cjHnznyywffeLWjg5p+DPk+ytdsVpjKVfixYZ4M62ZgqlV8SzKPHNQeqoSgwbpplwyac1HRjMDmHO2YSi9Bw3AUv7MPhPYrUjQmNvr6JvQWPlWmdeC0wVEYrdZOiABReeMi+eBRIjKAaaOBV0PlVGSFSjOgIbVe7F4gCXOUdObpwg3eXwqZBqBznQPr9RpkncyU1DBsrWADNTZZflq6gpaLKt/lCcFHKG7rtvmY8sM+1e4IAERr8W5FbIgUM3zW+Q1UX9I6Lb1iRpi83cDyXxDOTC5d/d89CVga3Tcy6j0USeW4Ls+aHpAirRJx2JMT/5C449Y5Y6jhSnvMQqIVo19ZWOJS72YWcDh+ydTB4LY5dypSeFgMRCf/p1jmUvjDG2OpTKhXkY4D2AQlC0Yqwl8352iol+PTBeE8Ly5sGhSft0u7NbXCSv6bICkCFTH+YYCC7Wp39Bjn5O6sHsobmm8qxXaMeEVqkm99VW6lV9HJN1OuhSXbaP7Rm5qrWuNLV9Opovt82+Pet1PM62Ij+zXGlbxZthaTGGwlbzeYUUKESaa+hPwkS3ACIRmF2MYS0wUizZWjRN/J/Yu+hZmHB7GnzVzcw85Yz3m9oqPsQHNd7IhchywRqXzcX37GNY8uDsf7NTzh+yvxLj/YLf/nov1XkhndEyR3WiFD0eNP1c9NVGQjVlaTY3AXiU+Wrn6cXoVcwGdxlNqHFhH0oCEiwXamhofraIc8gM//fODuXTm9OZuJ0aZQ3kd7UWxxlRJrUTCFG+N0+DgLlsEQvhVaYSJ/iHLtsPN8ebdhV+tVFu5t2l6GvGaAyjQy6cpIMXPTkq6/CrYAJqyNqDROGfDjDyhB9K3See9SnxWyTOwxcq5Ap3+Q/nY9t+mb8OHQ/xlvtuDy3XQBPZICnQdSAQDLDWVT8+SsESFN1wEqnctguDpknToT1Taq5/6eutvrME1bkQ83QRVX/0Ig/EC6yPcelPKOcISMJ6/yd2g25s+uRxzblKLZnpjj/qDy3R+iszdlhe1vpI4VsorVoTm1misTQE4R0+uHi+gLuhDOxJG6Z/ykHi5F3GG8XkGNThfnZKMjBdztvy72MkZrbkTlvv8sjyLsIv+0KMV6akkC44YsJogkWFSZJQPqYVy66nYxQE8GdxUfU1Z59oTVOyX8OkFZe4KBq7s+QTBj/DCmiPiKOXT5l2d1p2o6OQ+gPXtAhDMqE6/1yKx33NSt1NCRCjK4QCTFCQ4ROTRdTBd7nbYn6fCGGVTtSSe2aiPNKer1NoFjlnlM8YTmuxkrHo3YDg4iFDZMrPz6jxdYERwyVYzrg/7d/3/+DaeS9FigM/xTQV5je2tFyM6KqecoebqwZHPM0qqVucCavkH723LVMWx+pKP3/ZNPjdbmsIB7V0ulWKEvyw5IG/3Nef8y688UxI90gy6pBU0FijUoHANsDR/Bx2Y+aKb9syb9f9PjYnXdR+bVRYEpinGcnvwT34i3P1p4vZl/PzOM8f/lzsIbOUdV6wKB/sM3bwBlhxPwh3TJ9UNXHe7/4rml1ES50oLs/gHEUMjZHNf4lSp0hOJVFoxKftWaKpmXU3g39cGfzXmS23K1PDt55iwHVH42lb9PoURumcy/qN+W8PtS7vp4WuFLeduMUJsabFMjlk7u+KVloOc3/UR+wiTvBrsAf/E2VIpVh2QkIpnBpIW0j3YMUSgDixOpiuO9I2WBgeNlzce0CCLbw4iJEukGEtbVZIZeQJZIaOPCY7Q35rvIswrGYbvC9HB6IIMDWuS3tLhK+A8YBAXH3BGGc1KtBX3XLTDUDD439wZLtynMifVRX4hSC0Zl5Z8MwZ8oeBBsKQvE2CXFBYZU9YelYidEGYPo3o8kLzk9stTn4L74IBRCWiT/kfOXjg8z1pMHEj7EeoiQ6F9FwsU6/zHUly1kZhaj0Mlo7+qGXk6yj6OQobLgb1TTedV+Lvlqb4nW7LiKIRNMCwGGOJMkSzabYnrfGIoBrEde4jSUMZk2JMYRDgrSUQ6NbVPVOrAsUGoxgXBJPd05rb9SR/zi0Gek8QHyzuARdPe7X99jUtIDdWUToz/Z0UTbfUxzR6wv75wy9ghwrtC7muVvQIC9ZCCf3kBEYjSvGv7OBKlL6WgHhoVB+bN7Z6Ww8wZVXzzWyZAQS7WcVXJpzzdOnZ2jvoeGIieIER2D2qKJlIgd4Lf+rEVWRLD7cqEIACRDFR/inYaRHxyHgfyFGL6NQxNhU4Bh8zxstvu8wQXPlKaYTU5bm+akArL/IUSzY4jUNLTwK6dOs/mMDWm6lDBvxLOYwUVug6Ohncaj5+1z6KWB0vgitVYqA6RIf/h7hn/+7HxqoFHNWsw5wUTfNKnp2IDYSaOEqRSPZABQdNeJh9+CmwiYtqGE8ye1goL3j6QgdIf/ngNbOqgu+uK3tWDjYdnrr87RAceG0CaJBHcbD3CJRE4t0iJYHHxRAWuK+C/HNLyYr1OAKO21mD/+EB+aqz//w6s5ZatftE0E6IABHuFOvbLj4WZNuU2OGoF5I3AsHsfuN/gS9w08z1Be7gjjZn7uCA3fEeDN95qwdVbGdxXEt28k7A7yn+k+1Kdexex0RJ2CViUY+Xpbmj7wF8Q2UeO1XbngYZW30xdIySk+ji3a0jwZ5SzeqtlBnuQ0zka2hYcuiqhwxuKEzFdA/rvYgAyykiMhlhWA5ZYua3Zl7AmDus2BEx2qQIxSWXXgOp7WfNYCgJiDK++XaWQtTi7UQMMrMMzRepYjEklGSohHa6Bytxs9ikadjrNDlfT67Fg0ratODbq7qgSPgJNrj+cOapV107dkaXPFb1tCccl/UVJ7EVqHWM7S/2/LvbMjJ/iieaxUmlw2UuwdkMil10hGDxcoWxyOP7LWYp8vQQbCXJyKiir5WrLBiGKWfKAAVdZsXedzMvk3+kBLQMjdY16mwmIbljOK9rsMwPI7lTYe+ffg8kd8iDN43aYtQox3zub/tTaSq2a8rpZ/s1xRc1O4eP27mD86LH0hG5+mmzKRiEqpbyYGuV6i4WWukuqUx2Yiv4ymJlhV6s9AqUWSX4EqKMwwwaMY2MGFUq4CRMX4uL2gcwYEmal/iNyFyGJvqXXyhw/vEH/GPPFrw7GO/yvR/4GBEsctKwt254G71ra+nrPiTv2CgBXvCobeyRKs/B5vwguY+B5yB1xacWmbwR5Fq4KAk0kbgP+X3jKs47JpyC93W3RuvyNdqO/MpEB43WxGEXvjRM0mU6cY1YwnXQb1F4p8MoKIBvol42Ph/PBRB3NBJYEVlrWrBt0s/tmCR4U+PFcSwLu7myGmoEGWUs48IUA3EfOgcyYBD3SZzPGBeBZS+jMaZePbfksI6D1rPRS5ySNDg5Yc+47XDQU6CEDQlU/0rq8R7pEurUqyf+2hkykpi4KC3OMyv5C4mPZZKG5beE+JxNyYkXcciSMC/yCIiqQVbQEQKKzlHVPDzX1Jj91CJDZRtE/ooWUgoUDDZdPOFN3QGyooLiWpJH1f0I8BdVmaLkLyGBs4/RhY8RC3lav+5xu0jH5Of5o5qC5OdS8Te4rg/tYjRxy8WBgPHAjTbIvnb0z7/SUjkIvaTij8IhohJ4YuJIUMK1j7yq6OiG7HokBuwNH+0xspV5mKom4DUp63PfYN660eYtytkC8uPXQ/X7YioC6Q16/2pBQI8IBf7W4VPf8nTkjh/WQNmGX3vNNLZYipPrMbEEAJxpDYWCWOFGAZB+TXB+ikUzBUaj5DvCfO/0D6g7JpjQebhW6SGONbhKg6oKpg/hlBQ/a9Bc9mG5Q7HLAAAAAAAAAAAAAAAAAAAAA=="))
p=root/"app.js";s=p.read_text()
a="p.logo:'';return src?"
b="p.logo:/^the one school system(?:\\b|$)/i.test(String(p?.name||''))?'/toss-original-logo.webp':'';return src?"
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
p=root/"compact.css"
p.write_text(p.read_text()+"\nhtml body .advance-compact-owner .owner .advance-school-title img[src='/toss-original-logo.webp']{width:48px!important;min-width:48px!important;object-fit:contain!important}\n")
PYTOSSLOGO
node --check hosting-public/app.js

# Larger independent live slides and tabbed owner settings with direct school manifests.
python3 - <<'PYTOSSTIMERS'
from pathlib import Path
root=Path('hosting-public')
def change(s,a,b):
 assert s.count(a)==1,(a[:120],s.count(a))
 return s.replace(a,b,1)
p=root/'academic.js';s=p.read_text()
s=change(s,'let lanes=[],positions=[0,0,0,0,0],timer=null;','let lanes=[],positions=[0,0,0,0,0],timer=null,due=[0,0,0,0,0];\nconst fiveTimes=[3,5,8,10,15,20,30,60], fiveDuration=v=>fiveTimes.includes(Number(v))?Number(v):5;')
s=change(s,"style:styles.includes(v?.style)?v.style:'fly'}});","style:styles.includes(v?.style)?v.style:'fly',seconds:fiveDuration(v?.seconds)}});")
a="+'</select></label><details><summary>Categories"
b="+'</select></label><label>Slide duration<select name=\"seconds'+i+'\">'+fiveTimes.map(n=>'<option value=\"'+n+'\" '+(n===v.seconds?'selected':'')+'>'+n+' seconds</option>').join('')+'</select></label><details><summary>Categories"
s=change(s,a,b)
s=change(s,"style:styles.includes(d.get('style'+i))?d.get('style'+i):'fly'}","style:styles.includes(d.get('style'+i))?d.get('style'+i):'fly',seconds:fiveDuration(d.get('seconds'+i))}")
a=s.index('function tick(){const node=document.getElementById(\'royal-motion-stage\')',s.index('let lanes=[]'))
b=s.index('function table(',a)
s=s[:a]+"""function tick(){const node=document.getElementById('royal-motion-stage');if(!node||!advanceDashboardOverviewAllowed()){lanes=[];positions=[0,0,0,0,0];due=[0,0,0,0,0];clearInterval(timer);timer=null;return}const now=Date.now();for(let i=0;i<lanes.length;i++){const l=lanes[i],el=node.querySelector('[data-five-lane="'+i+'"]');if(el&&now>=due[i]&&!el.contains(document.activeElement)){due[i]=now+l.seconds*1000;if(l.items[0].category!=='empty'){positions[i]=(positions[i]+1)%l.items.length;el.innerHTML=laneCard(i)}}}}
"""+s[b:]
s=change(s,'return {style:l.style,items:items.length?items:', 'return {style:l.style,seconds:l.seconds,items:items.length?items:')
s=change(s,' if(!timer)timer=setInterval(tick,5000);',' due=lanes.map(l=>Date.now()+l.seconds*1000);if(!timer)timer=setInterval(tick,250);')
p.write_text(s)
p=root/'app.js';s=p.read_text()
# Public cards remain explicit published content, never read private dashboard records.
s=change(s,'function advancePublicCard(s){','const advanceSlideTimes=[3,5,8,10,15,20,30,60];\nfunction advanceSlideDuration(v,fallback=5){return advanceSlideTimes.includes(Number(v))?Number(v):advanceSlideTimes.includes(Number(fallback))?Number(fallback):5}\nfunction advancePublicCard(s){')
s=change(s,"'<article class=\"royal-motion advance-public-card\" data-tone=\"gold\">", "'<article class=\"royal-motion advance-public-card\" data-tone=\"gold\" data-public-duration=\"'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'\">")
a=s.index('let advancePublicTimer=null;');b=s.index('function advancePublicPageSettings()',a)
s=s[:a]+"""let advancePublicTimer=null;
function advancePublicMount(){
 clearInterval(advancePublicTimer);advancePublicTimer=null;
 if(auth)return;
 const c=advancePublicDisplayConfig(),slides=c.slides.filter(s=>s.active&&s.mode==='auto'),photos=c.photos.filter(p=>p.active&&advancePublicImage(p.image)),news=[...document.querySelectorAll('.advance-public-news .advance-public-card')];
 let i=0,j=0,now=Date.now(),slideDue=now+advanceSlideDuration(slides[0]?.seconds,c.interval)*1000,photoDue=now+advanceSlideDuration(c.interval)*1000;
 const newsDue=news.map(el=>now+advanceSlideDuration(el.dataset.publicDuration,c.interval)*1000);
 const move=el=>{if(!el||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;el.animate?.([{transform:'translateX(12px) scale(.98)',opacity:.55},{transform:'translateX(0) scale(1)',opacity:1}],{duration:650,easing:'ease-out'})};
 if(!slides.length&&!photos.length&&!news.length)return;
 advancePublicTimer=setInterval(()=>{
  if(auth){clearInterval(advancePublicTimer);advancePublicTimer=null;return;}
  const now=Date.now(),stage=document.getElementById('advance-public-motion-stage'),pic=document.getElementById('advance-public-header-photo');
  if(stage&&slides.length&&now>=slideDue){i=(i+1)%slides.length;stage.innerHTML=advancePublicCard(slides[i]);slideDue=now+advanceSlideDuration(slides[i].seconds,c.interval)*1000;}
  if(pic&&photos.length&&now>=photoDue){j=(j+1)%photos.length;if(pic.getAttribute('src')!==photos[j].image)pic.src=photos[j].image;move(pic);photoDue=now+advanceSlideDuration(c.interval)*1000;}
  news.forEach((el,k)=>{if(el.isConnected&&now>=newsDue[k]){move(el);newsDue[k]=now+advanceSlideDuration(el.dataset.publicDuration,c.interval)*1000;}});
 },250);
}
"""+s[b:]
s=change(s,"</select></label>'+input('title'+i,'Public headline'","</select></label><label>Slide duration<select name=\"seconds'+i+'\">'+advanceSlideTimes.map(n=>'<option value=\"'+n+'\" '+(n===advanceSlideDuration(b.seconds,c.interval)?'selected':'')+'>'+n+' seconds</option>').join('')+'</select></label>'+input('title'+i,'Public headline'")
s=change(s,"mode:d.get('mode'+i)==='auto'?'auto':'static',category,title:","mode:d.get('mode'+i)==='auto'?'auto':'static',seconds:advanceSlideDuration(d.get('seconds'+i),next.interval),category,title:")
# Compact settings navigation and profile aesthetics, preserve existing actions.
a=s.index('function ownerSettingsDashboard(){');b=s.index('function schoolProfile(){',a)
s=s[:a]+"""let advanceSettingsPane='general';
function advanceIsMaster(){try{return JSON.parse(document.getElementById('advance-installed-release')?.textContent||'{}').edition==='master'}catch{return false}}
function ownerSettingsDashboard(){
 const admin=auth?.role==='Admin',master=owner()&&advanceIsMaster(),panes=[['general','⚙','Profiles & settings'],...(master?[['versions','↻','School versions'],['schools','▦','School management'],['permission','🔐','Update permission']]:[]),...(owner()?[['system','◈','System & backup']]:[])];
 if(!panes.some(v=>v[0]===advanceSettingsPane))advanceSettingsPane='general';
 const tile=(action,icon,title,note)=>'<button type="button" class="toss-settings-tile" data-action="'+action+'"><span>'+icon+'</span><b>'+esc(title)+'</b><small>'+esc(note)+'</small></button>';
 return '<section class="panel section owner-compact toss-settings-hub" id="owner-settings" data-settings-pane="'+advanceSettingsPane+'"><div class="toss-settings-heading"><span>⚙</span><div><h2>'+(admin?'Admin':'Owner')+' Settings Dashboard</h2><small>Manage your school</small></div></div><nav class="toss-settings-nav">'+panes.map(v=>'<button type="button" data-settings-pane-tab="'+v[0]+'" aria-pressed="'+(v[0]===advanceSettingsPane)+'"><span>'+v[1]+'</span>'+esc(v[2])+'</button>').join('')+'</nav><div class="toss-settings-general">'+tile(admin?'admin-own-profile':'profile','👤',admin?'Admin Profile':'Owner Profile','Personal information')+tile('school-profile','🎓','School Profile','School information')+tile('banners','▣','Public Page Settings','Slides & timing')+tile('five-dashboard-settings','▤','Dashboard Settings','5 live slides')+(admin?tile('admin-visitors','▦','Visitor Folder','Visitors'):tile('role-authority','🔐','Admin Role Authority','Access controls')+tile('birthday-dashboard-settings','🎂','Birthday Settings','Events'))+tile('install-app','⬇','Install App','Mobile app')+'</div>'+(master?'<div class="toss-versions-host"></div><div class="toss-update-permission"><h3>Update permission</h3><p>Automatic updates are enabled for all 17 schools. Individual update blocking is intentionally not active yet.</p><p><strong>All schools · Allowed</strong></p><small>Developer-only controls will be enabled when the software is ready.</small></div>':'')+'</section>';
}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-settings-pane-tab]');if(!b)return;const host=b.closest('#owner-settings');if(!host)return;advanceSettingsPane=b.dataset.settingsPaneTab;host.dataset.settingsPane=advanceSettingsPane;host.querySelectorAll('[data-settings-pane-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(advanceSettingsPane==='versions')window.AdvanceSchoolVersionRefresh?.();},true);
"""+s[b:]
s=change(s,"'<form class=\"form\" data-form=\"school-profile\">'+field","'<form class=\"form toss-profile-form\" data-form=\"school-profile\"><div class=\"toss-profile-banner\">'+advanceSchoolLogo(p)+'<div><strong>'+esc(p.name)+'</strong><small>School Profile</small></div></div>'+field")
s=change(s,"'<form class=\"form\" data-form=\"profile\">'+field","'<form class=\"form toss-profile-form\" data-form=\"profile\"><div class=\"toss-profile-banner\">'+(p.photo?'<img src=\"'+esc(p.photo)+'\" alt=\"Owner\">':'<span>👤</span>')+'<div><strong>'+esc(p.owner)+'</strong><small>Owner · O1</small></div></div>'+field")
p.write_text(s)
p=root/'app.js';s=p.read_text()
s+="""
;(()=>{const words=['One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen'];let host=null,refresh=null,queued=false;
const node=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e};
function mount(){const h=document.querySelector('#owner-settings .toss-versions-host');if(!h||h===host)return;host=h;
 const title=node('h3','17 Schools · Live versions'),summary=node('div','Waiting for live verification'),time=node('small',''),refreshButton=node('button','↻ Refresh all 17');refreshButton.type='button';refreshButton.className='primary';summary.className='toss-live-summary';
 const table=node('table');table.className='toss-versions-table';const head=node('thead'),hr=node('tr');['School','Installed','Update status','Manual update'].forEach(v=>hr.append(node('th',v)));head.append(hr);table.append(head);
 const body=node('tbody'),rows=words.map((word,i)=>{const id='S'+String(i+1).padStart(2,'0'),tr=node('tr'),name=node('td',id+' · '+word),ver=node('td','—'),state=node('td','Waiting'),action=node('td'),select=node('select'),send=node('button','Send update');select.setAttribute('aria-label','Select release for '+id);send.type='button';send.disabled=true;select.disabled=true;action.append(select,send);state.dataset.versionState='unknown';tr.append(name,ver,state,action);body.append(tr);return {word,id,ver,state,select,send}});table.append(body);h.append(title,summary,node('p','Manual update: select a verified newer release, tap Send update, then confirm the selected school ID and release number in the authorized GitHub deployment. Paused schools remain protected.'),table,time,refreshButton);
 let busy=false;
 const workflowFor=id=>Number(id.slice(1))<=7?'advance-school-updates.yml':id==='S08'?'school-eight-master-updates.yml':id==='S09'?'school-nine-master-updates.yml':'schools-ten-seventeen-master-updates.yml';
 function configureUpdate(r,master,installed,blocked){
  r.select.replaceChildren();r.select.disabled=r.send.disabled=true;r.send.onclick=null;
  if(!master||!installed||!Array.isArray(blocked)||master.masterOnly||master.excludedSchoolIds?.includes(r.id)||blocked.includes(r.id)||installed.releaseNumber>=master.releaseNumber||!owner()||!advanceIsMaster())return;
  const option=node('option','v'+master.softwareVersion);option.value=String(master.releaseNumber);r.select.append(option);r.select.disabled=r.send.disabled=false;
  r.send.onclick=()=>{
   if(!owner()||!advanceIsMaster())return;
   const request='School ID: '+r.id+' · Release number: '+r.select.value;
   if(!window.confirm('Send verified update to '+r.id+'? On GitHub, choose Run workflow, enter '+request+' and confirm. School data will not be transferred.'))return;
   window.open('https://github.com/theoneschoolsystemzwl-arch/advance-school-system/actions/workflows/'+workflowFor(r.id),'_blank','noopener,noreferrer');
  };
 }
 async function read(url,id){const opt={cache:'no-store',credentials:'omit'};if(typeof AbortSignal.timeout==='function')opt.signal=AbortSignal.timeout(12000);const r=await fetch(url+'?v='+Date.now(),opt);if(!r.ok)throw Error('Unavailable');const x=await r.json();if(!/^\\d+(?:\\.\\d+)+$/.test(x.softwareVersion)||!Number.isSafeInteger(x.releaseNumber)||(id?x.edition!=='school'||x.schoolId!==id:x.edition!=='master'))throw Error('Invalid manifest');return x;}
 async function update(){if(busy||!h.isConnected||h.closest('#owner-settings')?.dataset.settingsPane!=='versions')return;busy=true;refreshButton.disabled=true;summary.textContent='Checking live school versions…';try{
 const master=await read('/release-version.json',null).catch(()=>null),blocked=await Promise.resolve().then(()=>window.AdvanceReadUpdatePolicy()).catch(()=>null);let latest=0,old=0,unknown=0,ahead=0;
 await Promise.all(rows.map(async r=>{configureUpdate(r,null,null,null);try{const x=await read('https://toss-school-'+r.word.toLowerCase()+'.web.app/release-version.json',r.id);r.ver.textContent='v'+x.softwareVersion;configureUpdate(r,master,x,blocked);if(!master){r.state.textContent='Master unavailable';r.state.dataset.versionState='unknown';unknown++;return}if(x.releaseNumber===master.releaseNumber&&x.version===master.version){r.state.textContent='✓ Updated';r.state.dataset.versionState='current';latest++}else if(x.releaseNumber<master.releaseNumber){r.state.textContent='↻ Older version';r.state.dataset.versionState='old';old++}else if(x.releaseNumber>master.releaseNumber){r.state.textContent='Newer than master';r.state.dataset.versionState='other';ahead++}else{r.state.textContent='Different build';r.state.dataset.versionState='other';ahead++}}catch{r.ver.textContent='—';r.state.textContent='Unavailable';r.state.dataset.versionState='unknown';unknown++}}));
 summary.textContent=(master?'Master v'+master.softwareVersion:'Master unavailable')+' · '+latest+' updated · '+old+' older · '+unknown+' unverified'+(ahead?' · '+ahead+' other':'');time.textContent='Live checked · '+new Date().toLocaleTimeString()+' · Auto refresh every 30s';
 }finally{busy=false;refreshButton.disabled=false}}
 refreshButton.onclick=update;refresh=update;void update();
}
window.AdvanceSchoolVersionRefresh=()=>{mount();void refresh?.()};const root=document.getElementById('root');if(root)new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;mount()})}}).observe(root,{childList:true,subtree:true});setInterval(()=>{if(host?.isConnected&&host.closest('#owner-settings')?.dataset.settingsPane==='versions'&&!document.hidden)void refresh?.()},30000);mount();
})();
"""
p.write_text(s)
p=root/'compact.css'
p.write_text(p.read_text()+r'''
/* TOSS Owner settings hub, live versions and larger independent slides */
html body #royal-motion-stage .five-slide{grid-template-columns:57px minmax(0,1fr) minmax(64px,25%);gap:9px;min-height:101px;padding:8px 10px;border-radius:12px}
html body #royal-motion-stage .five-portrait{width:57px;height:63px;font-size:27px;border-radius:9px}
html body #royal-motion-stage .five-copy{gap:3px}
html body #royal-motion-stage .five-copy small{font-size:11px!important}
html body #royal-motion-stage .five-copy strong{font-size:clamp(15px,4.2vw,22px)!important}
html body #royal-motion-stage .five-copy b{font-size:13px!important}
html body #royal-motion-stage .five-copy span{font-size:11px!important}
html body #royal-motion-stage .five-value{font-size:13px}
html body #royal-motion-stage .five-lane{padding-bottom:5px}
.toss-settings-hub .toss-settings-heading{display:flex;align-items:center;gap:10px;border-bottom:1px solid #bf9a62;padding:4px 5px 10px}
.toss-settings-heading>span{display:grid;place-items:center;width:42px;height:42px;border-radius:12px;background:linear-gradient(145deg,#00645a,#123a49);color:#ffe4a5;font-size:24px;box-shadow:0 3px #102d36}
.toss-settings-heading h2{font-size:17px!important;margin:0!important}.toss-settings-heading small{font-size:10px}
.toss-settings-nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:8px 0}
html body #owner-settings .toss-settings-nav button{min-height:45px;padding:4px 3px;font-size:10px;line-height:1.2;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:2px;white-space:normal}
html body #owner-settings .toss-settings-nav button span{font-size:16px}
html body #owner-settings .toss-settings-nav button[aria-pressed=true]{background:linear-gradient(145deg,#ffe2a1,#c8944b)!important;color:#171916!important;border-color:#ffeac0!important;box-shadow:0 3px #a36e2d}
.toss-settings-general{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
html body #owner-settings .toss-settings-tile{display:grid;grid-template-columns:26px minmax(0,1fr);column-gap:6px;row-gap:2px;align-items:center;text-align:start;padding:8px 6px;min-height:60px;white-space:normal;box-shadow:0 3px #82643c}
.toss-settings-tile>span{grid-row:1/3;font-size:20px;text-align:center}.toss-settings-tile b{font-size:12px;line-height:1.15}.toss-settings-tile small{font-size:9px;line-height:1.1}
#owner-settings:not([data-settings-pane=general]) .toss-settings-general,#owner-settings:not([data-settings-pane=general])>[data-advance-self-password],#owner-settings:not([data-settings-pane=general])>[data-five-owner-messages],#owner-settings:not([data-settings-pane=versions]) .toss-versions-host,#owner-settings:not([data-settings-pane=permission]) .toss-update-permission,#owner-settings:not([data-settings-pane=schools])>[data-toss-owner-onboarding],#owner-settings [data-school-versions],#owner-settings:not([data-settings-pane=schools]):not([data-settings-pane=system])>[data-developer-release]{display:none!important}
#owner-settings[data-settings-pane=schools]>[data-developer-release]>:not(.toss-activation-panel),#owner-settings[data-settings-pane=system] .toss-activation-panel{display:none!important}
#owner-settings[data-settings-pane=schools] [data-toss-owner-onboarding] .panel{padding:5px}
#owner-settings .toss-versions-table{width:100%;table-layout:fixed;font-size:11px;border-collapse:collapse}
#owner-settings .toss-versions-table th,#owner-settings .toss-versions-table td{padding:7px 3px;border-bottom:1px solid #b5976955;text-align:start;white-space:normal;overflow-wrap:anywhere}
#owner-settings .toss-versions-table th:first-child{width:36%}
#owner-settings .toss-versions-table th:nth-child(2){width:27%}
#owner-settings [data-version-state=current]{color:#00a778!important;font-weight:800}
#owner-settings [data-version-state=old]{color:#df8d15!important;font-weight:800}
#owner-settings [data-version-state=unknown],#owner-settings [data-version-state=other]{color:#a98e70!important}
.toss-live-summary{border:1px solid #b7a36f;padding:7px;border-radius:8px;font-size:11px;margin:5px 0}
.toss-profile-form .toss-profile-banner{display:flex;align-items:center;gap:11px;border:1px solid #c4a065;padding:12px;border-radius:12px;background:linear-gradient(125deg,#063b36,#142d46)!important;color:#fff!important;box-shadow:0 3px #a17943}
.toss-profile-banner>img,.toss-profile-banner>.advance-school-logo,.toss-profile-banner>span{width:64px!important;height:64px!important;object-fit:contain;border-radius:9px;flex-shrink:0}
.toss-profile-banner strong{color:#ffe7b1!important;font-size:19px;line-height:1.2;display:block}.toss-profile-banner small{color:#f7f4df!important;font-size:12px}
#dialog .toss-profile-form>label{border:1px solid #b7976255;padding:7px;border-radius:9px}
#dialog .toss-profile-form input,#dialog .toss-profile-form textarea{margin-top:4px}
''')
p=root/'app.js';s=p.read_text()
s=change(s,"...(owner()?[['system','◈','System & backup']]:[])","...(owner()?[['appearance','◐','Appearance'],['system','◈','System & backup']]:[])")
# Preserve legacy invitation workflow but collapse it; 17-school activation tabs stay front and center.
s+="""
;(()=>{const root=document.getElementById('root');if(!root)return;let queued=false;function fold(){const el=root.querySelector('#owner-settings [data-toss-owner-onboarding]');if(!el||el.dataset.folded)return;el.dataset.folded='1';const details=document.createElement('details');details.className='toss-legacy-invitations';const summary=document.createElement('summary');summary.textContent='Secondary owner invitation drafts';details.append(summary);for(const child of [...el.children])details.append(child);el.append(details)}new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;fold()})}}).observe(root,{childList:true,subtree:true});fold()})();
"""
p.write_text(s)
p=root/'compact.css'
p.write_text(p.read_text()+r'''
#owner-settings:not([data-settings-pane=appearance])~#advance-theme-settings{display:none!important}
#owner-settings[data-settings-pane=schools]{display:flex;flex-direction:column}
#owner-settings[data-settings-pane=schools]>[data-developer-release]{order:3}
#owner-settings[data-settings-pane=schools]>[data-toss-owner-onboarding]{order:4}
.toss-legacy-invitations summary{font-weight:800;cursor:pointer;font-size:12px}
.advance-public-card .royal-progress{animation-duration:var(--public-slide-seconds,5s)}
''')
# Make progress duration follow displayed slide time.
p=root/'app.js';s=p.read_text()
s=change(s,"data-public-duration=\"'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'\">","data-public-duration=\"'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'\" style=\"--public-slide-seconds:'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'s\">")
p.write_text(s)
p=root/'compact.css';p.write_text(p.read_text()+'\n#owner-settings:not([data-settings-pane=system])~#owner-permanent-session-delete{display:none!important}\n')

PYTOSSTIMERS
node --check hosting-public/app.js
node --check hosting-public/academic.js
node <<'JSTOSSTIMERS'
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const academic=fs.readFileSync('hosting-public/academic.js','utf8'),app=fs.readFileSync('hosting-public/app.js','utf8');
const tick=academic.slice(academic.indexOf('function tick(){const node=document.getElementById(\'royal-motion-stage\')',academic.indexOf('let lanes=[]')),academic.indexOf('function table(',academic.indexOf('let lanes=[]')));
let now=0,writes=[0,0],elements=[0,1].map(i=>({contains:()=>false,set innerHTML(v){writes[i]++}}));
const ctx={Date:{now:()=>now},document:{getElementById:()=>({querySelector:s=>elements[Number(s.match(/\d+/)[0])]}),activeElement:null},advanceDashboardOverviewAllowed:()=>true,lanes:[{seconds:3,items:[{category:'exam'}]},{seconds:8,items:[{category:'fees'},{category:'fees'}]}],due:[3000,8000],positions:[0,0],laneCard:i=>String(i),timer:1,clearInterval(){}};
vm.createContext(ctx);vm.runInContext(tick,ctx);now=3000;vm.runInContext('tick()',ctx);assert.deepEqual(writes,[1,0]);now=6000;vm.runInContext('tick()',ctx);assert.deepEqual(writes,[2,0]);now=8000;vm.runInContext('tick()',ctx);assert.deepEqual(writes,[2,1]);assert.equal(ctx.positions[1],1);
assert.match(academic,/seconds:fiveDuration\(d.get\('seconds'\+i\)\)/);
const publicCode=app.slice(app.indexOf('const advanceSlideTimes='),app.indexOf('function advancePublicPageSettings()'));
let timer,photoMoves=0,newsMoves=0,stageWrites=0;now=0;
const cfg={interval:5,slides:[{active:true,mode:'auto',seconds:3,category:'NEWS',image:'/x'}],photos:[{active:true,image:'/x'}]};
const pic={getAttribute:()=>'/x',animate:()=>{photoMoves++}},news={isConnected:true,dataset:{publicDuration:8},animate:()=>{newsMoves++}},stage={set innerHTML(v){stageWrites++}};
const pub={Date:{now:()=>now},auth:false,advancePublicDisplayConfig:()=>cfg,advancePublicImage:v=>v,esc:String,document:{querySelectorAll:()=>[news],getElementById:id=>id.includes('motion')?stage:pic},window:{matchMedia:()=>({matches:false})},setInterval:f=>{timer=f;return 1},clearInterval(){}};
vm.createContext(pub);vm.runInContext(publicCode+'\nadvancePublicMount()',pub);now=3000;timer();assert.equal(stageWrites,1);now=5000;timer();assert.equal(photoMoves,1);now=8000;timer();assert.equal(newsMoves,1);assert.match(app,/seconds:advanceSlideDuration\(d.get\('seconds'\+i\),next.interval\)/);
assert.match(app,/17 Schools · Live versions/);assert.match(app,/toss-school-'\+r.word.toLowerCase\(\)\+'\.web.app\/release-version.json/);assert.match(app,/Auto refresh every 30s/);assert.match(app,/Individual update blocking is intentionally not active yet/);assert.match(app,/toss-profile-banner/);console.log('PASS independent private/public timers, singleton motion, timing persistence fields, live 17-school versions and settings tabs');

JSTOSSTIMERS

# Matching Royal cards, custom durations, public aggregate projection and enforced update permission.
python3 - <<'PYTOSSNEXT'
from pathlib import Path
root=Path('hosting-public')
def rep(s,a,b):
 assert s.count(a)==1,(a[:100],s.count(a))
 return s.replace(a,b,1)
p=root/'academic.js';s=p.read_text()
s=rep(s,'const fiveTimes=[3,5,8,10,15,20,30,60], fiveDuration=v=>fiveTimes.includes(Number(v))?Number(v):5;','const fiveDuration=v=>Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=600?Number(v):5;')
a=s.index('<label>Slide duration<select name="seconds',s.index('window.AdvanceFiveSettings'));b=s.index('<details><summary>Categories',a)
s=s[:a]+'''<label>Slide duration (minutes : seconds)<div class="toss-duration"><input type="number" min="0" max="10" required name="mins'+i+'" value="'+Math.floor(v.seconds/60)+'" aria-label="Minutes"><span>:</span><input type="number" min="0" max="59" required name="secs'+i+'" value="'+v.seconds%60+'" aria-label="Seconds"></div></label>'''+s[b:]
s=rep(s,"seconds:fiveDuration(d.get('seconds'+i))","seconds:fiveDuration(Number(d.get('mins'+i))*60+Number(d.get('secs'+i)))")
s=rep(s,"Changes apply to this school only.</p>'+cfg.map","Changes apply to this school only.</p><label class=\"five-check\"><input type=\"checkbox\" name=\"birthday\" '+(S.birthdayDashboardEnabled!==false?'checked':'')+'> Show birthday events in dashboard</label>'+cfg.map")
s=rep(s,"old=S.dashboardLaneConfig,b=f.querySelector('button')","old=S.dashboardLaneConfig,oldBirthday=S.birthdayDashboardEnabled,b=f.querySelector('button')")
s=rep(s,"if(!save())throw Error('Could not save settings');await BOOT.flush();status.textContent='Saved ✓';render()","S.birthdayDashboardEnabled=d.has('birthday');if(!save())throw Error('Could not save settings');await BOOT.flush();status.textContent='Saved ✓';render()")
s=rep(s,"else S.dashboardLaneConfig=old;status.textContent=err.message","else S.dashboardLaneConfig=old;if(oldBirthday===undefined)delete S.birthdayDashboardEnabled;else S.birthdayDashboardEnabled=oldBirthday;status.textContent=err.message")
a=s.index('const card=(s,style,i)=>',s.index('let lanes=[]'));b=s.index('function laneCard',a)
s=s[:a]+"""const card=(s,style,i)=>'<div class="royal-motion five-royal-card five-'+E(style)+'" data-tone="'+E(s.tone||'gold')+'" '+(s.category==='empty'?'':'role="button" tabindex="0" data-five-jump="'+E(category(s))+'"')+'><div class="royal-ribbon">'+E(s.cat)+'</div><div class="royal-face"><div class="royal-portrait">'+portrait(s.photo,s.name||s.cat)+'</div><div class="royal-text"><span>'+E(s.sub||'')+'</span><strong>'+E(s.title)+'</strong><b>'+E(s.name||'')+'</b><small>'+E(s.detail||'')+'</small></div></div><div class="royal-result">'+E(s.result||'SCHOOL RECORD')+'</div><div class="royal-progress" style="animation-duration:'+fiveDuration(lanes[i]?.seconds)+'s"></div></div>';
"""+s[b:]
# Public projection is aggregate only, never copies individual slide data.
s=rep(s,'const grouped={};for(const slide of slides){const k=category(slide);(grouped[k]??=[]).push(slide)}','''const grouped={};for(const slide of slides){const k=category(slide);(grouped[k]??=[]).push(slide)}
 if(owner()&&x)try{const cnt=k=>grouped[k]?.length||0,calendar=advanceCalendarEvents(x),tests=calendar.filter(e=>e.kind==='test'),testCount=re=>tests.filter(e=>re.test(e.name)).length,teachers=staff.filter(p=>p.r.role==='Teacher'),staffCount=role=>staff.filter(p=>p.r.role===role).length;
 const countAttendance=arr=>working?arr.filter(p=>p.mark==='P').length+' present · '+arr.filter(p=>p.mark==='A').length+' absent':'Attendance not scheduled today';
 const summary={'EXAM RESULT':examStats.length+' completed term results · '+classes.length+' classes','FRIDAY TEST':testCount(/friday/i)+' scheduled Friday tests · '+Object.keys(x.fridayExamResults||{}).length+' recorded test dates','TALENT TEST':testCount(/talent/i)+' scheduled talent tests','SCHOOL TEST':tests.length+' scheduled school tests','TODAY FEE COLLECTION':feeOk?money(fee.today)+' collected today':'Fee records unavailable','MONTHLY PENDING FEES':feeOk?money(Math.max(0,fee.total-fee.received))+' pending this month':'Fee records unavailable','OVERDUE ACCOUNTS':feeOk?cnt('overdue')+' overdue accounts school-wide':'Fee records unavailable','ADMISSION UPDATE':people.filter(p=>p.r.admissionDate===d).length+' new students today','TEACHER ATTENDANCE':teachers.length+' teachers · '+countAttendance(teachers),'ADMIN ATTENDANCE':staffCount('Admin')+' admins · '+countAttendance(staff.filter(p=>p.r.role==='Admin')),'EMPLOYEE ATTENDANCE':staffCount('Employee')+' employees · '+countAttendance(staff.filter(p=>p.r.role==='Employee')),'STUDENT ATTENDANCE':people.length+' students · '+countAttendance(people),'ATTENDANCE ACHIEVEMENT':cnt('achievement')+' students with perfect recorded attendance','STUDENT LATE ARRIVAL':cnt('late')+' late arrivals recorded today','VISITOR RECORD':cnt('visitors')+' visitor check-ins recorded','SCHOOL NOTICE':(Array.isArray(x.notices)?x.notices.length:0)+' school notices','STUDENT BIRTHDAY':cnt('birthday')+' birthdays this month','BIRTHDAY EVENT':cnt('birthday')+' birthdays this month','UPCOMING EXAM':calendar.filter(e=>e.kind==='exam'&&e.end>=d).length+' upcoming exam periods','SCHOOL ACTIVITIES':calendar.filter(e=>['event','test'].includes(e.kind)&&e.end>=d).length+' upcoming activities','SCHOOL OVERVIEW':people.length+' students · '+classes.length+' classes · '+teachers.length+' teachers'};
 const schedule=calendar.slice(0,180).map(e=>({start:e.start,end:e.end,kind:e.kind,name:({term:'Academic term',exam:'Term exam',sheet:'Date sheet',result:'Exam result',holiday:'Public holiday',vacation:'School vacation',test:/friday/i.test(e.name)?'Friday test':/talent/i.test(e.name)?'Talent test':'School test',event:'School activity'})[e.kind]||'School event'}));
 window.AdvancePublicProjection={summary,schedule};}catch{window.AdvancePublicProjection=null}
 else window.AdvancePublicProjection=null;''')
p.write_text(s)
p=root/'app.js';s=p.read_text()
s=rep(s,"const advanceSlideTimes=[3,5,8,10,15,20,30,60];","const advanceSlideTimes=[3,5,8,10,15,20,30,60];")
s=rep(s,"return advanceSlideTimes.includes(Number(v))?Number(v):advanceSlideTimes.includes(Number(fallback))?Number(fallback):5","return Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=600?Number(v):Number.isInteger(Number(fallback))&&Number(fallback)>=1&&Number(fallback)<=600?Number(fallback):5")
a=s.index('<label>Slide duration<select name="seconds');b=s.index("</label>'+input('title'+i",a)
s=s[:a]+'''<label>Slide duration (minutes : seconds)<div class="toss-duration"><input type="number" min="0" max="10" required name="mins'+i+'" value="'+Math.floor(advanceSlideDuration(b.seconds,c.interval)/60)+'" aria-label="Minutes"><span>:</span><input type="number" min="0" max="59" required name="secs'+i+'" value="'+advanceSlideDuration(b.seconds,c.interval)%60+'" aria-label="Seconds"></div></label><label><input type="checkbox" name="live'+i+'"'+ck(b.live===true)+'> Publish school-wide data for this category (no individual records)'''+s[b:]
s=rep(s,"seconds:advanceSlideDuration(d.get('seconds'+i),next.interval),category,title:","seconds:advanceSlideDuration(Number(d.get('mins'+i))*60+Number(d.get('secs'+i)),next.interval),live:d.has('live'+i),category,title:")
s=rep(s,"'+ck(c.gallery)+'> Run slideshow under main banner</label>","'+ck(c.gallery)+'> Run slideshow under main banner</label><label><input type=\"checkbox\" name=\"calendarOn\"'+ck(c.calendarOn===true)+'> Publish school academic calendar</label>")
s=rep(s,"gallery:d.has('gallery'),interval:","gallery:d.has('gallery'),calendarOn:d.has('calendarOn'),interval:")
# Only selected aggregate fields and generic calendar projections leave the private workspace.
a=s.index('function advancePublicPublishable(c){');b=s.index('document.addEventListener',a)
s=s[:a]+"""function advancePublicPublishable(c){
 window.AdvancePublicProjection=null;if(owner())window.AdvanceRoyalDashboard?.();const snapshot=window.AdvancePublicProjection||{}, {calendarOn,...base}=c;
 return {...base,calendar:calendarOn?JSON.stringify(snapshot.schedule||[]).slice(0,30000):'[]',photos:c.photos.map(p=>p.active?p:{active:false,image:''}),slides:c.slides.map(s=>{if(!s.active)return {active:false,mode:'static',category:'',title:'',text:'',image:''};const {live,...safe}=s;return {...safe,summary:live===true?String(snapshot.summary?.[s.category]||'No recorded school data').slice(0,500):''}})};
}
"""+s[b:]
s=rep(s,"const img=advancePublicImage(s.image);","const img=s.summary&&!String(s.image||'').startsWith('data:')?'':advancePublicImage(s.image);")
s=rep(s,"esc(s.text||'')+'</small></div></div>","esc(s.text||'')+'</small>'+(s.summary?'<b class=\"toss-public-summary\">'+esc(s.summary)+'</b>':'')+'</div></div>")
# Calendar uses only explicitly published, sanitized schedule, not demo internal records.
s=rep(s,"ev=events();let listed","ev=internal?events():advancePublishedCalendar();let listed")
s=rep(s,"function calendar(internal){","function advancePublishedCalendar(){try{const rows=JSON.parse(advancePublicDisplayConfig().calendar||'[]');return Array.isArray(rows)?rows.filter(e=>e&&typeof e.name==='string'&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(e.start)&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(e.end)&&e.start<=e.end).slice(0,180):[]}catch{return []}}\nfunction calendar(internal){")
s=rep(s,"+tile('birthday-dashboard-settings','🎂','Birthday Settings','Events')","")
# Refresh published data after committed owner saves; no admin/teacher public writes.
s=rep(s,"const save=()=>{try{if(WORKSPACE==='owner')return BOOT.persist(JSON.stringify(S));","const save=()=>{try{if(WORKSPACE==='owner'){const queued=BOOT.persist(JSON.stringify(S));if(queued&&owner()&&S.publicPageConfig&&(S.publicPageConfig.calendarOn||S.publicPageConfig.slides?.some(s=>s.active&&s.live)))setTimeout(()=>advanceMaybeRefreshPublic(),1000);return queued;}")
s+="""
let advancePublicRefreshBusy=false;
async function advanceMaybeRefreshPublic(){if(advancePublicRefreshBusy||!owner()||!BOOT.cloud||!S.publicPageConfig)return;advancePublicRefreshBusy=true;try{await BOOT.flush();const next=advancePublicPublishable(S.publicPageConfig);if(JSON.stringify(next)!==JSON.stringify(BOOT.publicPage)){await window.AdvancePublishPublicPage(next);BOOT.publicPage=next}}catch(e){console.warn('Public summary sync pending',e)}finally{advancePublicRefreshBusy=false}}
"""
# Replace static permissions tab with authenticated real controls.
s=rep(s,'<div class="toss-update-permission"><h3>Update permission</h3><p>Automatic updates are enabled for all 17 schools. Individual update blocking is intentionally not active yet.</p><p><strong>All schools · Allowed</strong></p><small>Developer-only controls will be enabled when the software is ready.</small></div>','<div class="toss-update-permission"><h3>Update permission · 17 schools</h3><p>Pause or allow future master releases. Existing installed software remains working.</p><div data-policy-controls></div></div>')
s=rep(s,"if(advanceSettingsPane==='versions')window.AdvanceSchoolVersionRefresh?.();","if(advanceSettingsPane==='versions')window.AdvanceSchoolVersionRefresh?.();if(advanceSettingsPane==='permission')window.AdvancePolicyMount?.();")
s+="""
;(()=>{const words=['One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen'];let previous=null;const el=(t,v)=>{const n=document.createElement(t);if(v)n.textContent=v;return n};window.AdvancePolicyMount=async()=>{const h=document.querySelector('[data-policy-controls]');if(!h||previous===h||!owner()||!advanceIsMaster())return;previous=h;h.textContent='Checking saved permissions…';try{let blocked=await window.AdvanceReadUpdatePolicy();h.replaceChildren();const status=el('p','Select schools to pause, then save. Resuming allows the next master release.'),rows=el('div');rows.className='toss-policy-list';h.append(status,rows);const changes=new Set(blocked);words.forEach((word,i)=>{const id='S'+String(i+1).padStart(2,'0'),r=el('label'),box=el('input'),name=el('b',id+' · School '+word),state=el('small',changes.has(id)?'PAUSED':'ALLOWED');box.type='checkbox';box.checked=!changes.has(id);box.onchange=()=>{box.checked?changes.delete(id):changes.add(id);state.textContent=box.checked?'ALLOWED':'PAUSED'};r.append(box,name,state);rows.append(r)});const b=el('button','Save update permissions');b.type='button';b.className='primary';b.onclick=async()=>{b.disabled=true;try{await window.AdvanceWriteUpdatePolicy([...changes]);status.textContent='Saved and verified. '+(17-changes.size)+' allowed · '+changes.size+' paused.'}catch(e){status.textContent='Save not verified: '+(e.message||'Retry')}finally{b.disabled=false}};h.append(b)}catch(e){h.textContent='Permission service unavailable. Reopen the settings to retry.'}};new MutationObserver(()=>{if(document.querySelector('#owner-settings[data-settings-pane=permission]'))window.AdvancePolicyMount()}).observe(document.getElementById('root'),{childList:true,subtree:true})})();
"""
p.write_text(s)
p=root/'bootstrap.js';s=p.read_text()
s=rep(s,'function advanceCachedBranding(){',"""const advancePolicyIds=Array.from({length:17},(_,i)=>'S'+String(i+1).padStart(2,'0'));
function advancePolicyOwner(){return config.projectId==='advance-school-system-zwl-2026'&&mode==='owner'&&cloud&&cloud.authentication.currentUser?.uid===OWNER_UID}
window.AdvanceReadUpdatePolicy=async()=>{if(!advancePolicyOwner())throw Error('Verified master owner required');const ref=cloud.db.doc(database(cloud),'advancePublicSchool','update-policy'),x=await cloud.db.getDocFromServer(ref);if(!x.exists())return [];const v=x.data().blocked;if(!Array.isArray(v)||v.some(k=>!advancePolicyIds.includes(k)))throw Error('Invalid policy');return [...new Set(v)]};
window.AdvanceWriteUpdatePolicy=async blocked=>{if(!advancePolicyOwner()||!Array.isArray(blocked)||blocked.some(k=>!advancePolicyIds.includes(k)))throw Error('Verified master owner required');const v=[...new Set(blocked)].sort(),ref=cloud.db.doc(database(cloud),'advancePublicSchool','update-policy');await cloud.db.setDoc(ref,{blocked:v});const actual=await window.AdvanceReadUpdatePolicy();if(JSON.stringify(actual)!==JSON.stringify(v))throw Error('Verification failed')};
function advanceCachedBranding(){""")
p.write_text(s)
p=root/'compact.css';p.write_text(p.read_text()+r'''
/* Match private cards to the full-width public Royal cards. */
html body #royal-motion-stage .five-royal-card{width:100%;min-width:0;box-sizing:border-box}
html body #royal-motion-stage .five-royal-card.five-fly{animation:five-fly .45s ease-out}
html body #royal-motion-stage .five-royal-card.five-flip{animation:five-flip .55s ease-out}
html body #royal-motion-stage .five-royal-card.five-zoom{animation:five-zoom .5s ease-out}
html body #royal-motion-stage .five-royal-card.five-fade{animation:five-fade .5s ease-out}
.toss-duration{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px}
.toss-duration input{min-width:0;width:100%}
.toss-public-summary{display:block;font-size:13px;color:#fff!important;white-space:normal;overflow-wrap:anywhere}
.toss-policy-list{display:grid;gap:5px}.toss-policy-list label{display:grid!important;grid-template-columns:24px 1fr auto;align-items:center;gap:5px;border:1px solid #c3a46b;border-radius:8px;padding:6px}
.toss-policy-list input{width:18px!important;height:18px!important;margin:0!important}
.toss-policy-list small{font-size:10px;font-weight:bold}
''')

p=root/'app.js';s=p.read_text()
s=rep(s,'advancePublicMount();bindBottomNav();','advancePublicMount();if(auth&&owner()&&S.publicPageConfig&&(S.publicPageConfig.calendarOn||S.publicPageConfig.slides?.some(s=>s.active&&s.live)))setTimeout(()=>advanceMaybeRefreshPublic(),1200);bindBottomNav();')
p.write_text(s)

PYTOSSNEXT
node --check hosting-public/app.js
node --check hosting-public/academic.js
node --check hosting-public/bootstrap.js
python3 - <<'PYGATE'
import runpy
m=runpy.run_path('.release-input/.github/release/school-update-gate.py')
assert m['allowed']('S17',lambda:None)
p={'fields':{'blocked':{'arrayValue':{'values':[{'stringValue':'S17'}]}}}}
assert not m['allowed']('S17',lambda:p) and m['allowed']('S01',lambda:p)
try:m['allowed']('S01',lambda:{'fields':{'blocked':{'arrayValue':{'values':[{'stringValue':'S18'}]}}}})
except ValueError:pass
else:raise AssertionError('Invalid policy accepted')
print('PASS owner policy — pause, resume, invalid input fail closed')
PYGATE

# Unified private school dashboard: single category registry for lanes, details and settings.
python3 - <<'PYUNIFIEDDASH'
from pathlib import Path
p=Path('hosting-public/academic.js')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a[:130],s.count(a))
 s=s.replace(a,b,1)
change("upcoming:'Upcoming exams'}","upcoming:'Upcoming exams',classstrength:'Class strength',staffsummary:'Staff overview',termperformance:'Term & class performance',subjects:'Subject performance',grades:'Grade distribution',analysis:'Result analysis',recent:'Recent activity',alerts:'Live alerts',services:'School services'}")
change("['exam','friday','talent','tests','upcoming']","['exam','friday','talent','tests','upcoming','termperformance','subjects','grades','analysis']")
change("['teachersummary','teacher','teacherlate','teachertop','staff']","['staffsummary','teachersummary','teacher','teacherlate','teachertop','staff']")
change("['students','attendance','achievement','late','birthday','activities','visitors']","['students','attendance','classstrength','achievement','late','birthday','activities','visitors','recent','alerts','services']")
change("const canConfigure=()=>owner()||advanceFullAdmin();","""const canConfigure=()=>owner()||advanceFullAdmin();
const detailConfig=()=>Array.isArray(S.dashboardLaneConfig?.[0]?.details)?[...new Set(S.dashboardLaneConfig[0].details.filter(k=>Object.hasOwn(laneOptions,k)))]:Object.keys(laneOptions);
const panelSettings=()=>'<details open class="five-config"><summary>Functions below the five slides</summary><p>Choose which panels are visible. A slide can still open its related hidden panel when clicked.</p>'+Object.entries(laneOptions).map(([k,label])=>'<label class="five-check"><input type="checkbox" name="detail" value="'+k+'" '+(detailConfig().includes(k)?'checked':'')+'> '+E(label)+'</label>').join('')+'</details>';""")
change("+'</details></fieldset>').join('')+'<button type=\"submit\"","+'</details></fieldset>').join('')+panelSettings()+'<button type=\"submit\"")
change("seconds:fiveDuration(Number(d.get('mins'+i))*60+Number(d.get('secs'+i)))}));S.birthdayDashboardEnabled=d.has('birthday');if(!save())","seconds:fiveDuration(Number(d.get('mins'+i))*60+Number(d.get('secs'+i))),...(i===0?{details:[...new Set(d.getAll('detail').filter(k=>Object.hasOwn(laneOptions,k)))]}:{})}));S.birthdayDashboardEnabled=d.has('birthday');if(!save())")
change("document.getElementById('five-detail-'+b.dataset.fiveJump)?.scrollIntoView(","const dest=document.getElementById('five-detail-'+b.dataset.fiveJump);if(!dest)return;dest.hidden=false;dest.scrollIntoView(")
# Retain the existing live record and ranking pipeline. Add analytics from the same complete result rows.
change(",'Present '+totalAtt[1]+' · Absent '+totalAtt[2],'','TODAY','green')",",'','','STUDENTS','green')")
change(",'Outstanding '+money(fee.due),'FEES','green')",",'Outstanding '+money(fee.due),'Collected '+pct(fee.received,fee.total),'green')")
change("const terms=x?.terms||[],examStats=[];","const terms=x?.terms||[],examStats=[],recent=[];")
change("if(day>d)continue;if(day===d)","if(day>d)continue;if(a>0)recent.push({day,at:tf.format(time),label:'Fee received',detail:money(a)});if(day===d)")
# All term analytics, including class and subject breakdown, use validated complete stored marks.
change(" const grouped={};for(const slide of slides)",r""" const summary={},total=ar=>ar.reduce((n,v)=>n+v,0),avg=rows=>pct(total(rows.map(v=>v.obtained)),total(rows.map(v=>v.total)));
 const none='<small>No recorded data available.</small>';
 const rowList=(ar,cols)=>ar.length?table(cols,ar):none;
 const bars=(rows)=>rows.length?'<div class="unified-bars">'+rows.map(r=>'<div><b>'+E(r[0])+'</b><div class="unified-track"><i style="width:'+Math.max(0,Math.min(100,Number(r[1])||0))+'%"></i></div><strong>'+E(r[2]??(r[1]+'%'))+'</strong></div>').join('')+'</div>':none;
 const metric=(k,cat,title,name,sub,detail,result,tone='green')=>{addCategory(k,cat,title,name,sub,detail,result,tone);slides.at(-1).summaryOnly=['attendance','staff'].includes(k)};
 const attendanceRows=(arr)=>{const a=att(arr);return [...a,working&&canAttend?Math.max(0,a[0]-a[1]-a[2]-a[3]):'—',working&&canAttend?pct(a[1],a[0]):'—']};
 const attendanceCard=(arr)=>{const a=attendanceRows(arr);return '<div class="royal-hero"><div class="royal-ring" style="--present:'+(working&&canAttend&&a[0]?100*a[1]/a[0]:0)+'%"><strong>'+E(a[5])+'</strong><small>Present today</small></div><div class="royal-grid2">'+kpi('Present',a[1])+kpi('Absent',a[2],'royal-red')+kpi('Leave',a[3])+kpi('Unmarked',a[4])+'</div></div>'};
 if(canStudent){
  summary.students='<div class="royal-grid3">'+kpi('Total students',people.length)+kpi('Boys',groups[0].length,'royal-blue')+kpi('Girls',groups[1].length,'royal-pink')+'</div>'+(people.length!==groups[0].length+groups[1].length?kpi('Gender not recorded',people.length-groups[0].length-groups[1].length):'');
  const cs=classes.map(c=>{const ar=people.filter(p=>p.c.id===c.id),b=ar.filter(p=>groups[0].includes(p)).length,g=ar.filter(p=>groups[1].includes(p)).length;return [c.name,b,g,ar.length]});
  const max=Math.max(1,...cs.map(r=>r[3]));
  summary.classstrength=cs.length?'<div class="unified-bars">'+cs.map(r=>'<div><b>'+E(r[0])+'</b><div class="unified-track gender"><i style="width:'+100*r[1]/max+'%"></i><i style="width:'+100*r[2]/max+'%"></i><i style="width:'+100*(r[3]-r[1]-r[2])/max+'%"></i></div><strong>'+r[3]+'</strong></div>').join('')+'</div>'+rowList(cs,[ 'Class','Boys','Girls','Total']):none;
  for(const r of cs)metric('classstrength','CLASS STRENGTH',r[0],r[3]+' students',r[1]+' boys',r[2]+' girls',r[3]+' TOTAL');
  if(canAttend)summary.attendance=attendanceCard(people)+table(['Group','Total','Present','Absent','Leave','Unmarked','Present %'],[['Boys',...attendanceRows(groups[0])],['Girls',...attendanceRows(groups[1])]])+(!working?'<small>No working school day</small>':'');
  if(canAttend)metric('attendance','STUDENT ATTENDANCE',working?'Today present '+attendanceRows(people)[1]:'No working school day',attendanceRows(people)[5],'Absent '+attendanceRows(people)[2],'Leave '+attendanceRows(people)[3],'TODAY');
  if(canParents)summary.parents='<div class="royal-grid3">'+kpi('Active families',Object.values(x?.familyAccounts||{}).filter(valid).length)+kpi('New families today',Object.values(x?.familyAccounts||{}).filter(p=>valid(p)&&p.admissionDate===d).length)+kpi('Students left',Object.values(x?.familyEnrollments||{}).filter(p=>String(p?.status).toLowerCase()==='leave').length)+'</div>';
  summary.services=kpi('Transport users',people.filter(p=>num(p.r.feeReferences?.transport)>0).length);
  metric('services','SCHOOL SERVICES','Transport users',people.filter(p=>num(p.r.feeReferences?.transport)>0).length,'Active session','','TRANSPORT');
 }
 if(canAttend){
  const roleAllowed=role=>role==='Teacher'||allowed(role==='Admin'?17:19),roles=['Teacher','Admin','Employee'].filter(roleAllowed),teachers=staff.filter(p=>p.r.role==='Teacher');
  summary.staffsummary='<div class="royal-grid3">'+roles.map(role=>kpi(role+'s',staff.filter(p=>p.r.role===role).length)).join('')+'</div>';
  metric('staffsummary','STAFF OVERVIEW','Total staff '+staff.filter(p=>roles.includes(p.r.role)).length,roles.map(role=>role+'s '+staff.filter(p=>p.r.role===role).length).join(' · '),'','','STAFF');
  summary.teachersummary=attendanceCard(teachers);
  summary.staff=table(['Role','Total','Present','Absent','Leave','Unmarked','Present %'],roles.filter(r=>r!=='Teacher').map(role=>[role,...attendanceRows(staff.filter(p=>p.r.role===role))]));
  if(roles.some(r=>r!=='Teacher'))metric('staff','STAFF ATTENDANCE','Other staff',roles.filter(r=>r!=='Teacher').map(role=>role+' '+attendanceRows(staff.filter(p=>p.r.role===role))[5]).join(' · '),'Recorded today','','ATTENDANCE');
 }
 if(feeOk){
  const rate=fee.total>0?100*fee.received/fee.total:null;
  summary.fees='<div class="royal-grid2">'+kpi('Today collected',money(fee.today))+kpi('This month collected',money(fee.month))+kpi('Outstanding to date',money(fee.due),'royal-red')+kpi('Monthly ledger total',money(fee.total))+'</div><p><b>Monthly ledger collection progress · '+E(rate===null?'—':pct(fee.received,fee.total))+'</b></p>'+bars(rate===null?[]:[['Collected',rate,money(fee.received)]]);
 }
 if(canExam&&canStudent&&x){
  const termData=terms.map((term,i)=>{
   const rows=[];
   for(const p of people){
    const raw=x.yearResults?.[p.id]?.[i],subjects=(p.c.subjects||[]).filter(q=>q.name&&Number(q.marks)>0);
    if(!Array.isArray(raw)||!subjects.length)continue;
    const by=new Map(raw.map(q=>[String(q.subject),q])),marks=subjects.map(q=>({q,v:by.get(String(q.id||q.name))}));
    if(marks.some(({v})=>!v||v.obtained==null||v.obtained===''||!Number.isFinite(Number(v.obtained))||!Number.isFinite(Number(v.maximum))||Number(v.maximum)<=0||Number(v.obtained)<0||Number(v.obtained)>Number(v.maximum)))continue;
    const obtained=total(marks.map(({v})=>Number(v.obtained))),maximum=total(marks.map(({v})=>Number(v.maximum)));
    rows.push({p,obtained,total:maximum,percent:100*obtained/maximum,marks});
   }
   return {i,name:term.label||term.name||'Term '+(i+1),rows};
  });
  const last=termData.filter(t=>t.rows.length).at(-1),label=last?.name||'No completed results',rows=last?.rows||[];
  summary.termperformance=bars(termData.filter(t=>t.rows.length).map(t=>[t.name,parseFloat(avg(t.rows)),avg(t.rows)]))+rowList(termData.map(t=>[t.name,t.rows.length,avg(t.rows)]),['Term','Complete results','Average'])+rowList(classes.map(c=>[c.name,...termData.map(t=>avg(t.rows.filter(r=>r.p.c.id===c.id)))]),['Class',...termData.map(t=>t.name)]);
  for(const t of termData)if(t.rows.length)metric('termperformance','TERM PERFORMANCE',t.name,avg(t.rows),t.rows.length+' complete results','','AVERAGE');
  const subjects=new Map();
  for(const r of rows)for(const {q,v} of r.marks){const key=String(q.name).trim(),a=subjects.get(key)||{obtained:0,total:0};a.obtained+=Number(v.obtained);a.total+=Number(v.maximum);subjects.set(key,a)}
  const subjectRows=[...subjects].map(([n,a])=>[n,100*a.obtained/a.total,pct(a.obtained,a.total)]);
  summary.subjects='<small>'+E(label)+'</small>'+bars(subjectRows);
  for(const r of subjectRows)metric('subjects','SUBJECT PERFORMANCE',r[0],r[2],label,'','AVERAGE');
  const gradeRows=['A+','A','B','C','D','E','F'].map(g=>{const n=rows.filter(r=>advanceExamGrade(r.percent)===g).length;return [g,n,pct(n,rows.length)]});
  summary.grades='<small>'+E(label)+'</small>'+bars(rows.length?gradeRows.map(r=>[r[0],100*r[1]/rows.length,r[1]+' · '+r[2]]):[]);
  if(rows.length)metric('grades','GRADE DISTRIBUTION',label,gradeRows.filter(r=>r[1]).map(r=>r[0]+': '+r[1]).join(' · '),rows.length+' complete results','','GRADES');
  const hi=rows.length?Math.max(...rows.map(r=>r.percent)).toFixed(1)+'%':'—',lo=rows.length?Math.min(...rows.map(r=>r.percent)).toFixed(1)+'%':'—',pass=pct(rows.filter(r=>advanceExamGrade(r.percent)!=='F').length,rows.length);
  summary.analysis='<small>'+E(label)+' · Pass = grade E or above (40%)</small><div class="royal-grid2">'+kpi('Highest',hi)+kpi('Lowest',lo)+kpi('Overall marks average',avg(rows))+kpi('Pass rate',pass)+'</div>';
  if(rows.length)metric('analysis','RESULT ANALYSIS',label,'Average '+avg(rows),'Highest '+hi+' · Lowest '+lo,'Pass '+pass,'RESULTS');
 }
 if(canStudent)for(const p of people)if(p.r.admissionDate&&p.r.admissionDate<=d)recent.push({day:p.r.admissionDate,at:'',label:'New student admission',detail:p.c.name});
 if(canAttend&&working){
  if(canStudent&&people.some(p=>['P','A','L'].includes(p.mark)))recent.push({day:d,at:'',label:'Student attendance recorded',detail:attendanceRows(people)[1]+' present'});
  for(const role of ['Teacher','Admin','Employee'].filter(r=>r==='Teacher'||allowed(r==='Admin'?17:19))){const arr=staff.filter(p=>p.r.role===role);if(arr.some(p=>['P','A','L'].includes(p.mark)))recent.push({day:d,at:'',label:role+' attendance recorded',detail:attendanceRows(arr)[1]+' present'})}
 }
 if(canStudent||canAttend||feeOk||canCalendar){
  recent.sort((a,b)=>(b.day+' '+b.at).localeCompare(a.day+' '+a.at));
  for(const r of recent.slice(0,10))metric('recent','RECENT ACTIVITY',r.label,r.detail,r.day,r.at,'RECORDED');
  if(feeOk&&fee.due>0)metric('alerts','LIVE ALERT','Outstanding school fees',money(fee.due),'Ledger balance to date','','FEE DUE','red');
  if(canAttend&&canStudent&&working&&attendanceRows(people)[4]>0)metric('alerts','LIVE ALERT','Student attendance not marked',attendanceRows(people)[4]+' students',d,'','ATTENDANCE','red');
  if(canCalendar&&events.length){const next=events.slice().sort((a,b)=>a.start.localeCompare(b.start))[0];metric('alerts','LIVE ALERT',next.name,next.start,'Upcoming school event','','CALENDAR','gold')}
 }
 const permitted={session:canCalendar,parents:canParents,admissions:canStudent||canParents,leavers:canStudent||canParents,exam:canExam&&canStudent,friday:canExam&&canStudent||canCalendar,talent:canCalendar,tests:canCalendar,teacher:canAttend,teachersummary:canAttend,teacherlate:canAttend,teachertop:canAttend,staff:canAttend,fees:canFee,paid:canFee,pending:canFee,overdue:canFee,students:canStudent,attendance:canStudent&&canAttend,achievement:canStudent&&canAttend,late:canStudent&&canAttend,birthday:S.birthdayDashboardEnabled!==false&&advanceBirthdayAccess(),activities:canCalendar,visitors:allowed(20),upcoming:canCalendar,classstrength:canStudent,staffsummary:canAttend,termperformance:canExam&&canStudent,subjects:canExam&&canStudent,grades:canExam&&canStudent,analysis:canExam&&canStudent,recent:canStudent||canAttend||canFee,alerts:canStudent||canAttend||canFee||canCalendar,services:canStudent};
 const grouped={};for(const slide of slides)""")
change("const k=category(slide);(grouped[k]??=[]).push(slide)","const k=category(slide);if(permitted[k])(grouped[k]??=[]).push(slide)")
# Create exactly one panel per permitted category; detailed records share the same data and IDs as slides.
start=s.index(' const detailGroups=Object.keys(laneOptions)')
end=s.index("\n const families=",start)
s=s[:start]+r""" const panelMembership=new Set(detailConfig());
 const detailGroups=Object.keys(laneOptions).filter(k=>permitted[k]).map(k=>{
  const rows=grouped[k]||[],hasSummary=Object.hasOwn(summary,k);
  const onlySummary=['students','classstrength','staffsummary','teachersummary','fees','termperformance','subjects','grades','analysis','services'].includes(k);
  const records=rows.length&&!onlySummary?rows.filter(v=>!v.summaryOnly).map(v=>'<div class="five-detail-row"><div class="five-detail-photo">'+portrait(v.photo,v.name)+'</div><div><b>'+E(v.title)+' · '+E(v.name)+'</b><small>'+E([v.sub,v.detail].filter(Boolean).join(' · '))+'</small></div><strong>'+E(v.result||'')+'</strong></div>').join(''):'';
  return '<section class="royal-panel five-detail unified-panel" id="five-detail-'+k+'" '+(panelMembership.has(k)?'':'hidden')+'><h3>'+E(laneOptions[k])+'</h3>'+(hasSummary?summary[k]:'')+(records?(hasSummary?'<details><summary>View individual records · '+rows.length+'</summary>'+records+'</details>':records):(!hasSummary?none:''))+'</section>';
 }).join('');"""+s[end:]
# Remove old parallel panels, which previously repeated the same categories.
start=s.index('\n const families=',s.index(' const detailGroups='))
end=s.index('\n }catch(e){console.warn',start)
s=s[:start]+r"""
 return '<section class="royal-dashboard"><div class="royal-gallery"><div class="royal-gallery-head"><b>✦ LIVE SCHOOL GALLERY</b><span>● AUTO PLAY</span></div><div id="royal-motion-stage">'+lanes.map((l,i)=>'<div class="five-lane" data-five-lane="'+i+'">'+laneCard(i)+'</div>').join('')+'</div></div><div class="royal-intro"><b>LIVE SCHOOL INTELLIGENCE</b><span>'+E(x?.name||'No active session')+' · '+E(d)+'</span></div><div class="unified-dashboard-grid">'+detailGroups+'</div></section>';"""+s[end:]
# Existing teacher authority and public page are untouched.
p.write_text(s)
p=Path('hosting-public/compact.css')
p.write_text(p.read_text()+r'''
/* Single configurable private dashboard function grid */
html body .unified-dashboard-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:9px;align-items:start}
html body .unified-panel{min-width:0;overflow:auto;scroll-margin-top:12px}
html body .unified-panel[hidden]{display:none!important}
html body .unified-panel .royal-table{overflow:auto}
html body .unified-panel .royal-table>div{display:flex!important;min-width:max-content;gap:6px}
html body .unified-panel .royal-table>div>*{flex:1 0 72px;min-width:72px}
html body .unified-panel .unified-bars{display:grid;gap:7px;margin:8px 0}
html body .unified-panel .unified-bars>div{display:grid;grid-template-columns:minmax(65px,1fr) minmax(70px,2fr) auto;align-items:center;gap:6px}
html body .unified-panel .unified-track{height:12px;background:#d0e3dc;display:flex;border-radius:8px;overflow:hidden}
html body .unified-panel .unified-track i{display:block;background:#16876c;height:100%}
html body .unified-panel .unified-track.gender i:first-child{background:#1879cb}
html body .unified-panel .unified-track.gender i:nth-child(2){background:#cd4c91}
html body .unified-panel .unified-track.gender i:nth-child(3){background:#83929a}
html body .unified-panel details summary{cursor:pointer;font-weight:700;padding:7px 0}
''')
PYUNIFIEDDASH
node --check hosting-public/academic.js

node <<'JSUNIFIEDDASH'
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const a=fs.readFileSync('hosting-public/academic.js','utf8');const start=a.indexOf('/* TOSS Royal 3D dashboard'),end=a.indexOf('const prevPage=page;',start);
const x={id:'2026',name:'2026',start:'2026-01-01',end:'2026-12-31',status:'Active',classes:[{id:'c',name:'Play',subjects:[{id:'m',name:'Math',marks:100}]}],familyEnrollments:{ST1:{ad:'ST1',classId:'c',profile:{name:'Student A',gender:'male'},admissionDate:'2026-12-05'}},familyAccounts:{AC1:{status:'Active',admissionDate:'2026-12-05',profile:{father:{name:'Parent A'}},feeLedgerPayments:[]}},terms:[{label:'Term 1'},{label:'Term 2'},{label:'Term 3'}],yearResults:{ST1:[null,null,[{subject:'m',maximum:100,obtained:90}]]},tossAttendance:{teacher:{T1:{'2026-12-05':{status:'P',checkIn:'08:00'}}}}};
let permitted=true,allowedAll=true,callback,settings='';
const ctx={window:{},document:{addEventListener(){},getElementById(){return null}},S:{employeeDirectory:{records:{T1:{role:'Teacher',name:'Teacher A'}}}},A:{sessions:[x,{name:'2027',status:'Upcoming',start:'2027-01-01'}]},advanceDashboardOverviewAllowed:()=>permitted,owner:()=>true,advanceFullAdmin:()=>false,esc:v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),active:()=>x,taToday:()=> '2026-12-05',taAuto:()=>false,allowed:()=>allowedAll,registry:{students:{},parents:{}},taStatus:()=> 'P',advanceExamGrade:()=> 'A',ledgerMoney:v=>v,advanceLedgerPreview:()=>({months:[]}),advanceBirthdayAccess:()=>false,advanceCalendarEvents:()=>[],taTiming:()=>({schoolOpen:'07:45'}),taMinutes:v=>/^\d\d:\d\d$/.test(v||'')?Number(v.slice(0,2))*60+Number(v.slice(3)):null,setInterval:fn=>{callback=fn;return 1},clearInterval(){},console,showDialog:(t,h)=>settings=h};
vm.createContext(ctx);vm.runInContext(a.slice(start,end),ctx);
let html=ctx.window.AdvanceRoyalDashboard();assert.match(html,/five-detail-classstrength/);assert.match(html,/five-detail-subjects/);assert.match(html,/90%/);assert.match(html,/90\.0%/);const ids=[...html.matchAll(/id="five-detail-([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);ctx.window.AdvanceFiveSettings();assert.match(settings,/name="detail" value="classstrength" checked/);ctx.S.dashboardLaneConfig=[{style:'zoom',categories:['classstrength'],details:['fees']}];let hidden=ctx.window.AdvanceRoyalDashboard();assert.match(hidden,/id="five-detail-classstrength" hidden/);assert.match(hidden,/id="five-detail-fees" >/);assert.match(hidden,/data-five-jump="classstrength"/);ctx.S.dashboardLaneConfig=undefined;html=ctx.window.AdvanceRoyalDashboard();assert.equal((html.match(/data-five-lane=/g)||[]).length,5);assert.match(html,/THIRD TERM/);assert.match(html,/26 DAYS LEFT/);assert.match(html,/2027 starts 2027-01-01/);assert.match(html,/Teacher A/);assert.match(html,/Parent A/);assert.match(html,/five-detail-exam/);assert.match(html,/five-detail-teachertop/);ctx.window.AdvanceFiveSettings();assert.equal((settings.match(/<fieldset/g)||[]).length,5);assert.match(settings,/FLIP/);ctx.S.dashboardLaneConfig=[{style:'zoom',categories:['exam']}];html=ctx.window.AdvanceRoyalDashboard();assert.match(html,/five-zoom/);allowedAll=false;html=ctx.window.AdvanceRoyalDashboard();assert.doesNotMatch(html,/Parent A|Student A|Teacher A/);permitted=false;assert.equal(ctx.window.AdvanceRoyalDashboard(),'');callback();console.log('PASS five lanes, real records, term, upcoming session, click destinations, settings, permissions');
JSUNIFIEDDASH

# Individual private slide switches and shared, theme-neutral motion presets.
python3 - <<'PYSLIDEMOTION'
from pathlib import Path
import json
root=Path('hosting-public')
motionLabels={"fly":"Fly in — Right to centre","fly-left":"Fly in — Left to centre","run-ltr":"Continuous — Left to right","run-rtl":"Continuous — Right to left","run-up":"Continuous — Bottom to top","run-down":"Continuous — Top to bottom","flip":"3D Flip — Vertical","flip-y":"3D Flip — Horizontal","zoom":"Zoom in","zoom-out":"Zoom out","fade":"Fade in","bounce":"Bounce in","still":"No animation"}
labels=json.dumps(motionLabels,ensure_ascii=False,separators=(',',':'))
def replace(s,a,b):
 assert s.count(a)==1,(a[:160],s.count(a))
 return s.replace(a,b,1)
p=root/'academic.js';s=p.read_text()
s=replace(s,"const styles=['fly','flip','zoom','fade'];","const motionLabels="+labels+";const styles=Object.keys(motionLabels);")
s=replace(s,"return {categories:Array.isArray(v?.categories)?","return {active:v?.active!==false,categories:Array.isArray(v?.categories)?")
s=replace(s,"<legend>Slide '+(i+1)+'</legend><label>Animation","<legend>Slide '+(i+1)+'</legend><label class=\"five-check\"><input type=\"checkbox\" name=\"active'+i+'\" '+(v.active?'checked':'')+'> Active / Show slide</label><label>Animation")
s=replace(s,"+st.toUpperCase()+'</option>'","+E(motionLabels[st])+'</option>'")
s=replace(s,"S.dashboardLaneConfig=laneDefaults.map((_,i)=>({categories:","S.dashboardLaneConfig=laneDefaults.map((_,i)=>({active:d.has('active'+i),categories:")
s=replace(s,"five-royal-card five-'+E(style)+'\" data-tone=","five-royal-card five-'+E(style)+'\" data-motion=\"'+E(style)+'\" style=\"--motion-seconds:'+fiveDuration(lanes[i]?.seconds)+'s\" data-tone=")
s=replace(s,"return {style:l.style,seconds:l.seconds,items:items.length?items:","return {active:l.active,style:l.style,seconds:l.seconds,items:items.length?items:")
s=replace(s,"if(el&&now>=due[i]&&!el.contains(document.activeElement))","if(l.active!==false&&el&&now>=due[i]&&!el.contains(document.activeElement))")
s=replace(s,"due=lanes.map(l=>Date.now()+l.seconds*1000);if(!timer)timer=setInterval(tick,250);","due=lanes.map(l=>Date.now()+l.seconds*1000);if(lanes.some(l=>l.active)){if(!timer)timer=setInterval(tick,250)}else if(timer){clearInterval(timer);timer=null;}")
# Keep the five lane indexes fixed, hide only unchecked lanes, and leave all detail panels independent.
old="""'<section class="royal-dashboard"><div class="royal-gallery"><div class="royal-gallery-head"><b>✦ LIVE SCHOOL GALLERY</b><span>● AUTO PLAY</span></div><div id="royal-motion-stage">'+lanes.map((l,i)=>'<div class="five-lane" data-five-lane="'+i+'">'+laneCard(i)+'</div>').join('')+'</div></div><div class="royal-intro">"""
new="""'<section class="royal-dashboard">'+(lanes.some(l=>l.active)?'<div class="royal-gallery"><div class="royal-gallery-head"><b>✦ LIVE SCHOOL GALLERY</b><span>● AUTO PLAY</span></div><div id="royal-motion-stage">'+lanes.map((l,i)=>l.active?'<div class="five-lane" data-five-lane="'+i+'">'+laneCard(i)+'</div>':'').join('')+'</div></div>':'')+'<div class="royal-intro">"""
s=replace(s,old,new)
p.write_text(s)
# Public settings already have ten individual toggles. Preserve every existing setting and add motion.
p=root/'app.js';s=p.read_text()
s=replace(s,"function advancePublicCard(s){","const advancePublicMotionLabels="+labels+";function advancePublicMotion(v){return Object.hasOwn(advancePublicMotionLabels,v)?v:'fly'}\nfunction advancePublicCard(s){")
s=replace(s,"data-tone=\"gold\" data-public-duration=\"'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'\" style=\"--public-slide-seconds:'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'s\">","data-tone=\"gold\" data-motion=\"'+advancePublicMotion(s.motion)+'\" data-public-duration=\"'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'\" style=\"--public-slide-seconds:'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'s;--motion-seconds:'+advanceSlideDuration(s.seconds,advancePublicDisplayConfig().interval)+'s\">")
s=replace(s,"'> Active / Show on public page</label><label>Category","'> Active / Show on public page</label><label>Motion<select name=\"motion'+i+'\">'+Object.entries(advancePublicMotionLabels).map(([id,label])=>'<option value=\"'+id+'\"'+(advancePublicMotion(b.motion)===id?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label><label>Category")
s=replace(s,"live:d.has('live'+i),category,title:","live:d.has('live'+i),motion:advancePublicMotion(d.get('motion'+i)),category,title:")
s=replace(s,"const rows=advancePublicDisplayConfig().slides.filter(s=>s.active);\n return","const rows=advancePublicDisplayConfig().slides.filter(s=>s.active);\n if(!rows.length)return '';\n return")
s=replace(s,"+rows.map(advancePublicCard).join('')+"," +rows.map(s=>'<div class=\"advance-public-slot\">'+advancePublicCard(s)+'</div>').join('')+")
s=replace(s,"const {live,...safe}=s;return {...safe,summary:","const {live,...safe}=s;return {...safe,motion:advancePublicMotion(s.motion),summary:")
# Gallery cards rotate at their existing independent duration. Public list cards replay their selected entrance;
# continuous modes loop via CSS and are never interrupted by another generic motion.
s=replace(s,"news.forEach((el,k)=>{if(el.isConnected&&now>=newsDue[k]){move(el);newsDue[k]=now+advanceSlideDuration(el.dataset.publicDuration,c.interval)*1000;}});","news.forEach((el,k)=>{if(el.isConnected&&now>=newsDue[k]){const motion=advancePublicMotion(el.dataset.motion);if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&!motion.startsWith('run-')&&motion!=='still'){for(const a of el.getAnimations?.()||[])if(String(a.animationName||'').startsWith('toss-slide-')){a.cancel();a.play();}}newsDue[k]=now+advanceSlideDuration(el.dataset.publicDuration,c.interval)*1000;}});")
p.write_text(s)
p=root/'compact.css'
p.write_text(p.read_text()+r'''
/* Shared slide motions, independent of the active school palette. */
@media screen {
html body #root #royal-motion-stage .five-lane,
html body #root #advance-public-motion-stage,
html body #root .advance-public-news,html body #root .advance-public-slot{overflow:hidden}
html body #root .advance-public-slot{min-width:0;padding:1px 1px 5px}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion]{
 --motion-name:toss-slide-fly;
 animation:var(--motion-name) min(650ms,var(--motion-seconds,5s)) ease-out both!important;
}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="fly-left"]{--motion-name:toss-slide-fly-left}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="flip"]{--motion-name:toss-slide-flip}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="flip-y"]{--motion-name:toss-slide-flip-y}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="zoom"]{--motion-name:toss-slide-zoom}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="zoom-out"]{--motion-name:toss-slide-zoom-out}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="fade"]{--motion-name:toss-slide-fade}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="bounce"]{--motion-name:toss-slide-bounce}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="run-ltr"]{--motion-name:toss-slide-run-ltr}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="run-rtl"]{--motion-name:toss-slide-run-rtl}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="run-up"]{--motion-name:toss-slide-run-up}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="run-down"]{--motion-name:toss-slide-run-down}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion^="run-"]{
 animation:var(--motion-name) var(--motion-seconds,5s) linear infinite!important;
}
html body #root :is(.five-royal-card,.advance-public-card)[data-motion="still"]{animation:none!important}
html body #root .five-royal-card:focus-within{animation:none!important;transform:none!important;opacity:1!important}
html body #dialog [data-five-settings] .five-check input[type=checkbox],
html body #dialog [data-public-page-form] input[type=checkbox]{accent-color:var(--dashboard-accent,var(--deep))}
@keyframes toss-slide-fly{from{transform:translateX(110%);opacity:.35}to{transform:translateX(0);opacity:1}}
@keyframes toss-slide-fly-left{from{transform:translateX(-110%);opacity:.35}to{transform:translateX(0);opacity:1}}
@keyframes toss-slide-run-ltr{from{transform:translateX(-110%)}to{transform:translateX(110%)}}
@keyframes toss-slide-run-rtl{from{transform:translateX(110%)}to{transform:translateX(-110%)}}
@keyframes toss-slide-run-up{from{transform:translateY(110%)}to{transform:translateY(-110%)}}
@keyframes toss-slide-run-down{from{transform:translateY(-110%)}to{transform:translateY(110%)}}
@keyframes toss-slide-flip{from{transform:perspective(700px) rotateX(-85deg);opacity:0}to{transform:perspective(700px) rotateX(0);opacity:1}}
@keyframes toss-slide-flip-y{from{transform:perspective(700px) rotateY(-85deg);opacity:0}to{transform:perspective(700px) rotateY(0);opacity:1}}
@keyframes toss-slide-zoom{from{transform:scale(.55);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes toss-slide-zoom-out{from{transform:scale(1.4);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes toss-slide-fade{from{opacity:0}to{opacity:1}}
@keyframes toss-slide-bounce{0%{transform:translateY(-40%);opacity:0}65%{transform:translateY(7%);opacity:1}82%{transform:translateY(-3%)}100%{transform:translateY(0)}}
@media(prefers-reduced-motion:reduce){html body #root :is(.five-royal-card,.advance-public-card)[data-motion]{animation:none!important;transform:none!important;opacity:1!important}}
}
''')
PYSLIDEMOTION
node --check hosting-public/academic.js
node --check hosting-public/app.js

node <<'JSSLIDEMOTION'
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const a=fs.readFileSync('hosting-public/academic.js','utf8');const start=a.indexOf('/* TOSS Royal 3D dashboard'),end=a.indexOf('const prevPage=page;',start);
const x={id:'2026',name:'2026',start:'2026-01-01',end:'2026-12-31',status:'Active',classes:[{id:'c',name:'Play',subjects:[{id:'m',name:'Math',marks:100}]}],familyEnrollments:{ST1:{ad:'ST1',classId:'c',profile:{name:'Student A',gender:'male'},admissionDate:'2026-12-05'}},familyAccounts:{AC1:{status:'Active',admissionDate:'2026-12-05',profile:{father:{name:'Parent A'}},feeLedgerPayments:[]}},terms:[{label:'Term 1'},{label:'Term 2'},{label:'Term 3'}],yearResults:{ST1:[null,null,[{subject:'m',maximum:100,obtained:90}]]},tossAttendance:{teacher:{T1:{'2026-12-05':{status:'P',checkIn:'08:00'}}}}};
const handlers=[];let permitted=true,allowedAll=true,callback,settings='';
const ctx={window:{},document:{addEventListener(type,fn){if(type==='submit')handlers.push(fn)},getElementById(){return null}},S:{employeeDirectory:{records:{T1:{role:'Teacher',name:'Teacher A'}}}},A:{sessions:[x,{name:'2027',status:'Upcoming',start:'2027-01-01'}]},advanceDashboardOverviewAllowed:()=>permitted,owner:()=>true,advanceFullAdmin:()=>false,esc:v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),active:()=>x,taToday:()=> '2026-12-05',taAuto:()=>false,allowed:()=>allowedAll,registry:{students:{},parents:{}},taStatus:()=> 'P',advanceExamGrade:()=> 'A',ledgerMoney:v=>v,advanceLedgerPreview:()=>({months:[]}),advanceBirthdayAccess:()=>false,advanceCalendarEvents:()=>[],taTiming:()=>({schoolOpen:'07:45'}),taMinutes:v=>/^\d\d:\d\d$/.test(v||'')?Number(v.slice(0,2))*60+Number(v.slice(3)):null,setInterval:fn=>{callback=fn;return 1},clearInterval(){},console,showDialog:(t,h)=>settings=h};
vm.createContext(ctx);vm.runInContext(a.slice(start,end),ctx);
(async()=>{
 let html=ctx.window.AdvanceRoyalDashboard();assert.equal((html.match(/data-five-lane=/g)||[]).length,5);
 ctx.window.AdvanceFiveSettings();assert.equal((settings.match(/name="active[0-4]"/g)||[]).length,5);
 for(const motion of ['fly','fly-left','run-ltr','run-rtl','run-up','run-down','flip','flip-y','zoom','zoom-out','fade','bounce','still'])assert.match(settings,new RegExp('value="'+motion+'"'));
 const data=new Map([['active1','on'],['style1','run-ltr'],['mins1','0'],['secs1','8'],['lane1',['exam']],['detail',['fees']]]);
 ctx.FormData=class{constructor(){} has(k){return data.has(k)}get(k){return data.get(k)??null}getAll(k){return Array.isArray(data.get(k))?data.get(k):[]}};
 ctx.BOOT={cloud:true,flush:async()=>{}};ctx.save=()=>true;ctx.render=()=>{};
 const b={},status={},form={dataset:{},querySelector:q=>q==='button'?b:status};
 await handlers[0]({target:{closest:()=>form},preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(ctx.S.dashboardLaneConfig.length,5);assert.deepEqual(Array.from(ctx.S.dashboardLaneConfig,v=>v.active),[false,true,false,false,false]);
 assert.equal(ctx.S.dashboardLaneConfig[1].style,'run-ltr');assert.equal(ctx.S.dashboardLaneConfig[1].seconds,8);
 html=ctx.window.AdvanceRoyalDashboard();assert.equal((html.match(/data-five-lane=/g)||[]).length,1);assert.match(html,/data-five-lane="1"/);assert.match(html,/data-motion="run-ltr"/);assert.match(html,/--motion-seconds:8s/);assert.match(html,/five-detail-fees/);
 ctx.S.dashboardLaneConfig=Array.from({length:5},()=>({active:false}));html=ctx.window.AdvanceRoyalDashboard();assert.doesNotMatch(html,/id="royal-motion-stage"/);assert.match(html,/unified-dashboard-grid/);
 ctx.S.dashboardLaneConfig=[{style:'flip'}];assert.equal((ctx.window.AdvanceRoyalDashboard().match(/data-five-lane=/g)||[]).length,5);
 permitted=false;assert.equal(ctx.window.AdvanceRoyalDashboard(),'');
 const app=fs.readFileSync('hosting-public/app.js','utf8');
 const publicSrc=app.split('/* BEGIN TOSS PUBLIC PRESENTATION */')[1].split('/* END TOSS PUBLIC PRESENTATION */')[0];
 const publicHandlers=[],pctx={window:{},document:{addEventListener(type,fn){if(type==='submit')publicHandlers.push(fn)}},BOOT:{cloud:true},S:{jobs:'',admission:'',banners:[]},auth:null,esc:String,owner:()=>true,WORKSPACE:'owner',showDialog:(t,h)=>pctx.dialog=h};
 pctx.BOOT.flush=async()=>{};pctx.save=()=>true;pctx.toast=()=>{};pctx.window.AdvancePublishPublicPage=async page=>{pctx.published=page};
 vm.createContext(pctx);vm.runInContext(publicSrc,pctx);const run=v=>vm.runInContext(v,pctx);
 run('advancePublicPageSettings()');assert.equal((pctx.dialog.match(/name="active\d+"/g)||[]).length,10);assert.equal((pctx.dialog.match(/name="motion\d+"/g)||[]).length,10);assert.match(pctx.dialog,/Continuous — Left to right/);
 run("BOOT.publicPage=advancePublicDefaults(); BOOT.publicPage.slides.forEach(s=>s.active=false); BOOT.publicPage.slides[2].active=true;BOOT.publicPage.slides[2].motion='run-rtl';BOOT.publicPage.slides[2].seconds=7;");
 assert.match(run('advancePublicGallery()'),/data-motion="run-rtl"/);assert.match(run('advancePublicGallery()'),/--motion-seconds:7s/);assert.equal((run('advancePublicNews()').match(/advance-public-card/g)||[]).length,1);
 run('BOOT.publicPage.slides[2].active=false');assert.equal(run('advancePublicGallery()'),'');assert.equal(run('advancePublicNews()'),'');
 const fields=new Map([['active3','on'],['motion3','run-down'],['mins3','0'],['secs3','6'],['gallery','on'],['interval','5'],['mode3','auto']]);
 const defaults=run('advancePublicDefaults()');defaults.slides.forEach((s,i)=>fields.set('category'+i,s.category));
 pctx.FormData=class{constructor(){}has(k){return fields.has(k)}get(k){return fields.get(k)??null}};
 const form2={dataset:{},querySelector:q=>q==='button[type=submit]'?{}:status};await publicHandlers[0]({target:{closest:()=>form2},preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(pctx.S.publicPageConfig.slides[3].active,true);assert.equal(pctx.S.publicPageConfig.slides[3].motion,'run-down');assert.equal(pctx.S.publicPageConfig.slides[3].seconds,6);
 assert.equal(pctx.published.slides[3].motion,'run-down');assert.equal(pctx.published.slides[0].active,false);assert.equal(pctx.published.slides[0].motion,undefined);
 assert.equal(run("advancePublicMotion('INVALID')"),'fly');
 const css=fs.readFileSync('hosting-public/compact.css','utf8');
 for(const motion of ['run-ltr','run-rtl','run-up','run-down'])assert.match(css,new RegExp('@keyframes toss-slide-'+motion));
 assert.match(css,/linear infinite!important/);assert.match(css,/prefers-reduced-motion:reduce/);
 console.log('PASS private five active switches, legacy defaults, independent layout and timing, 13 motion choices, public ten switches, sanitized publication and continuous motion.');
})().catch(e=>{console.error(e);process.exitCode=1});

JSSLIDEMOTION

# Shared catalog, school-local settings, calendar publication and theme-linked refinements.
python3 .release-input/.github/release/advance-slide-categories.py hosting-public
node --check hosting-public/academic.js
node --check hosting-public/app.js

# Individual card height controls for both school-local slide decks.
python3 .release-input/.github/release/advance-slide-height.py hosting-public
node --check hosting-public/academic.js
node --check hosting-public/app.js
node .release-input/.github/release/test-slide-categories.cjs hosting-public

# Remove duplicate Fees editor and automatically link selected-class books.
python3 .release-input/.github/release/advance-fee-books-autolink.py hosting-public
for f in app.js academic.js employee.js role-accounts.js; do node --check "hosting-public/$f"; done
node .release-input/.github/release/test-fee-books-autolink.cjs hosting-public

# Group master-only school administration behind one Other Schools tab.
python3 - <<'PYTOSSSETTINGSGROUPS'
from pathlib import Path
root=Path('hosting-public')
p=root/'app.js';s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a[:120],s.count(a))
 s=s.replace(a,b,1)
change("if(!panes.some(v=>v[0]===advanceSettingsPane))advanceSettingsPane='general';",r"""if(!panes.some(v=>v[0]===advanceSettingsPane))advanceSettingsPane='general';
 const schoolPanes=panes.filter(v=>['versions','schools','permission'].includes(v[0])),mainPanes=panes.filter(v=>!schoolPanes.includes(v));
 if(master)mainPanes.splice(1,0,['other','▦','Other Schools']);
 const otherActive=schoolPanes.some(v=>v[0]===advanceSettingsPane);
 const navButton=v=>'<button type="button" data-settings-pane-tab="'+v[0]+'" aria-pressed="'+(v[0]==='other'?otherActive:v[0]===advanceSettingsPane)+'"><span>'+v[1]+'</span>'+esc(v[2])+'</button>';
 const ur=document.documentElement.lang==='ur',mainTitle=ur?'مرکزی ترتیبات':'Main settings',subTitle=ur?'ذیلی ترتیبات':'Sub settings';""")
change(r"""<nav class="toss-settings-nav">'+panes.map(v=>'<button type="button" data-settings-pane-tab="'+v[0]+'" aria-pressed="'+(v[0]===advanceSettingsPane)+'"><span>'+v[1]+'</span>'+esc(v[2])+'</button>').join('')+'</nav><div class="toss-settings-general">""",r"""<div class="toss-settings-main-card"><div class="toss-settings-group-title">'+mainTitle+'</div><nav class="toss-settings-nav" aria-label="Main settings">'+mainPanes.map(navButton).join('')+'</nav></div>'+(master?'<div class="toss-settings-subcard toss-other-schools-card"><div class="toss-settings-group-title">Other Schools · '+subTitle+'</div><nav class="toss-settings-nav toss-settings-other-nav" aria-label="Other Schools settings">'+schoolPanes.map(navButton).join('')+'</nav></div>':'')+'<div class="toss-settings-general toss-settings-subcard"><div class="toss-settings-group-title">'+subTitle+'</div>""")
change("advanceSettingsPane=b.dataset.settingsPaneTab;host.dataset.settingsPane=advanceSettingsPane;host.querySelectorAll('[data-settings-pane-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));",r"""const selected=b.dataset.settingsPaneTab,schoolPanes=['versions','schools','permission'];if((selected==='other'||schoolPanes.includes(selected))&&!(owner()&&advanceIsMaster()))return;advanceSettingsPane=selected==='other'?(schoolPanes.includes(advanceSettingsPane)?advanceSettingsPane:'schools'):selected;host.dataset.settingsPane=advanceSettingsPane;host.querySelectorAll('[data-settings-pane-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.settingsPaneTab==='other'?schoolPanes.includes(advanceSettingsPane):x.dataset.settingsPaneTab===advanceSettingsPane)));""")
# Preserve existing button handlers; place the dynamically mounted personal actions inside the sub-settings card.
s+=r"""
;(()=>{const root=document.getElementById('root');if(!root)return;
 function group(){const host=root.querySelector('#owner-settings'),card=host?.querySelector('.toss-settings-general');if(!card)return;for(const child of [...host.children])if(child.matches('[data-advance-self-password],[data-five-owner-messages]'))card.append(child)}
 new MutationObserver(group).observe(root,{childList:true,subtree:true});group();
})();
"""
p.write_text(s)
p=root/'compact.css';p.write_text(p.read_text()+r'''
/* Distinguish the main navigation from the selected settings group, using the current school palette. */
html body #owner-settings .toss-settings-main-card,html body #owner-settings .toss-settings-subcard{
 min-width:0;border-radius:13px;padding:8px;box-sizing:border-box;margin:9px 0;
}
html body #owner-settings .toss-settings-main-card{
 border:2px solid var(--appearance-detail,#bd9e65);background:var(--appearance-raised,var(--dashboard-surface,#173f3c));
 box-shadow:0 3px 8px color-mix(in srgb,var(--appearance-detail,#bd9e65) 20%,transparent);
}
html body #owner-settings .toss-settings-subcard{
 border:1px solid var(--appearance-edge,var(--appearance-detail,#bd9e65));background:var(--appearance-surface,var(--dashboard-surface,#13312d));
}
html body #owner-settings .toss-settings-group-title{grid-column:1/-1;font-size:12px;font-weight:800;padding:2px 3px 6px;letter-spacing:.25px}
html body #owner-settings .toss-settings-main-card .toss-settings-nav{grid-template-columns:repeat(2,minmax(0,1fr));margin:0}
html body #owner-settings .toss-settings-other-nav{grid-template-columns:repeat(3,minmax(0,1fr));margin:0}
html body #owner-settings:not([data-settings-pane=versions]):not([data-settings-pane=schools]):not([data-settings-pane=permission]) .toss-other-schools-card{display:none!important}
html body #owner-settings .toss-settings-general>[data-advance-self-password],html body #owner-settings .toss-settings-general>[data-five-owner-messages]{grid-column:1/-1;margin:0;min-width:0}
@media(min-width:760px){html body #owner-settings .toss-settings-main-card .toss-settings-nav{grid-template-columns:repeat(4,minmax(0,1fr))}}
''')
PYTOSSSETTINGSGROUPS
node --check hosting-public/app.js
node <<'JSTOSSSETTINGSGROUPS'
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const app=fs.readFileSync('hosting-public/app.js','utf8');
const start=app.indexOf("let advanceSettingsPane='general';"),end=app.indexOf('function schoolProfile(){',start);
assert(start>=0&&end>start);
let master=true,isOwner=true,click,versions=0,permissions=0;
const ctx={auth:{role:'Owner'},owner:()=>isOwner,esc:String,document:{documentElement:{lang:'en'},getElementById:()=>({textContent:JSON.stringify({edition:master?'master':'school'})}),addEventListener:(type,fn)=>{if(type==='click')click=fn}},window:{AdvanceSchoolVersionRefresh:()=>versions++,AdvancePolicyMount:()=>permissions++}};
vm.createContext(ctx);vm.runInContext(app.slice(start,end),ctx);
const render=()=>vm.runInContext('ownerSettingsDashboard()',ctx);
let html=render();const main=html.split('aria-label="Main settings">')[1].split('</nav>')[0];
assert.equal((main.match(/data-settings-pane-tab=/g)||[]).length,4);assert.match(main,/Other Schools/);assert.doesNotMatch(main,/School versions|School management|Update permission/);
const sub=html.split('aria-label="Other Schools settings">')[1].split('</nav>')[0];for(const tab of ['versions','schools','permission'])assert.match(sub,new RegExp('data-settings-pane-tab="'+tab+'"'));
assert.match(html,/toss-settings-main-card/);assert.match(html,/toss-settings-general toss-settings-subcard/);
const buttons=['general','other','appearance','system','versions','schools','permission'].map(key=>({dataset:{settingsPaneTab:key},setAttribute(k,v){this.pressed=v},closest:()=>host}));const host={dataset:{},querySelectorAll:()=>buttons};
function select(key){click({target:{closest:()=>buttons.find(b=>b.dataset.settingsPaneTab===key)}})}
select('other');assert.equal(host.dataset.settingsPane,'schools');assert.equal(buttons[1].pressed,'true');assert.equal(buttons[5].pressed,'true');
select('versions');assert.equal(versions,1);assert.equal(buttons[1].pressed,'true');
select('permission');assert.equal(permissions,1);assert.equal(buttons[6].pressed,'true');
assert.match(render(),/data-settings-pane="permission"/);select('general');assert.equal(buttons[1].pressed,'false');
master=false;assert.doesNotMatch(render(),/data-settings-pane-tab="other"|data-settings-pane-tab="versions"|data-settings-pane-tab="schools"|data-settings-pane-tab="permission"/);
select('other');assert.equal(host.dataset.settingsPane,'general');
isOwner=false;ctx.auth.role='Admin';assert.doesNotMatch(render(),/Other Schools|data-settings-pane-tab="other"/);
console.log('PASS grouped settings navigation, independent sub-tabs, version and policy handlers, master-only access');
JSTOSSSETTINGSGROUPS

# Add session-linked paper builder without altering saved exam marks or results.
python3 - <<'PYTOSSPAPER'
from pathlib import Path
p=Path('hosting-public/academic.js');s=p.read_text()
def replace(a,b,n=1):
 global s
 assert s.count(a)==n,(a[:100],s.count(a))
 s=s.replace(a,b)
replace("['term','friday','friday-class-result','report','class-result'].includes(value)","['term','friday','friday-class-result','report','class-result','friday-paper','exam-paper'].includes(value)")
replace("[['term','Examination'],['friday','Friday Test'],['friday-class-result','Friday Test Class Result'],['report','Result Card'],['class-result','Class Result']]","[['term','Examination'],['friday','Friday Test'],['friday-class-result','Friday Test Class Result'],['report','Result Card'],['class-result','Class Result'],['friday-paper','Friday Test Paper'],['exam-paper','Exam Paper']]")
replace("advanceNumberedLabel(31+['term','friday','report','class-result'].indexOf(value),label)","advanceNumberedLabel(({term:31,friday:32,'friday-class-result':30,report:33,'class-result':34,'friday-paper':35,'exam-paper':36})[value],label)")
replace("['friday','friday-class-result'].includes(advanceExamMode)?afrTerms(x)","['friday','friday-class-result','friday-paper'].includes(advanceExamMode)?afrTerms(x)",2)
replace("if(advanceExamStage<3||!c)return out+'</section>';","if(advanceExamStage<3||!c)return out+'</section>';\n if(ppModes.includes(advanceExamMode))return out+ppRender(x,{classes,c,terms,dates,subjects,students},canEdit)+'</section>';")
replace('window.AdvanceExamPage=function(){',r'''
/* BEGIN TOSS PAPER BUILDER: session-local question bank and two-sided A4 papers. */
const ppModes=['friday-paper','exam-paper'],ppTypes=['MCQs','Fill in the blanks','Tick the correct answer','True / False','Match columns','Short question','Short question','Short question','Long question','Long question'];
const ppDrafts=new Map(),ppSelections=new Map();let ppBusy=false;
const ppClone=v=>JSON.parse(JSON.stringify(v)),ppKey=(...v)=>JSON.stringify(v),ppOpt=(v,label,on)=>'<option value="'+esc(v)+'" '+(on?'selected':'')+'>'+esc(label)+'</option>';
function ppBooks(x,c){
 const rows=Array.isArray(c?.subjects)?c.subjects:[],saved=x.wizardSettings?.step6?.books?.[c.id];
 return rows.map(s=>typeof s==='string'?{name:s}:s).filter(s=>String(s?.name||'').trim()).map(s=>{const id=String(s.id||s.name),b=Array.isArray(saved)?saved.find(v=>String(v.subjectKey)===id||String(v.name).trim().toLowerCase()===String(s.name).trim().toLowerCase()):null;return {id,name:String(b?.name||s.name),maximum:Number(s.marks)||100};});
}
function ppStore(x){const data=x.tossPaperBuilder;return {bank:Array.isArray(data?.bank)?data.bank:[],papers:data?.papers&&typeof data.papers==='object'?data.papers:{}}}
function ppState(x,ctx){
 const friday=advanceExamMode==='friday-paper',books=ppBooks(x,ctx.c),dates=friday?afrDates(x,ctx.terms[advanceExamTerm]):[],scope=ppKey(x.id,ctx.c.id,advanceExamTerm,advanceExamMode);
 let ui=ppSelections.get(scope);
 if(!ui){const today=afrToday();ui={book:books[0]?.id||'',date:dates.find(d=>d>=today)||dates[0]||'',chapter:1,slot:0,bank:'',edit:''};ppSelections.set(scope,ui)}
 if(!books.some(b=>b.id===ui.book)){ui.book=books[0]?.id||'';ui.bank='';ui.edit=''}
 if(friday&&!dates.includes(ui.date))ui.date=dates[0]||'';
 const key=ppKey(ctx.c.id,advanceExamTerm,friday?'friday':'exam',friday?ui.date:ui.book),cache=ppKey(x.id,key),store=ppStore(x);
 let draft=ppDrafts.get(cache);if(!draft){const prior=store.papers[key];draft={rows:Array.isArray(prior?.rows)?ppClone(prior.rows):[],saved:!!prior,dirty:false};ppDrafts.set(cache,draft)}
 const book=books.find(b=>b.id===ui.book),index=books.indexOf(book),slot=friday?index:ui.slot,maximum=friday?100:book?.maximum||100,count=friday?books.length:10;
 const type=friday?'Book question':ppTypes[ui.slot],rowKey=friday?ui.book:String(ui.slot),row=draft.rows.find(r=>r.key===rowKey);
 const bank=store.bank.filter(q=>q.classId===ctx.c.id&&q.term===advanceExamTerm&&q.subject===ui.book&&q.chapter===ui.chapter&&(friday||q.type===type));
 const selected=bank.find(q=>q.id===ui.bank);
 return {x,ctx,friday,books,dates,ui,key,cache,draft,store,book,index,slot,maximum,count,type,rowKey,row,bank,selected,smartScope:ppKey(x.id,ctx.c.id,advanceExamTerm,ui.book,ui.chapter)};
}
function ppDefaultMarks(m,n,i){if(!n||i<0)return 0;const cents=Math.round(m*100),base=Math.floor(cents/n);return (base+(i<cents%n?1:0))/100}
function ppRows(p){return p.draft.rows.slice().sort((a,b)=>p.friday?p.books.findIndex(v=>v.id===a.subject)-p.books.findIndex(v=>v.id===b.subject):Number(a.key)-Number(b.key))}
function ppCanWrite(x){return allowed(26)&&writable(26,x)&&WORKSPACE==='owner'&&!!BOOT.cloud}
function ppStatus(p){const rows=ppRows(p),sum=rows.reduce((n,r)=>n+Number(r.marks||0),0),keys=new Set(rows.map(r=>r.key));const expected=p.friday?p.books.map(b=>b.id):ppTypes.map((_,i)=>String(i));return {rows,sum,complete:expected.length>0&&expected.every(v=>keys.has(v))&&keys.size===expected.length&&Math.abs(sum-p.maximum)<.005&&rows.every(r=>r.text&&[1,2].includes(r.page)&&(p.friday||Number(r.key)>=5||r.text.split('\n').filter(v=>v.trim()).length===5))};}
function ppModel(p,student){
 const school=typeof S!=='undefined'?(S.school?.name||'The One School System Zafarwal'):'The One School System Zafarwal';
 const term=advanceExamLabels[advanceExamTerm]||'Term '+(advanceExamTerm+1),date=p.friday?p.ui.date:'',test=p.friday?p.dates.indexOf(date)+1:0;
 return {school,term,date,test,session:p.x.name||p.x.start?.slice(0,4)||'',className:p.ctx.c.name,subject:p.friday?'All subjects':p.book?.name||'',maximum:p.maximum,title:p.friday?'FRIDAY TEST':'TERM EXAMINATION',student,rows:ppRows(p).map((r,i)=>({...r,number:p.friday?p.books.findIndex(b=>b.id===r.subject)+1:Number(r.key)+1,book:p.books.find(b=>b.id===r.subject)?.name||r.subject}))};
}
function ppCanvas(model,page){
 const W=1240,H=1754,M=55,MAX=1130,FOOT=1691;const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');if(!g)throw Error('Paper image rendering is unavailable.');
 const text=(v,x,y,size=28,bold=false,align='left',color='#182738',max=MAX)=>{g.font=(bold?'bold ':'')+size+'px Arial, sans-serif';g.fillStyle=color;g.textAlign=align;g.direction='ltr';g.fillText(String(v??''),x,y,max)};
 g.fillStyle='white';g.fillRect(0,0,W,H);g.strokeStyle='#28496b';g.lineWidth=2;g.strokeRect(M,42,MAX,127);
 text(model.school,W/2,99,42,true,'center','#123251',MAX-24);text('Nation Building Through Quality Education',W/2,145,27,false,'center','#355775');
 text(model.title+' — '+model.term,W/2,220,34,true,'center','#172d48');
 g.strokeStyle='#6e8094';g.strokeRect(M,240,MAX,136);g.beginPath();g.moveTo(M+MAX/2,240);g.lineTo(M+MAX/2,376);g.moveTo(M,286);g.lineTo(M+MAX,286);g.moveTo(M,331);g.lineTo(M+MAX,331);g.stroke();
 const left=M+12,right=M+MAX/2+12,half=MAX/2-25;
 text('Class: '+model.className,left,272,27,true,'left','#182738',half);text(model.date?'Test '+model.test+' · '+model.date:'Session: '+model.session,right,272,27,true,'left','#182738',half);
 text('Name: '+(model.student?.name||'__________________'),left,318,27,false,'left','#182738',half);text('Roll No: '+(model.student?.roll??'________'),right,318,27,false,'left','#182738',half);
 text('Subject: '+model.subject,left,363,26,false,'left','#182738',half);text('Total Marks: '+model.maximum,right,363,26,true,'left','#182738',half);
 let y=414,overflow=false;
 function wrap(raw,max){const out=[];for(const logical of String(raw).split('\n')){let line='';for(const word of logical.split(/\s+/)){const probe=line?line+' '+word:word;if(line&&g.measureText(probe).width>max){out.push(line);line=word}else line=probe;if(g.measureText(line).width>max){let chunk='';for(const ch of Array.from(line)){if(chunk&&g.measureText(chunk+ch).width>max){out.push(chunk);chunk=''}chunk+=ch}line=chunk}}out.push(line)}return out}
 // Fit the requested questions and answer lines on the assigned A4 side before drawing.
 const sideRows=model.rows.filter(r=>r.page===page),available=FOOT-30-y;
 function layout(scale){
  return sideRows.map(q=>{
   const objective=model.title!=='FRIDAY TEST'&&q.number<=5,bodySize=Math.round((objective?23:27)*scale),captionSize=Math.round((objective?26:30)*scale);
   g.font=bodySize+'px Arial, sans-serif';const lines=q.imageOnly&&q.image?[]:wrap(q.text,MAX);
   const captionStep=Math.round((objective?32:37)*scale),step=Math.round((objective?27:35)*scale),answerStep=Math.round((objective?32:38)*scale),gap=Math.round((objective?15:25)*scale),image=q.image?ppSmartImageGeometry(q,scale):{height:0,width:0,entry:null};
   return {q,lines,bodySize,captionSize,captionStep,step,answerStep,gap,image,height:captionStep+step*lines.length+answerStep*q.lines+gap+(image.height?image.height+12:0)};
  });
 }
 let fitted=layout(1),scale=1;
 // Compact spacing and text proportionally only when required. Keep answers and their exact number of lines.
 for(let n=1;n<=12&&fitted.reduce((sum,r)=>sum+r.height,0)>available;n++){scale=1-n*.02;fitted=layout(scale)}
 overflow=fitted.reduce((sum,r)=>sum+r.height,0)>available;
 for(const r of fitted){
  const {q,lines,bodySize,captionSize,captionStep,step,answerStep,gap,image}=r;
  if(y>=FOOT-30)break;
  const caption='Q'+q.number+'. '+(model.title==='FRIDAY TEST'?q.book:q.type);
  text(caption,M,y,captionSize,true,'left','#102e50',MAX-100);text('['+q.marks+']',W-M,y,Math.min(26,captionSize),true,'right');y+=captionStep;
  g.font=bodySize+'px Arial, sans-serif';
  for(const z of lines){if(y>=FOOT-24)break;const rtl=/[\u0600-\u06ff]/.test(z);g.textAlign=rtl?'right':'left';g.direction=rtl?'rtl':'ltr';g.fillStyle='#1c2228';g.fillText(z,rtl?W-M:M,y,MAX);y+=step}
  if(image.height){if(image.entry?.ready)g.drawImage(image.entry.image,(W-image.width)/2,y,image.width,image.height);else text('Diagram loading…',W/2,y+24,22,false,'center');y+=image.height+12}
  for(let i=0;i<q.lines;i++){y+=answerStep;if(y>=FOOT-24)break;g.strokeStyle='#a3aab3';g.lineWidth=1;g.beginPath();g.moveTo(M,y);g.lineTo(W-M,y);g.stroke()}y+=gap;
 }
 g.strokeStyle='#a4adbb';g.beginPath();g.moveTo(M,FOOT);g.lineTo(W-M,FOOT);g.stroke();text('Page '+page+' of 2 · '+(page===1?'FRONT':'BACK')+' · TOSS',W/2,1722,22,false,'center','#526273');
 return {url:c.toDataURL('image/jpeg',.94),overflow,scale};
}
function ppPreview(p){
 if(typeof document.createElement!=='function')return {html:'<div class="pp-preview">Page 1 · Front — Page 2 · Back · A4</div>',overflow:false};
 ppSmartPreviewImages(p);const m=ppModel(p),pages=[1,2].map(i=>ppCanvas(m,i));
 return {pages,overflow:pages.some(v=>v.overflow),html:'<div class="pp-preview">'+pages.map((v,i)=>'<figure><figcaption>A4 · Page '+(i+1)+' — '+(i?'Back':'Front')+'</figcaption><img src="'+v.url+'" alt="A4 paper page '+(i+1)+'"></figure>').join('')+'</div>'};
}
function ppRender(x,ctx,canEdit){
 const p=ppState(x,ctx),{ui,books,dates,friday,book,row,bank,selected}=p,disabled=canEdit?'':' disabled',ro=canEdit?'':' readonly';
 if(!books.length)return '<p class="empty">Set class books and subjects in Session Settings first.</p>';
 if(friday&&!dates.length)return '<p class="empty">No Friday Test dates are available in this term. Check the Session Calendar.</p>';
 const type=p.type,lines=selected?.lines??row?.lines??(friday?6:ui.slot>=8?5:ui.slot>=5?3:0),marks=selected?.marks??row?.marks??ppDefaultMarks(p.maximum,p.count,p.slot),page=row?.page??(friday?(p.index<Math.ceil(books.length/2)?1:2):(ui.slot<5?1:2)),value=selected?.text??row?.text??'';
 const button=(action,value,label,active=false)=>'<button type="button" data-pp-action="'+action+'" data-pp-value="'+esc(value)+'" aria-pressed="'+active+'" class="'+(active?'primary':'')+'">'+esc(label)+'</button>';
 const action=(name,label,lock=false)=>'<button type="button" data-pp-action="'+name+'" '+(lock?disabled:'')+'>'+esc(label)+'</button>';
 const diagram=ppSmartValidImage(selected?selected.image:row?.image)?(selected?selected.image:row?.image):'',summary=ppStatus(p),preview=ppPreview(p),saved=p.draft.saved&&!p.draft.dirty,term=advanceExamLabels[advanceExamTerm]||'Term '+(advanceExamTerm+1);
 const dateForm=friday?'<label>Friday Test Date<select data-pp-change="date">'+dates.map((d,i)=>ppOpt(d,'Test '+(i+1)+' · '+d,d===ui.date)).join('')+'</select></label>':'';
 const bookList='<div class="pp-book-grid">'+books.map(b=>button('book',b.id,b.name,b.id===ui.book)).join('')+'</div>';
 const slotForm=friday?'<p>One question per book · Q'+(p.index+1)+'</p>':'<label>Question number<select data-pp-change="slot">'+ppTypes.map((t,i)=>ppOpt(i,'Q'+(i+1)+' · '+t,i===ui.slot)).join('')+'</select></label>';
 const bankSelect='<label>Saved question bank<select data-pp-change="bank">'+ppOpt('','New / custom question',!ui.bank)+bank.map((q,i)=>ppOpt(q.id,'Q'+(i+1)+' · '+q.text.replace(/\s+/g,' ').slice(0,90),q.id===ui.bank)).join('')+'</select></label>';
 return '<section class="pp-builder" data-pp-root><header class="pp-heading"><h3>'+esc(friday?'Friday Test Paper':'Exam Paper')+'</h3><small>'+esc(term+' · '+ctx.c.name+' · '+ctx.students.length+' students')+'</small></header>'+
 '<div class="pp-card"><h4>1 · Books &amp; chapters</h4>'+dateForm+bookList+slotForm+'<label>Chapter number<input data-pp-change="chapter" type="number" min="1" max="999" step="1" value="'+ui.chapter+'"></label>'+'</div>'+(canEdit?ppSmartCard(p):'')+'<details class="pp-card pp-manual-editor" '+(!canEdit||p.ui.bank||p.ui.edit?'open':'')+'><summary><b>Manual Paper Editor / دستی سوال</b></summary>'+bankSelect+
 '<label>Question text<textarea data-pp-text rows="5" maxlength="2400" dir="auto" placeholder="'+esc(friday?'Enter or select a question from this book':ui.slot<5?'Enter five items, one per line':'Enter the question')+'"'+ro+'>'+esc(value)+'</textarea></label>'+(diagram?'<div class="pp-smart-diagram"><img data-pp-question-image class="pp-smart-figure" src="'+esc(diagram)+'" alt="Exercise diagram">'+(canEdit?'<button type="button" data-pp-action="smart-clear-picked-image">Remove diagram from question</button>':'')+'</div>':'')+
 '<div class="pp-controls"><label>Answer lines<input data-pp-lines type="number" min="0" max="20" step="1" value="'+lines+'"'+ro+'></label><label>Marks<input data-pp-marks type="number" min="0" max="1000" step="0.01" value="'+marks+'"'+ro+'></label><label>Page<select data-pp-page'+disabled+'>'+ppOpt(1,'1 · Front',page===1)+ppOpt(2,'2 · Back',page===2)+'</select></label></div>'+
 (canEdit?'<div class="pp-actions">'+action('new','New question')+action('bank-save',selected?'Update question bank':'Save to question bank')+action('add','Add / update paper question')+'</div>':'<p class="muted">View only</p>')+'</details>'+
 '<div class="pp-card"><h4>2 · Selected paper questions</h4><small>'+summary.rows.length+' / '+p.count+' questions · '+summary.sum+' / '+p.maximum+' marks · '+(saved?'Saved':p.draft.dirty?'Unsaved changes':'Draft')+'</small>'+
 (summary.rows.length?summary.rows.map(r=>'<div class="pp-row"><div><b>Q'+(friday?books.findIndex(b=>b.id===r.subject)+1:Number(r.key)+1)+'. '+esc(friday?books.find(b=>b.id===r.subject)?.name||r.subject:r.type)+'</b><small>'+esc(r.text.replace(/\s+/g,' ').slice(0,125))+' · P'+r.page+' · '+r.lines+' lines · '+r.marks+' marks</small></div>'+button('edit',r.key,'Edit')+(canEdit?button('remove',r.key,'Remove'):'')+'</div>').join(''):'<p class="empty">Add questions from the selected book and chapter.</p>')+
 (canEdit?'<div class="pp-actions">'+action('save','Save paper')+'</div>':'')+'<p class="pp-status" data-pp-status role="status">'+(preview.overflow?'Paper exceeds the two-page A4 limit. Reduce lines or move questions.':summary.complete?'Paper questions and total marks are complete.':'Complete all '+p.count+' questions and '+p.maximum+' marks before printing.')+'</p></div>'+
 '<div class="pp-card"><h4>3 · Two editable A4 pages · Preview</h4>'+preview.html+'<div class="pp-actions">'+ppDownloadLinks(p,preview)+action('print','Print class · Front & Back')+'</div><p class="pp-download-status" data-pp-download-status role="status" aria-live="polite">'+(preview.overflow?'A page is too full even after auto-fit. Move a question to the other side or reduce answer lines.':'Download one PDF containing both A4 pages for every active student in this class.')+'</p><small>Two pages per enrolled student; select A4 and double-sided (long edge) in the printer dialog. Student name and roll number are printed automatically.</small></div></section>';
}
function ppReadQuestion(p,host){
 const text=host.querySelector('[data-pp-text]').value.trim(),lines=Number(host.querySelector('[data-pp-lines]').value),marks=Number(host.querySelector('[data-pp-marks]').value),page=Number(host.querySelector('[data-pp-page]').value);
 if(!text||text.length>2400)throw Error('Enter a question of up to 2400 characters.');
 if(!p.friday&&p.ui.slot<5&&text.split('\n').filter(v=>v.trim()).length!==5)throw Error('Enter exactly five items, one per line, for this objective section.');
 if(!Number.isInteger(lines)||lines<0||lines>20||!Number.isFinite(marks)||marks<0||marks>p.maximum||![1,2].includes(page))throw Error('Check answer lines, marks and page.');
 const image=host.querySelector('[data-pp-question-image]')?.getAttribute('src');if(image&&(!ppSmartValidImage(image)||!p.friday&&p.ui.slot<5))throw Error('Use a valid diagram for a subjective question.');return {key:p.rowKey,subject:p.ui.book,chapter:p.ui.chapter,type:p.type,text,lines,marks:Math.round(marks*100)/100,page,...(image?{image,...(((p.selected?.image===image&&p.selected.imageOnly)||(p.row?.image===image&&p.row.imageOnly))?{imageOnly:true}:{})}:{})};
}
async function ppPersist(x,next){
 if(!ppCanWrite(x))throw Error('You do not have permission to save this paper.');
 if(ppBusy)throw Error('A paper save is already in progress.');
 ppBusy=true;const before=x.tossPaperBuilder;x.tossPaperBuilder=next;
 try{if(!save()){if(before===undefined)delete x.tossPaperBuilder;else x.tossPaperBuilder=before;throw Error('Could not queue the paper save.')}await BOOT.flush()}
 finally{ppBusy=false}
}
function ppMessage(host,t){const node=host?.querySelector('[data-pp-status]');if(node)node.textContent=t;else if(typeof toast==='function')toast(t)}
let ppDownloadUrls=[];
function ppFileName(p){const term=advanceExamLabels[advanceExamTerm]||'Term-'+(advanceExamTerm+1);return ('TOSS-'+p.ctx.c.name+'-'+term+'-'+(p.friday?'Friday-Test-'+p.ui.date:'Exam-'+p.book.name)+'-Class.pdf').replace(/[^\p{L}\p{N}_.-]/gu,'_')}
function ppJpegBytes(data){
 const prefix='data:image/jpeg;base64,';
 if(typeof data!=='string'||!data.startsWith(prefix))throw Error('The paper image is unavailable.');
 const raw=atob(data.slice(prefix.length)),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return bytes;
}
function ppOutputMessage(host,t){const n=host?.querySelector('[data-pp-download-status]');if(n)n.textContent=t;else ppMessage(host,t)}
const ppDownloadCache='toss-paper-download-v1',ppDownloadPrefix='/__toss-paper-download/';
async function ppPrepareDownload(blob,filename,token){
 try{
  if(typeof caches==='undefined'||!navigator.serviceWorker?.controller)return;
  const cache=await caches.open(ppDownloadCache),now=Date.now();
  // Only this browser has the file bytes; do not send papers to the server.
  for(const req of await cache.keys()){const prior=await cache.match(req);if(!prior||Number(prior.headers.get('X-TOSS-Paper-Expires')||0)<=now)await cache.delete(req)}
  const path=ppDownloadPrefix+token+'/'+encodeURIComponent(filename),expiry=now+15*60*1000;
  const headers={'Content-Type':blob.type,'Content-Disposition':'attachment; filename="'+filename.replace(/[^A-Za-z0-9_.-]/g,'_')+'"; filename*=UTF-8'+String.fromCharCode(39,39)+encodeURIComponent(filename),'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-TOSS-Paper-Download':'1','X-TOSS-Paper-Expires':String(expiry)};
  await cache.put(path,new Response(blob,{headers}));
  // Confirm the installed worker is serving this exact file before using the HTTPS link.
  const check=await fetch(path,{method:'HEAD',cache:'no-store',credentials:'same-origin',...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(3500)}:{})});
  if(!check.ok||check.headers.get('X-TOSS-Paper-Download')!=='1'||check.headers.get('Content-Type')!==blob.type)return '';
  return path;
 }catch(_){return ''}
}
function ppDownloadLinks(p,preview){
 const old=ppDownloadUrls;ppDownloadUrls=[];
 if(old.length&&typeof setTimeout==='function')setTimeout(()=>old.forEach(u=>URL.revokeObjectURL(u)),120000);
 const disabled=preview.overflow||!p.ctx.students.length;
 return '<button type="button" data-pp-action="pdf" class="primary"'+(disabled?' disabled':'')+'>Download Class PDF</button>';
}
// Create a single standard A4 PDF, two consecutive pages per active pupil in roll order.
async function ppClassPdf(p,progress=()=>{}){
 if(!p.ctx.students.length)throw Error('There are no active students in this class.');
 const models=p.ctx.students.map(st=>ppModel(p,st)),count=models.length*2;const imageRows=models[0]?.rows||[];if(imageRows.some(q=>q.image))await ppSmartReadyImages(imageRows);
 const encoder=new TextEncoder(),chunks=[],offsets=[0];let size=0;
 const write=value=>{const bytes=typeof value==='string'?encoder.encode(value):value;chunks.push(bytes);size+=bytes.length};
 const obj=(n,fn)=>{offsets[n]=size;write(n+' 0 obj\n');fn();write('\nendobj\n')};
 write('%PDF-1.4\n');obj(1,()=>write('<< /Type /Catalog /Pages 2 0 R >>'));
 obj(2,()=>write('<< /Type /Pages /Count '+count+' /Kids ['+Array.from({length:count},(_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>'));
 let i=0;
 for(const model of models){
  for(const side of [1,2]){
   const page=ppCanvas(model,side);if(page.overflow)throw Error('A page exceeds A4. Move a question or reduce answer lines.');
   const jpeg=ppJpegBytes(page.url),n=3+i*3;
   obj(n,()=>write('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>'));
   obj(n+1,()=>{write('<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');write(jpeg);write('\nendstream')});
   const cmd='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n';obj(n+2,()=>write('<< /Length '+cmd.length+' >>\nstream\n'+cmd+'endstream'));i++;
  }
  progress(i,count);
  // Allow Android to update the progress label while building larger classes.
  if(i%6===0&&i<count)await new Promise(resolve=>setTimeout(resolve,0));
 }
 const start=size;write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(let j=1;j<offsets.length;j++)write(String(offsets[j]).padStart(10,'0')+' 00000 n \n');
 write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
async function ppDownloadClassPdf(p,host,button){
 if(ppBusy)return;ppBusy=true;button.disabled=true;
 const filename=ppFileName(p),students=p.ctx.students.length;
 try{
  ppOutputMessage(host,'Preparing '+students+' student papers ('+(students*2)+' A4 pages)…');
  const blob=await ppClassPdf(p,(done,total)=>ppOutputMessage(host,'Preparing PDF · '+done+' / '+total+' pages…'));
  if(!button.isConnected)return;
  const token=typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'?crypto.randomUUID():'';
  const attachment=token?await ppPrepareDownload(blob,filename,token):'';
  if(!button.isConnected)return;
  const link=document.createElement('a');link.className='pp-download-link primary';link.dataset.ppDownload='pdf';link.textContent='Download Class PDF';
  if(attachment){link.href=attachment;link.dataset.ppDownloadReady='https'}
  else{const url=URL.createObjectURL(blob);ppDownloadUrls.push(url);link.href=url;link.download=filename;link.dataset.ppDownloadReady='blob'}
  link.title=students+' students · '+students*2+' A4 pages';button.replaceWith(link);
  ppOutputMessage(host,'PDF ready · '+students+' students · '+students*2+' A4 pages. Tap Download Class PDF again if your mobile browser does not start it automatically.');
  link.click();
 }finally{ppBusy=false;if(button.isConnected)button.disabled=false}
}
async function ppPrint(p){
 const complete=ppStatus(p);if(!p.draft.saved||p.draft.dirty)throw Error('Save this paper before printing class copies.');
 if(!complete.complete)throw Error('Complete all required questions and total marks first.');
 if(!p.ctx.students.length)throw Error('No active students in this class.');
 await ppSmartReadyImages(p.draft.rows);
 for(const i of [1,2])if(ppCanvas(ppModel(p),i).overflow)throw Error('Paper exceeds A4. Adjust the questions first.');
 const w=window.open('','_blank');if(!w)throw Error('Allow pop-ups for the print preview.');w.opener=null;
 try{
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Class paper printing</title><style>@page{size:A4;margin:0}html,body{margin:0;background:white}img{display:block;width:210mm;height:297mm;object-fit:contain;break-after:page;page-break-after:always}img:last-child{break-after:auto;page-break-after:auto}</style></head><body>');
  for(const st of p.ctx.students){const m=ppModel(p,st);for(const i of [1,2]){const page=ppCanvas(m,i);if(page.overflow)throw Error('Paper exceeds A4.');w.document.write('<img src="'+page.url+'" alt="Roll '+esc(st.roll)+' page '+i+'">')}if(w.closed)return}
  w.document.write('</body></html>');w.document.close();await Promise.all([...w.document.images].map(i=>i.decode()));w.focus();w.print();
 }catch(e){w.close();throw e}
}
document.addEventListener('change',e=>{
 const n=e.target.closest?.('[data-pp-change]');if(!n||!ppModes.includes(advanceExamMode)||!allowed(26)||advanceExamStage!==3||ppBusy)return;
 const x=current();if(!x)return;const ctx=advanceExamContext(x),p=ppState(x,ctx),k=n.dataset.ppChange,v=n.value;
 if(k==='date'&&p.dates.includes(v))p.ui.date=v;
 else if(k==='slot'&&!p.friday&&Number.isInteger(Number(v))&&Number(v)>=0&&Number(v)<10)p.ui.slot=Number(v);
 else if(k==='chapter')p.ui.chapter=Math.max(1,Math.min(999,Math.trunc(Number(v)||1)));
 else if(k==='bank'){p.ui.bank=p.bank.some(q=>q.id===v)?v:'';render();return}
 else return;
 p.ui.bank='';render();
},true);
document.addEventListener('click',async e=>{
 const link=e.target.closest?.('[data-pp-download]');if(link){if(!ppModes.includes(advanceExamMode)||!allowed(26)||advanceExamStage!==3){e.preventDefault();return;}ppOutputMessage(link.closest('[data-pp-root]'),'Class PDF download requested. Check Downloads.');return}
 const b=e.target.closest?.('[data-pp-action]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 if(!ppModes.includes(advanceExamMode)||!allowed(26)||advanceExamStage!==3||ppBusy)return;
 const x=current(),host=b.closest('[data-pp-root]');if(!x||!host)return;const p=ppState(x,advanceExamContext(x)),k=b.dataset.ppAction,v=b.dataset.ppValue;
 try{
  if(k==='book'){if(p.books.some(q=>q.id===v)){p.ui.book=v;p.ui.bank='';p.ui.chapter=1;p.ui.slot=0;p.ui.edit='';render()}return}
  if(k==='edit'){const q=p.draft.rows.find(r=>r.key===v);if(q){p.ui.book=q.subject;p.ui.chapter=q.chapter;p.ui.slot=p.friday?0:Number(q.key);p.ui.bank='';p.ui.edit='1';render()}return}
  if(k==='pdf'){await ppDownloadClassPdf(p,host,b);return}
  if(k==='print'){await ppPrint(p);return}
  if(!ppCanWrite(x))throw Error('You do not have permission to edit this paper.');
  if(k==='smart-clear-picked-image'){host.querySelector('.pp-smart-diagram')?.remove();return}
  if(k.startsWith('smart-')){await ppSmartAction(p,host,k,v,b);return}
  if(k==='new'){host.querySelector('.pp-smart-diagram')?.remove();p.ui.bank='';host.querySelector('[data-pp-change=bank]').value='';host.querySelector('[data-pp-text]').value='';host.querySelector('[data-pp-text]').focus();return}
  if(k==='remove'){p.draft.rows=p.draft.rows.filter(r=>r.key!==v);p.draft.dirty=true;p.ui.bank='';render();return}
  if(k==='add'){const q=ppReadQuestion(p,host);p.draft.rows=p.draft.rows.filter(r=>r.key!==q.key).concat(q);p.draft.dirty=true;p.ui.bank='';render();return}
  if(k==='bank-save'){const q=ppReadQuestion(p,host),id=p.selected?.id||('q-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));const record={id,classId:p.ctx.c.id,term:advanceExamTerm,subject:q.subject,chapter:q.chapter,type:q.type,text:q.text,lines:q.lines,marks:q.marks,...(q.image?{image:q.image,...(q.imageOnly?{imageOnly:true}:{})}:{})};
   const bank=p.store.bank.filter(r=>r.id!==id).concat(record);await ppPersist(x,{...p.store,bank});p.ui.bank=id;render();toast('Question bank saved.');return}
  if(k==='save'){const next={...p.store,papers:{...p.store.papers,[p.key]:{rows:ppClone(p.draft.rows),updatedAt:new Date().toISOString()}}};await ppPersist(x,next);p.draft.saved=true;p.draft.dirty=false;render();toast('Paper saved.');return}
 }catch(err){if(k==='print'||k==='pdf')ppOutputMessage(host,err.message||String(err));else if(k.startsWith('smart-')){ppSmartMessage(p,host,err.message||String(err));toast(err.message||String(err))}else ppMessage(host,err.message||String(err))}
},true);
/* Smart question bank: on-device OCR, editable review and scoped auto-fill. */
const ppSmartTypes=['Book question',...new Set(ppTypes)];
const ppSmartDrafts=new Map();let ppSmartEnginePromise=null,ppSmartScanBusy=false,ppSmartImageBusy=false;
const ppSmartNormalize=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
function ppSmartScope(p){return p.smartScope||ppKey(p.x.id,p.ctx.c.id,advanceExamTerm,p.ui.book,p.ui.chapter)}
function ppSmartLanguage(p){const v=String(p.book?.name||'')+' '+String(p.book?.id||'');return /[\u0600-\u06ff]|urdu|islamiat|islamiyat|islamic|arabic|quran/i.test(v)?'urd':'eng'}
function ppSmartDraft(p){const key=ppSmartScope(p);if(!ppSmartDrafts.has(key))ppSmartDrafts.set(key,{raw:'',rows:[],language:ppSmartLanguage(p),open:true,status:'',from:1,to:999,sources:[],page:0,crop:[0,100,0,100]});return ppSmartDrafts.get(key)}
function ppSmartHeading(line){
 const s=line.toLowerCase().replace(/^\s*(?:q(?:uestion)?\.?\s*)?[0-9۰-۹٠-٩]+\s*[.):\-،۔]?\s*/i,'').trim();
 if(/^(?:multiple choice|mcq|choose the correct|select the correct|کثیر الانتخابی|درست جواب کا انتخاب)/i.test(s))return 'MCQs';
 if(/^(?:fill in (?:the )?blanks?|complete the sentences|خالی جگہ|خالی مقامات)/i.test(s))return 'Fill in the blanks';
 if(/^(?:tick|check the correct|صحیح(?: جواب)? پر نشان|درست(?: جواب)? پر نشان)/i.test(s))return 'Tick the correct answer';
 if(/^(?:true\s*(?:or|\/|and|&)?\s*false|صحیح\s*(?:یا|اور|\/)\s*غلط|درست\s*(?:یا|اور|\/)\s*غلط)/i.test(s))return 'True / False';
 if(/^(?:match (?:the )?(?:columns|following)|ملائیں|جوڑ ملائیں|کالم ملائیں)/i.test(s))return 'Match columns';
 if(/^(?:short questions?|answer (?:the following questions|briefly)|مختصر سوال|مختصر جواب|مندرجہ ذیل سوالات)/i.test(s))return 'Short question';
 if(/^(?:long questions?|answer in detail|تفصیلی سوال|تفصیلی جواب)/i.test(s))return 'Long question';
 return '';
}
function ppSmartSplit(raw,friday=false){
 const result=[];let type='',current=null,exercise=false;
 const command=/^(?:what|where|when|why|who|which|how|write|name|draw|define|explain|describe|list|give|solve|calculate|find|complete|circle|colour|color|read|tell|identify|count|choose|answer|compare|make|show|کیا|کیوں|کون|کہاں|کیسے|لکھیں|بتائیں|بنائیں|حل کریں|نام لکھیں|تعریف)/i;
 const number=/^\s*(?:(?:q(?:uestion)?\.?|سوال(?:\s*نمبر)?)\s*)?(?:\(?[0-9۰-۹٠-٩]{1,3}\s*[.)\-:۔،]|[ivxIVX]{1,5}[.)]|[•●▪])\s*(.+)$/i;
 const finish=()=>{if(current){const text=current.text.trim();if(text)result.push({text,type:current.type||'Short question',include:true});current=null}};
 // Recognise more than one numbered item on an OCR line without splitting decimals or options.
 const lines=String(raw||'').replace(/\r/g,'').split('\n').flatMap(line=>line.split(/\s{2,}(?=(?:Q\s*)?[0-9۰-۹٠-٩]{1,2}[.)۔]\s+\S)/i));
 const hasExercise=lines.some(v=>/^(?:exercise|activities|questions?|مشق|سوالات)\s*[:.\-0-9۰-۹]*$/i.test(v.trim())||ppSmartHeading(v.trim()));
 for(let line of lines){line=line.trim();if(!line){continue}
  if(/^(?:page\s*[0-9۰-۹]+|[0-9۰-۹]+|صفحہ\s*[0-9۰-۹]+|chapter\s+\d+\s*|unit\s+\d+\s*)$/i.test(line))continue;
  if(/^(?:exercise|activities|questions?|مشق|سوالات)\s*[:.\-0-9۰-۹]*$/i.test(line)){finish();exercise=true;type='';continue}
  const heading=ppSmartHeading(line),numbered=line.match(number);
  if(heading&&!/[?؟]|_{2,}/.test(line)&&line.length<150&&!/\([a-d]\)/i.test(line)){finish();type=heading;exercise=true;continue}
  const option=/^\(?[a-dA-Dا-د][).]\s+/.test(line),body=(numbered?.[1]||line).trim();
  const question=command.test(body)||/[?؟]|_{2,}|\.{4,}/.test(body);
  if(!exercise&&hasExercise&&!numbered&&!question){continue}
  const inferred=type||(/_{2,}|\.{4,}/.test(body)?'Fill in the blanks':/\b(?:true|false)\b.*\b(?:true|false)\b/i.test(body)?'True / False':/\([a-d]\).*\([a-d]\)/i.test(body)?'MCQs':'Short question');
  if(option&&current&&['MCQs','Tick the correct answer'].includes(current.type)){current.text+='   '+line;continue}
  if(numbered||!current||question&&(/[?؟.]$/.test(current.text)||command.test(body))||(['Fill in the blanks','True / False','Match columns'].includes(inferred)&&question)){finish();current={text:body,type:inferred};continue}
  if(current)current.text+=' '+line;
 }
 finish();
 if(!result.length&&String(raw||'').trim())result.push({text:String(raw).trim().slice(0,2400),type:'Short question',include:true});
 if(result.length>150)throw Error('150 سے زیادہ سوالات ہیں۔ کم صفحات منتخب کریں۔');return result;
}
function ppSmartSaved(p){return ppStore(p.x).bank.filter(q=>q.classId===p.ctx.c.id&&q.term===advanceExamTerm&&q.subject===p.ui.book&&Number(q.chapter)===Number(p.ui.chapter))}
function ppSmartCard(p){
 const d=ppSmartDraft(p),saved=ppSmartSaved(p),n=d.rows.filter(r=>r.include).length,ready=!ppSmartScanBusy&&!ppSmartImageBusy,typeSelect=r=>ppSmartTypes.map(t=>ppOpt(t,t,t===r.type)).join('');
 const btn=(k,label,extra='')=>'<button type="button" data-pp-action="'+k+'" '+extra+'>'+label+'</button>';
 const save=btn('smart-save','✓ Save All Questions / سب محفوظ کریں','class="primary pp-easy-save" '+(!n||!ready?'disabled':''));
 const source=d.sources[d.page];
 const crop=source?'<details class="pp-easy-photo" '+(d.cropOpen?'open':'')+' data-smart-crop><summary>📷 اصل سوال کی تصویر / Use original photo instead</summary><p>سلائیڈر سے صرف ایک سوال کا حصہ منتخب کریں۔ پھر اسے جوں کا توں محفوظ کریں، یا صرف اسی حصے سے متن پڑھیں۔</p>'+
 (d.sources.length>1?'<label>Page<select data-smart-source>'+d.sources.map((q,i)=>ppOpt(i,'Page '+(i+1),i===d.page)).join('')+'</select></label>':'')+
 '<div class="pp-easy-source"><img src="'+esc(source.url)+'" alt="Selected book page"><div data-smart-crop-box style="top:'+d.crop[0]+'%;bottom:'+(100-d.crop[1])+'%;left:'+d.crop[2]+'%;right:'+(100-d.crop[3])+'%"></div></div>'+
 '<div class="pp-easy-sliders"><label>Top / اوپر<input type="range" min="0" max="99" value="'+d.crop[0]+'" data-smart-range="0"></label><label>Bottom / نیچے<input type="range" min="1" max="100" value="'+d.crop[1]+'" data-smart-range="1"></label><details><summary>Left / Right</summary><label>Left<input type="range" min="0" max="99" value="'+d.crop[2]+'" data-smart-range="2"></label><label>Right<input type="range" min="1" max="100" value="'+d.crop[3]+'" data-smart-range="3"></label></details></div>'+
 '<div class="pp-actions">'+btn('smart-crop-read','Read selected question',ready?'':'disabled')+btn('smart-crop-save','✓ Save selected photo / اصل تصویر محفوظ کریں','class="primary" '+(ready?'':'disabled'))+'</div><small>تصویر بطور ایک سوال محفوظ ہوگی۔ کتاب کے متن میں کوئی تبدیلی نہیں ہوگی۔</small></details>':'';
 return '<section class="pp-card pp-smart pp-easy-bank" data-pp-smart><h4>✦ Smart Question Bank</h4><div class="pp-easy-context">'+esc(p.book?.name||'')+' · Chapter '+p.ui.chapter+' · '+esc(advanceExamLabels[advanceExamTerm]||'Term '+(advanceExamTerm+1))+'<b>✓ محفوظ سوالات / Saved: '+saved.length+'</b></div>'+
 '<h5>1 · کتاب کی تصویر منتخب کریں / Select book page</h5><div class="pp-smart-files">'+
 '<label class="pp-smart-file pp-easy-file">📁 Photos / PDF<input data-smart-files type="file" accept="image/*,application/pdf,.pdf" multiple '+(ready?'':'disabled')+'></label><label class="pp-smart-file pp-easy-file">📷 Camera<input data-smart-camera type="file" accept="image/*" capture="environment" '+(ready?'':'disabled')+'></label></div>'+
 '<label class="pp-easy-language">Language / زبان<select data-smart-lang>'+ppOpt('eng','English',d.language==='eng')+ppOpt('urd','Urdu / اردو',d.language==='urd')+ppOpt('eng+urd','English + Urdu',d.language==='eng+urd')+'</select></label>'+
 '<p class="pp-easy-status" role="status" aria-live="polite" data-smart-status>'+esc(d.status||'تصویر منتخب کرتے ہی اسکین شروع ہوگا۔ Select a clear exercise photo.')+'</p>'+
 (ppSmartScanBusy?'<progress class="pp-easy-progress"></progress>':'')+crop+
 '<h5 data-smart-review-title>2 · Questions / سوالات ('+d.rows.length+')</h5>'+
 (d.rows.length?'<p>'+n+' منتخب · غلط متن کو درست کریں، پھر سب محفوظ کریں۔</p>'+save+d.rows.map((r,i)=>'<article class="pp-smart-review"><div class="pp-easy-row-head"><label class="pp-smart-check"><input type="checkbox" data-smart-include="'+i+'" '+(r.include?'checked':'')+'> Q'+(i+1)+'</label>'+btn('smart-remove','× Remove','data-pp-value="'+i+'"')+'</div><textarea rows="3" dir="auto" maxlength="2400" aria-label="Question text" data-smart-text="'+i+'">'+esc(r.text)+'</textarea><label>Question type<select aria-label="Question type" data-smart-type="'+i+'">'+typeSelect(r)+'</select></label>'+(r.image?'<img class="pp-smart-figure" src="'+esc(r.image)+'" alt="Question image">'+btn('smart-remove-image','Remove image','data-pp-value="'+i+'"'):'')+'<details><summary>Attach diagram (optional)</summary><input type="file" accept="image/*" data-smart-image="'+i+'"></details></article>').join('')+save:'<p class="muted">سوالات یہاں خود ظاہر ہوں گے۔ اسکین غلط ہو تو اصل تصویر استعمال کریں۔</p>')+
 '<details class="pp-easy-advanced"><summary>Manual text / Advanced options</summary><label>Recognised text<textarea rows="5" dir="auto" data-smart-raw>'+esc(d.raw)+'</textarea></label><div class="pp-actions">'+btn('smart-split','Split text')+btn('smart-row','+ Add typed question')+(d.sources.length?btn('smart-scan','Scan again',ready?'':'disabled'):'')+'</div></details>'+
 '<h5>3 · محفوظ سوالات / Saved questions ('+saved.length+')</h5>'+
 (saved.length?'<details class="pp-easy-saved" '+(d.savedOpen?'open':'')+' data-smart-saved><summary>✓ View saved questions</summary>'+saved.map((q,i)=>'<div class="pp-easy-saved-card"><small>'+esc(q.type)+'</small><b dir="auto">'+esc(q.text)+'</b>'+(q.image?'<img class="pp-smart-figure" src="'+esc(q.image)+'" alt="Saved question image">':'')+(p.friday||!ppTypes.slice(0,5).includes(q.type)?btn('smart-use','Use in paper','data-pp-value="'+esc(q.id)+'"'):'<small>Auto Generate combines five saved objective items.</small>')+'</div>').join('')+'</details>':'<p class="muted">ابھی اس چیپٹر میں سوالات محفوظ نہیں ہیں۔</p>')+
 '<details class="pp-easy-advanced"><summary>Chapter range (optional)</summary><div class="pp-smart-range"><label>From chapter<input type="number" min="1" max="999" data-smart-from value="'+d.from+'"></label><label>To chapter<input type="number" min="1" max="999" data-smart-to value="'+d.to+'"></label></div></details><button type="button" class="primary pp-easy-save" data-pp-action="smart-generate" '+(!saved.length&&!ppStore(p.x).bank.some(q=>q.classId===p.ctx.c.id&&q.term===advanceExamTerm)?'disabled':'')+'>✦ Auto Generate Paper / پیپر بنائیں</button></section>';
}
function ppSmartAutoPanel(p){return '<div class="pp-card pp-smart-auto"><h4>✦ Automatic Paper</h4><p>Fill empty questions from the saved bank for this class and term. Existing questions are kept. Friday Test uses all books; Exam Paper uses the selected book.</p><div class="pp-smart-range"><label>From chapter<input type="number" min="1" max="999" data-smart-from value="1"></label><label>To chapter<input type="number" min="1" max="999" data-smart-to value="999"></label></div><button class="primary" type="button" data-pp-action="smart-generate">Auto Generate Paper</button><small>Review the generated questions, marks, pages and answer lines before saving.</small></div>'}
function ppSmartMessage(p,host,message){const d=ppSmartDraft(p);d.status=message;const n=host?.querySelector('[data-smart-status]');if(n)n.textContent=message}
function ppSmartActive(p){const x=current();if(!x||x.id!==p.x.id||!ppModes.includes(advanceExamMode)||advanceExamStage!==3||!ppCanWrite(x))return false;return ppSmartScope(ppState(x,advanceExamContext(x)))===ppSmartScope(p)}
function ppSmartReadReview(p,host){
 const d=ppSmartDraft(p);const raw=host.querySelector('[data-smart-raw]');if(raw)d.raw=raw.value;
 const lang=host.querySelector('[data-smart-lang]');if(lang)d.language=['eng','urd','eng+urd'].includes(lang.value)?lang.value:'eng+urd';
 for(let i=0;i<d.rows.length;i++){const r=d.rows[i],t=host.querySelector('[data-smart-text="'+i+'"]'),kind=host.querySelector('[data-smart-type="'+i+'"]'),c=host.querySelector('[data-smart-include="'+i+'"]');if(t)r.text=t.value;if(kind&&ppSmartTypes.includes(kind.value))r.type=kind.value;if(c)r.include=c.checked}
 return d;
}
function ppSmartRecords(p,d){
 const bank=ppStore(p.x).bank.slice(),key=r=>ppKey(r.classId,r.term,r.subject,r.chapter,r.type,ppSmartNormalize(r.text),r.image||''),seen=new Set(bank.map(key));let added=0,duplicates=0;
 for(const r of d.rows.filter(r=>r.include)){
  const text=String(r.text||'').trim();if(!text||text.length>2400||!ppSmartTypes.includes(r.type))throw Error('Check each included question: valid type and 1–2400 characters required.');
  const objective=ppTypes.slice(0,5).includes(r.type);if(r.image&&objective)throw Error('Use a Book, Short or Long question for a diagram. Objective sections contain five text items.');if(r.image&&!ppSmartValidImage(r.image))throw Error('Invalid diagram. Attach it again.');
  const item={id:'q-'+(typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)),classId:p.ctx.c.id,term:advanceExamTerm,subject:p.ui.book,chapter:p.ui.chapter,type:r.type,text,lines:objective?0:r.type==='Long question'?5:r.type==='Short question'?3:6,marks:ppDefaultMarks(p.maximum,p.count,p.slot),...(r.image?{image:r.image,...(r.imageOnly?{imageOnly:true}:{})}:{})};
  const k=key(item);if(seen.has(k)){duplicates++;continue}seen.add(k);bank.push(item);added++;
 }
 return {bank,added,duplicates};
}
function ppSmartAutoRows(p,from,to,term=advanceExamTerm){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to>999||from>to)throw Error('Enter a valid chapter range.');
 const scope=ppStore(p.x).bank.filter(q=>q.classId===p.ctx.c.id&&q.term===term&&Number(q.chapter)>=from&&Number(q.chapter)<=to&&q.text?.trim()&&q.text.length<=2400);
 const identity=r=>r.imageOnly&&r.image?'photo:'+r.image:ppSmartNormalize(r.text),existing=p.draft.rows.slice(),keys=new Set(existing.map(r=>r.key)),used=new Set(existing.flatMap(r=>r.imageOnly?[identity(r)]:[identity(r),...String(r.text).split('\n').map(ppSmartNormalize)])),missing=[],added=[];
 const slots=p.friday?p.books.map((b,i)=>({key:b.id,subject:b.id,type:'Book question',i,name:b.name})):ppTypes.map((type,i)=>({key:String(i),subject:p.ui.book,type,i,name:'Q'+(i+1)+' · '+type}));
 const remaining=slots.filter(s=>!keys.has(s.key)),sum=existing.reduce((n,r)=>n+Number(r.marks||0),0);
 if(sum>p.maximum+.005)throw Error('Existing questions exceed total marks. Correct marks before auto-generating.');
 const left=Math.max(0,Math.round((p.maximum-sum)*100)/100);
 const unique=list=>{const seen=new Set();return list.filter(r=>{const k=identity(r);if(!k||used.has(k)||seen.has(k))return false;seen.add(k);return true})};
 for(const [n,s] of remaining.entries()){
  let candidates=unique(scope.filter(q=>q.subject===s.subject&&(p.friday||q.type===s.type)&&((p.friday||s.i>=5)||!q.image)));
  // Prefer ordinary/subjective questions for Friday, and rotate across scheduled tests.
  if(p.friday){const preferred=candidates.filter(q=>['Book question','Short question','Long question'].includes(q.type));if(preferred.length)candidates=preferred;const index=Math.max(0,p.dates.indexOf(p.ui.date));if(candidates.length){const turn=index%candidates.length;candidates=candidates.slice(turn).concat(candidates.slice(0,turn))}}
  const objective=!p.friday&&s.i<5;let q=candidates[0],body=q?.text,chapter=q?.chapter;
  if(objective){
   const group=candidates.find(r=>String(r.text).split('\n').filter(v=>v.trim()).length===5&&!String(r.text).split('\n').some(v=>used.has(ppSmartNormalize(v))));
   if(group){q=group;body=group.text;chapter=group.chapter}
   else{const items=candidates.filter(r=>String(r.text).split('\n').filter(v=>v.trim()).length===1).slice(0,5);if(items.length===5){body=items.map(r=>r.text.trim()).join('\n');chapter=items[0].chapter;q=items[0]}else q=null}
  }
  if(!q||!body||body.length>2400){missing.push(s.name);continue}
  if(q.imageOnly&&q.image)used.add(identity(q));else{used.add(ppSmartNormalize(body));for(const line of body.split('\n'))used.add(ppSmartNormalize(line))}
  added.push({key:s.key,subject:s.subject,chapter,type:s.type,text:body,lines:p.friday?Math.max(0,Math.min(20,Number.isInteger(q.lines)&&q.lines>0?q.lines:6)):objective?0:s.i>=8?5:3,marks:ppDefaultMarks(left,remaining.length,n),page:p.friday?(s.i<Math.ceil(p.books.length/2)?1:2):s.i<5?1:2,...(ppSmartValidImage(q.image)?{image:q.image,...(q.imageOnly?{imageOnly:true}:{})}:{})});
 }
 return {rows:existing.concat(added),added:added.length,missing};
}
async function ppSmartEngine(){
 if(window.Tesseract?.createWorker)return window.Tesseract;
 if(!ppSmartEnginePromise)ppSmartEnginePromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/ocr/tesseract.min.js';script.onload=()=>window.Tesseract?.createWorker?resolve(window.Tesseract):reject(Error('OCR library did not initialise.'));script.onerror=()=>reject(Error('Could not load OCR. Check your internet connection and retry.'));document.head.append(script)}).catch(e=>{ppSmartEnginePromise=null;throw e});
 return ppSmartEnginePromise;
}
async function ppSmartRecognize(files,language,progress,onPdfPage){
 if(!files.length)throw Error('Choose book photos or a PDF first.');
 if(files.length>12||files.reduce((n,f)=>n+f.size,0)>30*1024*1024)throw Error('Choose at most 12 files and 30 MB in one batch.');
 const origin=location.origin+'/ocr/',langs=language==='eng+urd'?['eng','urd']:[language];let worker,pdfLib,pageCount=0,outputs=[];
 const getWorker=async()=>{if(!worker){const engine=await ppSmartEngine();worker=await engine.createWorker(langs,1,{workerPath:origin+'worker.min.js',corePath:origin+'core',langPath:origin+'lang',workerBlobURL:false,cachePath:'toss-easy-ocr-v2',logger:m=>progress((m.status||'Reading')+' '+Math.round((m.progress||0)*100)+'% · page '+Math.max(1,pageCount))})}return worker};
 const read=async canvas=>{
  const w=await getWorker();await w.setParameters({tessedit_pageseg_mode:'3',preserve_interword_spaces:'1'});const first=(await w.recognize(canvas)).data;let best=first;
  // Poorly recognised single exercises often work better as a uniform block.
  if((first.confidence||0)<62||String(first.text||'').trim().length<12){await w.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});const alt=(await w.recognize(canvas)).data;if(String(alt.text||'').trim().length>=Math.max(8,String(first.text||'').trim().length*.65)&&(alt.confidence||0)>=(first.confidence||0))best=alt}
  if(best.text?.trim())outputs.push(best.text.trim());
 };
 try{
  for(const file of files){
   if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
    pdfLib??=await import('/ocr/pdf.min.mjs');pdfLib.GlobalWorkerOptions.workerSrc=origin+'pdf.worker.min.mjs';
    const task=pdfLib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,standardFontDataUrl:origin+'standard_fonts/',cMapUrl:origin+'cmaps/',cMapPacked:true});
    try{const pdf=await task.promise;if(pdf.numPages+pageCount>12)throw Error('PDF would exceed 12 pages. Choose a smaller PDF.');for(let i=1;i<=pdf.numPages;i++){pageCount++;progress('Reading PDF · page '+pageCount);const pg=await pdf.getPage(i);let native='';
      try{const data=await pg.getTextContent();native=data.items.map(v=>typeof v.str==='string'?v.str+(v.hasEOL?'\n':' '):'').join('').trim()}catch(_){}
      const canUseText=native.replace(/[^\p{L}\p{N}]/gu,'').length>=12&&!/[\uFFFD\u0000]/.test(native);
      const original=pg.getViewport({scale:1}),view=pg.getViewport({scale:Math.min(3,2400/Math.max(original.width,original.height))}),c=document.createElement('canvas');c.width=Math.ceil(view.width);c.height=Math.ceil(view.height);
      try{if(onPdfPage||!canUseText){await pg.render({canvasContext:c.getContext('2d'),viewport:view}).promise;if(onPdfPage){const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.89));if(blob)onPdfPage(blob)}}if(canUseText)outputs.push(native);else await read(c)}finally{c.width=c.height=0;pg.cleanup()}
     }}finally{await task.destroy()}
   }else if(file.type.startsWith('image/')||/\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)){
    if(++pageCount>12)throw Error('Limit is 12 pages per scan.');const url=URL.createObjectURL(file),img=new Image(),c=document.createElement('canvas');
    try{img.src=url;await img.decode();const scale=Math.min(1.5,3000/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
     // Gentle grayscale/contrast normalization helps shadows and uneven paper while retaining fine strokes.
     const imgData=g.getImageData(0,0,c.width,c.height),pixels=imgData.data,hist=new Uint32Array(256);for(let i=0;i<pixels.length;i+=4){const value=Math.round(.299*pixels[i]+.587*pixels[i+1]+.114*pixels[i+2]);hist[value]++;pixels[i]=pixels[i+1]=pixels[i+2]=value}
     let lo=0,hi=255,acc=0,count=pixels.length/4;while(lo<254&&(acc+=hist[lo])<count*.015)lo++;acc=0;while(hi>1&&(acc+=hist[hi])<count*.015)hi--;
     if(hi-lo>45){for(let i=0;i<pixels.length;i+=4){const v=Math.max(0,Math.min(255,Math.round((pixels[i]-lo)*255/(hi-lo))));pixels[i]=pixels[i+1]=pixels[i+2]=v}}g.putImageData(imgData,0,0);await read(c)
    }finally{URL.revokeObjectURL(url);c.width=c.height=0}
   }else throw Error('Unsupported file. Select JPG, PNG, another common image, or PDF.');
  }
  const text=outputs.join('\n\n');if(!text.trim())throw Error('متن واضح نہیں ملا۔ اصل تصویر والا طریقہ استعمال کریں یا صاف تصویر لیں۔');
  if(text.length>60000)throw Error('Too much text for one review. Scan fewer pages.');return text;
 }finally{if(worker)await worker.terminate()}
}
function ppSmartCurrentHost(p){return ppSmartActive(p)?document.querySelector('[data-pp-root]'):null}
function ppSmartReviewScroll(p){if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>ppSmartCurrentHost(p)?.querySelector('[data-smart-review-title]')?.scrollIntoView({block:'nearest',behavior:'smooth'}))}
function ppSmartAppendRows(d,rows){const seen=new Set(d.rows.map(q=>ppSmartNormalize(q.text)+'|'+q.type));let added=0;for(const q of rows){const key=ppSmartNormalize(q.text)+'|'+q.type;if(!seen.has(key)&&d.rows.length<150){d.rows.push(q);seen.add(key);added++}}return added}
function ppSmartSetSources(d,files){for(const f of d.sources||[])URL.revokeObjectURL(f.url);d.sources=[];d.page=0;d.crop=[0,100,0,100];d.scanFiles=files;for(const file of files)if(file.type.startsWith('image/')||/\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name))d.sources.push({file,url:URL.createObjectURL(file)});}
async function ppSmartStartScan(p,host,files,keepSources=false){
 const d=ppSmartReadReview(p,host);
 if(ppSmartScanBusy||ppSmartImageBusy)throw Error('اسکین مکمل ہونے کا انتظار کریں۔');
 if(!files.length)throw Error('پہلے تصویر یا PDF منتخب کریں۔');if(files.length>12||files.reduce((s,f)=>s+f.size,0)>30*1024*1024)throw Error('ایک مرتبہ میں 12 صفحات یا 30 MB تک منتخب کریں۔');
 if(!keepSources)ppSmartSetSources(d,files);ppSmartScanBusy=true;d.status='تصویر پڑھ رہے ہیں… Reading questions…';render();
 try{const raw=await ppSmartRecognize(files,d.language,m=>{d.status=m;const h=ppSmartCurrentHost(p);if(h)ppSmartMessage(p,h,m)},keepSources?undefined:blob=>{if(d.sources.length<12)d.sources.push({file:blob,url:URL.createObjectURL(blob)})});
  d.raw=raw;const n=ppSmartAppendRows(d,ppSmartSplit(raw,p.friday));d.status=n+' سوالات تیار ہیں · '+d.rows.length+' review میں۔ درست کرکے Save All Questions دبائیں۔';
 }catch(e){d.status=(e.message||String(e))+' · اصل تصویر سے سوال محفوظ کر سکتے ہیں۔';d.cropOpen=!!d.sources.length}
 finally{ppSmartScanBusy=false;if(ppSmartActive(p)){render();ppSmartReviewScroll(p)}}
}
async function ppSmartCropFile(d){
 const source=d.sources[d.page];if(!source)throw Error('Select a photo first.');const [top,bottom,left,right]=d.crop;if(bottom-top<3||right-left<3)throw Error('Select a larger question area.');
 const image=new Image(),c=document.createElement('canvas');image.src=source.url;await image.decode();const x=Math.round(image.naturalWidth*left/100),y=Math.round(image.naturalHeight*top/100),w=Math.max(1,Math.round(image.naturalWidth*(right-left)/100)),h=Math.max(1,Math.round(image.naturalHeight*(bottom-top)/100)),scale=Math.min(1,3000/Math.max(w,h));c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(image,x,y,w,h,0,0,c.width,c.height);try{const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.93));if(!blob)throw Error('Could not crop image.');return new File([blob],'selected-question.jpg',{type:'image/jpeg'})}finally{c.width=c.height=0}
}
async function ppSmartSaveRows(p,d,rows){
 if(ppSmartImageBusy||ppSmartScanBusy)throw Error('اسکین مکمل ہونے کا انتظار کریں۔');
 if(!ppSmartActive(p))throw Error('Selected chapter changed. Reopen it and save again.');if(!rows.some(r=>r.include))throw Error('کم از کم ایک سوال منتخب کریں۔');const next=ppSmartRecords(p,{rows});
 if(next.added)await ppPersist(p.x,{...ppStore(p.x),bank:next.bank});else if(next.duplicates){await BOOT.flush()}
 return next;
}
function ppSmartUseSaved(p,q){
 const type=q.type==='Book question'?'Short question':q.type;const key=p.friday?p.ui.book:String(ppTypes.findIndex((t,i)=>t===type&&i>=5&&!p.draft.rows.some(r=>r.key===String(i))));
 if(!p.friday&&key==='-1')throw Error('اس قسم کی خالی جگہ موجود نہیں۔ پہلے پیپر میں کوئی سوال Remove کریں۔');
 if(p.draft.rows.some(r=>r.key===key))throw Error('اس مضمون کا سوال پہلے سے پیپر میں ہے۔ بدلنے کے لیے پہلے Remove کریں۔');
 const index=p.friday?p.index:Number(key),remaining=Math.max(1,p.count-p.draft.rows.length),marks=ppDefaultMarks(Math.max(0,p.maximum-p.draft.rows.reduce((n,r)=>n+Number(r.marks||0),0)),remaining,0);
 return {key,subject:q.subject,chapter:q.chapter,type:p.friday?'Book question':type,text:q.text,lines:p.friday?(q.lines||6):type==='Long question'?5:3,marks,page:p.friday?(index<Math.ceil(p.count/2)?1:2):2,...(q.image?{image:q.image,...(q.imageOnly?{imageOnly:true}:{})}:{})}
}
async function ppSmartAction(p,host,k,v,b){
 const d=ppSmartReadReview(p,host);
 if(k==='smart-scan'){return ppSmartStartScan(p,host,d.scanFiles||[],false)}
 if(k==='smart-crop-read'||k==='smart-crop-save'){
  if(ppSmartScanBusy||ppSmartImageBusy)throw Error('اسکین مکمل ہونے کا انتظار کریں۔');
  const file=await ppSmartCropFile(d);d.cropOpen=true;
  if(k==='smart-crop-read')return ppSmartStartScan(p,host,[file],true);
  ppSmartImageBusy=true;b.disabled=true;try{const image=await ppSmartCompress(file);const row={text:'Question from book photo',type:p.friday?'Book question':'Short question',image,imageOnly:true,include:true};ppSmartImageBusy=false;const next=await ppSmartSaveRows(p,d,[row]);d.savedOpen=true;d.status=next.added?'✓ اصل تصویری سوال محفوظ ہوگیا۔':'✓ یہ تصویر پہلے سے محفوظ ہے۔';if(ppSmartActive(p))render();toast(d.status)}
  finally{ppSmartImageBusy=false;if(b.isConnected)b.disabled=false}return;
 }
 if(k==='smart-split'){if(ppSmartScanBusy||ppSmartImageBusy)throw Error('Wait for the scan or image to finish.');if(d.raw.length>60000)throw Error('Split smaller text batches.');if(d.rows.length&&!confirm('Replace the unsaved review with questions from the recognised text?'))return;d.rows=ppSmartSplit(d.raw,p.friday);d.status=d.rows.length+' سوالات تیار ہیں۔ Save All Questions دبائیں۔';render();return}
 if(k==='smart-row'){if(d.rows.length>=150)throw Error('Save this batch before adding more questions.');d.rows.push({type:p.friday?'Book question':'Short question',text:'',include:true});render();return}
 if(k==='smart-remove-image'){const i=Number(v);if(d.rows[i]){delete d.rows[i].image;delete d.rows[i].imageOnly}render();return}
 if(k==='smart-remove'){const i=Number(v);if(Number.isInteger(i)&&i>=0&&i<d.rows.length)d.rows.splice(i,1);render();return}
 if(k==='smart-save'){
  b.disabled=true;ppSmartMessage(p,host,'محفوظ کر رہے ہیں… Saving…');
  try{const next=await ppSmartSaveRows(p,d,d.rows);d.status='✓ '+next.added+' سوالات محفوظ ہوگئے · '+next.duplicates+' پہلے سے محفوظ تھے۔';d.rows=d.rows.filter(r=>!r.include);d.savedOpen=true;if(ppSmartActive(p))render();toast(d.status)}
  finally{if(b.isConnected)b.disabled=false}return
 }
 if(k==='smart-use'){const q=ppSmartSaved(p).find(r=>r.id===v);if(!q)throw Error('Saved question not found.');const row=ppSmartUseSaved(p,q);p.draft.rows=p.draft.rows.concat(row);p.draft.dirty=true;p.ui.bank='';d.status='✓ سوال پیپر میں شامل ہوگیا۔ نیچے Save Paper دبائیں۔';render();return}
 if(k==='smart-generate'){
  d.from=Number(host.querySelector('[data-smart-from]')?.value||1);d.to=Number(host.querySelector('[data-smart-to]')?.value||999);const result=ppSmartAutoRows(p,d.from,d.to);
  if(result.added){p.draft.rows=result.rows;p.draft.dirty=true;p.ui.bank='';}
  d.status=result.added+' سوالات پیپر میں شامل۔ '+(result.missing.length?'مزید سوالات درکار: '+result.missing.join(', '):'✓ پیپر تیار، نیچے Save Paper دبائیں۔');render();toast(d.status);return
 }
}
function ppSmartEventContext(el){if(!ppModes.includes(advanceExamMode)||advanceExamStage!==3)return;const x=current(),host=el.closest('[data-pp-root]');if(x&&host&&host.isConnected&&ppCanWrite(x))return {p:ppState(x,advanceExamContext(x)),host}}
document.addEventListener('input',e=>{
 const el=e.target.closest?.('[data-smart-raw],[data-smart-text],[data-smart-range]');if(!el)return;const ctx=ppSmartEventContext(el);if(!ctx)return;
 if(el.hasAttribute('data-smart-range')){const d=ppSmartDraft(ctx.p),i=Number(el.dataset.smartRange),v=Number(el.value);d.crop[i]=i===0?Math.min(v,d.crop[1]-3):i===1?Math.max(v,d.crop[0]+3):i===2?Math.min(v,d.crop[3]-3):Math.max(v,d.crop[2]+3);el.value=d.crop[i];const box=ctx.host.querySelector('[data-smart-crop-box]');if(box)Object.assign(box.style,{top:d.crop[0]+'%',bottom:(100-d.crop[1])+'%',left:d.crop[2]+'%',right:(100-d.crop[3])+'%'});return}
 ppSmartReadReview(ctx.p,ctx.host)
},true);
document.addEventListener('change',async e=>{
 const el=e.target.closest?.('[data-smart-type],[data-smart-include],[data-smart-lang],[data-smart-files],[data-smart-camera],[data-smart-source]');if(!el)return;const ctx=ppSmartEventContext(el);if(!ctx)return;const {p,host}=ctx,d=ppSmartReadReview(p,host);
 if(el.hasAttribute('data-smart-files')||el.hasAttribute('data-smart-camera')){const files=Array.from(el.files||[]);if(!files.length)return;try{await ppSmartStartScan(p,host,files)}catch(err){ppSmartMessage(p,host,err.message||String(err))}return}
 if(el.hasAttribute('data-smart-source')){const n=Number(el.value);if(d.sources[n]){d.page=n;d.crop=[0,100,0,100];d.cropOpen=true;render()}return}
 if(el.hasAttribute('data-smart-include')){const n=d.rows.filter(r=>r.include).length;for(const b of host.querySelectorAll('[data-pp-action="smart-save"]'))b.disabled=!n||ppSmartScanBusy||ppSmartImageBusy}
},true);
document.addEventListener('toggle',e=>{const el=e.target;if(!el.matches?.('[data-smart-crop],[data-smart-saved]'))return;const ctx=ppSmartEventContext(el);if(ctx){const d=ppSmartDraft(ctx.p);if(el.hasAttribute('data-smart-crop'))d.cropOpen=el.open;else d.savedOpen=el.open}},true);

const ppSmartImages=new Map();
function ppSmartValidImage(src){return typeof src==='string'&&src.length<=140000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src)}
function ppSmartImage(src){
 if(!ppSmartValidImage(src))return null;
 if(!ppSmartImages.has(src)){if(ppSmartImages.size>=100)ppSmartImages.delete(ppSmartImages.keys().next().value);const image=new Image(),entry={image,ready:false,error:false,promise:null};entry.promise=new Promise(resolve=>{image.onload=()=>{entry.ready=true;resolve(entry)};image.onerror=()=>{entry.error=true;resolve(entry)};image.src=src});ppSmartImages.set(src,entry)}
 return ppSmartImages.get(src)
}
async function ppSmartReadyImages(rows){const entries=await Promise.all(rows.filter(q=>q.image).map(q=>{const e=ppSmartImage(q.image);if(!e)throw Error('Invalid question diagram.');return e.promise}));if(entries.some(e=>e.error))throw Error('A question diagram could not be loaded.')}
function ppSmartPreviewImages(p){
 if(typeof Image==='undefined')return;
 const entries=p.draft.rows.filter(q=>q.image).map(q=>ppSmartImage(q.image)).filter(e=>e&&!e.ready&&!e.error&&!e.queued);
 if(entries.length){entries.forEach(e=>e.queued=true);Promise.all(entries.map(e=>e.promise)).then(()=>{entries.forEach(e=>e.queued=false);if(current()?.id===p.x.id&&ppModes.includes(advanceExamMode)&&advanceExamStage===3&&ppState(current(),advanceExamContext(current())).cache===p.cache&&typeof render==='function')render()})}
}
function ppSmartImageGeometry(q,scale){if(!q.image)return {height:0,width:0,entry:null};const entry=ppSmartImage(q.image),w=entry?.ready?entry.image.naturalWidth:600,h=entry?.ready?entry.image.naturalHeight:240;const f=Math.min(((q.imageOnly?1100:800)*scale)/w,((q.imageOnly?460:270)*scale)/h);return {height:Math.max(1,h*f),width:Math.max(1,w*f),entry}}
async function ppSmartCompress(file){
 if(!file||file.size>12*1024*1024)throw Error('Choose a cropped image smaller than 12 MB.');
 const url=URL.createObjectURL(file),image=new Image(),canvas=document.createElement('canvas');
 try{image.src=url;await image.decode();let scale=Math.min(1,1100/Math.max(image.naturalWidth,image.naturalHeight));for(let i=0;i<8;i++){canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(image,0,0,canvas.width,canvas.height);const src=canvas.toDataURL('image/jpeg',.78);if(ppSmartValidImage(src))return src;scale*=.8}throw Error('Image is too detailed. Crop just the diagram.')}finally{URL.revokeObjectURL(url);canvas.width=canvas.height=0}
}
document.addEventListener('change',async e=>{
 const input=e.target.closest?.('[data-smart-image]');if(!input||ppSmartImageBusy||ppSmartScanBusy||!ppModes.includes(advanceExamMode)||advanceExamStage!==3)return;
 const x=current(),host=input.closest('[data-pp-root]');if(!x||!host||!ppCanWrite(x))return;const p=ppState(x,advanceExamContext(x)),d=ppSmartReadReview(p,host),r=d.rows[Number(input.dataset.smartImage)],file=input.files?.[0];if(!r||!file)return;
 ppSmartImageBusy=true;
 try{if(d.rows.filter(q=>q.image).length>=10&&!r.image)throw Error('Attach up to 10 cropped diagrams per review. Save this batch first.');r.image=await ppSmartCompress(file);if(!r.text.trim())r.text='Study the picture and answer.';if(ppTypes.slice(0,5).includes(r.type))r.type=p.friday?'Book question':'Short question';d.status='Diagram attached. Review the question text and save.'}catch(err){d.status=err.message||String(err)}finally{ppSmartImageBusy=false;if(ppSmartActive(p))render()}
},true);
/* END TOSS PAPER BUILDER */
'''+'\nwindow.AdvanceExamPage=function(){')
p.write_text(s)
p=Path('hosting-public/compact.css');p.write_text(p.read_text()+r'''
/* Two new paper tabs use the existing exam navigation, with wrapping on narrow screens. */
html body #root .advance-exam .advance-exam-modes{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:5px}
html body #root .advance-exam .advance-exam-modes .advance-compact-subtab{height:auto!important;min-height:56px!important;white-space:normal!important;overflow-wrap:anywhere}
@media(min-width:680px){html body #root .advance-exam .advance-exam-modes{grid-template-columns:repeat(7,minmax(0,1fr))!important}}
#root .pp-builder{min-width:0;display:grid;gap:8px;margin-top:8px}
#root .pp-heading{display:flex;flex-direction:column;gap:4px;padding:9px;border:2px solid var(--appearance-detail,#b99a59);border-radius:10px;background:var(--appearance-raised,#174d5c)}
#root .pp-heading h3,#root .pp-card h4{margin:0;font-weight:800}
#root .pp-card{border:1px solid var(--appearance-edge,#b99a59);border-radius:11px;min-width:0;padding:9px;display:grid;gap:8px;background:var(--appearance-surface,#14433d)}
#root .pp-card label{display:grid;gap:4px;min-width:0;font-size:12px;font-weight:700}
#root .pp-card input,#root .pp-card select,#root .pp-card textarea{box-sizing:border-box;width:100%;min-width:0;max-width:100%;margin:0;white-space:normal}
#root .pp-card textarea{resize:vertical}
#root .pp-book-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
#root .pp-book-grid button,#root .pp-actions button{min-width:0;white-space:normal;overflow-wrap:anywhere;padding:8px 4px;font-size:12px;font-weight:750}
#root .pp-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
#root .pp-actions{display:flex;gap:5px;flex-wrap:wrap}
#root .pp-actions button,#root .pp-actions .pp-download-link{flex:1 1 105px}
#root .pp-download-link{box-sizing:border-box;min-width:0;display:flex;align-items:center;justify-content:center;text-align:center;text-decoration:none;white-space:normal;overflow-wrap:anywhere;border:1px solid var(--appearance-edge,#668bd1);border-radius:8px;background:var(--appearance-field,var(--appearance-raised,#1f3966));color:var(--appearance-text,#bcecff);padding:8px 4px;font-size:12px;font-weight:750}
#root .pp-download-status{margin:0;font-size:11px;line-height:1.45;overflow-wrap:anywhere}
#root .pp-open-link[hidden]{display:none!important}
#root .pp-open-link{font-size:11px;opacity:.9}
#root .pp-row{display:flex;align-items:center;gap:6px;border:1px solid var(--appearance-edge,#a58b56);border-radius:7px;padding:6px}
#root .pp-row>div{flex:1;min-width:0}#root .pp-row small{display:block;overflow-wrap:anywhere;font-size:11px}
#root .pp-row button{flex:none;min-height:30px;padding:3px 7px;font-size:11px}
#root .pp-status{margin:0;font-size:12px;font-weight:700;overflow-wrap:anywhere}
#root .pp-preview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;min-width:0}
#root .pp-preview figure{margin:0;min-width:0}
#root .pp-preview figcaption{text-align:center;font-size:11px;font-weight:750;padding:5px}
html body #root .pp-preview img{display:block!important;width:100%!important;max-width:100%!important;height:auto!important;aspect-ratio:210/297!important;object-fit:contain!important;border:1px solid #b2bdc7!important;border-radius:2px!important;background:white!important}
@media(max-width:550px){#root .pp-preview{grid-template-columns:1fr}}
''')
PYTOSSPAPER
node --check hosting-public/academic.js
node <<'JSTOSSPAPER'
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const s=fs.readFileSync('hosting-public/academic.js','utf8'),a=s.indexOf("let advanceExamMode="),b=s.indexOf("function advanceExamLive(",a);
const fixture={id:'session',name:'2026',classes:[{id:'c',name:'One',subjects:[{id:'en',name:'English',marks:50},{id:'ur',name:'Urdu',marks:50}]}],terms:[{start:'2026-01-01',end:'2026-03-31'},{start:'2026-04-01',end:'2026-06-30'}],events:[{name:'Friday Test',start:'2026-01-02'},{name:'Friday Test',start:'2026-01-09'}],familyEnrollments:{A:{classId:'c',roll:2,profile:{name:'Student Two'}},B:{classId:'c',roll:1,profile:{name:'Student One'}}}};
let canWrite=true,saves=0,flushes=0;
const c=vm.createContext({window:{},document:{addEventListener(){}},registry:{students:{},parents:{}},WORKSPACE:'owner',current:()=>fixture,allowed:()=>true,writable:()=>canWrite,picker:()=>'',days:()=>[],esc:v=>String(v??''),advanceNumberedLabel:(n,l)=>n+' '+l,Blob,atob,URL,setTimeout:()=>0,BOOT:{cloud:true,flush:async()=>flushes++},save:()=>{saves++;return true}});
vm.runInContext(s.slice(a,b),c);
const run=q=>vm.runInContext(q,c);
assert.match(c.window.AdvanceExamPage(),/35 Friday Test Paper/);assert.match(c.window.AdvanceExamPage(),/36 Exam Paper/);
assert.equal(run("advanceExamPick('mode','friday-paper',current())"),true);assert.equal(run("advanceExamPick('term','0',current())"),true);assert.equal(run("advanceExamPick('class','c',current())"),true);
let html=c.window.AdvanceExamPage();assert.match(html,/Friday Test Paper/);assert.match(html,/Test 1 · 2026-01-02/);assert.match(html,/English/);assert.match(html,/Urdu/);assert.match(html,/Page 1 · Front — Page 2 · Back · A4/);
let p=run('ppState(current(),advanceExamContext(current()))');assert.equal(p.books.length,2);assert.equal(p.maximum,100);assert.equal(p.ctx.students[0].roll,1);
run("var paper=ppState(current(),advanceExamContext(current()));paper.draft.rows=[{key:'en',subject:'en',type:'Book question',chapter:1,text:'Question English',page:1,lines:6,marks:50},{key:'ur',subject:'ur',type:'Book question',chapter:1,text:'Question Urdu',page:2,lines:7,marks:50}];");
assert.equal(run('ppStatus(paper).complete'),true);assert.equal(run('ppModel(paper,paper.ctx.students[0]).student.name'),'Student One');
assert.equal(run('ppModel(paper).rows[1].lines'),7);
(async()=>{await run('ppPersist(current(),{bank:[{id:"bank-1",classId:"c",term:0,subject:"en",chapter:1,type:"Book question",text:"A saved question",lines:6,marks:50}],papers:{[paper.key]:{rows:ppClone(paper.draft.rows)}}})');assert.equal(saves,1);assert.equal(flushes,1);
 assert.equal(fixture.tossPaperBuilder.bank.length,1);assert.equal(run('ppState(current(),advanceExamContext(current())).bank.length'),1);
 run("paper.ui.date='2026-01-09'");assert.equal(run('ppState(current(),advanceExamContext(current())).draft.rows.length'),0);
 assert.equal(run("advanceExamPick('mode','exam-paper',current())"),true);run("advanceExamPick('term','0',current());advanceExamPick('class','c',current())");
 html=c.window.AdvanceExamPage();assert.match(html,/MCQs/);assert.match(html,/Q10 · Long question/);assert.equal(run('ppState(current(),advanceExamContext(current())).maximum'),50);
 assert.equal(run('ppDefaultMarks(100,3,0)'),33.34);
 const jpg=run("ppJpegBytes('data:image/jpeg;base64,/9j/2Q==')");assert.deepEqual([...jpg],[255,216,255,217]);
 const links=run("ppDownloadLinks(ppState(current(),advanceExamContext(current())),{pages:[{url:'data:image/jpeg;base64,/9j/2Q==',overflow:false},{url:'data:image/jpeg;base64,/9j/2Q==',overflow:false}]})");
 assert.match(links,/Download Class PDF/);assert.equal((links.match(/data-pp-action="pdf"/g)||[]).length,1);assert.doesNotMatch(links,/Open .*JPG|Download .*JPG|Share \/ Save/);
 assert.match(html,/Smart Question Bank/);assert.match(html,/Auto Generate Paper/);
 const sample=run("ppSmartSplit('MCQs:\\n1. Which is a fruit?\\n(a) Apple (b) Book\\n2. Which is an animal?\\n(a) Cat (b) Pen\\nFill in the blanks:\\n1. The sky is ____.\\n2. We drink ____.\\nShort questions:\\n1. What is a plant?\\n2. Name two fruits.\\nمختصر سوالات\\n۱۔ پانی کیوں ضروری ہے؟',false)");
 assert.match(html,/Select book page/);assert.match(html,/Saved questions/);
 const noNumbers=run("ppSmartSplit('Chapter 3\\nExercise\\nWhat is water?\\nName two animals.\\nDraw a plant.',true)");assert.equal(noNumbers.length,3);assert.equal(noNumbers[0].text,'What is water?');assert.equal(noNumbers[2].type,'Short question');
 assert.equal(sample.length,7);assert.equal(sample[0].type,'MCQs');assert.match(sample[0].text,/Apple/);assert.equal(sample[2].type,'Fill in the blanks');assert.equal(sample[6].type,'Short question');
 run("var smartP=ppState(current(),advanceExamContext(current())), scanned={rows:[{text:'Unique question?',type:'Short question',include:true},{text:'Unique question?',type:'Short question',include:true},{text:'Omitted',type:'Long question',include:false}]};");
 const batch=run('ppSmartRecords(smartP,scanned)');assert.equal(batch.added,1);assert.equal(batch.duplicates,1);assert.equal(batch.bank.at(-1).classId,'c');assert.equal(batch.bank.at(-1).subject,'en');assert.equal(batch.bank.at(-1).term,0);
 assert.throws(()=>run('ppSmartAutoRows(smartP,5,2)'),/chapter range/);
 const oldBank=fixture.tossPaperBuilder.bank;
 const types=['MCQs','Fill in the blanks','Tick the correct answer','True / False','Match columns','Short question','Long question'];
 fixture.tossPaperBuilder.bank=types.flatMap((type,i)=>Array.from({length:i<5?5:i===5?3:2},(_,j)=>({id:'x'+i+'-'+j,classId:'c',term:0,subject:'en',chapter:2,type,text:type+' item '+(j+1),lines:3,marks:5})));
 const generated=run('ppSmartAutoRows(smartP,2,2)');assert.equal(generated.rows.length,10);assert.equal(generated.missing.length,0);assert.equal(generated.rows[0].text.split('\n').length,5);assert.equal(generated.rows[8].lines,5);assert.equal(generated.rows.reduce((n,r)=>n+r.marks,0),50);
 assert.equal(run('ppSmartAutoRows(smartP,1,1)').added,0);
 fixture.tossPaperBuilder.bank=oldBank.concat([{id:'urdu-1',classId:'c',term:0,subject:'ur',chapter:1,type:'Short question',text:'Urdu question',lines:3,marks:50}]);
 run("advanceExamPick('mode','friday-paper',current());advanceExamPick('term','0',current());advanceExamPick('class','c',current());var fridayP=ppState(current(),advanceExamContext(current()));fridayP.draft.rows=[];");
 const fr=run('ppSmartAutoRows(fridayP,1,1)');assert.equal(fr.added,2);assert.equal(fr.rows.reduce((n,r)=>n+r.marks,0),100);assert.equal(fr.rows[1].subject,'ur');
 run("fridayP.draft.rows=[{key:'en',subject:'en',chapter:1,type:'Book question',text:'My manually selected question',lines:4,marks:35,page:1}]");
 const mixed=run('ppSmartAutoRows(fridayP,1,1)');assert.equal(mixed.rows[0].text,'My manually selected question');assert.equal(mixed.rows[1].marks,65);
 fixture.tossPaperBuilder.bank=oldBank;
 console.log('PASS OCR question type parsing, editable batch deduplication, chapter scoping, full exam pattern, Friday all-book auto-fill and manual preservation');
 canWrite=false;assert.match(c.window.AdvanceExamPage(),/View only/);assert.doesNotMatch(c.window.AdvanceExamPage(),/data-pp-action="save"/);await assert.rejects(run('ppPersist(current(),{bank:[],papers:{}})'),/permission/);assert.equal(fixture.tossPaperBuilder.bank.length,1);
 console.log('PASS Paper Builder tabs, real term dates/books, class roll order, separate drafts, bank and paper save, exam question slots and permissions');
})().catch(e=>{console.error(e);process.exitCode=1});
JSTOSSPAPER

# Provide normal same-origin HTTP attachment responses for mobile PWA downloads.
python3 - <<'PYTOSSJPGWORKER'
from pathlib import Path
p=Path('hosting-public/service-worker.js');s=p.read_text()
old="if(e.request.mode!=='navigate'||new URL(e.request.url).origin!==self.location.origin)return;"
assert s.count(old)==1
s=s.replace(old,"if(new URL(e.request.url).pathname.startsWith('/__toss-paper-download/')||e.request.mode!=='navigate'||new URL(e.request.url).origin!==self.location.origin)return;")
p.write_text(s+r'''
/* Private, on-device PDF/JPEG download route. No paper is uploaded or made public. */
const TOSS_PAPER_CACHE='toss-paper-download-v1',TOSS_PAPER_PREFIX='/__toss-paper-download/';
function tossPaperPath(u){return u.origin===self.location.origin&&u.pathname.startsWith(TOSS_PAPER_PREFIX)}
async function tossPaperResponse(request){
 const u=new URL(request.url),valid=/^\/__toss-paper-download\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[^/]+\.(?:jpg|pdf)$/i.test(u.pathname);
 if(!valid||!['GET','HEAD'].includes(request.method))return new Response('Invalid file request',{status:404,headers:{'Cache-Control':'no-store'}});
 const cache=await caches.open(TOSS_PAPER_CACHE),path=u.origin+u.pathname,entry=await cache.match(path);
 if(!entry||Number(entry.headers.get('X-TOSS-Paper-Expires')||0)<=Date.now()){
  if(entry)await cache.delete(path);
  return new Response('Paper link expired. Return to the paper and reopen it.',{status:410,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}});
 }
 const headers=new Headers(entry.headers);if(u.searchParams.get('view')==='1'&&headers.get('Content-Type')==='image/jpeg')headers.set('Content-Disposition','inline');
 return new Response(request.method==='HEAD'?null:entry.body,{status:200,headers});
}
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(tossPaperPath(u))event.respondWith(tossPaperResponse(event.request))});
''')
PYTOSSJPGWORKER
node --check hosting-public/service-worker.js

cat >> hosting-public/compact.css <<'CSSSMART'
/* Smart question bank and mobile-friendly review. */
.pp-smart summary{cursor:pointer;padding:8px 0;line-height:1.4;font-size:1.05rem;list-style:disclosure-closed}
.pp-smart[open] summary{list-style:disclosure-open;margin-bottom:9px}
.pp-smart-files,.pp-smart-range{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.pp-smart-files label:first-child{grid-column:1/-1}
.pp-smart-file{min-width:0}.pp-smart-file input,.pp-smart-review input[type=file]{max-width:100%;min-width:0;font-size:12px;overflow:hidden}
.pp-smart-review{display:grid;gap:6px;grid-template-columns:1fr;min-width:0;border:1px solid currentColor;border-radius:10px;padding:9px;margin:8px 0}
.pp-smart-check{display:flex!important;align-items:center;gap:8px}.pp-smart-check input{width:auto!important;min-height:unset!important}
.pp-smart textarea,.pp-smart select,.pp-smart input,.pp-smart-auto input{box-sizing:border-box;width:100%;max-width:100%}
.pp-smart h5{margin:8px 0;font-size:1rem}.pp-smart-figure{display:block;max-width:100%;max-height:180px;object-fit:contain;margin:6px auto;background:white;border-radius:5px}
.pp-smart-auto>button{width:100%;margin:8px 0}.pp-smart-auto small{display:block}
.pp-smart [data-smart-status]{overflow-wrap:anywhere;min-height:1em}
CSSSMART

# Self-host open-source OCR and PDF rasterizer: textbook scans never leave the device.
OCR_DEPS="$RUNNER_TEMP/toss-smart-ocr"
npm install --prefix "$OCR_DEPS" --no-save --package-lock=false tesseract.js@5.1.1 pdfjs-dist@4.10.38 playwright@1.51.1
OCR_WEB="hosting-public/ocr"
mkdir -p "$OCR_WEB/core" "$OCR_WEB/lang"
cp "$OCR_DEPS/node_modules/tesseract.js/dist/tesseract.min.js" "$OCR_WEB/"
cp "$OCR_DEPS/node_modules/tesseract.js/dist/worker.min.js" "$OCR_WEB/"
find "$OCR_DEPS/node_modules/tesseract.js-core" -maxdepth 1 -type f \( -name '*.wasm' -o -name '*.wasm.js' \) -exec cp {} "$OCR_WEB/core/" \;
for file in tesseract-core.wasm.js tesseract-core-simd.wasm.js tesseract-core-lstm.wasm.js tesseract-core-simd-lstm.wasm.js; do test -s "$OCR_WEB/core/$file"; done
cp "$OCR_DEPS/node_modules/pdfjs-dist/legacy/build/pdf.min.mjs" "$OCR_WEB/"
cp "$OCR_DEPS/node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs" "$OCR_WEB/"
cp -R "$OCR_DEPS/node_modules/pdfjs-dist/standard_fonts" "$OCR_DEPS/node_modules/pdfjs-dist/cmaps" "$OCR_WEB/"
for lang in eng urd; do
  curl --fail --silent --show-error --location --retry 3 --max-time 90 "https://raw.githubusercontent.com/tesseract-ocr/tessdata_$([ "$lang" = urd ] && echo best || echo fast)/4.1.0/$lang.traineddata" -o "$OCR_DEPS/$lang.traineddata"
  test "$(wc -c < "$OCR_DEPS/$lang.traineddata")" -gt 100000
  gzip -n -c "$OCR_DEPS/$lang.traineddata" > "$OCR_WEB/lang/$lang.traineddata.gz"
done
cp "$OCR_DEPS/node_modules/tesseract.js/LICENSE.md" "$OCR_WEB/tesseract-license.txt" 2>/dev/null || cp "$OCR_DEPS/node_modules/tesseract.js/LICENSE" "$OCR_WEB/tesseract-license.txt"
cp "$OCR_DEPS/node_modules/tesseract.js-core/LICENSE" "$OCR_WEB/tesseract-core-license.txt"
cp "$OCR_DEPS/node_modules/pdfjs-dist/LICENSE" "$OCR_WEB/pdfjs-license.txt"
curl -fsSL --retry 3 "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/LICENSE" -o "$OCR_WEB/lang/LICENSE"
# Run a real image and PDF exercise through the self-hosted browser OCR before deployment.
NODE_PATH="$OCR_DEPS/node_modules" node <<'JSSMARTOCR'
const fs=require('fs'),http=require('http'),path=require('path'),assert=require('node:assert/strict'),{execFileSync}=require('child_process'),{chromium}=require('playwright');
const root=path.resolve('hosting-public'),source=fs.readFileSync(path.join(root,'academic.js'),'utf8');
const start=source.indexOf('/* Smart question bank: on-device OCR'),end=source.indexOf('/* END TOSS PAPER BUILDER */',start);assert.ok(start>=0&&end>start);
const js="const ppTypes=['MCQs','Fill in the blanks','Tick the correct answer','True / False','Match columns','Short question','Short question','Short question','Long question','Long question'];const ppModes=[];"+source.slice(start,end)+"\nwindow.testSmartRead=ppSmartRecognize;";
const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html><head><meta charset=utf-8></head><body></body></html>')}const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.statusCode=404;return res.end('Not found')}res.setHeader('Content-Type',({'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.gz':'application/gzip'})[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res)});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim(),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage();const external=[];page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url())});
  await page.goto(origin);await page.addScriptTag({content:js});
  const out=await page.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=1500;c.height=440;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#000';g.font='bold 64px Arial';g.fillText('Short questions',60,110);g.fillText('1. What is a plant?',60,220);
   const photo=new File([await new Promise(r=>c.toBlob(r,'image/png'))],'exercise.png',{type:'image/png'});
   // A tiny original synthetic PDF with normal embedded text, no student records.
   let pdf='%PDF-1.4\n',offset=[0];const obj=(n,s)=>{offset[n]=pdf.length;pdf+=n+' 0 obj\n'+s+'\nendobj\n'};
   obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count 1 /Kids [3 0 R] >>');obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>');obj(4,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');const contents='BT /F1 32 Tf 45 700 Td (2. Name two fruits.) Tj ET\n';obj(5,'<< /Length '+contents.length+' >>\nstream\n'+contents+'endstream');const x=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n'+offset.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';
   const doc=new File([pdf],'exercise.pdf',{type:'application/pdf'});return await window.testSmartRead([photo,doc],'eng+urd',()=>{});
  });
  assert.match(out,/what is a plant/i);assert.match(out,/name two fruits/i);assert.deepEqual(external,[]);console.log('PASS actual local OCR on a photo and PDF, with English and Urdu models and no external network requests');
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await mobile.goto(origin);
  const builderStart=source.indexOf('/* BEGIN TOSS PAPER BUILDER:'),builderEnd=source.indexOf('/* END TOSS PAPER BUILDER */',builderStart);
  const fixtureCode="const fixture={id:'s',name:'2026',tossPaperBuilder:{bank:[],papers:{}}},context={c:{id:'c',name:'One',subjects:[{id:'en',name:'English',marks:100}]},terms:[{}],students:[{name:'Example',roll:1}]};let advanceExamMode='friday-paper',advanceExamTerm=0,advanceExamStage=3;const advanceExamLabels=['First Term'],afrDates=()=>['2026-01-02'],afrToday=()=> '2026-01-02',current=()=>fixture,advanceExamContext=()=>context,allowed=()=>true,writable=()=>true,WORKSPACE='owner',BOOT={cloud:true,flush:async()=>{window.savedCount=(window.savedCount||0)+1}},save=()=>true,esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;'),toast=()=>{};function render(){document.body.innerHTML=ppRender(fixture,context,true)};";
  await mobile.addScriptTag({content:fixtureCode+source.slice(builderStart,builderEnd)+"\nwindow.getBank=()=>fixture.tossPaperBuilder.bank;window.getDraft=()=>ppState(fixture,context).draft.rows;render();"});
  const png=await mobile.evaluate(()=>{const c=document.createElement('canvas');c.width=1300;c.height=480;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='black';g.font='bold 52px Arial';g.fillText('Short questions',40,80);g.fillText('1. What is water?',40,180);g.fillText('2. Name two animals.',40,280);return c.toDataURL('image/png').split(',')[1]});
  await mobile.locator('[data-smart-files]').setInputFiles({name:'book-page.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await mobile.waitForFunction(()=>document.querySelectorAll('[data-smart-text]').length>=2,{},{timeout:60000});
  assert.match(await mobile.locator('[data-smart-text]').first().inputValue(),/what is water/i);
  assert.ok(await mobile.locator('[data-pp-action="smart-save"]').first().isVisible());
  await mobile.locator('[data-pp-action="smart-save"]').first().click();
  await mobile.waitForFunction(()=>window.getBank().length>=2&&window.savedCount===1);
  await mobile.waitForFunction(()=>document.querySelector('.pp-easy-context')?.innerText.includes('Saved: 2'));
  await mobile.locator('[data-smart-crop]>summary').click();
  await mobile.locator('[data-pp-action="smart-crop-save"]').click();
  await mobile.waitForFunction(()=>window.getBank().some(q=>q.imageOnly&&q.image)&&window.savedCount===2);
  assert.equal((await mobile.evaluate(()=>window.getBank())).length,3);
  await mobile.locator('[data-pp-action="smart-use"]').last().click();
  await mobile.waitForFunction(()=>window.getDraft().some(q=>q.imageOnly&&q.image));
  assert.equal((await mobile.evaluate(()=>window.getDraft()))[0].type,'Book question');
  await mobile.close();console.log('PASS real mobile easy flow: choose photo, automatically scan two questions, one visible Save All, saved count, original photo fallback and add to paper');

 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
JSSMARTOCR
node --check hosting-public/academic.js

cat >> hosting-public/compact.css <<'CSS_EASY_SCAN'
/* Easy import: large, immediately visible mobile controls and inline feedback. */
.pp-easy-bank{display:grid;gap:10px;min-width:0;max-width:100%;box-sizing:border-box}
.pp-easy-bank h4,.pp-easy-bank h5{margin:2px 0!important}
.pp-easy-context{border:1px solid currentColor;border-radius:10px;padding:8px;display:grid;gap:4px;overflow-wrap:anywhere}
.pp-easy-context b{font-weight:800}
.pp-easy-bank .pp-smart-files{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.pp-easy-bank .pp-smart-files label:first-child{grid-column:auto}
.pp-easy-file{position:relative;display:flex!important;align-items:center;justify-content:center;text-align:center;min-height:54px;border:1px solid currentColor;border-radius:9px;padding:7px;box-sizing:border-box;cursor:pointer;overflow:hidden;font-weight:800}
.pp-easy-file input[type=file]{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
.pp-easy-language{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:6px}
.pp-easy-status{margin:0!important;min-height:2em;overflow-wrap:anywhere;border:1px solid currentColor;border-radius:9px;padding:10px;font-weight:700}
.pp-easy-progress{width:100%}
.pp-easy-save{width:100%;min-height:48px;line-height:1.4;white-space:normal!important}
.pp-easy-row-head{display:flex;justify-content:space-between;align-items:center;gap:6px}
.pp-easy-row-head button{font-size:12px;min-width:0;padding:6px}
.pp-easy-bank textarea{min-height:65px;width:100%;resize:vertical;box-sizing:border-box;overflow-wrap:anywhere}
.pp-easy-photo,.pp-easy-advanced,.pp-easy-saved,.pp-manual-editor{min-width:0;max-width:100%;border-radius:9px;overflow-wrap:anywhere}
.pp-easy-photo>summary,.pp-easy-advanced>summary,.pp-easy-saved>summary,.pp-manual-editor>summary{cursor:pointer;padding:8px 0;font-weight:750;line-height:1.4}
.pp-easy-source{position:relative;overflow:hidden;background:white;border-radius:6px;width:100%;margin:8px 0}
.pp-easy-source img{display:block;width:100%;height:auto}
.pp-easy-source [data-smart-crop-box]{position:absolute;border:3px solid #13b787;box-shadow:0 0 0 1000px #1119;pointer-events:none}
.pp-easy-sliders{display:grid;gap:4px}.pp-easy-sliders label{display:grid;gap:2px}.pp-easy-sliders input[type=range]{width:100%;padding:0}
.pp-easy-saved-card{border:1px solid currentColor;border-radius:8px;margin:6px 0;padding:8px;display:grid;gap:6px;overflow-wrap:anywhere;min-width:0}
.pp-easy-saved-card small{opacity:.9}.pp-easy-saved-card button{min-height:40px}
CSS_EASY_SCAN

# Annual school holiday snapshots and conflict-safe session defaults (Master).
node .release-input/.github/release/advance-session-holidays.cjs hosting-public/academic.js

# Owner may delete an active, upcoming or historical session after explicit confirmation.
python3 .release-input/.github/release/advance-owner-session-delete.py hosting-public/academic.js
node --check hosting-public/academic.js
node .release-input/.github/release/test-owner-session-delete.cjs hosting-public/academic.js
printf '%s\n' '#owner-settings [data-backup-recovery] [hidden]{display:none!important}' '#owner-settings [data-backup-recovery] details{padding:8px;margin:6px 0;border:1px solid currentColor;border-radius:8px}' '#owner-settings [data-backup-recovery] summary{font-weight:800;cursor:pointer}' '#owner-settings [data-backup-recovery] a[download]{display:block;margin:6px 0;overflow-wrap:anywhere}' >> hosting-public/compact.css

# Compact only the owner card and remove the duplicate search inside Parent Fee.
python3 .release-input/.github/release/advance-compact-owner.py hosting-public
node --check hosting-public/app.js
node --check hosting-public/academic.js
node .release-input/.github/release/test-compact-owner.cjs hosting-public
