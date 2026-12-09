'use strict';
// Composes all destructive primitives behind a freshly authenticated Owner.
// This is a trusted server module, never a browser bundle. The deployment must
// provide independently verified planning, storage and generation safeguards.
const {createHash,createHmac,timingSafeEqual,randomUUID}=require('node:crypto');
const {normalize}=require('../advance-permanent-record-preview.js');
const {revokeAndDeleteAuth}=require('./cloud-plan.cjs');
const {createMaintenanceFence}=require('./maintenance-fence.cjs');
const {createRecordReservations}=require('./record-reservations.cjs');
const {createCloudRecordMaintenance}=require('./cloud-record-maintenance.cjs');
const {createWorkspaceMaintenance}=require('./workspace-maintenance.cjs');
const {readWorkspace}=require('./firebase-preview.cjs');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=m=>{throw Error(m)};
const goodProof=p=>p?.auth===true&&p?.records===true&&p?.chunks===true&&p?.storage===true&&p?.generation===true;
function createDeletionCoordinator({db,auth,projectId,ownerUid,authorize,plan,certifyDeployment,verifyAbsent,deleteStorage,serverTimestamp,journal,secret,now=()=>Date.now()}){
 if(!db||!auth||!projectId||!ownerUid||[authorize,plan,certifyDeployment,verifyAbsent,deleteStorage,serverTimestamp,journal?.put,journal?.remove].some(f=>typeof f!=='function')||typeof secret!=='string'||secret.length<32)fail('Trusted complete server configuration required');
 const certified=async(p,o)=>p===projectId&&o===ownerUid&&await certifyDeployment(p,o)===true;
 const fence=createMaintenanceFence({db,projectId,ownerUid,serverTimestamp,certifyRules:certified});
 const certifyFence=async(p,o,operation)=>p===projectId&&o===ownerUid&&await fence.isCertified(operation);
 const common={db,projectId,ownerUid,serverTimestamp,certifyFence};
 const reservations=createRecordReservations(common),cloud=createCloudRecordMaintenance(common),workspace=createWorkspaceMaintenance(common);
 const mac=s=>createHmac('sha256',secret).update(s).digest('hex');
 function token(payload){const raw=Buffer.from(JSON.stringify(payload)).toString('base64url');return raw+'.'+mac(raw)}
 function unpack(x){
  if(typeof x!=='string'||x.length>4096)fail('Invalid confirmation');
  const [raw,sig,extra]=x.split('.');
  if(extra||!raw||!(/^[a-f0-9]{64}$/.test(sig||''))||!timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(mac(raw),'hex')))fail('Invalid confirmation');
  const p=JSON.parse(Buffer.from(raw,'base64url'));if(!Number.isSafeInteger(p.expires)||p.expires<now())fail('Confirmation expired');return p;
 }
 function checkActor(actor){if(!actor||actor.projectId!==projectId||!actor.uid||!['Owner','Admin'].includes(actor.role))fail('Verified Owner authority required')}
 function checkPlan(p,actor,id){
  if(!p||p.projectId!==projectId||p.ownerUid!==ownerUid||p.id!==id||!Number.isSafeInteger(p.revision)||!Array.isArray(p.linkedIds)||!p.linkedIds.includes(id)||!Array.isArray(p.uids))fail('Invalid school plan');
  if(p.linkedIds.includes('O1')||p.linkedIds.includes('EMP1')||p.linkedIds.includes(actor.id)||p.uids.includes(ownerUid)||p.uids.includes(actor.uid))fail('Protected identity');
 }
 const ready=p=>p.complete===true&&p.exists===true&&!p.blockers?.length;
 async function preview(idToken,value){
  const actor=await authorize(idToken);checkActor(actor);
  const id=normalize(value),p=await plan(projectId,id);checkPlan(p,actor,id);
  const enabled=ready(p)&&await certified(projectId,ownerUid);
  return {id,linkedIds:p.linkedIds,counts:p.counts||{},ready:enabled,blockers:p.blockers||[],confirmation:enabled?token({actor:actor.uid,projectId,id,revision:p.revision,planHash:digest(p),operation:randomUUID(),expires:now()+300000}):null};
 }
 async function execute(idToken,{confirmation,typedId}){
  const actor=await authorize(idToken,{fresh:true});checkActor(actor);
  const p=unpack(confirmation);
  if(p.projectId!==projectId||p.actor!==actor.uid||typedId!==p.id||typedId!==normalize(typedId))fail('Confirm the exact ID from your preview');
  if(await certified(projectId,ownerUid)!==true)fail('Permanent deletion not deployed or certified');
  const confirmed=await plan(projectId,p.id);checkPlan(confirmed,actor,p.id);
  if(!ready(confirmed)||p.revision!==confirmed.revision||p.planHash!==digest(confirmed))fail('Records changed; request a new preview');
  if(!Array.isArray(confirmed.authIdentities)||!Array.isArray(confirmed.cloudRecords)||!Array.isArray(confirmed.storageObjects)||typeof confirmed.workspaceChanged!=='boolean'||!(/^[a-f0-9]{64}$/.test(confirmed.workspaceHash||'')))fail('Complete server-side inventory required');
  const authUids=confirmed.authIdentities.map(x=>x.uid).sort();
  if(JSON.stringify(authUids)!==JSON.stringify([...confirmed.uids].sort()))fail('Incomplete Authentication identity proof');
  const lock=await fence.acquire({operation:p.operation,recordId:p.id,actorUid:actor.uid,expectedRevision:confirmed.revision,planHash:p.planHash,gcApproved:true,linkedIds:confirmed.linkedIds});
  const request={operation:p.operation,epoch:lock.epoch,planHash:p.planHash,ids:confirmed.linkedIds};
  try{
   const activeActor=await authorize(idToken,{fresh:true});checkActor(activeActor);
   if(activeActor.uid!==actor.uid||activeActor.id!==actor.id)fail('Owner authority changed');
   const activePlan=await plan(projectId,p.id);checkPlan(activePlan,activeActor,p.id);
   if(!ready(activePlan)||digest(activePlan)!==p.planHash)fail('Records changed while acquiring maintenance lock');
   // Durable operation journal must encrypt private path/alias details at rest
   // and bind them to the original plan. Persist before first irreversible action.
   await journal.put(p.operation,{projectId,ownerUid,actorUid:actor.uid,epoch:lock.epoch,planHash:p.planHash,plan:confirmed});
   await reservations.reserve(request);
   // Prepare and verify workspace replacement before dropping registry mappings.
   let result;
   if(confirmed.workspaceChanged){
    const staff=(await db.doc('advanceStaffRegistry/identity').get()).data()?.ids||{};
    result=await workspace.rewrite({operation:p.operation,recordId:p.id,expectedRevision:confirmed.revision,expectedHash:confirmed.workspaceHash,staffRegistry:staff});
   }else{
    const current=await readWorkspace(db,ownerUid);
    if(current.revision!==confirmed.revision||current.textHash!==confirmed.workspaceHash)fail('Workspace changed');
    result={revision:current.revision,textHash:current.textHash};
   }
   await revokeAndDeleteAuth(auth,confirmed.authIdentities,new Set([ownerUid,actor.uid]));
   await cloud.remove(p.operation,confirmed);
   await reservations.clearStaffMappings(request);
   const chunks=await workspace.purge({operation:p.operation,recordId:p.id,revision:result.revision,textHash:result.textHash});
   if(chunks.verified!==true)fail('Old workspace cleanup incomplete');
   await deleteStorage({projectId,ownerUid,operation:p.operation,plan:confirmed});
   const evidence=await verifyAbsent({projectId,ownerUid,operation:p.operation,plan:confirmed,workspace:result});
   if(!goodProof(evidence))fail('Deletion verification incomplete');
   const proof={...evidence,epoch:lock.epoch,planHash:p.planHash};
   await reservations.release(request,proof);
   // Once the lock is released, even an acknowledgement loss must not re-run
   // destructive steps. The journal may be removed only after successful unlock.
   await fence.finish(p.operation,{...proof,ids:true});
   try{await journal.remove(p.operation)}catch{/* cleanup retry is non-destructive */}
   return {status:'complete',id:p.id,released:confirmed.linkedIds};
  }catch(e){
   try{await fence.recordFailure(p.operation)}catch{/* no auto-unlock; failure is reported */}
   fail('Cleanup incomplete. Related IDs remain unavailable until verified recovery.');
  }
 }
 return {preview,execute};
}
module.exports={createDeletionCoordinator};
