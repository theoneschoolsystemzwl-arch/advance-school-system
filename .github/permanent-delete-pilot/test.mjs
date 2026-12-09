import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planWorkspace, reserveSerial, canReleaseSerial, releaseVerifiedSerial, roles, validateTarget, PILOT_PROJECT } from './core.mjs';
const req=(role,id,props={})=>({projectId:PILOT_PROJECT,role,id,...props});
const fixture=()=>({
  school:{name:'Synthetic School 17'}, employeeDirectory:{records:{
    O1:{role:'Owner',employeeId:'EMP1'}, A1:{role:'Admin',employeeId:'EMP2'},
    A10:{role:'Admin',employeeId:'EMP20'}, T2:{role:'Teacher',employeeId:'EMP3'},
    E1:{role:'Employee',employeeId:'EMP4'}
  }}, academic:{familyRegistry:{
    parents:{AC1:{name:'Test family'},AC10:{name:'Unrelated family'}},
    students:{ST1:{account:'AC1'},ST2:{account:'AC1'},ST10:{account:'AC10'}},
    transfers:[{account:'AC1',source:'2023',target:'2026'},{account:'AC10',source:'2023',target:'2026'}]
  },sessions:[session('2026'),session('2027')],archivedSessions:[session('2023')]}
});
function session(id){return {id, familyAccounts:{AC1:{feeLedgerMonths:{January:{paid:100}}},AC10:{feeLedgerMonths:{January:{paid:500}}}},
  familyEnrollments:{ST1:{account:'AC1'},ST2:{account:'AC1'},ST10:{account:'AC10'}},
  yearResults:{ST1:{term1:8},ST2:{term1:9},ST10:{term1:10}},
  fridayExamResults:{'2026-01-09':{ST1:8,ST2:9,ST10:10}},
  tossAttendance:{student:{ST1:{d:'P'},ST2:{d:'A'},ST10:{d:'P'}},teacher:{T2:{d:'P'}}},
  teacherMembership:{T2:{active:true}},openingLedger:[{account:'AC1',amountCents:5},{account:'AC10',amountCents:7}]}}
