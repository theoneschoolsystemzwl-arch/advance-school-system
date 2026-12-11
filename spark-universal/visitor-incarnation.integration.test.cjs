'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const appSdk=require('firebase/app'),authSdk=require('firebase/auth'),db=require('firebase/firestore');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
test('separate TV/PV identities survive reset while retired Firebase UID loses access',async()=>{
 const projectId='demo-spark-alias-test',config={projectId,apiKey:'fixture-key',authDomain:projectId+'.firebaseapp.com'};
 for(const host of [process.env.FIRESTORE_EMULATOR_HOST,process.env.FIREBASE_AUTH_EMULATOR_HOST])assert.match(host||'',/^127\.0\.0\.1:\d+$/);
 const apps=[];
 function client(name){
  const app=appSdk.initializeApp(config,name);apps.push(app);
  const auth=authSdk.getAuth(app),firestore=db.getFirestore(app),[host,port]=process.env.FIRESTORE_EMULATOR_HOST.split(':');
  authSdk.connectAuthEmulator(auth,'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true});db.connectFirestoreEmulator(firestore,host,Number(port));
  return {auth,firestore};
 }
 const owner=client('visitor-owner'),tv=client('visitor-tv'),pv=client('visitor-pv'),repl=client('visitor-reset');
 const ownerUser=(await authSdk.createUserWithEmailAndPassword(owner.auth,'visitor-owner@example.test','fictional password')).user;
 const source=fs.readFileSync(process.env.TOSS_VISITOR_FULL_RULES,'utf8');
 const matches=[...source.matchAll(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/g)];
 assert.equal(matches.length,1);
 const rules=source.split(matches[0][1]).join(ownerUser.uid);
 const env=await initializeTestEnvironment({projectId,firestore:{rules}});
 const ref=(c,collection,key)=>db.doc(c.firestore,collection,key);
 const profile=(c,id)=>ref(c,'advanceVisitorProfiles',id),route=(c,id)=>ref(c,'advanceVisitorLogins',id),uid=(c,u)=>ref(c,'advanceVisitorUids',u);
 async function register(c,id,kind,alias,key){
  const user=(await authSdk.createUserWithEmailAndPassword(c.auth,alias,'fictional password')).user;
  const batch=db.writeBatch(c.firestore);
  batch.set(ref(c,'advanceVisitorCounters',kind),{next:Number(id.slice(2)),issuedId:id});
  batch.set(route(c,id),{alias});
  batch.set(uid(c,user.uid),{id});
  const data={uid:user.uid,name:'Synthetic visitor',phone:'03000000000',photo:'',alias,resetRequired:false,blocked:false,reviewed:false,job:kind==='Teacher',admission:kind==='Parent',createdAt:db.serverTimestamp(),updatedAt:db.serverTimestamp()};
  if(key)data.identityKey=key;
  batch.set(profile(c,id),data);
  return {batch,user,data};
 }
 try{
  await env.clearFirestore();
  const tvKey=randomUUID(),pvKey=randomUUID();
  const teacher=await register(tv,'tv1','Teacher','visitor-account-'+'a'.repeat(16)+'@'+config.authDomain,tvKey);
  await assertSucceeds(teacher.batch.commit());
  const parent=await register(pv,'pv1','Parent','visitor-account-'+'b'.repeat(16)+'@'+config.authDomain,pvKey);
  await assertSucceeds(parent.batch.commit());
  assert.notEqual(tvKey,pvKey);
  assert.equal((await db.getDocFromServer(profile(tv,'tv1'))).data().identityKey,tvKey);
  assert.equal((await db.getDocFromServer(profile(pv,'pv1'))).data().identityKey,pvKey);
  await assertFails(db.getDocFromServer(profile(tv,'pv1')));
  await assertFails(db.getDocFromServer(profile(pv,'tv1')));
  await assertFails(db.updateDoc(profile(tv,'tv1'),{identityKey:randomUUID(),updatedAt:db.serverTimestamp()}));
  await assertFails(db.updateDoc(profile(owner,'tv1'),{identityKey:randomUUID(),updatedAt:db.serverTimestamp()}));
  const alias='visitor-tv1-'+'c'.repeat(16)+'@'+config.authDomain;
  const fresh=(await authSdk.createUserWithEmailAndPassword(repl.auth,alias,'replacement password')).user;
  const batch=db.writeBatch(owner.firestore);
  batch.update(profile(owner,'tv1'),{uid:fresh.uid,alias,resetRequired:true,updatedAt:db.serverTimestamp()});
  batch.update(route(owner,'tv1'),{alias});
  batch.set(uid(owner,fresh.uid),{id:'tv1'});
  await assertSucceeds(batch.commit());
  await assertFails(db.getDocFromServer(profile(tv,'tv1')));
  assert.equal((await db.getDocFromServer(profile(repl,'tv1'))).data().identityKey,tvKey);
  assert.notEqual(fresh.uid,teacher.user.uid);
  assert.equal((await db.getDocFromServer(profile(owner,'pv1'))).data().identityKey,pvKey);
  const missing=client('visitor-missing-key');
  const bad=await register(missing,'tv2','Teacher','visitor-account-'+'d'.repeat(16)+'@'+config.authDomain,null);
  await assertFails(bad.batch.commit());
  const repaired=db.writeBatch(missing.firestore);
  repaired.set(ref(missing,'advanceVisitorCounters','Teacher'),{next:2,issuedId:'tv2'});
  repaired.set(route(missing,'tv2'),{alias:bad.data.alias});
  repaired.set(uid(missing,bad.user.uid),{id:'tv2'});
  repaired.set(profile(missing,'tv2'),{...bad.data,identityKey:randomUUID()});
  await assertSucceeds(repaired.commit());
  await assertFails(db.getDocFromServer(db.doc(tv.firestore,'advanceOwnerWorkspace',ownerUser.uid)));
  await assertFails(db.getDocFromServer(db.doc(pv.firestore,'advanceSparkAccounts','EMP2')));
 }finally{await env.cleanup();await Promise.all(apps.map(app=>appSdk.deleteApp(app)));}
});
