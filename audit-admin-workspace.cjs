const fs=require('node:fs'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,updateDoc,serverTimestamp,writeBatch,Timestamp}=require('firebase/firestore');
const OWNER='tP8gZ1zpK4bXmF7b51UaO0U4utB2',full=Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'write']));
(async()=>{const env=await initializeTestEnvironment({projectId:'demo-advance-spark',firestore:{rules:fs.readFileSync('firestore-owner.rules','utf8')}});
try{const own=env.authenticatedContext(OWNER).firestore(),u=(uid,email)=>env.authenticatedContext(uid,{email,firebase:{sign_in_provider:'password'}}).firestore(),admin=u('admin-uid','admin@example.test'),partial=u('partial-uid','partial@example.test'),teacher=u('teacher-uid','teacher@example.test'),other=u('other-uid','other@example.test'),pub=env.unauthenticatedContext().firestore();
const acc=(db,id)=>doc(db,'advanceSparkAccounts',id),binding=(db,uid)=>doc(db,'advanceAdminBindings',uid),ws=db=>doc(db,'advanceOwnerWorkspace',OWNER),chunk=db=>doc(db,'advanceOwnerWorkspace',OWNER,'chunks','g'+'a'.repeat(32)+'-0');
const seed=(id,role,uid,alias,p)=>({id,role,uid,alias,status:'active',profile:{id,role,permissions:p}});
await assertSucceeds(setDoc(acc(own,'A1'),seed('A1','Admin','admin-uid','admin@example.test',full)));await assertSucceeds(setDoc(acc(own,'A2'),seed('A2','Admin','partial-uid','partial@example.test',{...full,'25':'read'})));await assertSucceeds(setDoc(acc(own,'T1'),seed('T1','Teacher','teacher-uid','teacher@example.test',full)));
await assertSucceeds(setDoc(ws(own),{revision:1,snapshot:'{}',updatedAt:serverTimestamp()}));
await assertFails(getDoc(ws(admin)));await assertFails(setDoc(binding(other,'other-uid'),{id:'A1'}));await assertFails(setDoc(binding(teacher,'teacher-uid'),{id:'T1'}));await assertSucceeds(setDoc(binding(admin,'admin-uid'),{id:'A1'}));await assertSucceeds(setDoc(binding(partial,'partial-uid'),{id:'A2'}));
await assertSucceeds(getDoc(ws(admin)));await assertSucceeds(updateDoc(ws(admin),{revision:2,snapshot:'{"test":true}',updatedAt:serverTimestamp()}));await assertSucceeds(getDoc(ws(own)));assert.equal((await getDoc(ws(own))).data().revision,2);await assertFails(updateDoc(ws(admin),{revision:2,snapshot:'{}',updatedAt:serverTimestamp()}));await assertFails(getDoc(ws(partial)));await assertFails(getDoc(ws(teacher)));await assertFails(getDoc(ws(pub)));await assertFails(updateDoc(acc(admin,'A1'),{status:'blocked'}));

const route=(db,id)=>doc(db,'advanceSparkRoutes',id);
async function issue(db,id,role,email,permissions=full){const previous=await getDoc(acc(own,id));const b=writeBatch(db);b.set(acc(db,id),{id,role,uid:'',alias:email,status:'pending',profile:previous.exists()?previous.data().profile:{id,role,name:'Test',permissions},expiresAt:Timestamp.fromMillis(Date.now()+900000),updatedAt:serverTimestamp()});b.set(route(db,id),{alias:email});return b.commit()}
await assertSucceeds(issue(admin,'A3','Admin','new@example.test'));
await assertSucceeds(issue(admin,'T2','Teacher','teacher2@example.test',{}));
await assertFails(issue(admin,'A4','Admin','limited@example.test',{'1':'write'}));
await assertFails(issue(admin,'O1','Admin','owner@example.test'));
await assertFails(issue(partial,'T3','Teacher','partial2@example.test',{}));
await assertFails(updateDoc(acc(admin,'A1'),{status:'blocked',updatedAt:serverTimestamp()}));
await assertSucceeds(updateDoc(acc(admin,'A3'),{'profile.name':'Updated',updatedAt:serverTimestamp()}));
await assertFails(updateDoc(acc(admin,'A3'),{'profile.permissions.25':'read',updatedAt:serverTimestamp()}));
await assertSucceeds(issue(admin,'A3','Admin','new2@example.test'));
await assertSucceeds(updateDoc(acc(admin,'T2'),{status:'blocked',updatedAt:serverTimestamp()}));
await assertSucceeds(updateDoc(acc(admin,'A3'),{status:'deleted',updatedAt:serverTimestamp()}));
await assertFails(issue(admin,'A3','Admin','new3@example.test'));
await assertSucceeds(getDoc(acc(admin,'A3')));
console.log('PASS delegated staff create, edit, reset, block, archive, protected owner and self, full default rights');


const grant=(db,id,uid,enabled)=>setDoc(doc(db,'advanceRoleAuthority',id),{canEditRoles:enabled,grantedToUid:uid,updatedAt:serverTimestamp()});
const edit=(db,id,p)=>updateDoc(acc(db,id),{'profile.permissions':p,updatedAt:serverTimestamp()});
await assertFails(grant(admin,'A1','admin-uid',true));
await assertFails(edit(admin,'A2',full));
await assertSucceeds(grant(own,'A1','admin-uid',true));
await assertSucceeds(edit(admin,'A2',full));
await assertFails(edit(admin,'A1',{...full,'25':'read'}));
await assertFails(edit(admin,'T1',{...full,'25':'read'}));
assert.equal((await getDoc(acc(own,'T1'))).data().profile.permissions['25'],'write');
await assertFails(edit(admin,'A2',{'1':'write'}));
await assertFails(grant(admin,'A2','partial-uid',true));
await assertSucceeds(edit(admin,'A2',{...full,'25':'read'}));
await assertSucceeds(grant(own,'A1','admin-uid',false));
await assertFails(edit(admin,'A2',full));
await assertSucceeds(grant(own,'A1','admin-uid',true));
await assertSucceeds(updateDoc(acc(own,'A1'),{uid:'replacement-uid',alias:'replacement@example.test'}));
const replacement=u('replacement-uid','replacement@example.test');
await assertSucceeds(setDoc(binding(replacement,'replacement-uid'),{id:'A1'}));
await assertFails(edit(replacement,'A2',full));
await assertSucceeds(updateDoc(acc(own,'A1'),{uid:'admin-uid',alias:'admin@example.test'}));
await assertSucceeds(grant(own,'A1','admin-uid',false));
console.log('PASS owner-only authority, other-admin editing, self-edit denial, revocation and identity binding');

await assertSucceeds(setDoc(chunk(admin),{content:'{}',createdAt:serverTimestamp()}));await assertSucceeds(getDoc(chunk(admin)));await assertFails(getDoc(chunk(partial)));
await assertSucceeds(updateDoc(acc(own,'A1'),{'profile.permissions.25':'read'}));await assertFails(getDoc(ws(admin)));await assertFails(getDoc(chunk(admin)));await assertFails(updateDoc(ws(admin),{revision:3,snapshot:'{}',updatedAt:serverTimestamp()}));await assertSucceeds(updateDoc(acc(own,'A1'),{'profile.permissions.25':'write'}));await assertSucceeds(getDoc(ws(admin)));await assertSucceeds(updateDoc(acc(own,'A1'),{status:'pending',uid:''}));await assertFails(getDoc(ws(admin)));await assertSucceeds(getDoc(ws(own)));
console.log('PASS full Admin shared workspace, revision conflict, limited/teacher denied, owner-only account controls, revocation and reset enforced');
}finally{await env.cleanup()}})().catch(e=>{console.error(e);process.exitCode=1});