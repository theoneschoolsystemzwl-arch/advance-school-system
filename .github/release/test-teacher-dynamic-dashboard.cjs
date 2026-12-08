const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.argv[2],role=fs.readFileSync(path.join(root,'role-accounts.js'),'utf8'),academic=fs.readFileSync(path.join(root,'academic.js'),'utf8'),css=fs.readFileSync(path.join(root,'compact.css'),'utf8');
const extract=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const ctx={Intl,Date,Object};vm.createContext(ctx);vm.runInContext(extract(role,'function teacherSchoolDay(','function teacherMetricGrid('),ctx);
assert.equal(ctx.teacherSchoolDay(new Date('2026-12-07T20:01:00Z')).date,'2026-12-08');assert.equal(ctx.teacherSchoolDay(new Date('2026-12-07T20:01:00Z')).key,'2026-12-8');
const roster={students:[{id:'a',gender:'Male'},{id:'b',gender:'Female'},{id:'c',gender:'Female'},{id:'d',gender:''}],modules:['studentAttendance'],attendance:{a:{today:'P'},b:{today:'A'},c:{today:'L'}}};
assert.deepEqual(JSON.parse(JSON.stringify(ctx.teacherClassMetrics(roster,'today'))),{total:4,boys:1,girls:2,unknown:1,present:1,absent:1,leave:1,unmarked:1,holiday:0,canAttendance:true});assert.equal(ctx.teacherClassMetrics({...roster,modules:['diary']},'today').canAttendance,false);assert.equal(ctx.teacherClassMetrics({...roster,autoAttendance:{today:'H'}},'today').holiday,4);
assert.match(role,/teacherRosterDashboard\(panel,data\)/);assert.match(role,/Teacher navigation/);assert.match(role,/Profile Settings/);assert.match(role,/teacherSyncPunches\(f,db,source\)/);assert.match(academic,/advanceTeacherPunchReceipts/);assert.match(css,/teacher-bottom-nav\{position:fixed;bottom:0/);
console.log('PASS teacher dashboard daily counts, unknown gender, holidays, permission-gated attendance, Pakistan date and bottom navigation');
(async()=>{
 const timestamp=s=>({toDate:()=>new Date(s)}),nowIn=timestamp('2026-12-08T03:00:00Z'),nowOut=timestamp('2026-12-08T09:00:00Z');
 let saved=0,flushed=0;const mergeCtx={Intl,Date,Object,JSON,window:{},advanceSchoolOwnerAuthority:()=>true,S:{employeeDirectory:{records:{T2:{role:'Teacher'},T3:{role:'Teacher'},T4:{role:'Admin'}}}},taAuto:()=>'',save:()=>{saved++;return true},BOOT:{flush:async()=>{flushed++}}};
 vm.createContext(mergeCtx);vm.runInContext(extract(academic,'window.AdvanceApplyTeacherPunches=','window.AdvanceRoleTeacherSelf='),mergeCtx);
 const session={status:'Active',start:'2026-01-01',end:'2026-12-31',tossAttendance:{teacher:{T3:{'2026-12-08':{checkIn:'07:55',payDayStatus:'approved'}}}}};
 const input=[{teacher:'T2',inAt:nowIn,outAt:nowOut},{teacher:'T3',inAt:nowIn,outAt:nowOut},{teacher:'T4',inAt:nowIn,outAt:nowOut}];
 await mergeCtx.window.AdvanceApplyTeacherPunches(session,input);assert.equal(session.tossAttendance.teacher.T2['2026-12-08'].checkIn,'08:00');assert.equal(session.tossAttendance.teacher.T2['2026-12-08'].checkOut,'14:00');assert.equal(session.tossAttendance.teacher.T3['2026-12-08'].checkIn,'07:55');assert.equal(session.tossAttendance.teacher.T3['2026-12-08'].checkOut,undefined);assert.equal(session.tossAttendance.teacher.T4,undefined);assert.equal(saved,1);assert.equal(flushed,1);
 // School corrections are not overwritten on the next sync.
 session.tossAttendance.teacher.T2['2026-12-08'].checkIn='07:45';await mergeCtx.window.AdvanceApplyTeacherPunches(session,input);assert.equal(session.tossAttendance.teacher.T2['2026-12-08'].checkIn,'07:45');assert.equal(saved,1);
 console.log('PASS secure timestamp merge, own record only, school corrections preserved, idempotence and payroll attendance source');
})().catch(e=>{console.error(e);process.exit(1)});


const basicCtx={Object,Error};vm.createContext(basicCtx);vm.runInContext(extract(role,'const teacherBasicKeys=','function teacherBasicRef('),basicCtx);
const base={name:'Teacher',phone:'1',email:'',dob:'',address:'',salary:200};
assert.deepEqual(JSON.parse(JSON.stringify(basicCtx.teacherBasicMerge({...base,salary:300},base,{...base,phone:'2',salary:999}))),{phone:'2'});
assert.throws(()=>basicCtx.teacherBasicMerge({...base,phone:'3'},base,{...base,phone:'2'}),/School changed/);
assert.deepEqual(JSON.parse(JSON.stringify(basicCtx.teacherBasicMerge({...base,phone:'2'},base,{...base,phone:'2'}))),{});
vm.runInContext(extract(role,'function teacherPayMoney(','function teacherPayDetail('),basicCtx);
const pays=[{month:'2025-12',basic:10000},{month:'2026-01',basic:20000},{month:'2026-12',basic:30000}];assert.equal(basicCtx.teacherPaySelection(pays,'2026','12').length,1);assert.equal(basicCtx.teacherPaySelection(pays,'2026','').length,2);assert.equal(basicCtx.teacherPayMoney(123400),'PKR 1,234');assert.equal(basicCtx.teacherPayMoney(undefined),'—');
console.log('PASS basic-profile allowlist, conflict detection, idempotence, separate year/month pay filters and currency display');
