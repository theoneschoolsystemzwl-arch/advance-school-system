'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing'),db=require('firebase/firestore');
test('Firestore registry accepts owner manual vacancies and denies duplicates, including EMP1',async()=>{
 const source=fs.readFileSync(process.env.TOSS_MANUAL_RULES,'utf8'),m=source.match(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/);assert.ok(m);
 const env=await initializeTestEnvironment({projectId:'demo-spark-alias-test',firestore:{rules:source.split(m[1]).join('owner-fixture')}});
 try{
 const owner=env.authenticatedContext('owner-fixture').firestore(),guest=env.authenticatedContext('another-user').firestore(),ref=c=>db.doc(c,'advanceStaffRegistry','identity');
 const start={ids:{O1:'EMP1',E1:'EMP5'},nextEmp:6,nextRole:{A:1,T:1,E:2},revision:1,manualEmpVacancies:['EMP2','EMP3','EMP4']};
 await env.clearFirestore();await assertSucceeds(db.setDoc(ref(owner),start));
 await assertFails(db.setDoc(ref(owner),{...start,revision:2,ids:{...start.ids,E2:'EMP1'}}));
 await assertFails(db.setDoc(ref(owner),{...start,revision:2,ids:{...start.ids,E2:'EMP5'}}));
 await assertFails(db.setDoc(ref(guest),{...start,revision:2}));
 await assertSucceeds(db.setDoc(ref(owner),{...start,revision:2,ids:{...start.ids,E2:'EMP2'},manualEmpVacancies:['EMP3','EMP4'],nextRole:{A:1,T:1,E:3}}));
 }finally{await env.cleanup()}
});
