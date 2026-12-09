'use strict';
const {randomUUID,createHmac,timingSafeEqual,createHash}=require('node:crypto');
const {normalize}=require('../advance-permanent-record-preview.js');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const bad=message=>{throw Error(message)};
function createEngine({authorize,storage,secret,clock=()=>Date.now()}){
 if(typeof authorize!=='function'||!storage||typeof secret!=='string'||secret.length<32)bad('Secure server configuration required');
 const mac=s=>createHmac('sha256',secret).update(s).digest('hex');
 const encode=x=>{const raw=Buffer.from(JSON.stringify(x)).toString('base64url');return raw+'.'+mac(raw)};
 function decode(token){
  if(typeof token!=='string'||token.length>4096)bad('Invalid deletion preview');
  const [raw,sig,extra]=token.split('.');if(extra||!raw||!(/^[a-f0-9]{64}$/.test(sig||'')))bad('Invalid deletion preview');
  if(!timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(mac(raw),'hex')))bad('Invalid deletion preview');
  const p=JSON.parse(Buffer.from(raw,'base64url'));if(p.expires<clock())bad('Preview expired. Search again.');return p;
 }
 const verifyPlan=(plan,actor,id)=>{
  if(!plan||plan.projectId!==actor.projectId||plan.id!==id||!Number.isSafeInteger(plan.revision)||!Array.isArray(plan.linkedIds)||!plan.linkedIds.includes(id)||!Array.isArray(plan.uids))bad('Incomplete school-scoped deletion plan');
  if(plan.linkedIds.includes('EMP1')||plan.linkedIds.includes('O1')||plan.linkedIds.includes(actor.id)||plan.uids.includes(actor.uid)||plan.uids.includes(plan.ownerUid)||!plan.ownerUid)bad('Primary Owner and own account are protected');
 };
 // Storage adapter must enumerate cloud paths and immutable Auth UIDs, not rely on client paths.
 async function preview(token,value){
  const actor=await authorize(token),id=normalize(value),plan=await storage.plan(actor.projectId,id);verifyPlan(plan,actor,id);
  const ready=plan.complete===true&&!plan.blockers?.length&&plan.exists===true;
  return {id,linkedIds:plan.linkedIds,counts:plan.counts,blockers:plan.blockers||[],ready,
   confirmation:ready?encode({actor:actor.uid,projectId:actor.projectId,id,revision:plan.revision,hash:digest(plan),operation:randomUUID(),expires:clock()+5*60*1000}):null};
 }
 async function execute(token,{confirmation,typedId}){
  const actor=await authorize(token,{fresh:true}),p=decode(confirmation);
  if(actor.uid!==p.actor||actor.projectId!==p.projectId||typedId!==p.id)bad('Record confirmation or authenticated school does not match');
  // A server-side fence enforced by deployed rules must cover all older clients too.
  if(await storage.fenceReady(actor.projectId)!==true)bad('Permanent deletion disabled: school write fence is not verified');
  return storage.withExclusiveFence(p.projectId,p.operation,async()=>{
   // Reauthorize AFTER locking; an Admin may have been revoked since preview.
   const current=await authorize(token,{fresh:true});
   if(current.uid!==actor.uid||current.projectId!==actor.projectId)bad('Owner authority changed');
   const plan=await storage.plan(p.projectId,p.id);verifyPlan(plan,current,p.id);
   if(plan.revision!==p.revision||digest(plan)!==p.hash||plan.complete!==true||plan.blockers?.length||!plan.exists)bad('School records changed; confirm a fresh preview');
   // Reserve IDs before mutating, and never release them if any step fails.
   await storage.begin(p.projectId,p.operation,plan);
   try{
    await storage.revokeAndDeleteAuth(p.projectId,p.operation,plan.uids);
    await storage.removeConfirmedRecords(p.projectId,p.operation,plan);
    await storage.purgeSupersededChunks(p.projectId,p.operation,plan);
    const result=await storage.verifyAbsent(p.projectId,p.operation,plan);
    if(result?.auth!==true||result?.records!==true||result?.chunks!==true||result?.storage!==true)bad('Permanent cleanup incomplete; IDs remain reserved');
    await storage.releaseVerifiedIds(p.projectId,p.operation,plan.linkedIds);
    return {status:'complete',id:p.id,released:plan.linkedIds};
   }catch(e){
    await storage.recordFailure(p.projectId,p.operation);
    throw Error('Cleanup incomplete. Affected numbers remain reserved; retry through the server recovery workflow.');
   }
  });
 }
 return {preview,execute};
}
module.exports={createEngine};
