const fs=require('node:fs'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,updateDoc,serverTimestamp,collection,getDocs}=require('firebase/firestore');
const OWNER='tP8gZ1zpK4bXmF7b51UaO0U4utB2',keys=['1','6','7','8','10','11','12','16','17','18','19','20','21','26'],p=Object.fromEntries(keys.map(k=>[k,'write']));
(async()=>{const env=await initializeTestEnvironment({projectId:'demo-advance-spark',firestore:{rules:fs.readFileSync('firestore-owner.rules','utf8')}});try{
 await env.clearFirestore();const o=env.authenticatedContext(OWNER).firestore(),db=uid=>env.authenticatedContext(uid,{email:uid+'@test.invalid'}).firestore(),t=db('teacher'),u=db('other'),anon=env.unauthenticatedContext().firestore();
 const acc=(d,id)=>doc(d,'advanceSparkAccounts',id),bind=(d,uid)=>doc(d,'advanceTeacherBindings',uid),ws=d=>doc(d,'advanceOwnerWorkspace',OWNER),g=(d,id='T1')=>doc(d,'advanceClassGrants',id),c=(d,k='c0',id='T1')=>doc(d,'advanceClassGrants',id,'classes',k);
 const seed=(id,uid)=>({id,role:'Teacher',uid,alias:uid+'@test.invalid',status:'active',profile:{id,role:'Teacher',permissions:p}});
 await assertSucceeds(setDoc(acc(o,'T1'),seed('T1','teacher')));await assertSucceeds(setDoc(acc(o,'T2'),seed('T2','other')));
 await assertSucceeds(setDoc(ws(o),{snapshot:'{}',revision:1,updatedAt:serverTimestamp()}));await assertSucceeds(setDoc(bind(t,'teacher'),{id:'T1'}));await assertSucceeds(getDoc(ws(t)));
 const rev='a'.repeat(32),grant={uid:'teacher',enabled:true,sessionId:'s1',duty:'Teacher',scopes:['c0'],modules:['exams','feesRead'],revision:rev},data={revision:rev,sessionId:'s1',payload:'{"students":[]}'};
 await assertSucceeds(getDoc(g(t)));await assertFails(setDoc(g(t),grant));await assertSucceeds(setDoc(c(o),data));await assertSucceeds(setDoc(c(o,'c1'),data));await assertFails(getDoc(c(t)));
 await assertSucceeds(setDoc(g(o),grant));await assertSucceeds(getDoc(c(t)));await assertFails(getDoc(c(t,'c1')));await assertFails(getDoc(g(u)));await assertFails(getDoc(c(u)));await assertFails(getDoc(c(anon)));await assertFails(getDocs(collection(t,'advanceClassGrants','T1','classes')));await assertFails(setDoc(c(t),data));await assertFails(getDoc(ws(t)));
 await assertSucceeds(setDoc(c(o,'c0'),{...data,revision:'b'.repeat(32)}));await assertFails(getDoc(c(t)));await assertSucceeds(setDoc(c(o),data));
 await assertSucceeds(updateDoc(g(o),{enabled:false,scopes:[],modules:[],revision:'c'.repeat(32)}));await assertFails(getDoc(c(t)));await assertFails(getDoc(ws(t)));
 await assertSucceeds(setDoc(g(o),grant));await assertSucceeds(updateDoc(acc(o,'T1'),{status:'blocked'}));await assertFails(getDoc(c(t)));await assertFails(getDoc(g(t)));
 console.log('PASS scoped class access, no cross-class/other teacher access, no teacher write, grant revocation, no legacy workspace bypass');
}finally{await env.cleanup()}})().catch(e=>{console.error(e);process.exit(1)});
