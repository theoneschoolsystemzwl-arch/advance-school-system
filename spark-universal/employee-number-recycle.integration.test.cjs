'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const { readFileSync }=require('node:fs');
const appSdk=require('firebase/app'), authSdk=require('firebase/auth'), dbSdk=require('firebase/firestore');
const { initializeTestEnvironment,assertFails }=require('@firebase/rules-unit-testing');

test('verified cleanup releases EMP number and reuses it with a new immutable identity',async()=>{
 const projectId='demo-spark-alias-test';
 assert.ok(process.env.TOSS_SPARK_FULL_RULES,'full staged transfer rules required');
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
 const ownerUser=(await authSdk.createUserWithEmailAndPassword(own.auth,'owner-recycle@example.test','fixture-password')).user;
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
  const ownerPattern=/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/g;
  const ownerMatches=[...baseline.matchAll(ownerPattern)];
  assert.equal(ownerMatches.length,1);
  const pinnedOwnerUid=ownerMatches[0][1];
  assert.ok(baseline.includes('match /advanceOwnerWorkspace/'+pinnedOwnerUid+' {'));
  // Replace the pinned owner in every exact rule reference, including the literal
  // workspace path; retain all other release rules unchanged.
  rules=baseline.split(pinnedOwnerUid).join(ownerUser.uid);
  if(!rules.includes('function tossEmployeeId('))rules=rules.replace(anchor,anchor+'\n'+snippet);
 }
 const env=await initializeTestEnvironment({projectId,firestore:{rules}});
 await env.clearFirestore();
 const source=readFileSync(process.env.TOSS_SPARK_STAGED_SOURCE||__dirname+'/stage/role-accounts.js','utf8').replace('@advance-school-system-zwl-2026.firebaseapp.com','@'+projectId+'.firebaseapp.com');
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
   const oldUid=replacement.uid;
   await authSdk.signOut(member.auth);
   await authSdk.signInWithEmailAndPassword(member.auth,replacement.alias,'new synthetic password');
   assert.equal(member.auth.currentUser.uid,oldUid);
   const attempts=await Promise.allSettled([
    api.ownerCall({action:'employeeRoleTransition',id:'T1',role:'Admin'}),
    api.ownerCall({action:'employeeRoleTransition',id:'T1',role:'Admin'})
   ]);
   assert.equal(attempts.filter(v=>v.status==='fulfilled').length,1);
   const changed=attempts.find(v=>v.status==='fulfilled').value;
   assert.equal(changed.loginId,'EMP2');assert.equal(changed.id,'A2');
   const recovered=await api.ownerCall({action:'employeeRoleTransitionStatus',id:'T1'});
   assert.equal(recovered.id,'A2');assert.equal(recovered.loginId,'EMP2');assert.equal(recovered.password,undefined);
   await assertFails(dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts/T1')));
   await assertFails(dbSdk.getDocFromServer(refs.binding));
   await assertFails(dbSdk.getDocFromServer(refs.publicRoute));
   const registry=(await dbSdk.getDocFromServer(registryRef)).data();
   assert.equal(registry.ids.A2,'EMP2');assert.equal(registry.ids.T1,undefined);assert.equal(registry.retiredIds.T1,'EMP2');
   assert.equal((await dbSdk.getDocFromServer(dbSdk.doc(own.db,'advanceSparkAccounts/T1'))).data().status,'blocked');
   await authSdk.signOut(member.auth);
   assert.equal(await api.claimAccount({f,app:member.app,auth:member.auth},entered,{code:changed.password.replaceAll('-',''),legacy:false},'synthetic promoted password'),'A2');
   const newUid=member.auth.currentUser.uid;
   assert.notEqual(newUid,oldUid);
   await dbSdk.setDoc(dbSdk.doc(member.db,'advanceAdminBindings',newUid),{id:'A2'});
   assert.equal((await api.ownerCall({action:'authorityStatus',id:'A2'})).fullOwnerAuthority,false);
   await assertFails(dbSdk.getDocFromServer(panel));
   await api.ownerCall({action:'fullOwnerAuthority',id:'A2',enabled:true});
   await dbSdk.getDocFromServer(panel);
   await assertFails(dbSdk.updateDoc(dbSdk.doc(member.db,'advanceStaffRegistry','identity'),{ids:{O1:'EMP1',A1:'EMP3',E1:'EMP2'},revision:registry.revision+1}));
   const demoted=await api.ownerCall({action:'employeeRoleTransition',id:'A2',role:'Employee'});
   assert.equal(demoted.id,'E1');assert.equal(demoted.loginId,'EMP2');
   await assertFails(dbSdk.getDocFromServer(panel));
   await assertFails(dbSdk.getDocFromServer(refs.binding));
   await authSdk.signOut(member.auth);
   assert.equal(await api.claimAccount({f,app:member.app,auth:member.auth},entered,{code:demoted.password.replaceAll('-',''),legacy:false},'synthetic worker password'),'E1');
   await assertFails(dbSdk.getDocFromServer(panel));
   const final=(await dbSdk.getDocFromServer(registryRef)).data();
   assert.equal(final.ids.E1,'EMP2');assert.equal(final.retiredIds.A2,'EMP2');assert.equal(final.retiredIds.T1,'EMP2');
   assert.equal(final.ids.O1,'EMP1');
   await assertFails(dbSdk.updateDoc(registryRef,{retiredIds:{},revision:final.revision+1}));
   await assertFails(dbSdk.updateDoc(registryRef,{ids:{...final.ids,T1:'EMP4'},nextEmp:5,revision:final.revision+1}));
   await assertFails(dbSdk.updateDoc(dbSdk.doc(own.db,'advanceSparkAccounts/T1'),{status:'active',updatedAt:dbSdk.serverTimestamp()}));
   await dbSdk.updateDoc(registryRef,{ids:{...final.ids,T2:'EMP4'},nextEmp:5,nextRole:{...final.nextRole,T:3},revision:final.revision+1});
   const post=(await dbSdk.getDocFromServer(registryRef)).data();
   await dbSdk.updateDoc(registryRef,{ids:{...post.ids,E2:'EMP5'},nextEmp:6,nextRole:{...post.nextRole,E:3},revision:post.revision+1});
   ctx.S.employeeDirectory.records.E2={employeeId:'EMP5'};
   const unactivated=await api.ownerCall({action:'create',id:'E2',name:'Synthetic New Employee'});
   assert.equal(unactivated.status,'pending');
   const assigned=await api.ownerCall({action:'employeeRoleTransition',id:'E2',role:'Teacher'});
   assert.equal(assigned.loginId,'EMP5');assert.equal(assigned.id,'T3');
   await authSdk.signOut(member.auth);
   assert.equal(await api.claimAccount({f,app:member.app,auth:member.auth},api.parseLogin('EMP5'),{code:assigned.password.replaceAll('-',''),legacy:false},'new employee password'),'T3');
   const beforeDelete=(await dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts/T3'))).data();
   const oldIdentity=beforeDelete.profile.identityKey,oldUid5=beforeDelete.uid,oldAlias=beforeDelete.alias;
   assert.match(oldIdentity,/^[0-9a-f-]{36}$/);
   await api.ownerCall({action:'delete',id:'T3'});
   await assertFails(dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts/T3')));
   // Deny even if the Owner workspace itself does not exist (fail closed).
   await assert.rejects(api.ownerCall({action:'employeeReleaseNumber',id:'T3'}),e=>e.code==='permission-denied'||/Verified complete/.test(e.message));
   // Initialize the synthetic workspace before testing missing or invalid proof independently.
   await env.withSecurityRulesDisabled(async c=>dbSdk.setDoc(dbSdk.doc(c.firestore(),'advanceOwnerWorkspace',ownerUser.uid),{revision:2}));
   await assert.rejects(api.ownerCall({action:'employeeReleaseNumber',id:'T3'}),/Verified complete/);
   const proof={verified:true,authDeleted:true,workspacePurged:true,privateRecordsPurged:true,projectId,roleId:'T3',employeeId:'EMP5',identityKey:oldIdentity,uid:oldUid5,alias:oldAlias,retiredAliases:beforeDelete.retiredAliases||[],workspaceSha256:'a'.repeat(64),workspaceRevision:1};
   // The synthetic Owner workspace is fenced by its live revision.
   const proofRef=dbSdk.doc(own.db,'advanceVerifiedEmployeeCleanup','T3');
   await assertFails(dbSdk.setDoc(proofRef,proof));
   await authSdk.deleteUser(member.auth.currentUser);
   await assert.rejects(authSdk.signInWithEmailAndPassword(member.auth,oldAlias,'new employee password'));
   // Test-only privileged fixture: no production proof writer or data cleanup.
   await env.withSecurityRulesDisabled(async c=>dbSdk.setDoc(dbSdk.doc(c.firestore(),'advanceVerifiedEmployeeCleanup','T3'),{...proof,projectId:'demo-wrong-school'}));
   await assert.rejects(api.ownerCall({action:'employeeReleaseNumber',id:'T3'}),/Verified complete/);
   await env.withSecurityRulesDisabled(async c=>dbSdk.setDoc(dbSdk.doc(c.firestore(),'advanceVerifiedEmployeeCleanup','T3'),proof));
   await assert.rejects(api.ownerCall({action:'employeeReleaseNumber',id:'T3'}),/Verified complete/);
   await env.withSecurityRulesDisabled(async c=>dbSdk.setDoc(dbSdk.doc(c.firestore(),'advanceVerifiedEmployeeCleanup','T3'),{...proof,workspaceRevision:2,alias:'school-'+'f'.repeat(48)+'@'+projectId+'.firebaseapp.com'}));
   await assert.rejects(api.ownerCall({action:'employeeReleaseNumber',id:'T3'}),/Verified complete/);
   await env.withSecurityRulesDisabled(async c=>dbSdk.setDoc(dbSdk.doc(c.firestore(),'advanceVerifiedEmployeeCleanup','T3'),{...proof,workspaceRevision:2,retiredAliases:['wrong-alias']}));
   await assert.rejects(api.ownerCall({action:'employeeReleaseNumber',id:'T3'}),/Verified complete/);
   await env.withSecurityRulesDisabled(async c=>dbSdk.setDoc(dbSdk.doc(c.firestore(),'advanceVerifiedEmployeeCleanup','T3'),{...proof,workspaceRevision:2}));
   const release=await api.ownerCall({action:'employeeReleaseNumber',id:'T3'});
   assert.equal(release.loginId,'EMP5');
   const tombstone=(await dbSdk.getDocFromServer(dbSdk.doc(own.db,'advanceSparkAccounts/T3'))).data();
   assert.equal(tombstone.status,'deleted');assert.equal(tombstone.profile,undefined);assert.equal(tombstone.uid,'');assert.equal(tombstone.identityKey,oldIdentity);
   const afterRelease=(await dbSdk.getDocFromServer(registryRef)).data();
   assert.equal(afterRelease.freeEmp.EMP5,'T3');assert.equal(afterRelease.ids.T3,undefined);
   assert.equal((await dbSdk.getDocFromServer(api.employeeLoginRefs(f,own.app,'EMP5').binding)).exists(),false);
   await assertFails(dbSdk.updateDoc(registryRef,{ids:{...afterRelease.ids,E3:'EMP5'},revision:afterRelease.revision+1}));
   const reuseAttempts=await Promise.allSettled([
     api.ownerCall({action:'employeeReuseNumber',id:'T3',employeeId:'EMP5'}),
     api.ownerCall({action:'employeeReuseNumber',id:'T3',employeeId:'EMP5'})
   ]);
   assert.equal(reuseAttempts.filter(v=>v.status==='fulfilled').length,1);
   const reused=reuseAttempts.find(v=>v.status==='fulfilled').value;assert.equal(reused.employeeId,'EMP5');assert.notEqual(reused.id,'T3');
   ctx.S.employeeDirectory.records[reused.id]={employeeId:'EMP5'};
   const fresh=await api.ownerCall({action:'create',id:reused.id,name:'Different Synthetic Employee'});
   assert.equal(fresh.loginId,'EMP5');
   await authSdk.signOut(member.auth);
   await api.claimAccount({f,app:member.app,auth:member.auth},api.parseLogin('EMP5'),{code:fresh.password.replaceAll('-',''),legacy:false},'different employee password');
   const newAccount=(await dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts',reused.id))).data();
   assert.notEqual(newAccount.profile.identityKey,oldIdentity);assert.notEqual(newAccount.uid,oldUid5);assert.equal(newAccount.profile.name,'Different Synthetic Employee');
   await assertFails(dbSdk.updateDoc(dbSdk.doc(own.db,'advanceSparkAccounts',reused.id),{'profile.identityKey':oldIdentity,updatedAt:dbSdk.serverTimestamp()}));
   await assert.rejects(api.ownerCall({action:'employeeRoleTransitionStatus',id:'E2'}),/need(s)? review/);
   await assertFails(dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts/T3')));
   await assertFails(dbSdk.updateDoc(dbSdk.doc(own.db,'advanceSparkAccounts/T3'),{status:'active',updatedAt:dbSdk.serverTimestamp()}));




  }
 }finally{await env.cleanup();await appSdk.deleteApp(member.app);await appSdk.deleteApp(own.app);}
});
