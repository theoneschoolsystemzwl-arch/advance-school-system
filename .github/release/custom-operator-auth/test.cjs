'use strict';
const assert=require('node:assert/strict');
const {createStore}=require('./account-store.cjs');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const dir=mkdtempSync(join(tmpdir(),'toss-auth-fixture-')),file=join(dir,'school.sqlite');
const projectId='school-test',ownerUid='owner-test';
let cleanup=false,called=null;
const config={file,projectId,ownerUid,authorizeOwner:async token=>token==='owner'?{projectId,uid:ownerUid,role:'Owner'}:{projectId,uid:'operator',role:'Admin'},purgeByUid:async p=>{called=p;return {school:projectId,uid:p.uid,records:cleanup,storage:cleanup,history:cleanup}}};
(async()=>{
 let s=createStore(config);
 try{
  await assert.rejects(s.create('operator',{id:'A1',name:'Synthetic Admin'}));
  await assert.rejects(s.create('owner',{id:'EMP1',name:'Protected'}));
  const first=await s.create('owner',{id:'A1',name:'Synthetic Admin',mobile:'sample',password:'test-only-password-01'});
  assert.equal(first.role,'Admin');assert.equal(first.password,'test-only-password-01');
  assert(!(await s.list('owner'))[0].password);
  const logged=await s.login('a1',first.password);assert.equal(s.verify(logged.token).uid,first.uid);
  await s.update('owner','A1',{mobile:'changed'});assert.equal(s.verify(logged.token).mobile,'changed');
  const reset=await s.reset('owner','A1','test-only-password-02');assert.equal(reset.uid,first.uid);assert.throws(()=>s.verify(logged.token));await assert.rejects(s.login('A1',first.password));
  const l2=await s.login('A1',reset.password);await s.setBlocked('owner','A1',true);assert.throws(()=>s.verify(l2.token));
  await s.setBlocked('owner','A1',false);await s.login('A1',reset.password);
  await assert.rejects(s.remove('owner','A1','A10'));await assert.rejects(s.remove('owner','A1','A1'));
  assert.equal(called.uid,first.uid);assert.equal((await s.list('owner'))[0].status,'deleting');
  await assert.rejects(s.create('owner',{id:'A1',name:'Replacement'}));
  cleanup=true;assert.equal((await s.remove('owner','A1','A1')).available,true);
  const replacement=await s.create('owner',{id:'A1',name:'Replacement'});
  assert.notEqual(replacement.uid,first.uid);
  assert.throws(()=>s.verify(l2.token));
  for(const [id,role] of [['T1','Teacher'],['C1','Coordinator'],['E1','Worker'],['EMP2','Employee'],['AC1','Parent'],['ST1','Student'],['TV1','Teacher Visitor'],['PV1','Parent Visitor']]){
   assert.equal((await s.create('owner',{id,name:'Synthetic '+role})).role,role);
  }
  s.close();s=createStore(config);assert.equal((await s.list('owner')).length,9);
  assert.throws(()=>createStore({...config,projectId:'other-school'}));
  console.log('PASS owner-only management, protected primary Owner, durable per-school account store, password hashing, reset, block, session revocation, cleanup before serial reuse and role separation.');
 }finally{s.close();rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