const proofs={projectId:PILOT_PROJECT,targetId:'A1',workspaceClean:true,oldChunksClean:true,firestoreClean:true,authClean:true,storageClean:true,noActiveReferences:true,oldSessionsRevoked:true,currentRevisionVerified:true,schoolIsolated:true};
test('all nine requested categories have strict IDs',()=>{
  const ids=['A1','T2','EMP3','E1','AC1','ST1','V1','PV1','TV1'];
  assert.equal(roles.length,9);
  roles.forEach((r,i)=>assert.doesNotThrow(()=>validateTarget(req(r,ids[i]))));
});
test('cross school, arbitrary path and Owner deletion denied',()=>{
  assert.throws(()=>validateTarget({...req('Admin','A1'),projectId:'toss-school-eight'}));
  assert.throws(()=>validateTarget(req('Employee','EMP1')));
  assert.throws(()=>validateTarget(req('Admin','O1')));
  assert.throws(()=>validateTarget(req('Teacher','T2/secret')));
});
test('family cascade requires explicit confirmation and cleans all years',()=>{
  const initial=fixture(),prior=structuredClone(initial);
  assert.throws(()=>planWorkspace(initial,req('Parent','AC1')),/confirmation/);
  const plan=planWorkspace(initial,req('Parent','AC1',{cascadeChildren:true}));
  assert.equal(plan.studentCount,2);assert.equal(plan.sessionsAffected,3);
  assert.deepEqual(plan.blockers,[]);assert.deepEqual(initial,prior);
  const a=plan.nextWorkspace.academic;
  assert.deepEqual(Object.keys(a.familyRegistry.parents),['AC10']);
  assert.deepEqual(Object.keys(a.familyRegistry.students),['ST10']);
  for(const s of [...a.sessions,...a.archivedSessions]){
    assert.deepEqual(Object.keys(s.familyAccounts),['AC10']);
    assert.deepEqual(Object.keys(s.familyEnrollments),['ST10']);
    assert.deepEqual(Object.keys(s.yearResults),['ST10']);
    assert.deepEqual(Object.keys(s.fridayExamResults['2026-01-09']),['ST10']);
    assert.deepEqual(s.openingLedger,[{account:'AC10',amountCents:7}]);
  }
});
test('AC1 can never remove AC10, including fee history',()=>{
  const s=fixture(),plan=planWorkspace(s,req('Parent','AC1',{cascadeChildren:true}));
  for(let i=0;i<2;i++)assert.deepEqual(plan.nextWorkspace.academic.sessions[i].familyAccounts.AC10,s.academic.sessions[i].familyAccounts.AC10);
});
test('one student leaves their parent and sibling untouched',()=>{
  const p=planWorkspace(fixture(),req('Student','ST1'));
  const r=p.nextWorkspace.academic.familyRegistry;
  assert.deepEqual(p.blockers,[]);assert.ok(r.parents.AC1);assert.ok(r.students.ST2);assert.ok(!r.students.ST1);
});
test('teacher and Employee alias resolve to the same record and clean teacher attendance',()=>{
  for(const target of [req('Teacher','T2'),req('Employee','EMP3')]){
    const p=planWorkspace(fixture(),target);
    assert.deepEqual(p.ids,['EMP3','T2']);assert.deepEqual(p.blockers,[]);
    assert.ok(!p.nextWorkspace.employeeDirectory.records.T2);
    assert.ok(p.nextWorkspace.employeeDirectory.records.O1);
    for(const s of p.nextWorkspace.academic.sessions)assert.ok(!s.tossAttendance.teacher.T2);
  }
});
test('Admin and Worker are isolated targets',()=>{
  assert.deepEqual(planWorkspace(fixture(),req('Admin','A1')).ids,['A1','EMP2']);
  assert.deepEqual(planWorkspace(fixture(),req('Worker','E1')).ids,['E1','EMP4']);
});
test('historical conflicting child owner blocks cascade',()=>{
  const s=fixture();s.academic.archivedSessions[0].familyEnrollments.ST1.account='AC10';
  assert.throws(()=>planWorkspace(s,req('Parent','AC1',{cascadeChildren:true})),/Conflicting/);
});
test('unreviewed references and visitor-to-staff links are detected instead of erased',()=>{
  const s=fixture();s.academic.sessions[0].unreviewed={T2:'data'};
  const p=planWorkspace(s,req('Teacher','T2'));
  assert.ok(p.blockers.includes('academic.sessions.0.unreviewed.T2'));
  s.employeeDirectory.records.T2.visitorApplicationId='tv1';
  const v=planWorkspace(s,req('Visitor Teacher','TV1'));
  assert.ok(v.blockers.includes('employeeDirectory.records.T2.visitorApplicationId'));
  assert.ok(v.nextWorkspace.employeeDirectory.records.T2);
});
test('only certified freed serials reused; occupied numbers and Owner bypassed',()=>{
  assert.deepEqual(reserveSerial({prefix:'A',next:11,released:[1,2],occupied:['A1','A10']}),{id:'A2',next:11,released:[]});
  assert.equal(reserveSerial({prefix:'A',next:11,occupied:['A10']}).id,'A11');
  const a=reserveSerial({prefix:'A',next:11,released:[1],occupied:['A1']});
  assert.equal(reserveSerial({prefix:'A',next:a.next,released:a.released,occupied:[]}).id,'A12');
  assert.equal(reserveSerial({prefix:'EMP',next:1,released:[1]}).id,'EMP2');
});
test('any missing cleanup proof prevents serial release',()=>{
  for(const key of Object.keys(proofs).filter(x=>!['targetId','projectId'].includes(x))){
    const p={...proofs,[key]:false};
    assert.equal(canReleaseSerial(p),false);
    assert.throws(()=>releaseVerifiedSerial({prefix:'A',serial:1,pool:[],proof:p}));
  }
  assert.deepEqual(releaseVerifiedSerial({prefix:'A',serial:1,pool:[2],proof:proofs}),[1,2]);
  assert.throws(()=>releaseVerifiedSerial({prefix:'T',serial:1,pool:[],proof:proofs}));
});

