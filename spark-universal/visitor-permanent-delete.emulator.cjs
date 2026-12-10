'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),{randomUUID}=require('node:crypto'),fs=require('node:fs');
const {initializeApp,deleteApp}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth'),{getFirestore}=require('firebase-admin/firestore');
const {initializeTestEnvironment,assertFails}=require('@firebase/rules-unit-testing'),sdk=require('firebase/firestore');
const {createVisitorDeletion}=require('./visitor-permanent-delete.cjs');
test('owner only permanent visitor deletion removes exact UID and nested data, prevents shared UID deletion',async()=>{
 const projectId='demo-spark-alias-test',ah=process.env.FIREBASE_AUTH_EMULATOR_HOST,dh=process.env.FIRESTORE_EMULATOR_HOST;
 for(const h of [ah,dh])assert.match(h||'',/^127\.0\.0\.1:\d+$/);
 const app=initializeApp({projectId},'visitor-delete-test'),auth=getAuth(app),db=getFirestore(app);
 const owner=await auth.createUser({email:'owner@example.test',password:'synthetic-password'});
 const other=await auth.createUser({email:'other@example.test',password:'synthetic-password'});
 const login=async email=>{const r=await fetch('http://'+ah+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'synthetic-password',returnSecureToken:true})});assert.ok(r.ok);return (await r.json()).idToken};
 const token=await login(owner.email),nonOwner=await login(other.email);
 const raw=fs.readFileSync(process.env.TOSS_VISITOR_DELETE_RULES,'utf8'),match=raw.match(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/);assert.ok(match);
 const env=await initializeTestEnvironment({projectId,firestore:{rules:raw.split(match[1]).join(owner.uid)}});
 const seed=async(id,aliasTag)=>{
  const alias='visitor-account-'+aliasTag.repeat(16)+'@'+projectId+'.firebaseapp.com',u=await auth.createUser({email:alias,password:'synthetic-password'}),identityKey=randomUUID();
  const root=db.collection('advanceVisitorProfiles').doc(id),data={uid:u.uid,alias,identityKey,job:id.startsWith('tv'),admission:id.startsWith('pv'),blocked:false};
  await root.set(data);await root.collection('applications').doc(id.startsWith('tv')?'Teacher':'Admission').set({status:'Submitted'});
  await root.collection('documents').doc('cv').set({dummy:'synthetic'});await root.collection('messages').doc('m').set({text:'synthetic'});
  await db.collection('advanceVisitorLogins').doc(id).set({alias});await db.collection('advanceVisitorUids').doc(u.uid).set({id});
  return {id,uid:u.uid,identityKey,root,alias};
 };
 try{
  await env.clearFirestore();
  const tv=await seed('tv1','a'),pv=await seed('pv1','b'),shared=await seed('tv2','c');
  const del=createVisitorDeletion({db,auth,projectId,ownerUid:owner.uid});
  await assert.rejects(del({token:nonOwner,...tv}),/actual school owner/);await assert.rejects(del({token,...tv,uid:owner.uid}),/Invalid visitor/);
  await assert.rejects(del({token,...tv,identityKey:randomUUID()}),/changed/);
  await db.collection('advanceSparkAccounts').doc('T1').set({uid:shared.uid,role:'Teacher'});
  await assert.rejects(del({token,...shared}),/Shared/);
  assert.equal((await shared.root.get()).exists,true);
  const visitor=env.authenticatedContext(tv.uid,{email:tv.alias,firebase:{sign_in_provider:'password'}}).firestore();
  // A marker must fence writes, even with pre-existing Firebase session.
  await db.collection('advanceVisitorDeletionJobs').doc(tv.id).set({id:tv.id,uid:tv.uid,identityKey:tv.identityKey,alias:tv.alias,ownerUid:owner.uid});
  await assertFails(sdk.getDocFromServer(sdk.doc(visitor,'advanceVisitorProfiles',tv.id)));
  await assertFails(sdk.setDoc(sdk.doc(visitor,'advanceVisitorProfiles',tv.id,'messages','late'),{sender:'applicant',text:'late',createdAt:sdk.serverTimestamp()}));
  const result=await del({token,...tv});assert.deepEqual(result,{deleted:true,id:tv.id,uid:tv.uid});
  await assert.rejects(auth.getUser(tv.uid),e=>e.code==='auth/user-not-found');
  for(const ref of [tv.root,tv.root.collection('documents').doc('cv'),tv.root.collection('messages').doc('m'),tv.root.collection('applications').doc('Teacher'),db.collection('advanceVisitorLogins').doc(tv.id),db.collection('advanceVisitorUids').doc(tv.uid),db.collection('advanceVisitorDeletionJobs').doc(tv.id)])assert.equal((await ref.get()).exists,false);
  assert.equal((await pv.root.get()).exists,true);assert.equal((await auth.getUser(pv.uid)).uid,pv.uid);assert.equal((await auth.getUser(owner.uid)).uid,owner.uid);assert.equal((await auth.getUser(other.uid)).uid,other.uid);
  // Simulate service permission failure; the ID stays frozen, no false success.
  const denied=Object.create(auth);denied.deleteUser=async()=>{throw Object.assign(Error('IAM permission denied'),{code:'auth/insufficient-permission'})};
  const failed=createVisitorDeletion({db,auth:denied,projectId,ownerUid:owner.uid});
  await assert.rejects(failed({token,...pv}),/permission denied/);
  assert.equal((await pv.root.get()).data().blocked,true);assert.equal((await auth.getUser(pv.uid)).uid,pv.uid);
  assert.equal((await db.collection('advanceVisitorDeletionJobs').doc(pv.id).get()).exists,true);
  await del({token,...pv});await assert.rejects(auth.getUser(pv.uid),e=>e.code==='auth/user-not-found');
  assert.throws(()=>createVisitorDeletion({db,auth,projectId:'other-school',ownerUid:owner.uid}),/tenant mismatch/);
  const protectedUser=await seed('tv3','d');await auth.setCustomUserClaims(protectedUser.uid,{role:'Owner'});
  await assert.rejects(del({token,...protectedUser}),/exclusively/);
  assert.equal((await protectedUser.root.get()).exists,true);
 }finally{await env.cleanup();await db.terminate();await deleteApp(app)}
});
