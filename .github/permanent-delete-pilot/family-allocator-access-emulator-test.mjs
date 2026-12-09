import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
const projectId='toss-school-seventeen',ownerUid='synthetic-toss-owner';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')||!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||''))throw Error('Loopback only');
const app=initializeApp({projectId}),db=getFirestore(app),auth=getAuth(app);
const base='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+projectId+'/databases/(default)/documents';
const name=p=>'projects/'+projectId+'/databases/(default)/documents/'+p;
try{
 async function token(uid){const email=uid+'@example.test',password='SyntheticPassword42!';await auth.createUser({uid,email,password});const r=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});assert.ok(r.ok);return (await r.json()).idToken;}
 const t=await token(ownerUid),foreignUid='synthetic-outsider',foreign=await token(foreignUid);
 const stamp=(uid,epoch)=>({update:{name:name('advancePermanentDeleteWriteStamps/'+uid),fields:{epoch:{integerValue:''+epoch},nonce:{stringValue:randomUUID()}}},updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}]});
 const pool=(p,next,released,epoch=2,school=projectId)=>({update:{name:name('advancePermanentDeleteSerials/'+p),fields:{projectId:{stringValue:school},next:{integerValue:''+next},released:{arrayValue:{values:released.map(n=>({integerValue:''+n}))}},epoch:{integerValue:''+epoch}}}});
 async function commit(token,writes){const r=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({writes})});if(![200,403].includes(r.status))throw Error('Unexpected response '+r.status);return r.status;}
 const adminUid='synthetic-delegated-admin',admin=await token(adminUid);
 await db.doc('advanceAdminBindings/'+adminUid).set({id:'A2'});
 await db.doc('advanceSparkAccounts/A2').set({id:'A2',uid:adminUid,role:'Admin',status:'active',alias:adminUid+'@example.test',profile:{id:'A2',role:'Admin',permissions:Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'write']))}});
 const control=db.doc('advancePermanentDeleteControl/state');
 await control.set({projectId,locked:false,migrationReady:true,epoch:2});
 for(const [p,next,released] of [['A',10,[1,3]],['EMP',20,[2]],['AC',30,[1]],['ST',40,[7]],['TV',5,[]]])await db.doc('advancePermanentDeleteSerials/'+p).set({projectId,next,released});
 assert.equal(await commit(t,[pool('A',10,[1,3,4]),stamp(ownerUid,2)]),403,'release injection');
 assert.equal(await commit(t,[pool('A',9,[1,3]),stamp(ownerUid,2)]),403,'decrement');
 assert.equal(await commit(t,[pool('A',11,[1,3]),stamp(ownerUid,2)]),403,'skip released');
 assert.equal(await commit(t,[pool('A',10,[3],2,'toss-school-one'),stamp(ownerUid,2)]),403,'cross school');
 assert.equal(await commit(foreign,[pool('A',10,[3]),stamp(foreignUid,2)]),403,'unauthorized');
 assert.equal(await commit(t,[pool('A',10,[3])]),403,'missing epoch stamp');
 assert.equal(await commit(t,[pool('A',10,[3]),stamp(ownerUid,1)]),403,'stale browser');
 assert.equal(await commit(t,[pool('A',10,[3]),pool('EMP',20,[]),stamp(ownerUid,2)]),200,'A1 + EMP2');
 assert.equal(await commit(t,[pool('AC',30,[]),pool('ST',41,[]),stamp(ownerUid,2)]),200,'AC1 + ST7 + ST40');
 assert.equal(await commit(admin,[pool('AC',31,[]),pool('ST',42,[]),stamp(adminUid,2)]),200,'Existing delegated workspace Admin can admit without Owner grant');
 assert.equal(await commit(foreign,[pool('AC',32,[]),stamp(foreignUid,2)]),403,'outsider family allocation denied');
 assert.equal(await commit(t,[pool('TV',6,[]),stamp(ownerUid,2)]),403,'visitor remains disabled');
 await control.update({locked:true});assert.equal(await commit(t,[pool('A',10,[]),stamp(ownerUid,2)]),403,'locked');
 console.log('PASS: actual staged rules and auth: linked staff/family allocation, stale epoch, injection, unauthorized, cross-school, and locked attempts denied.');
}finally{await deleteApp(app)}
