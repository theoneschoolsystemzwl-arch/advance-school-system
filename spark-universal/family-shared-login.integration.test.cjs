'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,updateDoc,serverTimestamp}=require('firebase/firestore');

test('new family login is AC-only, existing verified legacy records remain accessible to Owner',async()=>{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
 assert.ok(process.env.TOSS_FAMILY_FULL_RULES,'full reviewed rules required');
 const source=fs.readFileSync(process.env.TOSS_FAMILY_FULL_RULES,'utf8');
 const matches=[...source.matchAll(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/g)];
 assert.equal(matches.length,1);
 const rules=source.split(matches[0][1]).join('synthetic-owner');
 const env=await initializeTestEnvironment({projectId:'demo-spark-alias-test',firestore:{rules}});
 await env.clearFirestore();
 const owner=env.authenticatedContext('synthetic-owner',{email:'owner@example.test'}).firestore();
 const stranger=env.authenticatedContext('synthetic-other',{email:'other@example.test'}).firestore();
 const row=(id,role)=>({id,role,status:'pending',uid:'',alias:'school-'+'a'.repeat(48)+'@demo-spark-alias-test.firebaseapp.com',profile:{id,role,loginId:id,name:'Fictional record',identityKey:randomUUID()}});
 const ref=(db,id)=>doc(db,'advanceSparkAccounts',id);
 try{
  const family=row('AC1','Parent');await assertSucceeds(setDoc(ref(owner,'AC1'),family));
  await assertFails(updateDoc(ref(owner,'AC1'),{'profile.identityKey':randomUUID()}));
  assert.equal((await getDoc(ref(owner,'AC1'))).data().profile.identityKey,family.profile.identityKey);
  await assertFails(setDoc(ref(stranger,'AC2'),row('AC2','Parent')));
  for(const [id,role] of [['ST1','Student'],['AC1-F','Parent'],['AC1-M','Parent']]) {
   await assertFails(setDoc(ref(owner,id),row(id,role)));
   await assertFails(setDoc(ref(stranger,id),row(id,role)));
   assert.equal((await getDoc(ref(owner,id))).exists(),false);
  }
  // Existing legacy records remain visible and can be blocked by the actual Owner.
  // The fixture bypasses rules solely to model pre-existing historical records.
  await env.withSecurityRulesDisabled(async c=>setDoc(ref(c.firestore(),'ST9'),row('ST9','Student')));
  await assertSucceeds(getDoc(ref(owner,'ST9')));
  await assertFails(updateDoc(ref(owner,'ST9'),{status:'active',uid:'synthetic-other'}));
  await assertFails(updateDoc(ref(owner,'ST9'),{status:'pending',alias:'different'}));
  await assertSucceeds(updateDoc(ref(owner,'ST9'),{status:'blocked',updatedAt:serverTimestamp()}));
  assert.equal((await getDoc(ref(owner,'ST9'))).data().status,'blocked');
  await assertFails(updateDoc(ref(owner,'ST9'),{status:'pending'}));
 }finally{await env.cleanup();}
});
