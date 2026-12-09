import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projects, lookupSchool, assertScopedProject } from './project-scope.mjs';
import { validateTarget, planWorkspace, releaseVerifiedSerial } from './core.mjs';
import { createWorker } from './worker.mjs';
import { createFirebaseReadOnlyAdapter } from './firebase-inspector.mjs';
const fixture=()=>({school:{name:'Synthetic'},employeeDirectory:{records:{O1:{role:'Owner',employeeId:'EMP1'},A1:{role:'Admin',employeeId:'EMP2'}}},academic:{familyRegistry:{parents:{},students:{},transfers:[]},sessions:[],archivedSessions:[]}});
const proof={workspaceClean:true,oldChunksClean:true,firestoreClean:true,authClean:true,storageClean:true,noActiveReferences:true,oldSessionsRevoked:true,currentRevisionVerified:true,schoolIsolated:true,targetId:'A1'};
test('Master + 17 projects have unique school IDs and project IDs, with exact account routing',()=>{
 assert.equal(projects.length,18);
 assert.equal(new Set(projects.map(x=>x.projectId)).size,18);
 assert.equal(new Set(projects.map(x=>x.schoolId)).size,18);
 for(const [i,p] of projects.entries())assert.equal(p.ownerAccount,i<=7?'theoneschoolsystemzwl@gmail.com':'tosszwl786@gmail.com');
 assert.equal(lookupSchool('S08').projectId,'toss-school-eight');
});
test('all 18 projects validate local targets and reject all 306 cross-project combinations',()=>{
 let denied=0;
 for(const target of projects){
  const req={projectId:target.projectId,role:'Admin',id:'A1'};
  assert.doesNotThrow(()=>validateTarget(req,target.projectId));
  assert.equal(planWorkspace(fixture(),req,target.projectId).nextWorkspace.employeeDirectory.records.A1,undefined);
  for(const other of projects.filter(p=>p!==target)){
   assert.throws(()=>validateTarget(req,other.projectId),/Cross-project/);
   assert.throws(()=>releaseVerifiedSerial({prefix:'A',serial:1,pool:[],proof:{...proof,projectId:target.projectId}},other.projectId),/incomplete/);
   denied++;
  }
  assert.deepEqual(releaseVerifiedSerial({prefix:'A',serial:1,pool:[],proof:{...proof,projectId:target.projectId}},target.projectId),[1]);
 }
 assert.equal(denied,306);
});
test('same UID and serial in different schools never authorize a remote project',async()=>{
 for(const p of projects){
  const adapter={projectId:p.projectId,ownerUid:'same-uid',verifyOwner:async token=>({uid:'same-uid',projectId:token,isActualOwner:true}),
   inspect:async()=>({target:{role:'Admin',id:'A1',generation:'test',uid:'old'},ownerUid:'same-uid',workspace:fixture(),revision:1,inventoryHash:'b'.repeat(64),ambiguousReferences:0,coverage:{}})};
  const worker=createWorker(adapter);
  const r={projectId:p.projectId,role:'Admin',id:'A1'};
  assert.equal((await worker.inspect(r,p.projectId)).projectId,p.projectId);
  assert.equal((await worker.inspect(r,p.projectId)).executionEnabled,false);
  for(const other of projects.filter(q=>q!==p)){
   await assert.rejects(worker.inspect(r,other.projectId),/Owner/);
   await assert.rejects(worker.inspect({...r,projectId:other.projectId},p.projectId),/Cross-project/);
  }
 }
});
test('Firebase SDK and token audience must agree with the per-project server',async()=>{
 for(const p of projects){
  const other=projects.find(q=>q!==p);
  assert.throws(()=>createFirebaseReadOnlyAdapter({projectId:p.projectId,ownerUid:'same-uid',db:{projectId:other.projectId},auth:{}}),/mismatch/);
  const adapter=createFirebaseReadOnlyAdapter({projectId:p.projectId,ownerUid:'same-uid',db:{projectId:p.projectId},
   auth:{app:{options:{projectId:p.projectId}},verifyIdToken:async token=>({uid:'same-uid',aud:token,iss:'https://securetoken.google.com/'+token})}});
  assert.equal((await adapter.verifyOwner(p.projectId)).isActualOwner,true);
  assert.equal((await adapter.verifyOwner(other.projectId)).isActualOwner,false);
 }
});
test('unrecognized projects can never be bound even when requested and bound match',()=>assert.throws(()=>assertScopedProject('wrong','wrong'),/Unknown/));
