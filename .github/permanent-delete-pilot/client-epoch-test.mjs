import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {pinClientEpoch} from './client-epoch.mjs';
const projectId='toss-school-seventeen';
function fixture(epoch=1){
 const app={options:{projectId},name:'default'},other={options:{projectId},name:'secondary'};
 const auths=new Map([[app,{currentUser:{uid:'owner'}}],[other,{currentUser:{uid:'teacher'}}]]);
 const dbs=new Map([[app,{name:'owner'}],[other,{name:'teacher'}]]);
 const commits=[];let reads=0;
 const ref=(db,...p)=>({firestore:db,path:p.join('/')});
 function batch(){const writes=[];const api={};for(const type of ['set','update','delete'])api[type]=(...args)=>{writes.push([type,...args]);return api};api.commit=async()=>{commits.push(writes)};api.get=async()=>({exists:()=>true});return api}
 const sdk={getFirestore:a=>dbs.get(a),doc:(db,...p)=>db.firestore?ref(db.firestore,db.path,randomUUID()):ref(db,...p),
 setDoc:async(ref,value)=>{commits.push([['set',ref,value]])},getDocFromServer:async()=>{reads++;return{exists:()=>epoch!==null,data:()=>({epoch,projectId,locked:false})}},serverTimestamp:()=>({timestamp:true}),writeBatch:batch,
 runTransaction:async(db,callback)=>{const b=batch();const result=await callback(b);await b.commit();return result}};
 return {app,other,auths,dbs,commits,sdk,authSdk:{getAuth:a=>auths.get(a)},reads:()=>reads};
}
test('epoch is pinned once; all SDK mutations carry exact app UID and immutable epoch',async()=>{
 const f=fixture();const sdk=await pinClientEpoch(f.sdk,f.authSdk,f.app,projectId);
 const db=sdk.getFirestore(f.app),other=sdk.getFirestore(f.other),r=sdk.doc(db,'accounts','A1');
 await sdk.setDoc(r,{name:'new'});await sdk.updateDoc(r,{name:'changed'});await sdk.deleteDoc(r);
 await sdk.addDoc(sdk.doc(db,'list'),{x:1});
 const b=sdk.writeBatch(other);b.set(sdk.doc(other,'staff','T1'),{}).delete(sdk.doc(other,'staff','T2'));await b.commit();
 await sdk.runTransaction(db,async tx=>{await tx.get(r);tx.set(r,{value:2});return 42});
 await sdk.runTransaction(db,async tx=>{await tx.get(r)});
 assert.equal(f.reads(),1);assert.equal(f.commits.length,7);
 for(let i=0;i<6;i++){const s=f.commits[i].at(-1);assert.equal(s[0],'set');assert.equal(s[1].path,'advancePermanentDeleteWriteStamps/'+(i===4?'teacher':'owner'));assert.equal(s[2].epoch,1);assert.match(s[2].nonce,/^[a-f0-9-]{36}$/)}
 assert.deepEqual(f.commits[6],[]);
});
test('changes in current auth, cross-project context and oversized batch fail closed',async()=>{
 const f=fixture();const sdk=await pinClientEpoch(f.sdk,f.authSdk,f.app,projectId);
 const db=sdk.getFirestore(f.app),r=sdk.doc(db,'accounts','A1'),b=sdk.writeBatch(db);b.set(r,{});
 f.auths.get(f.app).currentUser={uid:'new-user'};assert.throws(()=>b.commit(),/reload/);
 assert.throws(()=>sdk.getFirestore({options:{projectId:'toss-school-one'}}),/reload/);
 const big=sdk.writeBatch(db);for(let i=0;i<499;i++)big.set(r,{});assert.throws(()=>big.set(r,{}),/reload/);
 assert.equal(f.commits.length,0);
});
test('absent control mirror leaves legacy behavior only; never hot upgrades the old runtime',async()=>{
 const f=fixture(null);const sdk=await pinClientEpoch(f.sdk,f.authSdk,f.app,projectId);
 const db=sdk.getFirestore(f.app);await sdk.setDoc(sdk.doc(db,'accounts','A1'),{});
 assert.equal(f.commits[0].length,1);assert.equal(sdk.tossPinnedEpoch,null);
});

test('public legacy applicant create gets pinned epoch; other anonymous writes are blocked',async()=>{
 const f=fixture();f.auths.get(f.app).currentUser=null;
 const sdk=await pinClientEpoch(f.sdk,f.authSdk,f.app,projectId);
 const db=sdk.getFirestore(f.app),intake=sdk.doc(db,'advanceApplicantIntake','V'+'A'.repeat(20));
 await sdk.setDoc(intake,{name:'synthetic'});
 assert.equal(f.commits[0][0][2].tossEpoch,1);
 assert.throws(()=>sdk.setDoc(intake,{tossEpoch:2}),/reload/);
 assert.throws(()=>sdk.setDoc(sdk.doc(db,'advanceSparkAccounts','A1'),{}),/reload/);
});
