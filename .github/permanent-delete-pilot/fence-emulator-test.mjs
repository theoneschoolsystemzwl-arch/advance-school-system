/** End-to-end local rules and server fence transaction test. Requires loopback. */
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import { createWorkspaceStore } from './workspace-store.mjs';
import { loadWorkspace } from './firebase-inspector.mjs';
import { getAuth } from 'firebase-admin/auth';
import { createAuthStore } from './auth-store.mjs';
import { createExternalStore } from './external-store.mjs';
import { createFenceStore } from './fence-store.mjs';
const projectId='advance-school-system-zwl-2026',ownerUid='synthetic-toss-owner';
const local=v=>/^(127\.0\.0\.1|localhost):\d+$/.test(v||'');
if(!local(process.env.FIRESTORE_EMULATOR_HOST)||!local(process.env.FIREBASE_AUTH_EMULATOR_HOST))throw Error('Local emulators required.');
const app=initializeApp({projectId}),db=getFirestore(app),auth=getAuth(app);
const control=db.doc('advancePermanentDeleteControl/state');
const workspace=db.doc('advanceOwnerWorkspace/'+ownerUid);
const account=db.doc('advanceSparkAccounts/A1');
const password='SyntheticPassword42!';
try{
 await auth.createUser({uid:ownerUid,email:'synthetic-owner@example.test',password});
 async function token(){
  const response=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'synthetic-owner@example.test',password,returnSecureToken:true})});
  assert.ok(response.ok);return (await response.json()).idToken;
 }
 const base='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+projectId+'/databases/(default)/documents/';
 async function write(path,authToken,status='active'){
  return fetch(base+path,{method:'PATCH',headers:{Authorization:'Bearer '+authToken,'Content-Type':'application/json'},body:JSON.stringify({fields:{status:{stringValue:status}}})});
 }
 async function read(path,authToken){return fetch(base+path,{headers:{Authorization:'Bearer '+authToken}})}
 const old=await token();
 // Unmodified rules authorization is preserved before any control state exists.
 assert.equal((await write('advanceSparkAccounts/A1',old)).status,200);
 assert.equal((await read('advanceSparkAccounts/A1',old)).status,200);
 assert.equal((await write('advancePermanentDeleteControl/state',old)).status,403);
 const original=JSON.stringify({old:'A1',unrelated:'keep'});
 await workspace.set({snapshot:original,revision:1});
 const oldId='g'+'2'.repeat(32)+'-0',oldContent='old historical A1';
 await workspace.collection('chunks').doc(oldId).set({content:oldContent});
 await db.doc('advancePermanentDeleteSerials/A').set({projectId,next:2,released:[]});
 await db.doc('advancePermanentDeleteSerials/EMP').set({projectId,next:3,released:[]});
 const store=createFenceStore({db,projectId,ownerUid});
 const args={projectId,ownerUid,ids:['A1','EMP2'],revision:1,fingerprint:'a'.repeat(64)};
 await assert.rejects(store.acquireFence(args),/migration/);
 await control.set({projectId,locked:false,migrationReady:true,epoch:1});
 // Old clients with no epoch are now read-only, even though they are Owner.
 assert.equal((await write('advanceSparkAccounts/A1',old,'blocked')).status,403);
 await auth.setCustomUserClaims(ownerUid,{tossDataEpoch:1});
 const epoch1=await token();
 assert.equal((await write('advanceSparkAccounts/A1',epoch1,'active')).status,200);
 const fence=await store.acquireFence(args);
 await assert.rejects(store.acquireFence(args),/locked/);
 assert.equal((await write('advanceSparkAccounts/A1',epoch1,'blocked')).status,403);
 assert.equal((await read('advanceSparkAccounts/A1',epoch1)).status,200);
 const authStore=createAuthStore({db,auth,projectId,ownerUid});
 const oldAlias='synthetic-a1@'+projectId+'.firebaseapp.com';
 const oldUser=await auth.createUser({uid:'synthetic-old-a1',email:oldAlias,password});
 const identity={uid:oldUser.uid,alias:oldAlias,creationTime:oldUser.metadata.creationTime};
 await assert.rejects(authStore.purgeReviewed(fence,[{...identity,uid:ownerUid}]),/evidence/);
 await assert.rejects(authStore.purgeReviewed(fence,[{...identity,creationTime:'wrong-generation'}]),/generation/);
 assert.equal((await authStore.purgeReviewed(fence,[identity])).verifiedAbsent,1);
 await assert.rejects(auth.getUser(oldUser.uid),e=>e.code==='auth/user-not-found');
 const external=createExternalStore({db,projectId,ownerUid});
 const scope={ownerUid,ids:['A1','EMP2'],uids:[],aliases:[]};
 const other=db.doc('advanceSparkAccounts/A10');
 const payroll=db.doc('advanceStaffPayroll/2023/months/A1_2023-01');
 const registry=db.doc('advanceStaffRegistry/identity');
 await other.set({id:'A10'});
 await payroll.set({sessionId:'2023',staffId:'A1',month:'2023-01'});
 await registry.set({ids:{O1:'EMP1',A1:'EMP2',A10:'EMP20'},revision:1,nextEmp:21,nextRole:{A:11,T:1,E:1}});
 async function reviewed(ref,action='delete'){
  const s=await ref.get();return {path:ref.path,action,updateTime:String(s.updateTime.seconds)+':'+String(s.updateTime.nanoseconds)};
 }
 const oldRecord=await reviewed(account);
 await assert.rejects(external.applyReviewed(fence,scope,[await reviewed(other)]),/action mismatch/);
 await assert.rejects(external.applyReviewed(fence,{...scope,ids:['A10']},[await reviewed(other)]),/scope/);
 await account.update({status:'blocked'});
 await assert.rejects(external.applyReviewed(fence,scope,[oldRecord]),/changed/);
 const applied=await external.applyReviewed(fence,scope,[await reviewed(account),await reviewed(payroll),await reviewed(registry,'patch')]);
 assert.equal(applied.deleted,2);assert.equal(applied.patched,1);
 assert.ok(!(await account.get()).exists);assert.ok(!(await payroll.get()).exists);assert.ok((await other.get()).exists);
 assert.deepEqual((await registry.get()).data().ids,{O1:'EMP1',A10:'EMP20'});
 assert.equal((await registry.get()).data().nextEmp,21);
 const ws=createWorkspaceStore({db,projectId,ownerUid,timestamp:()=>FieldValue.serverTimestamp()});
 const digest=s=>createHash('sha256').update(s).digest('hex');
 const nextWorkspace={unrelated:'keep',big:'𐐷'.repeat(200000)};
 await assert.rejects(ws.commitWorkspace(fence,{expectedRevision:1,workspace:nextWorkspace,expectedHash:'0'.repeat(64)}),/changed/);
 const saved=await ws.commitWorkspace(fence,{expectedRevision:1,workspace:nextWorkspace,expectedHash:digest(original)});
 assert.equal(saved.revision,2);assert.ok(saved.activeChunks.length>=2);
 assert.deepEqual((await loadWorkspace(db,ownerUid)).workspace,nextWorkspace);
 await assert.rejects(ws.purgeReviewedChunks(fence,[{id:saved.activeChunks[0],hash:'0'.repeat(64)}]),/live/);
 await assert.rejects(ws.purgeReviewedChunks(fence,[{id:oldId,hash:'0'.repeat(64)}]),/changed/);
 await ws.purgeReviewedChunks(fence,[{id:oldId,hash:digest(oldContent)}]);
 assert.ok(!(await workspace.collection('chunks').doc(oldId).get()).exists);
 assert.deepEqual((await loadWorkspace(db,ownerUid)).workspace,nextWorkspace);
 const proof={projectId,targetId:'A1',workspaceClean:true,oldChunksClean:true,firestoreClean:true,authClean:true,storageClean:true,noActiveReferences:true,oldSessionsRevoked:true,currentRevisionVerified:true,schoolIsolated:true,verifiedIds:['A1','EMP2']};
 await assert.rejects(store.finalizeAndRelease(fence,{...proof,verifiedIds:['A1']},args.ids),/Every related/);
 assert.equal((await control.get()).data().locked,true);
 const released=await store.finalizeAndRelease(fence,proof,args.ids);
 assert.equal(released.epoch,2);
 // A1 no longer exists. The token that had access before deletion cannot
 // recreate its old record after unlock because epoch advanced atomically.
 assert.equal((await write('advanceSparkAccounts/A1',epoch1,'old-data')).status,403);
 await auth.setCustomUserClaims(ownerUid,{tossDataEpoch:2});
 const epoch2=await token();
 const reservations=await Promise.all([store.reserve('A',[]),store.reserve('A',[])]);
 assert.deepEqual(new Set(reservations),new Set(['A1','A2']));
 assert.equal((await write('advanceSparkAccounts/A1',epoch2,'new-data')).status,200);
 assert.equal((await account.get()).data().status,'new-data');
 const fresh=await auth.createUser({email:oldAlias,password:'DifferentSynthetic42!'});
 assert.notEqual(fresh.uid,oldUser.uid);
 assert.equal((await write('advancePermanentDeleteSerials/A',epoch2)).status,403);
 assert.equal((await write('advancePermanentDeleteOperations/fake',epoch2)).status,403);
 console.log('PASS: reviewed Master rules + server fence; existing access retained while disabled; locked writes denied; stale epoch cannot recreate purged A1; two concurrent reservations are unique; large chunked workspace commit and reviewed historical chunk cleanup preserve unrelated data; exact external payroll/registry cleanup, protected Owner and unrelated A10, old Auth UID revoked/deleted and new UID verified.');
}finally{await deleteApp(app)}
