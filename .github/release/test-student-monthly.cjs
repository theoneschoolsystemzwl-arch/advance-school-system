'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=process.argv[2], academic=fs.readFileSync(path.join(root,'academic.js'),'utf8'),role=fs.readFileSync(path.join(root,'role-accounts.js'),'utf8');
assert.match(academic,/n===8\?\(studentMonthView==='report'/);
assert.match(academic,/\!classesOnly&&\!leaveOnly\?studentMonthToolbar\(\)/);
assert.doesNotMatch(role,/function diaryOwnerShortcut/);
assert.match(role,/window.AdvanceOpenStudentDiary=async function/);
const block=(a,b)=>{assert.ok(academic.indexOf(a)>=0);return academic.slice(academic.indexOf(a),academic.indexOf(b,academic.indexOf(a)+1));};
const htmlEsc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const listeners={},c=vm.createContext({document:{addEventListener:(k,fn)=>listeners[k]=fn},esc:htmlEsc,opt:(v,label)=>'<option value="'+htmlEsc(v)+'">'+htmlEsc(label)+'</option>',
 BOOT:{cloud:true},WORKSPACE:'owner',owner:()=>true,advanceFullAdmin:()=>false,allowed:()=>true,writable:()=>true,tab:8,taToday:()=>'2026-01-31',afrKey:'__friday_total__',
 days:(a,b)=>{const days=[];for(const p=new Date(a+'T12:00:00Z');p.toISOString().slice(0,10)<=b;p.setUTCDate(p.getUTCDate()+1))days.push(p.toISOString().slice(0,10));return days;},
 registry:{students:{ST1:{name:'One'},ST2:{name:'Two'},ST3:{name:'<unsafe>'}}},advanceCalendarEvents:x=>x.events||[],
 ledgerHeads:[['previousDue','previousPaid'],['tuitionFee','tuitionFeePaid']], advanceLedgerPreview:(x,id)=>({months:[{monthKey:'2026-01',tuitionFee:100,tuitionFeePaid:id==='P3'?50:100,previousDue:999,previousPaid:999}]}),
 picker:()=>'',render(){},window:{}});
vm.runInContext(block('function afrFridayName(','function afrMetric(')+block('function taAuto(','function taTiming(')+block('function taStatus(','function taStudentCan(')+block('// Derived from the saved session.','const prevPage=page;page=function(n){'),c);
const go=s=>vm.runInContext(s,c), dates=['2026-01-02','2026-01-09','2026-01-16','2026-01-23','2026-01-30'], record=(obtained,absent=false)=>[{subject:'__friday_total__',obtained,maximum:100,absent}];
const x=c.fixture={id:'S',start:'2026-01-01',end:'2026-12-31',terms:[{start:'2026-01-01',end:'2026-01-31'}],classes:[{id:'c',name:'Class'},{id:'d',name:'Other'}],events:[{kind:'holiday',start:dates[4],end:dates[4],name:'Public holiday'}],familyEnrollments:{ST1:{account:'P1',classId:'c'},ST2:{account:'P2',classId:'c'},ST3:{account:'P3',classId:'d'}},fridayExamResults:Object.fromEntries(dates.map((d,i)=>[d,{ST1:record(i===3?0:50,i===3),ST2:record(50),ST3:record(90)}])),studentMonthlyAssessments:{'2026-01':{ST1:100,ST2:100}},tossAttendance:{student:{}}};
for(const id of ['ST1','ST2','ST3'])x.tossAttendance.student[id]=Object.fromEntries(c.days('2026-01-01','2026-01-31').map(d=>[d,'P']));
let m=go("studentMonthModel(fixture,'2026-01','c','2026-01-31')");
assert.deepEqual(JSON.parse(JSON.stringify(m.rows.map(r=>[r.tests,r.taken,r.absent,r.earned,r.max,r.values[0],r.overall,r.rank]))),[[4,3,1,150,400,37.5,84.38,2],[4,4,0,200,400,50,87.5,1]]);
assert.equal(m.rows[0].days,26,'Sunday and calendar holiday must not be included');
assert.equal(go("studentMonthWindow('2028-02').end"),'2028-02-29');
assert.equal(go("studentMonthWindow('2026-04').end"),'2026-04-30');
assert.equal(go("studentMonthModel(fixture,'2026-01','c','2026-01-30').rows[0].rank"),null);
assert.equal(go("studentMonthModel(fixture,'2026-01','d','2026-01-31').rows[0].overall"),null);
assert.equal(go("studentMonthModel(fixture,'2026-06','c','2026-01-31').rows.length"),0);
delete x.fridayExamResults[dates[3]].ST1;
m=go("studentMonthModel(fixture,'2026-01','c','2026-01-31')");
assert.equal(m.rows[0].unmarked,1);assert.equal(m.rows[0].rank,null);
assert.match(go("studentMonthPage(fixture)"),/Student Diary/);
assert.doesNotMatch(go("studentMonthPage(fixture)"),/sm-image/);
assert.match(go("studentMonthClass='d';studentMonthPage(fixture)"),/&lt;unsafe&gt;/);
c.S={school:{name:'Synthetic school'}};
go("studentMonthPaint=()=> 'data:image/jpeg;base64,AA';");
assert.match(go("studentMonthClass='c';studentMonthId='ST1';studentMonthPage(fixture)"),/37.5%/);
assert.match(go("studentMonthPage(fixture)"),/Dec<\/button>/);
c.tab=7;assert.equal(go('studentMonthToolbar()'),'');
c.tab=8;c.allowed=n=>n!==12;assert.doesNotMatch(go('studentMonthToolbar()'),/Student Report/);
console.log('Student Report: production routes, calendar exclusions, 50%/37.5%, fee isolation, pending scores, monthly close, class ranking and access verified.');
