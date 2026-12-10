'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{randomBytes}=require('node:crypto');
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const db=require('firebase/firestore');
test('temporary RG intake: unauthenticated create only, owner-only reading/deletion, no visitor credential',async()=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/);
  const source=fs.readFileSync(process.env.TOSS_TEMP_VISITOR_RULES,'utf8');
  const match=source.match(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/);
  assert.ok(match);
  const env=await initializeTestEnvironment({projectId:'demo-spark-alias-test',firestore:{rules:source.split(match[1]).join('synthetic-owner')}});
  const guest=env.unauthenticatedContext().firestore(),owner=env.authenticatedContext('synthetic-owner').firestore(),other=env.authenticatedContext('synthetic-employee').firestore();
  const id='RG'+randomBytes(16).toString('hex').toUpperCase(),id2='RG'+randomBytes(16).toString('hex').toUpperCase();
  const ref=(ctx,key=id)=>db.doc(ctx,'advanceTemporaryVisitorIntake',key);
  const data={kind:'Teacher',name:'Synthetic applicant',phone:'03000000000',details:'Synthetic application',createdAt:db.serverTimestamp()};
  try{
    await env.clearFirestore();
    await assertSucceeds(db.setDoc(ref(guest),data));
    await assertSucceeds(db.setDoc(ref(guest,id2),{...data,kind:'Admission'}));
    await assertFails(db.getDoc(ref(guest)));
    await assertFails(db.getDocs(db.collection(guest,'advanceTemporaryVisitorIntake')));
    await assertFails(db.updateDoc(ref(guest),{details:'Changed'}));
    await assertFails(db.deleteDoc(ref(guest)));
    await assertFails(db.getDoc(ref(other)));
    await assertFails(db.deleteDoc(ref(other)));
    await assertFails(db.setDoc(ref(guest,'RG'+randomBytes(16).toString('hex').toUpperCase()),{...data,password:'plaintext'}));
    await assertSucceeds(db.getDoc(ref(owner)));
    assert.equal((await db.getDocs(db.collection(owner,'advanceTemporaryVisitorIntake'))).size,2);
    await assertSucceeds(db.deleteDoc(ref(owner)));
    assert.equal((await db.getDoc(ref(owner))).exists(),false);
    assert.equal((await db.getDoc(ref(owner,id2))).exists(),true);
    await assertFails(db.setDoc(db.doc(other,'advanceVisitorProfiles','tv1'),{uid:'synthetic-employee'}));
  }finally{await env.cleanup();}
});