import { createWorker } from './worker.mjs';
const coverage = Object.fromEntries(['workspace','legacyChunks','firestore','authentication','storage','cachesAndBackups','uidBindings','writeFence','serialAllocator'].map(k=>[k,true]));
function adapterFixture({failPhase='',missing=false}={}){
  let step=[],state=fixture(),quarantined=false,release=false;
  return {projectId:PILOT_PROJECT,ownerUid:'owner-uid',get step(){return step},get released(){return release},get quarantined(){return quarantined},
    async verifyOwner(token){return {projectId:PILOT_PROJECT, uid:token==='owner-token'?'owner-uid':'admin-uid',isActualOwner:token==='owner-token'}},
    async inspect(request){return {workspace:structuredClone(state),revision:1,ownerUid:'owner-uid',
      target:{id:request.id,role:request.role,generation:'generation-1',uid:'old-uid'},coverage:{...coverage,storage:!missing},
      ambiguousReferences:0,inventoryHash:'a'.repeat(64)}},
    async acquireFence(x){step.push('fence');return {...x,enforced:true}},
    async revokeTargetAccess(){step.push('revoke')},
    async commitWorkspace(lock,{workspace}){step.push('workspace');state=workspace},
    async purgeExternalRecords(){step.push('external');if(failPhase==='external')throw Error('synthetic incomplete deletion')},
    async purgeUnreferencedHistoricalChunks(){step.push('chunks')},
    async independentlyVerifyPurge(){step.push('verify');return {...proofs,storageClean:failPhase!=='proof'}},
    async finalizeAndRelease(){step.push('release');release=true},
    async quarantine(){step.push('quarantine');quarantined=true}
  };
}
const workerRequest=req('Admin','A1');
test('read-only worker defaults to disabled; admin is not Owner',async()=>{
  const adapter=adapterFixture(),worker=createWorker(adapter);
  await assert.rejects(worker.inspect(workerRequest,'admin-token'),/Owner/);
  const p=await worker.inspect(workerRequest,'owner-token');
  assert.equal(p.executionEnabled,false);assert.equal(p.blockers.length,0);
  await assert.rejects(worker.execute({...workerRequest,fingerprint:p.fingerprint,confirmation:'DELETE A1'},'owner-token'),/not enabled/);
  assert.deepEqual(adapter.step,[]);
});
test('synthetic end-to-end worker releases only after verified purge',async()=>{
  const a=adapterFixture(),w=createWorker(a,{executionEnabled:true}),p=await w.inspect(workerRequest,'owner-token');
  assert.equal((await w.execute({...workerRequest,fingerprint:p.fingerprint,confirmation:'DELETE A1'},'owner-token')).status,'verified-deleted');
  assert.deepEqual(a.step,['fence','revoke','workspace','external','chunks','verify','release']);
});
test('incomplete permission/inventory or stale preview cannot start write',async()=>{
  const a=adapterFixture({missing:true}),w=createWorker(a,{executionEnabled:true}),p=await w.inspect(workerRequest,'owner-token');
  assert.ok(p.blockers.includes('Unverified storage'));
  await assert.rejects(w.execute({...workerRequest,fingerprint:p.fingerprint,confirmation:'DELETE A1'},'owner-token'),/incomplete/);
  assert.deepEqual(a.step,[]);
  const b=adapterFixture(),x=createWorker(b,{executionEnabled:true});
  await assert.rejects(x.execute({...workerRequest,fingerprint:'stale',confirmation:'DELETE A1'},'owner-token'),/changed/);
  assert.deepEqual(b.step,[]);
});
test('partial purge or failed independent proof quarantines and never releases serial',async()=>{
  for(const failPhase of ['external','proof']){
    const a=adapterFixture({failPhase}),w=createWorker(a,{executionEnabled:true}),p=await w.inspect(workerRequest,'owner-token');
    await assert.rejects(w.execute({...workerRequest,fingerprint:p.fingerprint,confirmation:'DELETE A1'},'owner-token'),/quarantined/);
    assert.equal(a.released,false);assert.equal(a.quarantined,true);
  }
});

test('historical-only student and transfer journal references purged without removing sibling or parent',()=>{
 const s=fixture(); delete s.academic.familyRegistry.students.ST1;
 s.academic.sessions[0].transferLeaves={parents:{},students:{ST1:{account:'AC1'},ST2:{account:'AC1'}}};
 s.academic.familyRegistry.transfers[0].children=['ST1','ST2'];s.academic.familyRegistry.transfers[0].leaves=['ST1'];
 const p=planWorkspace(s,req('Student','ST1'));assert.deepEqual(p.blockers,[]);
 assert.deepEqual(p.nextWorkspace.academic.familyRegistry.transfers[0].children,['ST2']);
 assert.deepEqual(p.nextWorkspace.academic.familyRegistry.transfers[0].leaves,[]);
 assert.ok(p.nextWorkspace.academic.sessions[0].transferLeaves.students.ST2);
 assert.ok(p.nextWorkspace.academic.familyRegistry.parents.AC1);
});
test('parent cascade covers historical-only transfer leaves and blocks different ownership',()=>{
 const s=fixture();delete s.academic.familyRegistry.parents.AC1;
 s.academic.sessions[0].transferLeaves={parents:{AC1:{date:'2023-01-01'},AC10:{}},students:{ST19:{account:'AC1'},ST10:{account:'AC10'}}};
 s.academic.familyRegistry.transfers[0].children=['ST19'];
 const p=planWorkspace(s,req('Parent','AC1',{cascadeChildren:true}));
 assert.ok(p.ids.includes('ST19'));assert.equal(p.blockers.length,0);
 assert.ok(p.nextWorkspace.academic.sessions[0].transferLeaves.parents.AC10);
 s.academic.archivedSessions[0].transferLeaves={students:{ST19:{account:'AC10'}}};
 assert.throws(()=>planWorkspace(s,req('Parent','AC1',{cascadeChildren:true})),/Conflicting/);
});
test('teacher punch receipt exact delimiter and unknown reference blocker',()=>{
 const s=fixture();s.academic.sessions[0].advanceTeacherPunchReceipts={'T2|2023-01-01':{},'T20|2023-01-01':{}};
 s.academic.sessions[0].unreviewed={description:'former T2 reference'};
 const p=planWorkspace(s,req('Teacher','T2'));assert.deepEqual(Object.keys(p.nextWorkspace.academic.sessions[0].advanceTeacherPunchReceipts),['T20|2023-01-01']);
 assert.ok(p.blockers.includes('academic.sessions.0.unreviewed.description'));
});
