'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const appSdk=require('firebase/app'),authSdk=require('firebase/auth');
const {requestSlotReset,rotateSlotPassword}=require('./reusable-slot-password-reset.cjs');
for(const slot of ['EMP2','AC1','TV1','PV1']) test(slot+' Firebase reset preserves UID; old password fails; hidden vacancy and fresh activation passwords are distinct',async()=>{
 const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;assert.match(host||'',/^127\.0\.0\.1:\d+$/);
 const projectId='demo-spark-alias-test',config={projectId,apiKey:'fixture-key',authDomain:projectId+'.firebaseapp.com'},apps=[];
 const session=name=>{const a=appSdk.initializeApp(config,name);apps.push(a);const auth=authSdk.getAuth(a);authSdk.connectAuthEmulator(auth,'http://'+host,{disableWarnings:true});return auth};
 const isolated=session('slot-reset'),old=session('slot-old'),candidate=session('slot-new');
 const owner=(await authSdk.createUserWithEmailAndPassword(candidate,'synthetic-owner-'+slot.toLowerCase()+'@example.test','synthetic-owner-password')).user;
 await authSdk.signOut(candidate);
 const email='synthetic-owner+'+slot.toLowerCase()+'@example.test',password='original-password';
 const original=(await authSdk.createUserWithEmailAndPassword(old,email,password)).user,scope={slot,email,uid:original.uid,ownerUid:owner.uid,phase:'vacate'};
 const listUsers=async()=>{const r=await fetch('http://'+host+'/identitytoolkit.googleapis.com/v1/projects/'+projectId+'/accounts:batchGet',{headers:{Authorization:'Bearer owner'}});assert.ok(r.ok);return (await r.json()).users};
 const before=(await listUsers()).map(u=>u.localId).sort();
 const resetCode=async()=>{const r=await fetch('http://'+host+'/emulator/v1/projects/'+projectId+'/oobCodes');assert.ok(r.ok);const codes=(await r.json()).oobCodes.filter(c=>c.email===email&&c.requestType==='PASSWORD_RESET');assert.ok(codes.length);return codes.at(-1).oobCode};
 try{
  await requestSlotReset(authSdk,isolated,scope);
  const c=await resetCode();await assert.rejects(rotateSlotPassword(authSdk,isolated,{...scope,email:'other-slot@example.test'},c),/another slot/);const blank=await rotateSlotPassword(authSdk,isolated,scope,c);assert.equal(blank.uid,original.uid);assert.equal(Object.hasOwn(blank,'temporaryPassword'),false);
  await assert.rejects(rotateSlotPassword(authSdk,isolated,scope,c));
  await authSdk.signOut(old);
  await assert.rejects(authSdk.signInWithEmailAndPassword(old,email,password));
  const assign={...scope,phase:'assign'};await requestSlotReset(authSdk,isolated,assign);
  const second=await rotateSlotPassword(authSdk,isolated,assign,await resetCode());assert.equal(second.uid,original.uid);assert.match(second.temporaryPassword,/^[a-f0-9]{48}$/);
  const fresh=(await authSdk.signInWithEmailAndPassword(candidate,email,second.temporaryPassword)).user;assert.equal(fresh.uid,original.uid);
  await authSdk.updatePassword(fresh,'new-person-password');await authSdk.signOut(candidate);
  await assert.rejects(authSdk.signInWithEmailAndPassword(old,email,second.temporaryPassword));
  assert.equal((await authSdk.signInWithEmailAndPassword(candidate,email,'new-person-password')).user.uid,original.uid);
  await assert.rejects(requestSlotReset(authSdk,isolated,{...scope,slot:'EMP1'}),/Invalid/);
  const users=await listUsers();assert.deepEqual(users.map(u=>u.localId).sort(),before);assert.equal(users.filter(u=>u.email===email).length,1);assert.equal(users.find(u=>u.email===email).localId,original.uid);
 }finally{for(const a of apps)await appSdk.deleteApp(a)}
});
