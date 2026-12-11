'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { readFileSync }=require('node:fs');
const appSdk=require('firebase/app'), authSdk=require('firebase/auth'), dbSdk=require('firebase/firestore');
const { initializeTestEnvironment,assertFails }=require('@firebase/rules-unit-testing');

test('reviewed Spark source creates EMP activation and authenticates against synthetic Firebase services',async()=>{
 const projectId='demo-spark-alias-test';
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
 assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
 const config={projectId,apiKey:'fixture-key',authDomain:projectId+'.firebaseapp.com'};
 function app(name){
  const a=appSdk.initializeApp(config,name),auth=authSdk.getAuth(a),db=dbSdk.getFirestore(a);
  authSdk.connectAuthEmulator(auth,'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true});
  const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');
  dbSdk.connectFirestoreEmulator(db,host,Number(port));
  return {app:a,auth,db};
 }
 const own=app('owner'), member=app('member');
 const ownerUser=(await authSdk.createUserWithEmailAndPassword(own.auth,'owner@example.test','fixture-password')).user;
 const snippet=readFileSync(__dirname+'/employee-login.rules','utf8');
 let rules="rules_version = '2'; service cloud.firestore { match /databases/{database}/documents { "+
 "function owner(){return request.auth != null && request.auth.uid == '"+ownerUser.uid+"';} "+
 "match /advanceStaffRegistry/identity {allow read,write: if owner();} "+
 "match /advanceSparkRoutes/{id} {allow read,write: if owner();} "+
 "match /advanceSparkAccounts/{id} {"+
 "allow get: if owner() || (request.auth != null && resource.data.status=='active' && resource.data.uid==request.auth.uid && resource.data.alias==request.auth.token.email); "+
 "allow create: if owner(); allow update: if owner() || (request.auth != null && request.auth.token.firebase.sign_in_provider=='password' && resource.data.status=='pending' && resource.data.expiresAt>request.time && resource.data.alias==request.auth.token.email && request.resource.data.status=='active' && request.resource.data.uid==request.auth.uid && request.resource.data.activatedAt==request.time && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','uid','activatedAt']) && getAfter(/databases/$(database)/documents/advanceSparkRoutes/$(id)).data.alias==resource.data.alias); } "+
 snippet+" } }";
 if(process.env.TOSS_SPARK_FULL_RULES){
  const baseline=readFileSync(process.env.TOSS_SPARK_FULL_RULES,'utf8');
  const anchor='match /databases/{database}/documents {';
  assert.equal(baseline.split(anchor).length,2);
  const ownerPattern=/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '[^']+'; \}/g;
  assert.equal([...baseline.matchAll(ownerPattern)].length,1);
  rules=baseline.replace(ownerPattern,"function owner() { return request.auth != null && request.auth.uid == '"+ownerUser.uid+"'; }");
  if(!rules.includes('function tossEmployeeId('))rules=rules.replace(anchor,anchor+'\n'+snippet);
 }
 const env=await initializeTestEnvironment({projectId,firestore:{rules}});
 await env.clearFirestore();
 const source=readFileSync(process.env.TOSS_SPARK_STAGED_SOURCE||__dirname+'/stage/role-accounts.js','utf8');
 const start=source.indexOf('const E='),end=source.indexOf('async function call(');
 const claim=source.slice(source.indexOf('async function claimAccount('),source.indexOf('function activate('));
 const accept=source.slice(source.indexOf('function acceptedLogin('),source.indexOf('function validPassword('));
 const sourceForVm=source.slice(start,end)+'\n'+claim+'\n'+accept+'\n({ownerCall,parseLogin,claimAccount,employeeLoginRefs,employeeRoleKey,alias,acceptedLogin});';
 // Convert plain VM fixture objects to the SDK's realm; preserve Firebase sentinels.
 function native(value){
  if(Array.isArray(value))return Array.from(value,native);
  if(value && typeof value==='object' && Object.getPrototypeOf(value)?.constructor?.name==='Object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,native(v)]));
  return value;
 }
 const sdk={...dbSdk,updateDoc:(ref,v)=>dbSdk.updateDoc(ref,native(v)),runTransaction:(db,fn)=>dbSdk.runTransaction(db,tx=>fn({
  get:ref=>tx.get(ref),set:(ref,v,...args)=>tx.set(ref,native(v),...args),update:(ref,v)=>tx.update(ref,native(v)),delete:ref=>tx.delete(ref)
 }))};
 const f={db:sdk,auth:authSdk,authentication:own.auth,ownerUid:ownerUser.uid,config};
 const ctx={S:{employeeDirectory:{records:{T1:{employeeId:'EMP2'},A1:{employeeId:'EMP3'}}}},owner:()=>true,BOOT:{cloud:true},
  window:{AdvanceFirebase:{employeeContext:async()=>f}},auth:null,crypto:webcrypto,TextEncoder,Date,
  advanceAdminGatePermissions:()=>Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'write'])),advanceSchoolOwnerAuthority:()=>true};
 const api=vm.runInNewContext(sourceForVm,ctx);
 try{
  await dbSdk.setDoc(dbSdk.doc(own.db,'advanceStaffRegistry','identity'),{ids:{O1:'EMP1',T1:'EMP2',A1:'EMP3'},nextEmp:4,nextRole:{A:2,T:2,E:1},revision:1});
  const issue=await api.ownerCall({action:'create',id:'T1',name:'Synthetic Teacher'});
  assert.equal(issue.loginId,'EMP2');
  assert.match(issue.password,/^[A-Z2-9]{6}-[A-Z2-9]{6}-[A-Z2-9]{6}$/);
  const entered=api.parseLogin('EMP2');
  const email=await api.alias('EMP2',issue.password.replaceAll('-',''));
  const refs=api.employeeLoginRefs(f,member.app,'EMP2');
  await assertFails(dbSdk.getDocFromServer(refs.publicRoute));
  const role=await api.claimAccount({f,app:member.app,auth:member.auth},entered,{code:issue.password.replaceAll('-',''),legacy:false},'synthetic member password');
  assert.equal(role,'T1');
  assert.equal(member.auth.currentUser.email,email);
  assert.equal((await dbSdk.getDocFromServer(refs.publicRoute)).data().alias,email);
  assert.equal(await api.employeeRoleKey({f,app:member.app,auth:member.auth},'EMP2'),'T1');
  const active=(await dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts/T1'))).data();
  assert.equal(active.profile.loginId,'EMP2');assert.equal(active.uid,member.auth.currentUser.uid);
  assert.equal(api.acceptedLogin(api.parseLogin('EMP2'),active.profile),true);
  assert.equal(api.acceptedLogin(api.parseLogin('T1'),active.profile),false);
  if(process.env.TOSS_SPARK_FULL_RULES){
   await assertFails(dbSdk.getDocFromServer(dbSdk.doc(env.unauthenticatedContext().firestore(),'advanceSparkRoutes/T1')));
  }
  const priorUid=member.auth.currentUser.uid;
  await authSdk.signOut(member.auth);
  await authSdk.signInWithEmailAndPassword(member.auth,(await dbSdk.getDocFromServer(refs.publicRoute)).data().alias,'synthetic member password');
  assert.equal(member.auth.currentUser.uid,priorUid);
  assert.equal(await api.employeeRoleKey({f,app:member.app,auth:member.auth},'EMP2'),'T1');
  const next=await api.ownerCall({action:'reset',id:'T1',loginId:'EMP2'});
  assert.notEqual(next.password,issue.password);
  await assertFails(dbSdk.getDocFromServer(refs.binding));
  await assertFails(dbSdk.getDocFromServer(refs.publicRoute));
  await assertFails(dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts/T1')));
  await authSdk.signOut(member.auth);
  const newRole=await api.claimAccount({f,app:member.app,auth:member.auth},entered,{code:next.password.replaceAll('-',''),legacy:false},'new synthetic password');
  assert.equal(newRole,'T1');
  assert.notEqual(member.auth.currentUser.uid,priorUid);
  const replacement=(await dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts/T1'))).data();
  assert.equal(replacement.uid,member.auth.currentUser.uid);
  await authSdk.signOut(member.auth);
  await authSdk.signInWithEmailAndPassword(member.auth,email,'synthetic member password');
  await assertFails(dbSdk.getDocFromServer(refs.binding));
  await assertFails(dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts/T1')));
  await authSdk.signOut(member.auth);
  if(process.env.TOSS_SPARK_FULL_RULES){
   const registryRef=dbSdk.doc(own.db,'advanceStaffRegistry','identity');
   await assertFails(dbSdk.updateDoc(registryRef,{ids:{O1:'EMP1',A1:'EMP2'},revision:2}));
   const adminIssue=await api.ownerCall({action:'create',id:'A1',name:'Synthetic Admin'});
   assert.equal(adminIssue.loginId,'EMP3');
   const adminEntered=api.parseLogin('EMP3');
   await api.claimAccount({f,app:member.app,auth:member.auth},adminEntered,{code:adminIssue.password.replaceAll('-',''),legacy:false},'synthetic admin password');
   const uid=member.auth.currentUser.uid;
   await dbSdk.setDoc(dbSdk.doc(member.db,'advanceAdminBindings',uid),{id:'A1'});
   const panel=dbSdk.doc(member.db,'advanceRolePanels','T1');
   await assertFails(dbSdk.getDocFromServer(panel));
   await assertFails(dbSdk.setDoc(dbSdk.doc(member.db,'advanceRoleAuthority','A1'),{canEditRoles:true,fullOwnerAuthority:true,grantedToUid:uid,updatedAt:dbSdk.serverTimestamp()}));
   await api.ownerCall({action:'fullOwnerAuthority',id:'A1',enabled:true});
   assert.equal((await api.ownerCall({action:'authorityStatus',id:'A1'})).fullOwnerAuthority,true);
   await dbSdk.getDocFromServer(panel);
   await assertFails(dbSdk.updateDoc(dbSdk.doc(member.db,'advanceSparkAccounts/T1'),{status:'blocked',updatedAt:dbSdk.serverTimestamp()}));
   await api.ownerCall({action:'fullOwnerAuthority',id:'A1',enabled:false});
   await assertFails(dbSdk.getDocFromServer(panel));
   await api.ownerCall({action:'fullOwnerAuthority',id:'A1',enabled:true});
   await api.ownerCall({action:'block',id:'A1'});
   await assertFails(dbSdk.getDocFromServer(panel));
   await assertFails(dbSdk.getDocFromServer(api.employeeLoginRefs(f,member.app,'EMP3').binding));
  }
 }finally{await env.cleanup();await appSdk.deleteApp(member.app);await appSdk.deleteApp(own.app);}
});
