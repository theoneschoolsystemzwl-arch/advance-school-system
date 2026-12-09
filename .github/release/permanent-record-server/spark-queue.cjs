'use strict';
// Queue transport for a trusted worker on Spark. The worker performs only a
// server-verified preview, and never executes a deletion until the full storage
// adapter and fence have been certified. No Cloud Functions deployment needed.
const {normalize}=require('../advance-permanent-record-preview.js');
const {randomUUID}=require('node:crypto');
const QUEUE='advancePermanentDeleteRequests';
const validRequestId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const stamp=v=>typeof v?.toMillis==='function'?v.toMillis():NaN;
function validateRequest(row,now){
 const id=normalize(row?.id);
 if(row.status!=='requested'||typeof row.requesterUid!=='string'||!row.requesterUid||row.requesterUid.length>128||row.requesterUid.includes('/'))throw Error('Invalid request');
 if(!Number.isSafeInteger(row.authTime)||!Number.isFinite(stamp(row.createdAt)))throw Error('Invalid authentication time');
 const created=stamp(row.createdAt),authenticated=row.authTime*1000;
 // Old queue items must be renewed, not executed from expired authority.
 if(created>now+30000||now-created>3600000||authenticated>created+30000||created-authenticated>300000)throw Error('Request expired or stale authentication');
 return id;
}
async function actorForRequest({db,auth,ownerUid},uid){
 const member=await auth.getUser(uid);
 if(member.disabled)throw Error('Account disabled');
 if(uid===ownerUid)return {uid,id:'O1',role:'Owner'};
 const data=async path=>(await db.doc(path).get()).data();
 const binding=await data('advanceAdminBindings/'+uid),id=binding?.id;
 if(!/^A[1-9]\d{0,8}$/.test(id||''))throw Error('Owner authorization missing');
 const [a,g]=await Promise.all([data('advanceSparkAccounts/'+id),data('advanceRoleAuthority/'+id)]);
 if(a?.uid!==uid||a.role!=='Admin'||a.status!=='active'||a.alias!==member.email||g?.grantedToUid!==uid||g.fullOwnerAuthority!==true)throw Error('Owner authorization missing');
 return {uid,id,role:'Admin'};
}
function createSparkQueueWorker({db,auth,projectId,ownerUid,plan,now=()=>Date.now(),serverTimestamp}){
 if(!db||!auth||!projectId||!ownerUid||typeof plan!=='function'||typeof serverTimestamp!=='function')throw Error('School worker configuration required');
 return async function processOne(ref){
  // The reference must originate from this project's queue, not user input.
  const parts=ref.path.split('/');
  if(parts.length!==2||parts[0]!==QUEUE||!validRequestId.test(parts[1]))throw Error('Invalid request path');
  const lease=randomUUID();
  const accepted=await db.runTransaction(async tx=>{
   const s=await tx.get(ref);const data=s.data();
   if(!s.exists||data?.status!=='requested')return null;
   let id;
   try{id=validateRequest(data,now())}catch{
    tx.update(ref,{status:'rejected',result:'Request expired or invalid. Submit a new request.',finishedAt:serverTimestamp()});return null;
   }
   tx.update(ref,{status:'reviewing',lease,startedAt:serverTimestamp()});
   return {id,requesterUid:data.requesterUid};
  });
  if(!accepted)return {status:'skipped'};
  async function finish(patch){
   await db.runTransaction(async tx=>{
    const s=await tx.get(ref),row=s.data();
    if(!s.exists||row.status!=='reviewing'||row.lease!==lease)throw Error('Queue lease changed; no record changed');
    tx.update(ref,{...patch,finishedAt:serverTimestamp()});
   });
  }
  try{
   const actor=await actorForRequest({db,auth,ownerUid},accepted.requesterUid);
   const p=await plan(projectId,accepted.id);
   if(p.projectId!==projectId||p.ownerUid!==ownerUid||p.id!==accepted.id||!Array.isArray(p.linkedIds)||!Array.isArray(p.uids))throw Error('School scope mismatch');
   if(p.linkedIds.includes('EMP1')||p.linkedIds.includes('O1')||p.linkedIds.includes(actor.id)||p.uids.includes(ownerUid)||p.uids.includes(actor.uid))throw Error('Protected identity');
   // Recheck privileges after scan. Do not store personal paths, names or aliases.
   await actorForRequest({db,auth,ownerUid},accepted.requesterUid);
   const counts=Object.fromEntries(['workspaceLocations','cloudDocuments','authAccounts','historicalAuthAccounts','historicalAuthMissing','sessions'].map(k=>[k,Number.isSafeInteger(p.counts?.[k])&&p.counts[k]>=0?p.counts[k]:0]));
   await finish({status:'previewed',result:'Read-only preview. Permanent deletion not enabled.',counts});
   return {status:'previewed'};
  }catch{
   await finish({status:'rejected',result:'Unable to verify this request. No record changed.'});
   return {status:'rejected'};
  }
 };
}
module.exports={QUEUE,validateRequest,actorForRequest,createSparkQueueWorker};
