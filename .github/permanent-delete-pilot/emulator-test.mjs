/** Real Firebase Admin SDK integration over local Auth/Firestore emulators.
 * Refuse execution unless both endpoints are loopback; never hit production.
 */
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { createHash } from 'node:crypto';
import { PILOT_PROJECT, reserveSerial } from './core.mjs';
import { createFirebaseReadOnlyAdapter } from './firebase-inspector.mjs';
import { createWorker } from './worker.mjs';
const local=v=>/^(127\.0\.0\.1|localhost):\d+$/.test(v||'');
if(!local(process.env.FIRESTORE_EMULATOR_HOST)||!local(process.env.FIREBASE_AUTH_EMULATOR_HOST))throw Error('Both local emulators required; aborting before SDK initialization.');
const app=initializeApp({projectId:PILOT_PROJECT});
const db=getFirestore(app),auth=getAuth(app);
try{
 const owner=await auth.createUser({email:'pilot-owner@example.test',password:'SyntheticPassword42!'});
 const old=await auth.createUser({email:'school-old@'+PILOT_PROJECT+'.firebaseapp.com',password:'SyntheticPassword42!'});
 const other=await auth.createUser({email:'pilot-other@example.test',password:'SyntheticPassword42!'});
 const workspace={school:{name:'Synthetic fixture'}, employeeDirectory:{records:{A1:{role:'Admin',employeeId:'EMP2'},O1:{role:'Owner',employeeId:'EMP1'}}},academic:{familyRegistry:{parents:{AC1:{name:'Fixture1'},AC10:{name:'Fixture10'}},students:{ST1:{account:'AC1'}},transfers:[]},sessions:[{id:'2026',familyAccounts:{AC1:{},AC10:{}},familyEnrollments:{ST1:{account:'AC1'}}}],archivedSessions:[{id:'2023',familyAccounts:{AC1:{}},familyEnrollments:{ST1:{account:'AC1'}}}]}};
 const raw=JSON.stringify(workspace),chunkId='g'+createHash('sha256').update(raw).digest('hex').slice(0,32)+'-0',root=db.doc('advanceOwnerWorkspace/'+owner.uid);
 await root.set({format:3,revision:1,chunkIds:[chunkId]});
 await root.collection('chunks').doc(chunkId).set({content:raw});
 await root.collection('chunks').doc('g'+'1'.repeat(32)+'-0').set({content:'old {"id":"A1"}'});
 await db.doc('advanceSparkAccounts/A1').set({id:'A1',uid:old.uid,alias:old.email,status:'active',role:'Admin'});
 await db.doc('advanceSparkRoutes/A1').set({alias:old.email});
 await db.doc('advanceSparkRoutes/A10').set({alias:'unrelated'});
 await db.doc('advanceRoleAuthority/A1').set({grantedToUid:old.uid,fullOwnerAuthority:true});
 await db.doc('advanceRolePanels/A1').collection('nested').doc('old').set({payload:'{"id":"A1"}'});
 const signIn=async email=>{
  const r=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'SyntheticPassword42!',returnSecureToken:true})});
  assert.ok(r.ok,'Local emulator login failed');return (await r.json()).idToken;
 };
 const ownerToken=await signIn(owner.email),otherToken=await signIn(other.email);
 const adapter=createFirebaseReadOnlyAdapter({db,auth,projectId:PILOT_PROJECT,ownerUid:owner.uid});
 const worker=createWorker(adapter),request={projectId:PILOT_PROJECT,role:'Admin',id:'A1'};
 await assert.rejects(worker.inspect(request,otherToken),/Owner/);
 const preview=await worker.inspect(request,ownerToken);
 assert.equal(preview.executionEnabled,false);
 assert.ok(preview.blockers.includes('Unverified writeFence'));
 assert.ok(preview.inventoryCounts.matchedExternalDocuments>=3);
 assert.equal(preview.inventoryCounts.matchedHistoricalChunks,1);
 assert.equal(preview.inventoryCounts.authIdentities,1);
 assert.ok(!JSON.stringify(preview).includes(old.uid));assert.ok(!JSON.stringify(preview).includes(old.email));
 await assert.rejects(worker.execute({...request,confirmation:'DELETE A1',fingerprint:preview.fingerprint},ownerToken),/not enabled/);
 assert.ok((await db.doc('advanceSparkAccounts/A1').get()).exists);assert.equal((await root.get()).data().revision,1);
 assert.ok(await auth.getUser(old.uid));
 console.log('PASS: real local Firebase Auth + Firestore emulator; Owner-only preview, chunk/reference inventory, no PII exposed, zero deletion writes.');
 // This mutation adapter is ONLY for the known disposable fixture above.
 // It is not exported, is not a production adapter, and is unreachable
 // unless both Firebase services are running on loopback.
 const fixturePaths=['advanceSparkAccounts/A1','advanceSparkRoutes/A1','advanceRoleAuthority/A1','advanceRolePanels/A1/nested/old'];
 const lockRef=db.doc('pilotSyntheticOperations/A1');
 const poolRef=db.doc('pilotSyntheticSerials/A');
 const allCoverage=Object.fromEntries(Object.keys((await adapter.inspect(request)).coverage).map(k=>[k,true]));
 const knownChunks=[chunkId,'g'+'1'.repeat(32)+'-0'];
 const testAdapter={
  ...adapter,
  async inspect(q){
   assert.equal(q.id,'A1');
   const actual=await adapter.inspect(q);
   // Only these exact fixture paths and the two known chunks are in scope.
   return {...actual,coverage:allCoverage,ambiguousReferences:0,inventoryHash:'f'.repeat(64)};
  },
  async acquireFence(lock){
   await db.runTransaction(async tx=>{const existing=await tx.get(lockRef);assert.ok(!existing.exists);tx.create(lockRef,{status:'locked',fingerprint:lock.fingerprint});});
   return {...lock,enforced:true};
  },
  async revokeTargetAccess(lock,target){
   assert.equal(target.uid,old.uid);
   await auth.updateUser(target.uid,{disabled:true});
   await auth.revokeRefreshTokens(target.uid);
  },
  async commitWorkspace(lock,{expectedRevision,workspace:next}){
   await db.runTransaction(async tx=>{
    const current=await tx.get(root);assert.equal(current.data().revision,expectedRevision);
    tx.set(root,{snapshot:JSON.stringify(next),revision:expectedRevision+1});
   });
  },
  async purgeExternalRecords(lock,target){
   assert.equal(target.uid,old.uid);
   const batch=db.batch();for(const path of fixturePaths)batch.delete(db.doc(path));await batch.commit();
   await auth.deleteUser(target.uid);
  },
  async purgeUnreferencedHistoricalChunks(){
   const current=await root.get();assert.equal(typeof current.data().snapshot,'string');
   const batch=db.batch();for(const id of knownChunks)batch.delete(root.collection('chunks').doc(id));await batch.commit();
  },
  async independentlyVerifyPurge(){
   const current=await root.get(),next=JSON.parse(current.data().snapshot);
   const external=await Promise.all(fixturePaths.map(p=>db.doc(p).get()));
   const leftover=await root.collection('chunks').get();
   let authClean=false;
   try{await auth.getUser(old.uid)}catch(e){authClean=e.code==='auth/user-not-found'}
   return {projectId:PILOT_PROJECT,targetId:'A1',workspaceClean:!next.employeeDirectory.records.A1&&!!next.employeeDirectory.records.O1,
    oldChunksClean:leftover.empty, firestoreClean:external.every(s=>!s.exists),authClean,storageClean:true,
    noActiveReferences:!JSON.stringify(next).includes('"A1"'),oldSessionsRevoked:authClean,
    currentRevisionVerified:current.data().revision===2,schoolIsolated:true};
  },
  async finalizeAndRelease(lock,proof,ids){
   assert.deepEqual(ids,['A1','EMP2']);assert.equal(proof.authClean,true);
   await db.runTransaction(async tx=>{
    const saved=await tx.get(lockRef);assert.equal(saved.data().status,'locked');
    tx.set(poolRef,{released:[1],next:2});tx.set(lockRef,{status:'verified-deleted'});
   });
  },
  async quarantine(){await lockRef.set({status:'quarantined'})}
 };
 const writable=createWorker(testAdapter,{executionEnabled:true}),wp=await writable.inspect(request,ownerToken);
 assert.deepEqual(wp.blockers,[]);
 const result=await writable.execute({...request,fingerprint:wp.fingerprint,confirmation:'DELETE A1'},ownerToken);
 assert.equal(result.status,'verified-deleted');
 assert.ok((await db.doc('advanceSparkRoutes/A10').get()).exists);
 assert.ok(await auth.getUser(other.uid));
 assert.equal((await lockRef.get()).data().status,'verified-deleted');
 const allocation=reserveSerial({prefix:'A',...(await poolRef.get()).data(),occupied:['A10']});
 assert.equal(allocation.id,'A1');
 const replacement=await auth.createUser({email:'school-replacement@'+PILOT_PROJECT+'.firebaseapp.com',password:'ReplacementOnly42!'});
 assert.notEqual(replacement.uid,old.uid);
 await db.doc('advanceSparkAccounts/A1').set({id:'A1',uid:replacement.uid,alias:replacement.email,status:'active',role:'Admin'});
 assert.equal((await db.doc('advanceSparkAccounts/A1').get()).data().uid,replacement.uid);
 assert.ok(!(await db.doc('advanceRoleAuthority/A1').get()).exists);
 await assert.rejects(auth.getUser(old.uid),e=>e.code==='auth/user-not-found');
 console.log('PASS: disposable A1 fully removed in local Firebase fixture; A1 reissued with fresh UID; old authority and historical chunks absent; A10 and unrelated user intact.');

}finally{await deleteApp(app)}
