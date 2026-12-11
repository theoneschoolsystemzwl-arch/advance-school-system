'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const {doc,getDoc,setDoc,writeBatch,Timestamp}=require('firebase/firestore');
test('identical EMP number cannot cross two independent synthetic school projects',async()=>{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
 const baseline=fs.readFileSync(process.env.TOSS_SPARK_FULL_RULES,'utf8');
 const ownerPattern=/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '[^']+'; \}/g;
 assert.equal([...baseline.matchAll(ownerPattern)].length,1);
 const projects=['demo-toss-isolation-a','demo-toss-isolation-b'];
 const envs=[];
 const ids=['owner-a','owner-b'],uids=['member-a','member-b'];
 const aliases=projects.map((p,i)=>'school-'+(i?'b':'a').repeat(48)+'@'+p+'.firebaseapp.com');
 try{
  for(let i=0;i<2;i++){
   const env=await initializeTestEnvironment({projectId:projects[i],firestore:{rules:baseline.replace(ownerPattern,`function owner() { return request.auth != null && request.auth.uid == '${ids[i]}'; }`)}});
   envs.push(env); await env.clearFirestore();
   await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore();
    await setDoc(doc(db,'advanceStaffRegistry/identity'),{ids:{O1:'EMP1',T1:'EMP2'},nextEmp:3,nextRole:{A:1,T:2,E:1},revision:1});
    await setDoc(doc(db,'advanceSparkAccounts/T1'),{id:'T1',role:'Teacher',status:'active',uid:uids[i],alias:aliases[i],profile:{id:'T1',role:'Teacher',loginId:'EMP2',name:'Synthetic school '+i,identityKey:i?'22222222-2222-4222-8222-222222222222':'11111111-1111-4111-8111-111111111111'}});
    await setDoc(doc(db,'advanceEmployeeLoginBindings/EMP2'),{roleId:'T1',alias:aliases[i]});
    await setDoc(doc(db,'advanceEmployeeLoginRoutes/EMP2'),{alias:aliases[i]});
   });
  }
  for(let i=0;i<2;i++){
   const env=envs[i],j=1-i;
   const own=env.authenticatedContext(uids[i],{email:aliases[i]}).firestore();
   const wrong=env.authenticatedContext(uids[j],{email:aliases[j]}).firestore();
   const foreignOwner=env.authenticatedContext(ids[j],{email:'owner@example.test'}).firestore();
   const anon=env.unauthenticatedContext().firestore();
   const binding='advanceEmployeeLoginBindings/EMP2',account='advanceSparkAccounts/T1';
   assert.equal((await assertSucceeds(getDoc(doc(own,binding)))).data().alias,aliases[i]);
   assert.equal((await assertSucceeds(getDoc(doc(own,account)))).data().profile.name,'Synthetic school '+i);
   await assertFails(getDoc(doc(wrong,binding)));await assertFails(getDoc(doc(wrong,account)));
   await assertFails(getDoc(doc(foreignOwner,'advanceStaffRegistry/identity')));
   await assertFails(setDoc(doc(foreignOwner,'advanceVerifiedEmployeeCleanup/T1'),{verified:true}));
   assert.deepEqual((await assertSucceeds(getDoc(doc(anon,'advanceEmployeeLoginRoutes/EMP2')))).data(),{alias:aliases[i]});
   await assertFails(getDoc(doc(anon,binding)));
  }
 }finally{for(const env of envs)await env.cleanup()}
});
