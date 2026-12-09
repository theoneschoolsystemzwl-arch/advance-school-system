const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),root=process.argv[2];
const a=fs.readFileSync(root+'/academic.js','utf8'),p=fs.readFileSync(root+'/role-accounts.js','utf8'),css=fs.readFileSync(root+'/compact.css','utf8');
const registry={parents:{AC1:{father:{name:'Father'},mother:{name:'Mother'}},AC2:{father:{name:'Other'}}},students:{ST1:{account:'AC1',name:'First'},ST2:{account:'AC1',name:'Second'},ST3:{account:'AC2',name:'Private'}}};
const ctx={window:{AdvanceRoleFamilyRecords:()=>({AC1:{children:[{id:'ST1',attendance:{'2026-01-01':'P'}}]}}),AdvanceClassScopeProjection:()=>({books:[{name:'Math'}],syllabus:[{label:'Topic'}],students:[{id:'ST3',name:'Private'}]})},registry,advanceSchoolOwnerAuthority:()=>true,admissionPeople:()=>[],parentFields:[['name','Name']],profileRows:r=>r,advanceLedgerPreview:()=>({months:[]}),ledgerHeads:[],S:{school:{name:'Test'}}};
vm.createContext(ctx);vm.runInContext(a.slice(a.indexOf('const familyEditKeys='),a.indexOf('window.AdvanceRoleTeacherPaySessions=')),ctx);
const d=ctx.window.AdvanceFamilyDashboardRecords({id:'s1',name:'2026',familyAccounts:{AC1:{status:'Active'},AC2:{status:'Active'}},familyEnrollments:{ST1:{account:'AC1',classId:'c1'},ST2:{account:'AC1'},ST3:{account:'AC2',classId:'c1'},ST4:{account:'AC1',status:'Leave'}},classes:[{id:'c1',name:'Grade 1'}]});
assert.equal(d.AC1.parents.length,2);assert.equal(d.AC1.children.length,2);assert.equal(d.AC1.children[0].id,'ST1');assert.equal(d.AC1.children[1].className,'Unassigned');assert.equal(d.AC1.children[0].books[0].name,'Math');assert.equal(d.AC1.children[0].attendance['2026-01-01'],'P');assert(!JSON.stringify(d.AC1).includes('Private'));
assert.match(p,/if\(p.role==='Parent'&&familyId\(p.id\)\)return familyDashboard/);assert.match(p,/advanceFamilyMessages/);assert.match(p,/Edit Profile/);assert.match(p,/familyPublish\(r.id\)/);assert.match(a,/ad-family-chat/);assert.match(css,/family-profile-grid/);
console.log('PASS family isolation, all active siblings including unassigned, profile, class books/attendance, dashboard routing and owner messaging entry');
// Canonical school events retain exact Owner colors and event metadata for every family.
ctx.advanceCalendarEvents=()=>[{kind:'holiday',name:'School holiday',start:'2026-12-25',end:'2026-12-25',color:'#f8b9d0',detail:'Official notice'}];
const projected=ctx.window.AdvanceFamilyDashboardRecords({id:'s1',name:'2026',familyAccounts:{AC1:{status:'Active'},AC2:{status:'Active'}},familyEnrollments:{},classes:[]});
for(const id of ['AC1','AC2'])assert.deepEqual(JSON.parse(JSON.stringify(projected[id].calendar)),ctx.advanceCalendarEvents());
console.log('PASS canonical shared school calendar, event metadata and color');
// Verify rolling history across sessions without reading any other account.
ctx.A={sessions:[{id:'old',start:'2025-10-01',end:'2026-02-01',status:'Closed',familyAccounts:{AC1:{}}},{id:'other',start:'2025-12-01',end:'2025-12-31',status:'Closed',familyAccounts:{AC2:{}}},{id:'future',start:'2026-12-01',end:'2027-12-31',status:'Upcoming',familyAccounts:{AC1:{}}}]};
const looked=[];ctx.advanceLedgerPreview=(s,id)=>{looked.push([s.id,id]);return {months:[{monthKey:'2025-11',total:111},{monthKey:'2025-12',total:200,paid:100,balance:100},{monthKey:'2026-01',total:900},{monthKey:'2027-01',total:900}]}};
const history=ctx.familyLedgerHistory({id:'s1'},'AC1',[{month:'2026-01',due:500},{month:'2026-12',due:600}], '2026-12-09');
assert.deepEqual(JSON.parse(JSON.stringify(history.map(r=>[r.month,r.due]))),[['2026-12',600],['2026-01',500],['2025-12',200]]);
assert.deepEqual(looked,[['old','AC1']]);
console.log('PASS trailing twelve months, active session precedence, no other-family or future-session data');
