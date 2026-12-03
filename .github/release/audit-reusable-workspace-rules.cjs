const fs=require('node:fs'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,deleteDoc,updateDoc,serverTimestamp}=require('firebase/firestore');
const OWNER='tP8gZ1zpK4bXmF7b51UaO0U4utB2';
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-advance-spark',firestore:{rules:fs.readFileSync('firestore-owner.rules','utf8')}});
 try{
 await env.clearFirestore();const own=env.authenticatedContext(OWNER).firestore(),guest=env.unauthenticatedContext().firestore(),other=env.authenticatedContext('outsider').firestore();
 const root=d=>doc(d,'advanceOwnerWorkspace',OWNER),id='g'+'a'.repeat(32)+'-0',id2='g'+'b'.repeat(32)+'-0',chunk=(d,k)=>doc(d,'advanceOwnerWorkspace',OWNER,'chunks',k);
 const content={content:'{"fee":100}',createdAt:serverTimestamp()};
 const v3=(revision,chunkIds=[id,id2])=>({format:3,chunkIds,revision,updatedAt:serverTimestamp()});
 await assertSucceeds(setDoc(root(own),{snapshot:'{}',revision:1,updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(chunk(own,id),content));
 await assertSucceeds(setDoc(chunk(own,id2),{content:'{}',createdAt:serverTimestamp()}));
 await assertSucceeds(setDoc(root(own),{format:2,generation:'g'+'a'.repeat(32),chunkCount:1,revision:2,updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(root(own),v3(3)));
 await assertSucceeds(getDoc(root(own)));assert.equal((await getDoc(root(own))).data().format,3);
 await assertFails(setDoc(root(own),v3(3)));
 await assertFails(setDoc(root(own),v3(4,[])));
 await assertFails(setDoc(root(own),v3(4,['invalid'])));
 await assertFails(setDoc(root(own),v3(4,Array(161).fill(id))));
 await assertFails(getDoc(root(other)));await assertFails(getDoc(chunk(other,id)));
 await assertFails(getDoc(root(guest)));await assertFails(setDoc(root(other),v3(4)));
 await assertFails(setDoc(chunk(other,'g'+'c'.repeat(32)+'-0'),content));
 await assertFails(updateDoc(chunk(own,id),{content:'tampered'}));
 await assertFails(deleteDoc(chunk(own,id)));
 await assertSucceeds(setDoc(root(own),v3(4,[id,id2,id])));
 await assertSucceeds(setDoc(root(own),{snapshot:'{"fee":100}',revision:5,updatedAt:serverTimestamp()}));
 assert.equal((await getDoc(chunk(own,id))).data().content,'{"fee":100}');
 console.log('Format 1/2/3 compatibility, revision safety, immutable chunks, and unauthorized access tests passed');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
