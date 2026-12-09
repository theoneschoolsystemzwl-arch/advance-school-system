'use strict';
const assert=require('node:assert/strict');
const {prepareWorkspaceRemoval}=require('./workspace.cjs');
const {createAuthority}=require('./authority.cjs');
const {createEngine}=require('./engine.cjs');
const {release,allocate}=require('./free-id.cjs');
const fixtures={
 academic:{familyRegistry:{parents:{AC1:{name:'One'},AC10:{name:'Ten'}},students:{ST1:{account:'AC1'},ST2:{account:'AC1'},ST10:{account:'AC10'}},transfers:[{account:'AC1',children:['ST1','ST2']},{account:'AC10',children:['ST10']}]},
 sessions:[{id:'2026',familyAccounts:{AC1:{number:'AC1'},AC10:{number:'AC10'}},familyEnrollments:{ST1:{account:'AC1'},ST2:{account:'AC1'},ST10:{account:'AC10'}},yearResults:{ST1:[1],ST10:[10]},fridayExamResults:{'2026-01-02':{ST1:[2],ST10:[5]}},tossAttendance:{student:{ST1:{date:'P'},ST10:{date:'P'}},teacher:{T1:{date:'P'},T10:{date:'P'}}},teacherMembership:{T1:{roleId:'T1'},T10:{roleId:'T10'}}}],archivedSessions:[{id:'2023',familyAccounts:{AC1:{number:'AC1'}},familyEnrollments:{ST1:{account:'AC1'}},yearResults:{ST1:[3]}}]},
 employeeDirectory:{records:{T1:{employeeId:'EMP2'},T10:{employeeId:'EMP10'}}},users:[{id:'T1'},{id:'T10'},{id:'AC1-F'},{id:'AC10-F'}]};
