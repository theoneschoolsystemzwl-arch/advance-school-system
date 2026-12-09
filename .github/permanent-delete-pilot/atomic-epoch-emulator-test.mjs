import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {createFenceStore} from './fence-store.mjs';
const projectId=process.env.TOSS_EMULATOR_PROJECT||'advance-school-system-zwl-2026',ownerUid='synthetic-toss-owner';
if(!['advance-school-system-zwl-2026','toss-school-seventeen'].includes(projectId))throw Error('Unapproved local synthetic project');
const local=v=>/^(127\.0\.0\.1|localhost):\d+$/.test(v||'');
if(!local(process.env.FIRESTORE_EMULATOR_HOST)||!local(process.env.FIREBASE_AUTH_EMULATOR_HOST))throw Error('Local emulators required.');
const app=initializeApp({projectId}),db=getFirestore(app),auth=getAuth(app);
const control=db.doc('advancePermanentDeleteControl/state'),account=db.doc('advanceSparkAccounts/A1'),other=db.doc('advanceSparkAccounts/A10');
const password='SyntheticPassword42!';
const base='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+projectId+'/databases/(default)/documents';
const name=path=>'projects/'+projectId+'/databases/(default)/documents/'+path;
try{
 await auth.createUser({uid:ownerUid,email:'synthetic-owner@example.test',password});
 await auth.createUser({uid:'synthetic-nonowner',email:'synthetic-other@example.test',password});
 async function token(email='synthetic-owner@example.test'){
  const r=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.ok(r.ok);return (await r.json()).idToken;
 }
 const update=(path,status)=>({update:{name:name(path),fields:{status:{stringValue:status}}}});
 const stamp=(uid,epoch,nonce=randomUUID())=>({update:{name:name('advancePermanentDeleteWriteStamps/'+uid),fields:{epoch:{integerValue:String(epoch)},nonce:{stringValue:nonce}}},updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]});
 async function commit(token,writes){
  const r=await fetch(base+':commit',{method:'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:JSON.stringify({writes})});
  if(r.status!==200&&r.status!==403)throw Error('Unexpected emulator status: '+r.status+' '+(await r.text()).slice(0,300));
  return r.status;
 }
 const t=await token(),foreign=await token('synthetic-other@example.test');
 const publicIntake=(key,epoch)=>({update:{name:name('advanceApplicantIntake/V'+key.repeat(20)),fields:{...Object.fromEntries(Object.entries({type:'Teacher',name:'Synthetic Applicant',email:'synthetic@example.test',phone:'+12345678901',details:'test only',status:'Requested'}).map(([k,v])=>[k,{stringValue:v}])),...(epoch===undefined?{}:{tossEpoch:{integerValue:String(epoch)}})}},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:false}});
 assert.equal(await commit(null,[publicIntake('A')]),200);
 assert.equal(await commit(t,[update('advanceSparkAccounts/A1','old')]),200);
 await other.set({status:'unrelated'});
 await control.set({projectId,locked:false,migrationReady:true,epoch:1});
 await db.doc('advancePermanentDeleteEpoch/state').set({projectId,locked:false,epoch:1});
 assert.equal(await commit(null,[publicIntake('B')]),403);
 assert.equal(await commit(null,[publicIntake('B',1)]),200);
 assert.equal(await commit(t,[update('advanceSparkAccounts/A1','nostamp')]),403);
 const n=randomUUID();
 assert.equal(await commit(t,[update('advanceSparkAccounts/A1','epoch-one'),stamp(ownerUid,1,n)]),200);
 // Workspace format permits 160 chunks. Verify rule-access costs for actual bulk writes.
 const chunks=Array.from({length:160},(_,i)=>({update:{name:name('advanceOwnerWorkspace/'+ownerUid+'/chunks/g'+'a'.repeat(32)+'-'+i),fields:{content:{stringValue:'synthetic chunk'}}},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]}));
 assert.equal(await commit(t,[...chunks,stamp(ownerUid,1)]),200);
 // Restore marker nonce before testing same-nonce replay of most recent commit.
 assert.equal(await commit(t,[stamp(ownerUid,1,n)]),200);
 assert.equal(await commit(t,[update('advanceSparkAccounts/A1','replay'),stamp(ownerUid,1,n)]),403);
 assert.equal(await commit(t,[update('advanceSparkAccounts/A1','no fresh stamp')]),403);
 assert.equal(await commit(foreign,[stamp(ownerUid,1)]),403);
 assert.equal(await commit(foreign,[update('advanceSparkAccounts/A1','other'),stamp('synthetic-nonowner',1)]),403);
 await control.update({locked:true});
 assert.equal(await commit(null,[publicIntake('C',1)]),403);
 assert.equal(await commit(t,[update('advanceSparkAccounts/A1','locked'),stamp(ownerUid,1)]),403);
 await account.delete();
 await control.update({locked:false,epoch:2});
 await db.doc('advancePermanentDeleteEpoch/state').update({locked:false,epoch:2});
 assert.equal(await commit(null,[publicIntake('C',1)]),403);
 assert.equal(await commit(null,[publicIntake('C',2)]),200);
 await auth.setCustomUserClaims(ownerUid,{tossDataEpoch:2});
 const refreshed=await token();
 assert.equal(await commit(refreshed,[update('advanceSparkAccounts/A1','old client refreshed token'),stamp(ownerUid,1)]),403);
 assert.equal(await commit(refreshed,[update('advanceSparkAccounts/A1','old no stamp')]),403);
 assert.ok(!(await account.get()).exists);
 assert.equal(await commit(refreshed,[update('advanceSparkAccounts/A1','new identity'),stamp(ownerUid,2)]),200);
 await db.doc('advanceRolePanels/A1').set({synthetic:true});
 assert.equal(await commit(refreshed,[{delete:name('advanceRolePanels/A1')},stamp(ownerUid,1)]),403);
 assert.ok((await db.doc('advanceRolePanels/A1').get()).exists);
 assert.equal((await account.get()).data().status,'new identity');
 assert.equal((await other.get()).data().status,'unrelated');
 assert.equal(await commit(refreshed,[{delete:name('advanceSparkAccounts/A1')},stamp(ownerUid,2)]),403); // legacy client restriction retained
 assert.equal(await commit(refreshed,[{delete:name('advanceRolePanels/A1')},stamp(ownerUid,2)]),200);
 assert.equal(await commit(refreshed,[update('advancePermanentDeleteControl/state','try'),stamp(ownerUid,2)]),403);
 // Idempotent same-commit serial allocation for linked role/employee and family/student IDs.
 for(const [p,next,released] of [['A',11,[1]],['EMP',21,[2]],['AC',11,[1]],['ST',20,[1,2]]])
   await db.doc('advancePermanentDeleteSerials/'+p).set({projectId,next,released});
 const store=createFenceStore({db,projectId,ownerUid,atomicStamp:true});
 const reservationId=randomUUID();
 const [a,b,c]=await Promise.all([
  store.reserveMany({reservationId,prefixes:['A','EMP'],occupied:[]}),
  store.reserveMany({reservationId,prefixes:['A','EMP'],occupied:[]}),
  store.reserveMany({reservationId:randomUUID(),prefixes:['A','EMP'],occupied:[]})]);
 assert.deepEqual(a,b);
 assert.equal(new Set([...a.ids,...c.ids]).size,4);
 assert.deepEqual(new Set([...a.ids,...c.ids]),new Set(['A1','EMP2','A11','EMP21']));
 const family=await store.reserveMany({reservationId:randomUUID(),prefixes:['AC','ST','ST','ST'],occupied:[]});
 assert.deepEqual(family.ids,['AC1','ST1','ST2','ST20']);
 await assert.rejects(store.reserveMany({reservationId,prefixes:['T','EMP'],occupied:[]}),/mismatched/);
 assert.equal(await commit(refreshed,[update('advancePermanentDeleteReservations/'+reservationId,'attempt'),stamp(ownerUid,2)]),403);
 await control.update({epoch:3});await db.doc('advancePermanentDeleteEpoch/state').update({epoch:3});
 await assert.rejects(store.reserveMany({reservationId,prefixes:['A','EMP'],occupied:[]}),/stale/);
 console.log('PASS: atomic role/EMP and family/student group reservations, unique concurrent results, exact idempotent retry, old epoch receipt refused.');
 console.log('PASS: actual reviewed rules; same-commit stamp mandatory; stale clients with refreshed Auth token cannot recreate OR delete new A1; unrelated A10 preserved; control remains server-only.');
}finally{await deleteApp(app)}
