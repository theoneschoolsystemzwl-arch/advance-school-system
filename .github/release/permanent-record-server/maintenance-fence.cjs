'use strict';
// Server-only lock protocol. A lock document alone is NOT a security fence.
// The trusted verifier must attest to the deployed Firestore/Storage rules,
// old-client generation enforcement, and other server writers before use.
const {randomUUID}=require('node:crypto');
const {normalize}=require('../advance-permanent-record-preview.js');
const PATH='advancePermanentDeleteControl/state';
const operationPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hashPattern=/^[a-f0-9]{64}$/;
const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!x.includes('/');
const fail=m=>{throw Error(m)};
const row=s=>s?.exists?s.data():null;
function createMaintenanceFence({db,projectId,ownerUid,serverTimestamp,certifyRules}){
 if(!db||!projectId||!uid(ownerUid)||typeof serverTimestamp!=='function'||typeof certifyRules!=='function')fail('Trusted school fence configuration required');
 if(db.projectId&&db.projectId!==projectId)fail('School isolation mismatch');
 const ref=db.doc(PATH);
 function verifyIdentity(r){
  if(!r||r.projectId!==projectId||r.ownerUid!==ownerUid||!Number.isSafeInteger(r.epoch)||r.epoch<0)fail('Unverified maintenance state');
  return r;
 }
 function same(r,operation){if(!operationPattern.test(operation)||r.operation!==operation)fail('Exclusive operation mismatch')}
 async function read(){return verifyIdentity(row(await ref.get()))}
 // No implicit creation: bootstrap must be done by the school deployment owner.
 // Never treat a missing or unknown control document as an unlocked school.
 async function acquire({operation=randomUUID(),recordId,actorUid,expectedRevision,planHash,gcApproved,linkedIds}){
  const id=normalize(recordId);
  if(!operationPattern.test(operation)||!uid(actorUid)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||!hashPattern.test(planHash||'')||gcApproved!==true)fail('Confirmed maintenance scope required');
  if(id==='EMP1'||id==='O1')fail('Protected Owner identity');
  if(!Array.isArray(linkedIds)||!linkedIds.length||linkedIds.length>100||!linkedIds.includes(id)||new Set(linkedIds).size!==linkedIds.length||linkedIds.some(x=>x!==normalize(x)))fail('Confirmed linked IDs required');
  const expectedIds=[...linkedIds].sort();
  // Certification must inspect the actual release, not just a client setting.
  if(await certifyRules(projectId,ownerUid)!==true)fail('Deployed maintenance safeguards not certified');
  return db.runTransaction(async tx=>{
   const r=verifyIdentity(row(await tx.get(ref)));
   if(r.phase!=='idle'||r.operation!==null||r.epoch===Number.MAX_SAFE_INTEGER)fail('School maintenance already active or requires recovery');
   const active={projectId,ownerUid,epoch:r.epoch+1,phase:'active',operation,recordId:id,actorUid,expectedRevision,planHash,expectedIds,gcApproved:true,startedAt:serverTimestamp()};
   tx.set(ref,active);return {operation,epoch:active.epoch};
  });
 }
 async function isCertified(operation){
  const r=await read();same(r,operation);
  return r.phase==='active'&&await certifyRules(projectId,ownerUid)===true;
 }
 // Failure never unlocks the school or releases numbers. No expiry-based unlock.
 async function recordFailure(operation){
  await db.runTransaction(async tx=>{
   const r=verifyIdentity(row(await tx.get(ref)));same(r,operation);
   if(r.phase!=='active'&&r.phase!=='recovery')fail('Invalid failure transition');
   tx.update(ref,{phase:'recovery',failedAt:serverTimestamp()});
  });
 }
 // Recovery requires re-certification and the identical bound operation and plan.
 async function resume({operation,recordId,planHash}){
  if(await certifyRules(projectId,ownerUid)!==true)fail('Deployed maintenance safeguards not certified');
  await db.runTransaction(async tx=>{
   const r=verifyIdentity(row(await tx.get(ref)));same(r,operation);
   if(r.phase!=='recovery'||r.recordId!==normalize(recordId)||r.planHash!==planHash)fail('Recovery scope mismatch');
   tx.update(ref,{phase:'active',resumedAt:serverTimestamp()});
  });
 }
 // Release proof is trusted server evidence, never user-supplied request data.
 // The caller must verify the final state and ID reservation transaction first.
 async function finish(operation,proof){
  if(proof?.auth!==true||proof?.records!==true||proof?.chunks!==true||proof?.storage!==true||proof?.ids!==true||proof?.generation!==true)fail('Maintenance verification incomplete');
  if(await certifyRules(projectId,ownerUid)!==true)fail('Deployed maintenance safeguards not certified');
  await db.runTransaction(async tx=>{
   const r=verifyIdentity(row(await tx.get(ref)));same(r,operation);
   if(r.phase!=='active'||r.idsReleased!==true||proof.epoch!==r.epoch||proof.planHash!==r.planHash)fail('Verification does not match active operation');
   // Retain epoch permanently; remove unnecessary target and actor identifiers.
   tx.set(ref,{projectId,ownerUid,epoch:r.epoch,phase:'idle',operation:null,completedAt:serverTimestamp()});
  });
 }
 return {acquire,isCertified,recordFailure,resume,finish};
}
module.exports={PATH,createMaintenanceFence};