const original=JSON.stringify(fixtures);
const f=prepareWorkspaceRemoval(fixtures,'AC1');
assert.deepEqual(f.blockers,[]);assert.deepEqual(f.linkedIds,['AC1','ST1','ST2']);
assert.deepEqual(Object.keys(f.snapshot.academic.familyRegistry.parents),['AC10']);
assert.deepEqual(Object.keys(f.snapshot.academic.familyRegistry.students),['ST10']);
assert.deepEqual(Object.keys(f.snapshot.academic.sessions[0].yearResults),['ST10']);
assert.deepEqual(Object.keys(f.snapshot.academic.sessions[0].fridayExamResults['2026-01-02']),['ST10']);
assert.deepEqual(Object.keys(f.snapshot.academic.archivedSessions[0].yearResults),[]);
assert(!f.snapshot.users.find(x=>x.id==='AC1-F'));assert(f.snapshot.users.find(x=>x.id==='AC10-F'));
const one=prepareWorkspaceRemoval(fixtures,'ST1');
assert.deepEqual(one.blockers,[]);assert(one.snapshot.academic.familyRegistry.parents.AC1);assert(one.snapshot.academic.familyRegistry.students.ST2);
assert(one.snapshot.users.some(r=>r.id==='AC1-F'));
const teacher=prepareWorkspaceRemoval(fixtures,'EMP2',{T1:'EMP2',T10:'EMP10'});
assert.deepEqual(teacher.blockers,[]);assert(!teacher.snapshot.employeeDirectory.records.T1);assert(teacher.snapshot.employeeDirectory.records.T10);assert(teacher.snapshot.academic.sessions[0].yearResults.ST1);
const pooled=structuredClone(fixtures);pooled.academic.sessions[0].familyAccounts.AC1.feeLedgerPayments=[{amount:100}];
assert(prepareWorkspaceRemoval(pooled,'ST1').blockers.some(x=>x.includes('Shared fee')));
const unknown=structuredClone(fixtures);unknown.legacy={nested:{ST2:{photo:'test'}}};assert(prepareWorkspaceRemoval(unknown,'AC1').blockers.some(x=>x.includes('legacy/nested/ST2')));
assert.equal(JSON.stringify(fixtures),original);assert.throws(()=>prepareWorkspaceRemoval(fixtures,'EMP1'));
const good={auth:true,records:true,chunks:true,storage:true};
assert.deepEqual(release(['A2'],['A1','A2'],good),['A2','A1']);
assert.throws(()=>release([],['A1'],{...good,chunks:false}));
assert.throws(()=>release([],['EMP1'],good));
assert.deepEqual(allocate(['A10','A1','TV1'],'A',11,[]),{id:'A1',next:11,pool:['A10','TV1']});
assert.equal(allocate(['A1'],'A',11,['A1']).id,'A11');
assert.equal(allocate(['TV1','PV1'],'PV',20,[]).id,'PV1');
(async()=>{
 let ms=Date.now(),allowed=true,revision=1,project='synthetic-school',ownerUid='owner-test',complete=true,failAt=null,fence=true,exists=true,recorded=[],reserved=false,released=false,locked=false,attempts=new Set();
 const owner={uid:ownerUid,role:'Owner',id:'O1',projectId:project};
 const admin={uid:'admin-test',role:'Admin',id:'A2',projectId:project};
 const reg={
  'advanceAdminBindings/admin-test':{id:'A2'},
  'advanceSparkAccounts/A2':{role:'Admin',uid:'admin-test',status:'active',alias:'synthetic@example.invalid'},
  'advanceRoleAuthority/A2':{grantedToUid:'admin-test',fullOwnerAuthority:true}
 };
 const auth={verifyIdToken:async(token,revoke)=>{assert.equal(revoke,true);return {uid:token==='owner'?ownerUid:'admin-test',email:'synthetic@example.invalid',aud:token==='foreign'?'other':project,iss:'https://securetoken.google.com/'+project,auth_time:Math.floor(ms/1000)-(token==='stale'?500:0)}}};
 const authorize=createAuthority({auth,db:{doc:p=>({get:async()=>({data:()=>reg[p]})})},projectId:project,ownerUid,now:()=>ms});
 assert.deepEqual(await authorize('owner'),owner);assert.deepEqual(await authorize('admin'),admin);
 await assert.rejects(authorize('foreign'));await assert.rejects(authorize('stale',{fresh:true}));
 reg['advanceRoleAuthority/A2'].fullOwnerAuthority=false;await assert.rejects(authorize('admin'));reg['advanceRoleAuthority/A2'].fullOwnerAuthority=true;
 const storage={
  plan:async(school,id)=>({projectId:school,ownerUid,id,linkedIds:[id],uids:id==='A2'?['admin-test']:['target-test'],revision,complete,exists,counts:{records:2},blockers:complete?[]:['unresolved']}),
  fenceReady:async()=>fence,
  withExclusiveFence:async(school,op,fn)=>{assert.equal(school,project);if(locked||reserved||attempts.has(op))throw Error('Reserved');attempts.add(op);locked=true;try{return await fn()}finally{locked=false}},
  begin:async()=>{reserved=true;recorded.push('reserve')},
  revokeAndDeleteAuth:async()=>{assert(reserved);recorded.push('auth');if(failAt==='auth')throw Error('synthetic failure')},
  removeConfirmedRecords:async()=>{recorded.push('records');if(failAt==='records')throw Error('synthetic failure')},
  purgeSupersededChunks:async()=>{recorded.push('chunks')},
  verifyAbsent:async()=>({...good,chunks:failAt!=='verify'}),
  releaseVerifiedIds:async()=>{recorded.push('release');released=true;reserved=false;exists=false},
  recordFailure:async()=>{recorded.push('failure')}
 };
 const engine=createEngine({authorize,storage,secret:'test-secret-'.repeat(4),clock:()=>ms});
 assert.equal((await engine.preview('owner','AC1')).ready,true);
 await assert.rejects(engine.preview('admin','A2'));
 let p=await engine.preview('owner','A1');
 await assert.rejects(engine.execute('owner',{confirmation:p.confirmation,typedId:'A10'}));assert.deepEqual(recorded,[]);
 await assert.rejects(engine.execute('admin',{confirmation:p.confirmation,typedId:'A1'}));
 fence=false;await assert.rejects(engine.execute('owner',{confirmation:p.confirmation,typedId:'A1'}));fence=true;
 revision++;await assert.rejects(engine.execute('owner',{confirmation:p.confirmation,typedId:'A1'}));assert.deepEqual(recorded,[]);
 complete=false;assert.equal((await engine.preview('owner','A1')).ready,false);complete=true;
 p=await engine.preview('owner','A1');const done=await engine.execute('owner',{confirmation:p.confirmation,typedId:'A1'});assert.equal(done.status,'complete');assert.deepEqual(recorded,['reserve','auth','records','chunks','release']);assert.equal(released,true);
 await assert.rejects(engine.execute('owner',{confirmation:p.confirmation,typedId:'A1'}));
 assert.equal((await engine.preview('owner','A1')).ready,false);
 exists=true;released=false;recorded=[];failAt='verify';
 p=await engine.preview('owner','T1');await assert.rejects(engine.execute('owner',{confirmation:p.confirmation,typedId:'T1'}));assert.equal(reserved,true);assert.equal(released,false);assert.deepEqual(recorded,['reserve','auth','records','chunks','failure']);
 console.log('PASS backend core: multi-year cascade, individual sibling protection, shared fee blocker, exact IDs, auth scope and grant, typed confirmation, stale revision, fence, proof before reuse, partial-failure reservation.');
})().catch(e=>{console.error(e);process.exitCode=1});
