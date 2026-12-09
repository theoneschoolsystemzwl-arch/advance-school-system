import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
const projectId='toss-school-seventeen';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')||!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||''))throw Error('Loopback only');
const app=initializeApp({projectId}),db=getFirestore(app),auth=getAuth(app);
const base='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+projectId+'/databases/(default)/documents';
const name=p=>'projects/'+projectId+'/databases/(default)/documents/'+p;
const str=s=>({stringValue:s}),num=n=>({integerValue:''+n}),bool=b=>({booleanValue:b});
const update=(p,fields,times=[])=>({update:{name:name(p),fields},...(times.length?{updateTransforms:times.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))}:{})});
const stamp=(uid,epoch)=>update('advancePermanentDeleteWriteStamps/'+uid,{epoch:num(epoch),nonce:str(randomUUID())},['at']);
try{
 async function actor(uid,suffix){const alias='visitor-account-'+suffix.repeat(16)+'@'+projectId+'.firebaseapp.com',password='SyntheticPassword42!';await auth.createUser({uid,email:alias,password});const r=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:alias,password,returnSecureToken:true})});assert.ok(r.ok);return {uid,alias,token:(await r.json()).idToken};}
 const a=await actor('synthetic-visitor-a','a'),b=await actor('synthetic-visitor-b','b'),c=await actor('synthetic-visitor-c','c');
 const control=db.doc('advancePermanentDeleteControl/state');
 await control.set({projectId,locked:false,migrationReady:true,epoch:2});
 await db.doc('advancePermanentDeleteSerials/TV').set({projectId,next:8,released:[1,3]});
 await db.doc('advancePermanentDeleteSerials/PV').set({projectId,next:4,released:[]});
 function registration(actor,p,n,next,released,epoch=2){
  const id=p.toLowerCase()+n;
  return [update('advancePermanentDeleteSerials/'+p,{projectId:str(projectId),next:num(next),released:{arrayValue:{values:released.map(num)}},epoch:num(epoch),lastIssued:num(n)},['lastIssuedAt']),
   update('advanceVisitorLogins/'+id,{alias:str(actor.alias)}),
   update('advanceVisitorProfiles/'+id,{uid:str(actor.uid),name:str('Synthetic'),phone:str('03001234567'),photo:str(''),alias:str(actor.alias),resetRequired:bool(false),blocked:bool(false),reviewed:bool(false),job:bool(p==='TV'),admission:bool(p==='PV')},['createdAt','updatedAt']),
   update('advanceVisitorUids/'+actor.uid,{id:str(id)}),stamp(actor.uid,epoch)];
 }
 async function commit(actor,writes){const r=await fetch(base+':commit',{method:'POST',headers:{Authorization:'Bearer '+actor.token,'Content-Type':'application/json'},body:JSON.stringify({writes})});if(![200,403].includes(r.status))throw Error('Unexpected '+r.status);if(r.status===403&&process.env.DEBUG_TEST)console.log((await r.text()).slice(0,500));return r.status;}
 assert.equal(await commit(a,registration(a,'TV',1,8,[3,4])),403,'inject release');
 assert.equal(await commit(a,registration(a,'TV',8,9,[1,3])),403,'bypass pool');
 assert.equal(await commit(a,registration(a,'TV',1,8,[3],1)),403,'stale stamp');
 assert.equal(await commit(a,[registration(a,'TV',1,8,[3])[0],stamp(a.uid,2)]),403,'no profile/UID');
 assert.equal(await commit(a,registration(a,'TV',1,8,[3])),200,'reused TV1');
 assert.equal(await commit(a,registration(a,'TV',3,8,[])),403,'existing linked UID');
 assert.equal(await commit(b,registration(b,'TV',3,8,[])),200,'second released serial');
 assert.equal(await commit(c,registration(c,'PV',4,5,[])),200,'new highwater PV4');
 assert.equal((await db.doc('advanceVisitorProfiles/tv1').get()).data().uid,a.uid);
 assert.equal((await db.doc('advanceVisitorProfiles/tv3').get()).data().uid,b.uid);
 assert.equal((await db.doc('advanceVisitorProfiles/pv4').get()).data().uid,c.uid);
 console.log('PASS: TV/PV reuse requires exact new UID and same-commit bindings; stale, injected, partial, duplicate registration denied.');
}finally{await deleteApp(app)}
