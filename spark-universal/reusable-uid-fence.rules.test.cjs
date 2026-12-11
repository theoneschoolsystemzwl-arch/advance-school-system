'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing'),db=require('firebase/firestore');
test('UID reuse fence rejects blocked and pre-rotation sessions, accepts later authenticated sessions only',async()=>{
 const source=fs.readFileSync(process.env.TOSS_FENCE_RULES,'utf8'),m=source.match(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/);assert.ok(m);
 const env=await initializeTestEnvironment({projectId:'demo-spark-alias-test',firestore:{rules:source.split(m[1]).join('owner-fixture')}});
 const alias='visitor-account-'+'a'.repeat(16)+'@demo-spark-alias-test.firebaseapp.com',uid='reused-fixture',epoch=Math.floor(Date.now()/1000)-10;
 const scope=env.authenticatedContext('owner-fixture').firestore(),old=env.authenticatedContext(uid,{email:alias,auth_time:epoch-10,firebase:{sign_in_provider:'password'}}).firestore(),fresh=env.authenticatedContext(uid,{email:alias,auth_time:epoch+1,firebase:{sign_in_provider:'password'}}).firestore();
 const fence=c=>db.doc(c,'advanceReusableUidFence',uid),profile=c=>db.doc(c,'advanceVisitorProfiles','tv1'),role=c=>db.doc(c,'advanceSparkAccounts','AC1');
 try{
 await env.clearFirestore();await env.withSecurityRulesDisabled(async c=>{
  const d=c.firestore();await db.setDoc(profile(d),{uid,alias,blocked:false,resetRequired:false});
  await db.setDoc(role(d),{id:'AC1',role:'Parent',uid,alias,status:'active',profile:{id:'AC1',role:'Parent'}});
 });
 await assertSucceeds(db.getDocFromServer(profile(old)));await assertSucceeds(db.getDocFromServer(role(old)));
 const initial={slot:'TV1',generation:randomUUID(),state:'blocked',cutoff:epoch-1,updatedAt:db.serverTimestamp()};
 await assertSucceeds(db.setDoc(fence(scope),initial));
 await assertFails(db.getDocFromServer(profile(old)));await assertFails(db.getDocFromServer(role(old)));
 await assertFails(db.getDocFromServer(profile(fresh)));await assertFails(db.getDocFromServer(role(fresh)));
 await assertFails(db.setDoc(fence(fresh),{...initial,state:'active',generation:randomUUID(),cutoff:epoch}));
 await assertSucceeds(db.setDoc(fence(scope),{...initial,state:'active',generation:randomUUID(),cutoff:epoch}));
 await assertFails(db.getDocFromServer(profile(old)));await assertFails(db.getDocFromServer(role(old)));
 await assertSucceeds(db.getDocFromServer(profile(fresh)));await assertSucceeds(db.getDocFromServer(role(fresh)));
 await assertFails(db.deleteDoc(fence(scope)));
 }finally{await env.cleanup()}
});
