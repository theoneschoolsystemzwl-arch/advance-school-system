'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, collection, getDocs, getDoc, setDoc, writeBatch, Timestamp } = require('firebase/firestore');

test('Spark EMP routes hide roles, enforce verified Firebase identity and revoke stale aliases', async()=>{
 const projectId='demo-spark-alias-test';
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
 const snippet=readFileSync(__dirname+'/employee-login.rules','utf8');
 const env=await initializeTestEnvironment({projectId,firestore:{rules:
  "rules_version = '2'; service cloud.firestore { match /databases/{database}/documents { function owner(){return request.auth != null && request.auth.uid == 'owner';} "+snippet+" } }"}});
 await env.clearFirestore();
 const alias='school-'+'a'.repeat(48)+'@'+projectId+'.firebaseapp.com';
 const other='school-'+'b'.repeat(48)+'@'+projectId+'.firebaseapp.com';
 const owner=env.authenticatedContext('owner',{email:'owner@example.com'}).firestore();
 const member=env.authenticatedContext('teacher',{email:alias}).firestore();
 const stranger=env.authenticatedContext('stranger',{email:other}).firestore();
 const unauth=env.unauthenticatedContext().firestore();
 const route='advanceEmployeeLoginRoutes/EMP2', binding='advanceEmployeeLoginBindings/EMP2';
 const account={id:'T1',role:'Teacher',status:'active',uid:'teacher',alias};
 async function seed(record=account){
  await env.withSecurityRulesDisabled(async c=>{
   const db=c.firestore();
   await setDoc(doc(db,'advanceStaffRegistry/identity'),{ids:{T1:'EMP2',O1:'EMP1'}});
   await setDoc(doc(db,'advanceSparkAccounts/T1'),record);
  });
 }
 function batch(db,id='EMP2',roleId='T1',address=alias,publicData={alias:address}){
  const b=writeBatch(db);
  b.set(doc(db,'advanceEmployeeLoginRoutes/'+id),publicData);
  b.set(doc(db,'advanceEmployeeLoginBindings/'+id),{roleId,alias:address});
  return b.commit();
 }
 try {
  await seed();
  await assertFails(batch(stranger));
  await assertFails(batch(owner,'EMP1'));
  await assertFails(batch(owner,'EMP2','T1',other));
  await assertFails(batch(owner,'EMP2','T1',alias,{alias,role:'Teacher'}));
  await assertSucceeds(batch(owner));
  const publicDoc=await assertSucceeds(getDoc(doc(unauth,route)));
  assert.deepEqual(publicDoc.data(),{alias});
  await assertFails(getDocs(collection(unauth,'advanceEmployeeLoginRoutes')));
  await assertFails(getDoc(doc(unauth,binding)));
  await assertFails(getDoc(doc(stranger,binding)));
  await assertSucceeds(getDoc(doc(member,binding)));
  await assertFails(getDoc(doc(env.authenticatedContext('different-uid',{email:alias}).firestore(),binding)));
  await seed({...account,status:'blocked'});
  await assertFails(getDoc(doc(unauth,route)));
  await assertFails(getDoc(doc(member,binding)));
  await seed({...account,status:'pending',uid:'',expiresAt:Timestamp.fromMillis(Date.now()+60000)});
  await assertFails(getDoc(doc(unauth,route)));
  await assertSucceeds(getDoc(doc(member,binding)));
  await seed({...account,status:'pending',uid:'',expiresAt:Timestamp.fromMillis(Date.now()-1000)});
  await assertFails(getDoc(doc(member,binding)));
 }finally{await env.cleanup();}
});
