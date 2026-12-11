'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),vm=require('node:vm'),{webcrypto}=require('node:crypto'),{readFileSync}=require('node:fs');
const appSdk=require('firebase/app'),authSdk=require('firebase/auth'),dbSdk=require('firebase/firestore'),{initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing');
test('actual EMP and AC same-person reset blocks old school sessions and passwords without allocating any new Firebase UID',async()=>{
 const projectId='demo-spark-alias-test',config={projectId,apiKey:'fixture-key',authDomain:projectId+'.firebaseapp.com'};
 assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
 const apps=[];function app(name){const a=appSdk.initializeApp(config,name),auth=authSdk.getAuth(a),db=dbSdk.getFirestore(a);apps.push(a);authSdk.connectAuthEmulator(auth,'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true});const [host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');dbSdk.connectFirestoreEmulator(db,host,+port);return {app:a,auth,db}}
 const own=app('recovery-owner'),member=app('recovery-member'),isolated=app('isolated-reset'),ownerUid=(await authSdk.createUserWithEmailAndPassword(own.auth,'synthetic-owner@example.test','fixture-password')).user.uid;
 const source=readFileSync(process.env.TOSS_ROLE_RECOVERY_SOURCE||__dirname+'/role-recovery-full-review/role-accounts-with-reset.js','utf8'),baseline=readFileSync(process.env.TOSS_ROLE_RECOVERY_RULES||__dirname+'/role-recovery-stage/firestore.rules','utf8');
 const match=baseline.match(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/);assert.ok(match);
 const env=await initializeTestEnvironment({projectId,firestore:{rules:baseline.split(match[1]).join(ownerUid)}});await env.clearFirestore();
 function native(v){if(Array.isArray(v))return Array.from(v,native);if(v&&typeof v==='object'&&Object.getPrototypeOf(v)?.constructor?.name==='Object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,native(x)]));return v}
 const sdk={...dbSdk,updateDoc:(ref,v)=>dbSdk.updateDoc(ref,native(v)),runTransaction:(db,fn)=>dbSdk.runTransaction(db,tx=>fn({get:r=>tx.get(r),set:(r,v,...args)=>tx.set(r,native(v),...args),update:(r,v)=>tx.update(r,native(v)),delete:r=>tx.delete(r)}))};
 const f={db:sdk,auth:authSdk,authentication:own.auth,ownerUid,config};
 const ctx={S:{employeeDirectory:{records:{T1:{employeeId:'EMP2'}}}},owner:()=>true,BOOT:{cloud:true},window:{AdvanceFirebase:{employeeContext:async()=>f}},auth:null,crypto:webcrypto,TextEncoder,Uint8Array,Date,URL,URLSearchParams,advanceAdminGatePermissions:()=>Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'write'])),advanceSchoolOwnerAuthority:()=>true};
 const workspaceKeys={T1:webcrypto.randomUUID(),AC1:webcrypto.randomUUID()};
 if(process.env.TOSS_WORKSPACE_KEY_TEST){ctx.S.employeeDirectory.records.T1.identityKey=workspaceKeys.T1;ctx.S.academic={familyRegistry:{parents:{AC1:{identityKey:workspaceKeys.AC1}}}};}
 const script=source.slice(source.indexOf('const E='),source.indexOf('async function call('))+'\n'+source.slice(source.indexOf('async function claimAccount('),source.indexOf('function activate('))+`\n({ownerCall,parseLogin,readCode,claimAccount,makeRoleRecoveryAlias,resetLink:typeof resetLink==='function'?resetLink:null,parseResetFragment:typeof parseResetFragment==='function'?parseResetFragment:null,tossRoleReset});`;
 const api=vm.runInNewContext(script,ctx);
 try{
  const recovery=dbSdk.doc(own.db,'advanceVisitorRecovery','settings');
  await assertFails(dbSdk.setDoc(dbSdk.doc(env.authenticatedContext('untrusted').firestore(),'advanceVisitorRecovery','settings'),{mailbox:'other@gmail.com',updatedAt:dbSdk.serverTimestamp()}));
  await dbSdk.setDoc(recovery,{mailbox:'syntheticowner@gmail.com',updatedAt:dbSdk.serverTimestamp()});
  await dbSdk.setDoc(dbSdk.doc(own.db,'advanceStaffRegistry','identity'),{ids:{O1:'EMP1',T1:'EMP2'},nextEmp:3,nextRole:{A:1,T:2,E:1},revision:1});
  const x={f,app:member.app,auth:member.auth};
  for(const [role,publicId] of [['T1','EMP2'],['AC1','AC1']]){
   const issued=await api.ownerCall({action:'create',id:role,name:'Synthetic test'});
   assert.equal(issued.loginId,publicId);assert.match(issued.password,/^R-[A-Z2-9]{6}-[A-Z2-9]{6}-[A-Z2-9]{6}$/);
   const parsed=api.readCode(issued.password);assert.equal(parsed.recoverable,true);
   if(api.resetLink){const url=new URL(api.resetLink(publicId,issued.password,'https://synthetic.example.test'));const decoded=api.parseResetFragment(url.hash);assert.equal(decoded.id,publicId);assert.equal(api.readCode(decoded.code).recoverable,true);assert.equal(api.readCode(decoded.code).code,parsed.code);}
   const email=await api.makeRoleRecoveryAlias(f,publicId,parsed.code,'syntheticowner@gmail.com');
   assert.match(email,/^syntheticowner\+toss-role-[a-f0-9]{32}@gmail\.com$/);
   assert.notEqual(await api.makeRoleRecoveryAlias({...f,config:{projectId:'demo-second-school'}},publicId,parsed.code,'syntheticowner@gmail.com'),email);
   await api.claimAccount(x,api.parseLogin(publicId),parsed,'synthetic-user-password');
   const uid=member.auth.currentUser.uid;assert.equal(member.auth.currentUser.email,email);
   assert.equal((await dbSdk.getDoc(dbSdk.doc(own.db,'advanceSparkAccounts',role))).data().uid,uid);
   if(process.env.TOSS_WORKSPACE_KEY_TEST)assert.equal((await dbSdk.getDoc(dbSdk.doc(own.db,'advanceSparkAccounts',role))).data().profile.identityKey,workspaceKeys[role]);
   await assert.rejects(api.ownerCall({action:'reset',id:role,loginId:publicId}),/Same-UID|same-UID/);
   assert.equal((await dbSdk.getDoc(dbSdk.doc(own.db,'advanceSparkAccounts',role))).data().uid,uid);
   const service=api.tossRoleReset.roleSlotPasswordReset(sdk,own.db,own.auth,ownerUid,projectId);
   const accountRef=dbSdk.doc(member.db,'advanceSparkAccounts',role);
   assert.equal((await dbSdk.getDocFromServer(accountRef)).data().uid,uid);
   // A fence made by an unrelated cleanup operation must never be reopened.
   const fencePath='advanceReusableUidFence/'+uid;
   await env.withSecurityRulesDisabled(c=>dbSdk.setDoc(dbSdk.doc(c.firestore(),fencePath),{slot:publicId,generation:webcrypto.randomUUID(),state:'blocked',cutoff:0,updatedAt:dbSdk.serverTimestamp()}));
   await assert.rejects(service.begin(role,webcrypto.randomUUID()),/Another operation blocked/);
   await env.withSecurityRulesDisabled(c=>dbSdk.deleteDoc(dbSdk.doc(c.firestore(),fencePath)));
   const scope=await service.begin(role,webcrypto.randomUUID());
   assert.equal((await service.begin(role,webcrypto.randomUUID())).uid,uid);
   await assertFails(dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceReusableRoleReset',uid)));
   assert.equal(scope.uid,uid);
   await assertFails(dbSdk.getDocFromServer(accountRef));
   await assert.rejects(api.tossRoleReset.roleSlotPasswordReset(sdk,own.db,member.auth,ownerUid,projectId).begin(role,webcrypto.randomUUID()),/Actual school Owner/);
   const readCodes=async()=>{const q=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/emulator/v1/projects/'+projectId+'/oobCodes');assert.ok(q.ok);return (await q.json()).oobCodes.filter(c=>c.email===email&&c.requestType==='PASSWORD_RESET')};
   const listUsers=async()=>{const q=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/projects/'+projectId+'/accounts:batchGet',{headers:{Authorization:'Bearer owner'}});assert.ok(q.ok);return (await q.json()).users.map(u=>u.localId).sort()};
   const before=await listUsers();
   await api.tossRoleReset.requestSlotReset(authSdk,isolated.auth,scope);
   const code=(await readCodes()).at(-1).oobCode;
   const fresh=await api.tossRoleReset.rotateSlotPassword(authSdk,isolated.auth,scope,code,()=>webcrypto.getRandomValues(new Uint8Array(24)));
   await api.tossRoleReset.requestSlotReset(authSdk,isolated.auth,scope);
   await service.complete(role,scope,fresh,webcrypto.randomUUID());
   await assertFails(dbSdk.getDocFromServer(accountRef));
   await authSdk.signOut(member.auth);
   await assert.rejects(authSdk.signInWithEmailAndPassword(member.auth,email,'synthetic-user-password'));
   await authSdk.confirmPasswordReset(isolated.auth,(await readCodes()).at(-1).oobCode,'new-synthetic-password');
   // The server-issued auth_time is second-resolution. A fresh sign-in must be strictly later.
   await new Promise(r=>setTimeout(r,1250));
   const signed=await authSdk.signInWithEmailAndPassword(member.auth,email,'new-synthetic-password');
   assert.equal(signed.user.uid,uid);
   assert.equal((await dbSdk.getDocFromServer(accountRef)).data().uid,uid);
   assert.deepEqual(await listUsers(),before);
   await authSdk.signOut(member.auth);
  }
  // Recovery-enabled, unactivated Worker: designation change must not create
  // an Auth UID or accept the retired activation secret. Active recovered
  // Worker is still blocked until the same-UID transfer lifecycle is reviewed.
  const registryRef=dbSdk.doc(own.db,'advanceStaffRegistry','identity');
  const registry=(await dbSdk.getDocFromServer(registryRef)).data();
  const key=webcrypto.randomUUID();
  ctx.S.employeeDirectory.records.E1={employeeId:'EMP3',identityKey:key};
  await dbSdk.setDoc(registryRef,{...registry,ids:{...registry.ids,E1:'EMP3'},nextEmp:4,nextRole:{...registry.nextRole,E:2},revision:registry.revision+1});
  const worker=await api.ownerCall({action:'create',id:'E1',name:'Synthetic Worker'});
  const listUsers=async()=>{const q=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/projects/'+projectId+'/accounts:batchGet',{headers:{Authorization:'Bearer owner'}});assert.ok(q.ok);return (await q.json()).users.map(u=>u.localId).sort()};
  const before=await listUsers();
  const transferred=await api.ownerCall({action:'employeeRoleTransition',id:'E1',role:'Admin'});
  assert.equal(transferred.loginId,'EMP3');assert.match(transferred.password,/^R-/);
  assert.deepEqual(await listUsers(),before);
  assert.equal((await dbSdk.getDocFromServer(dbSdk.doc(own.db,'advanceSparkAccounts','E1'))).data().status,'blocked');
  const targetRef=dbSdk.doc(own.db,'advanceSparkAccounts',transferred.id);
  const target=(await dbSdk.getDocFromServer(targetRef)).data();
  assert.equal(target.status,'pending');assert.equal(target.uid,'');assert.equal(target.profile.identityKey,key);
  ctx.S.employeeDirectory.records[transferred.id]={employeeId:'EMP3',identityKey:key};
  const rotated=await api.ownerCall({action:'reset',id:transferred.id,loginId:'EMP3'});
  assert.match(rotated.password,/^R-/);assert.notEqual(rotated.password,transferred.password);
  assert.deepEqual(await listUsers(),before);
  await assert.rejects(api.claimAccount(x,api.parseLogin('EMP3'),api.readCode(worker.password),'retired-worker-password'));
  await assert.rejects(api.claimAccount(x,api.parseLogin('EMP3'),api.readCode(transferred.password),'retired-transfer-password'));
  assert.deepEqual(await listUsers(),before);
  assert.equal(await api.claimAccount(x,api.parseLogin('EMP3'),api.readCode(rotated.password),'synthetic-new-admin-password'),transferred.id);
  assert.equal((await dbSdk.getDocFromServer(targetRef)).data().status,'active');
  await assertFails(dbSdk.getDocFromServer(dbSdk.doc(member.db,'advanceSparkAccounts','E1')));
  await assert.rejects(api.ownerCall({action:'employeeRoleTransition',id:transferred.id,role:'Teacher'}),/Same-UID/);
  await assert.rejects(api.ownerCall({action:'reset',id:transferred.id,loginId:'EMP3'}),/same-UID/);
  await authSdk.signOut(member.auth);
  console.log('PASS recoverable pending Worker transfer: no UID created by designation or code rotation, retired codes rejected, original employment key retained, active same-UID transfer denied');
  await assertFails(dbSdk.updateDoc(recovery,{mailbox:'another@gmail.com',updatedAt:dbSdk.serverTimestamp()}));
 }finally{await env.cleanup();for(const a of apps)await appSdk.deleteApp(a)}
});
