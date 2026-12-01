'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {randomBytes,createHash}=require('node:crypto');
initializeApp();
const auth=getAuth(),db=getFirestore(),OWNER='tP8gZ1zpK4bXmF7b51UaO4U4utB2';
const roleOf=id=>/^A[1-9]\d{0,8}$/.test(id)?'Admin':/^T[1-9]\d{0,8}$/.test(id)?'Teacher':/^E[1-9]\d{0,8}$/.test(id)?'Employee':/^AC[1-9]\d{0,8}-[FM]$/.test(id)?'Parent':/^ST[1-9]\d{0,8}$/.test(id)?'Student':null;
const fail=(code,msg)=>{throw new HttpsError(code,msg)};
const idOf=x=>{const id=String(x||'').toUpperCase();if(!roleOf(id))fail('invalid-argument','Invalid account number');return id};
const uidOf=id=>'advance-role-'+id.toLowerCase();
const alias=id=>id.toLowerCase()+'@advance-school-system-zwl-2026.firebaseapp.com';
const refOf=id=>db.collection('advanceRoleAccounts').doc(id);
const temporary=()=>randomBytes(18).toString('base64url')+'!a9';
const digest=v=>createHash('sha256').update(v).digest('hex');
const now=()=>Math.floor(Date.now()/1000);
const clean=(v,n=250)=>String(v??'').trim().slice(0,n);
const photo=v=>typeof v==='string'&&v.length<=290000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v)?v:'';
function permissionMap(v){const o={};for(let i=1;i<=25;i++)o[String(i)]=['read','write'].includes(v?.[i])?v[i]:'none';return o}
async function actor(req){const header=req.rawRequest.get('authorization')||'';if(!req.auth||!header.startsWith('Bearer '))fail('unauthenticated','Login required');let t;try{t=await auth.verifyIdToken(header.slice(7),true)}catch{fail('unauthenticated','Session expired or blocked')}if(t.uid!==req.auth.uid)fail('unauthenticated','Invalid session');return t}
function owner(t){if(t.uid!==OWNER)fail('permission-denied','Owner only')}
function selfId(t){if(!t.uid.startsWith('advance-role-'))fail('permission-denied','Not a school member');const id=idOf(t.uid.slice(13));if(uidOf(id)!==t.uid)fail('permission-denied','Invalid member account');return id}
function publicProfile(a){return {id:a.id,role:a.role,name:a.name,photo:a.photo||'',designation:a.designation||'',status:a.status,permissions:a.permissions||{}}}
function requireCurrent(a,t){if(!a||a.uid!==t.uid||!['active','first-login'].includes(a.status)||t.auth_time<(a.minAuthTime||0))fail('permission-denied','Account blocked or session expired')}
async function lock(ref,action,check,reserve={}){const op=randomBytes(16).toString('hex');await db.runTransaction(async tx=>{const s=await tx.get(ref),a=s.exists?s.data():null;check(a);if(a?.status==='working')fail('aborted','Account operation in progress; contact support if it persists');tx.set(ref,{...reserve,status:'working',operation:op,operationType:action,updatedAt:FieldValue.serverTimestamp()},{merge:true})});return op}
async function finish(ref,op,fields){await db.runTransaction(async tx=>{const s=await tx.get(ref);if(s.data()?.operation!==op)fail('aborted','Account operation conflict');tx.set(ref,{...fields,operation:FieldValue.delete(),operationType:FieldValue.delete(),updatedAt:FieldValue.serverTimestamp()},{merge:true})})}
async function repair(ref,op){try{await finish(ref,op,{status:'repair'})}catch{}}
exports.advanceAccounts=onCall({region:'asia-southeast1',maxInstances:3,timeoutSeconds:60,memory:'256MiB'},async req=>{
const t=await actor(req),d=req.data||{},action=String(d.action||'');
if(['create','reset','block','permissions','profile','status','ownerAttendanceList'].includes(action)){
 owner(t);const id=idOf(d.id),ref=refOf(id),uid=uidOf(id),role=roleOf(id);
 if(action==='ownerAttendanceList'){const rows=await ref.collection('attendance').orderBy('date','desc').limit(31).get();return {rows:rows.docs.map(s=>{const x=s.data();return {date:x.date,in:x.in?.toDate().toISOString()||'',out:x.out?.toDate().toISOString()||''}})}}
 if(action==='status'){const a=(await ref.get()).data();return {status:a?.status||'not-provisioned'}}
 if(action==='create'){
  const name=clean(d.name,150);if(!name)fail('invalid-argument','Profile name required');
  const password=temporary(),op=await lock(ref,action,a=>{if(a)fail('already-exists','ID already reserved; use password reset')},{id,uid,role,name,photo:photo(d.photo),designation:clean(d.designation),permissions:permissionMap(d.permissions),createdAt:FieldValue.serverTimestamp()});
  try{
   // Deterministic UID prevents accidental duplicate accounts; never adopt another identity.
   await auth.createUser({uid,email:alias(id),password,displayName:name,disabled:false,emailVerified:false});
   await finish(ref,op,{id,uid,role,name,photo:photo(d.photo),designation:clean(d.designation),permissions:permissionMap(d.permissions),status:'first-login',minAuthTime:now()-1,expiresAt:now()+86400,temporaryDigest:digest(password),createdAt:FieldValue.serverTimestamp()});
   return {id,password,status:'first-login',expiresHours:24};
  }catch(e){await repair(ref,op);fail('failed-precondition','Account setup incomplete; Owner must use Reset Password to recover after support verifies the identity')}
 }
 if(action==='reset'){
  const password=temporary(),op=await lock(ref,action,a=>{if(!a||a.uid!==uid)fail('not-found','Account not provisioned');if(a.status==='blocked'&&!d.restore)fail('failed-precondition','Blocked account requires explicit restore')});
  try{let existing;try{existing=await auth.getUser(uid)}catch(e){if(e.code!=='auth/user-not-found')throw e}if(existing){if(existing.email!==alias(id))throw Error('Identity mismatch');await auth.updateUser(uid,{password,disabled:false})}else{await auth.createUser({uid,email:alias(id),password,disabled:false})}await auth.revokeRefreshTokens(uid);await finish(ref,op,{status:'first-login',minAuthTime:now()+1,expiresAt:now()+86400,temporaryDigest:digest(password)});return {id,password,status:'first-login',expiresHours:24}}catch(e){await repair(ref,op);fail('internal','Password reset not completed; account remains locked')}
 }
 if(action==='block'){
  const op=await lock(ref,action,a=>{if(!a||a.uid!==uid)fail('not-found','Account not provisioned')});
  try{await auth.updateUser(uid,{disabled:true});await auth.revokeRefreshTokens(uid);await finish(ref,op,{status:'blocked',minAuthTime:now()+1});return {status:'blocked'}}catch(e){await repair(ref,op);fail('internal','Account is locked at application level; verify Firebase status')}
 }
 if(action==='permissions'||action==='profile'){
  await db.runTransaction(async tx=>{const s=await tx.get(ref);const a=s.data();if(!a||a.uid!==uid)fail('not-found','Account not provisioned');if(a.status==='working'||a.status==='repair')fail('failed-precondition','Account locked');const name=clean(d.name,150);if(action==='profile'&&!name)fail('invalid-argument','Name required');tx.update(ref,action==='permissions'?{permissions:permissionMap(d.permissions),updatedAt:FieldValue.serverTimestamp()}:{name,photo:photo(d.photo),designation:clean(d.designation),updatedAt:FieldValue.serverTimestamp()})});return {status:'saved'}
 }
}
const id=selfId(t),ref=refOf(id),a=(await ref.get()).data();requireCurrent(a,t);
if(action==='me'){if(a.status==='first-login'&&a.expiresAt<now())fail('failed-precondition','Temporary password expired; request Owner reset');return {profile:publicProfile(a),mustChange:a.status==='first-login'}}
if(action==='changePassword'){
 if(a.status!=='first-login')fail('failed-precondition','No temporary password pending');if(a.expiresAt<now()||now()-t.auth_time>300)fail('failed-precondition','Sign in again or request reset');
 const password=String(d.password||'');if(password.length<12||password.length>128||!/[A-Za-z]/.test(password)||!/\d/.test(password)||digest(password)===a.temporaryDigest)fail('invalid-argument','Use 12–128 characters, including letters and a number');
 const op=await lock(ref,action,x=>{requireCurrent(x,t);if(x.status!=='first-login'||x.expiresAt<now())fail('failed-precondition','Password change not available')});
 try{await auth.updateUser(t.uid,{password});await auth.revokeRefreshTokens(t.uid);await finish(ref,op,{status:'active',minAuthTime:now()+1,expiresAt:FieldValue.delete(),temporaryDigest:FieldValue.delete()});return {status:'active',relogin:true}}catch(e){await repair(ref,op);fail('internal','Password change incomplete; request Owner reset')}
}
if(a.status!=='active')fail('permission-denied','Change temporary password first');
if(action==='attendance'){
 if(!['Admin','Teacher','Employee'].includes(a.role))fail('permission-denied','Employees only');
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).reduce((o,p)=>(o[p.type]=p.value,o),{});
 const day=date.year+'-'+date.month+'-'+date.day,ar=ref.collection('attendance').doc(day);
 await db.runTransaction(async tx=>{const member=(await tx.get(ref)).data();requireCurrent(member,t);if(member.status!=='active')fail('permission-denied','Access denied');const s=await tx.get(ar),v=s.data()||{};if(d.kind==='in'){if(v.in)fail('already-exists','Already checked in');tx.set(ar,{date:day,in:FieldValue.serverTimestamp()},{merge:true})}else if(d.kind==='out'){if(!v.in||v.out)fail('failed-precondition','Check in first or already checked out');tx.set(ar,{out:FieldValue.serverTimestamp()},{merge:true})}else fail('invalid-argument','Invalid attendance action')});return {date:day,status:'saved'}
}
if(action==='attendanceList'){if(!['Admin','Teacher','Employee'].includes(a.role))fail('permission-denied','Employees only');const rows=await ref.collection('attendance').orderBy('date','desc').limit(31).get();return {rows:rows.docs.map(s=>{const x=s.data();return {date:x.date,in:x.in?.toDate().toISOString()||'',out:x.out?.toDate().toISOString()||''}})}}
fail('invalid-argument','Unsupported action');
});
