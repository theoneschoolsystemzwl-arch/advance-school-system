'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{readFileSync}=require('node:fs'),{randomUUID}=require('node:crypto');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,serverTimestamp}=require('firebase/firestore');
test('reused AC same UID cannot read old dashboard, role panel or conversation',async()=>{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
 const baseline=readFileSync(process.env.TOSS_FAMILY_MESSAGE_RULES||__dirname+'/projection-identity-stage/firestore.rules','utf8'),m=baseline.match(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/);assert.ok(m);
 const env=await initializeTestEnvironment({projectId:'demo-spark-alias-test',firestore:{rules:baseline.split(m[1]).join('synthetic-owner')}});await env.clearFirestore();
 const prior=randomUUID(),current=randomUUID(),uid='same-family-uid',email='synthetic+role@gmail.com',path=k=>'advanceFamilyMessages/AC1/generations/'+k+'/messages',legacy='advanceFamilyMessages/AC1/messages';
 const owner=env.authenticatedContext('synthetic-owner').firestore(),fresh=env.authenticatedContext(uid,{email,auth_time:2000}).firestore(),stale=env.authenticatedContext(uid,{email,auth_time:1000}).firestore(),other=env.authenticatedContext('another-family',{email:'other@example.test',auth_time:2000}).firestore();
 const message=(body,id='AC1',u=uid)=>({uid:u,senderId:id,role:'Parent',tag:'Owner',body,createdAt:serverTimestamp()});
 try{
  await env.withSecurityRulesDisabled(async c=>{
   const db=c.firestore();
   await setDoc(doc(db,'advanceSparkAccounts','AC1'),{id:'AC1',role:'Parent',status:'active',uid,alias:email,profile:{id:'AC1',role:'Parent',loginId:'AC1',identityKey:current}});
   await setDoc(doc(db,'advanceReusableUidFence',uid),{slot:'AC1',generation:current,state:'active',cutoff:1500,updatedAt:serverTimestamp()});
   await setDoc(doc(db,path(prior),'old1'),message('Prior occupant'));
   await setDoc(doc(db,legacy,'old2'),message('Legacy conversation'));
   await setDoc(doc(db,'advanceFamilyDashboards','AC1'),{payload:'old family private data',identityKey:prior});
   await setDoc(doc(db,'advanceRolePanels','AC1'),{uid,role:'Parent',payload:'old panel',identityKey:prior});
  });
  await assertFails(getDoc(doc(fresh,'advanceFamilyDashboards','AC1')));
  await assertFails(getDoc(doc(fresh,'advanceRolePanels','AC1')));
  await assertSucceeds(getDoc(doc(owner,'advanceFamilyDashboards','AC1')));
  await assertFails(setDoc(doc(owner,'advanceFamilyDashboards','AC1'),{payload:'stale',identityKey:prior}));
  await assertFails(setDoc(doc(owner,'advanceFamilyDashboards','AC1'),{payload:'missing key'}));
  await assertFails(setDoc(doc(owner,'advanceRolePanels','AC1'),{uid,role:'Parent',payload:'stale',identityKey:prior}));
  await assertSucceeds(setDoc(doc(owner,'advanceFamilyDashboards','AC1'),{payload:'new family',identityKey:current}));
  await assertSucceeds(setDoc(doc(owner,'advanceRolePanels','AC1'),{uid,role:'Parent',payload:'new panel',identityKey:current}));
  await assertSucceeds(getDoc(doc(fresh,'advanceFamilyDashboards','AC1')));
  await assertSucceeds(getDoc(doc(fresh,'advanceRolePanels','AC1')));
  await assertFails(getDoc(doc(stale,'advanceFamilyDashboards','AC1')));
  await assertFails(getDoc(doc(other,'advanceRolePanels','AC1')));
  await assertFails(getDocs(collection(fresh,path(prior))));await assertFails(getDocs(collection(fresh,legacy)));
  await assertSucceeds(getDocs(collection(owner,path(prior))));await assertSucceeds(getDocs(collection(owner,legacy)));
  await assertFails(setDoc(doc(fresh,path(prior),'forged'),message('Wrong generation')));
  await assertFails(setDoc(doc(fresh,legacy,'forged'),message('Old path')));
  await assertSucceeds(setDoc(doc(fresh,path(current),'new1'),message('New family')));
  await assertSucceeds(getDoc(doc(fresh,path(current),'new1')));
  await assertFails(getDocs(collection(stale,path(current))));
  await assertFails(getDocs(collection(other,path(current))));
  await assertFails(setDoc(doc(owner,path(prior),'ownerOld'),{uid:'synthetic-owner',senderId:'O1',role:'Owner',tag:'AC1',body:'No archived write',createdAt:serverTimestamp()}));
  // Unkeyed pre-existing family continues with its legacy thread.
  await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'advanceSparkAccounts','AC2'),{id:'AC2',role:'Parent',status:'active',uid:'legacy-uid',alias:'legacy@example.test',profile:{id:'AC2',role:'Parent',loginId:'AC2'}}));
  const old=env.authenticatedContext('legacy-uid',{email:'legacy@example.test',auth_time:2000}).firestore();
  await assertSucceeds(setDoc(doc(old,'advanceFamilyMessages/AC2/messages/legacy'),message('Unchanged legacy family','AC2','legacy-uid')));
  await assertSucceeds(getDocs(collection(old,'advanceFamilyMessages/AC2/messages')));
  await assertSucceeds(setDoc(doc(owner,'advanceFamilyDashboards','AC2'),{payload:'legacy dashboard'}));
  await assertSucceeds(getDoc(doc(old,'advanceFamilyDashboards','AC2')));
 }finally{await env.cleanup()}
});
