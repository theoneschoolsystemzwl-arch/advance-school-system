/** Real local Firestore/Auth preview queue; disposable synthetic identities. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {createPreviewQueue} from './request-queue.mjs';
const projectId=process.env.TOSS_EMULATOR_PROJECT||'advance-school-system-zwl-2026',ownerUid='synthetic-toss-owner';
if(!['advance-school-system-zwl-2026','toss-school-seventeen'].includes(projectId))throw Error('Unapproved synthetic emulator project.');
const loopback=s=>/^(127\.0\.0\.1|localhost):\d+$/.test(s||'');
if(!loopback(process.env.FIRESTORE_EMULATOR_HOST)||!loopback(process.env.FIREBASE_AUTH_EMULATOR_HOST))throw Error('Local emulators required.');
const app=initializeApp({projectId}),db=getFirestore(app),auth=getAuth(app);
const account=(uid,email)=>auth.createUser({uid,email,password:'SyntheticPassword42!'});
const token=async email=>{
 const res=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'SyntheticPassword42!',returnSecureToken:true})});
 assert.ok(res.ok);return (await res.json()).idToken;
};
const base='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+projectId+'/databases/(default)/documents/';
const uid='synthetic-nonowner';
try{
 await account(ownerUid,'owner@example.test');await account(uid,'member@example.test');
 const [o,m]=await Promise.all([token('owner@example.test'),token('member@example.test')]);
 async function create(t,requestId,extra={}){
  const fields={ownerUid:{stringValue:ownerUid},projectId:{stringValue:projectId},role:{stringValue:'Admin'},id:{stringValue:'A1'},cascadeChildren:{booleanValue:false},status:{stringValue:'preview-requested'},...extra};
  const name='projects/'+projectId+'/databases/(default)/documents/advancePermanentDeleteRequests/'+requestId;
  return fetch(base.slice(0,-1)+':commit',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({writes:[{update:{name,fields},currentDocument:{exists:false},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]}]})});
 }
 const queueState=db.doc('advancePermanentDeleteQueue/state');
 assert.equal((await create(o,randomUUID())).status,403);
 await queueState.set({projectId,ownerUid,previewEnabled:true});
 assert.equal((await create(m,randomUUID(),{ownerUid:{stringValue:uid}})).status,403);
 assert.equal((await create(o,randomUUID(),{projectId:{stringValue:'toss-school-one'}})).status,403);
 assert.equal((await create(o,randomUUID(),{status:{stringValue:'confirmed'}})).status,403);
 assert.equal((await create(o,randomUUID(),{id:{stringValue:'O1'}})).status,403);
 let id=randomUUID();assert.equal((await create(o,id)).status,200);
 const ref=db.doc('advancePermanentDeleteRequests/'+id);
 const bad=await fetch(base+'advancePermanentDeleteRequests/'+id,{method:'PATCH',headers:{Authorization:'Bearer '+o,'Content-Type':'application/json'},body:JSON.stringify({fields:{status:{stringValue:'confirmed'}}})});
 assert.equal(bad.status,403);
 const adapter={projectId,ownerUid,inspect:async()=>({target:{id:'A1',role:'Admin',generation:'fixture'},ownerUid,workspace:{academic:{familyRegistry:{parents:{},students:{}},sessions:[]},employeeDirectory:{records:{A1:{role:'Admin',employeeId:'EMP2',name:'private fixture'}}}},revision:1,inventoryHash:'a'.repeat(64),coverage:{},ambiguousReferences:0})};
 const q=createPreviewQueue({db,adapter,projectId,ownerUid,timestamp:()=>FieldValue.serverTimestamp()});
 assert.equal((await q.processOne()).status,'preview-ready');
 const stored=(await ref.get()).data();assert.equal(stored.status,'preview-ready');assert.equal(stored.result.executionEnabled,false);
 assert.ok(!JSON.stringify(stored).includes('private fixture'));
 assert.equal((await q.processOne()).status,'idle');
 const get=(t)=>fetch(base+'advancePermanentDeleteRequests/'+id,{headers:{Authorization:'Bearer '+t}});
 assert.equal((await get(o)).status,200);assert.equal((await get(m)).status,403);
 console.log('PASS: staged reviewed rules, actual local Auth/Firestore; owner-only request, denied nonowner/cross-project/confirm/Owner target, immutable preview, safe server result and no delete execution.');
}finally{await deleteApp(app)}
