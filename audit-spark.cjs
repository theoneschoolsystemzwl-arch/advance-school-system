const fs=require('node:fs'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,getDoc,getDocs,setDoc,updateDoc,writeBatch,serverTimestamp,Timestamp}=require('firebase/firestore');
const OWNER='tP8gZ1zpK4bXmF7b51UaO0U4utB2';
(async()=>{
const env=await initializeTestEnvironment({projectId:'demo-advance-spark',firestore:{rules:fs.readFileSync('firestore-owner.rules','utf8')}});
try{
const own=env.authenticatedContext(OWNER).firestore(),pub=env.unauthenticatedContext().firestore(),member=(uid,email)=>env.authenticatedContext(uid,{email,firebase:{sign_in_provider:'password'}}).firestore();
const id='A1',alias='school-example-a@advance-school-system-zwl-2026.firebaseapp.com',alias2='school-example-b@advance-school-system-zwl-2026.firebaseapp.com';
const a=(db,i=id)=>doc(db,'advanceSparkAccounts',i),r=(db,i=id)=>doc(db,'advanceSparkRoutes',i);
const seed=(email,expires=Date.now()+3600000)=>({id,role:'Admin',profile:{id,name:'Synthetic example',role:'Admin',permissions:{}},alias:email,status:'pending',uid:'',expiresAt:Timestamp.fromMillis(expires),updatedAt:serverTimestamp()});
async function issue(email,expires){const b=writeBatch(own);b.set(a(own),seed(email,expires));b.set(r(own),{alias:email});await assertSucceeds(b.commit())}
const bad=member('wrong','other@example.test'),good=member('member-1',alias),second=member('member-2',alias),fresh=member('member-3',alias2);
await issue(alias);
await assertFails(getDoc(a(pub)));await assertFails(getDoc(r(pub)));await assertFails(getDoc(a(good)));
await assertFails(setDoc(a(bad,'T1'),seed(alias)));await assertFails(setDoc(r(bad,'T1'),{alias}));
const claim=(db,uid,extra={})=>updateDoc(a(db),{status:'active',uid,activatedAt:serverTimestamp(),...extra});
await assertFails(claim(bad,'wrong'));await assertFails(claim(good,'member-1',{profile:{role:'Owner'}}));await assertSucceeds(claim(good,'member-1'));
assert.equal((await assertSucceeds(getDoc(a(good)))).data().uid,'member-1');
assert.equal((await assertSucceeds(getDoc(r(pub)))).data().alias,alias);
await assertFails(getDocs(collection(pub,'advanceSparkRoutes')));await assertFails(getDoc(a(second)));await assertFails(claim(second,'member-2'));await assertFails(updateDoc(a(good),{status:'blocked'}));
await assertFails(getDoc(doc(good,'advanceOwnerWorkspace',OWNER)));await assertFails(getDoc(a(good,'T1')));
await assertSucceeds(updateDoc(a(own),{status:'blocked'}));await assertFails(getDoc(a(good)));await assertFails(getDoc(r(pub)));
await issue(alias2,Date.now()-1000);await assertFails(claim(fresh,'member-3'));
await issue(alias2);await assertFails(claim(good,'member-1'));await assertSucceeds(claim(fresh,'member-3'));await assertFails(getDoc(a(good)));await assertSucceeds(getDoc(a(fresh)));
console.log('PASS Spark activation, expiry, single binding, owner-only updates, block/reset, no owner data exposure, no public listing');
}finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});