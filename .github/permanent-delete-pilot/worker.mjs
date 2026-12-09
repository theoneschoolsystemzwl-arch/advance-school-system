/**
 * Server-side worker protocol for the School 17 pilot.
 * The adapter is intentionally NOT provided by a browser or global deployment
 * service identity. Production needs a school-local runtime identity, verified
 * Firebase ID tokens, a write fence enforced by rules, and the reviewed data
 * inventory. An unconfigured pilot has no execution route.
 */
import { createHash } from 'node:crypto';
import { validateTarget, planWorkspace, canReleaseSerial } from './core.mjs';
import { assertProject } from './project-scope.mjs';
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
const fail=msg=>{throw new Error(msg)};
const requirements=['workspace','legacyChunks','firestore','authentication','storage','cachesAndBackups','uidBindings','writeFence','serialAllocator'];
function checkAdapter(adapter) {
  if(!adapter)fail('No isolated TOSS server adapter.');
  assertProject(adapter.projectId);
}
async function authorize(adapter,token){
  checkAdapter(adapter);
  const user=await adapter.verifyOwner(token);
  if(!user||user.projectId!==adapter.projectId||user.uid!==adapter.ownerUid||user.isActualOwner!==true)
    fail('Actual project Owner authentication required.');
  return user;
}
function draft(input,request,boundProject){
  if(!input||input.target?.id!==request.id||input.target?.role!==request.role||
    typeof input.target.generation!=='string'||!input.target.generation||
    input.target.protected===true||input.target.uid&&input.target.uid===input.ownerUid)
    fail('Target not confirmed or protected.');
  const p=planWorkspace(input.workspace,request,boundProject);
  const uncovered=requirements.filter(k=>input.coverage?.[k]!==true);
  const blockers=[...p.blockers.map(()=> 'Unreviewed workspace reference'),...uncovered.map(k=>'Unverified '+k)];
  if(input.ambiguousReferences!==0)blockers.push('Ambiguous external references');
  if(!Number.isSafeInteger(input.revision)||input.revision<1)blockers.push('Missing verified workspace revision');
  const fingerprint=hash({projectId:boundProject,role:request.role,id:request.id,
    cascadeChildren:request.cascadeChildren===true,generation:input.target.generation,
    revision:input.revision,workspace:p.originalHash,next:p.nextHash,inventory:input.inventoryHash,
    coverage:input.coverage,ambiguousReferences:input.ambiguousReferences,ids:p.ids});
  if(typeof input.inventoryHash!=='string'||!/^[a-f0-9]{64}$/.test(input.inventoryHash))blockers.push('External inventory not verified');
  return {p,blockers:[...new Set(blockers)],fingerprint};
}
export function createWorker(adapter,{executionEnabled=false}={}){
  checkAdapter(adapter);
  const boundProject=adapter.projectId;
  async function inspect(request,token){
    validateTarget(request,boundProject);
    await authorize(adapter,token);
    const input=await adapter.inspect(request);
    const {p,blockers,fingerprint}=draft(input,request,boundProject);
    return {projectId:boundProject,role:request.role,id:request.id,affectedSessions:p.sessionsAffected,
      childCount:p.studentCount,serials:p.ids,blockers,fingerprint,executionEnabled:executionEnabled===true,
      ...(input.counts?{inventoryCounts:Object.fromEntries(Object.entries(input.counts).filter(([k,v])=>['documentsScanned','matchedExternalDocuments','matchedHistoricalChunks','authIdentities','unknownRoots','externalCleanupCandidates','sharedPatches','unresolvedReferences'].includes(k)&&Number.isSafeInteger(v)&&v>=0))}:{})};
  }
  async function execute(request,token){
    validateTarget(request,boundProject);
    const user=await authorize(adapter,token);
    if(!executionEnabled)fail('Permanent deletion is not enabled on this pilot.');
    if(request.confirmation!=='DELETE '+request.id||typeof request.fingerprint!=='string')fail('Explicit target confirmation required.');
    // Re-read BEFORE lock, then validate the identical inventory under the
    // durable write fence. The adapter must enforce owner-only writes and deny
    // legacy client activity while this operation is pending.
    const input=await adapter.inspect(request);
    const before=draft(input,request,boundProject);
    if(before.blockers.length||before.fingerprint!==request.fingerprint)fail('Preview changed or incomplete; no deletion.');
    const lock=await adapter.acquireFence({projectId:boundProject,ownerUid:user.uid,
      target:input.target,ids:before.p.ids,revision:input.revision,fingerprint:before.fingerprint,...(request.queueReceiptId?{queueReceiptId:request.queueReceiptId}:{})});
    if(!lock||lock.projectId!==boundProject||lock.fingerprint!==before.fingerprint||lock.enforced!==true)
      fail('Write fence not verified. No deletion.');
    try{
      const locked=await adapter.inspect(request,lock);
      const current=draft(locked,request,boundProject);
      if(current.blockers.length||current.fingerprint!==before.fingerprint)fail('Data changed after preview.');
      // Every phase is scoped by the server-owned lock and immutable identity.
      // The adapter must be idempotent and retain the fence on failure.
      await adapter.revokeTargetAccess(lock,locked.target);
      await adapter.commitWorkspace(lock,{expectedRevision:locked.revision,workspace:current.p.nextWorkspace,expectedHash:locked.workspaceHash||current.p.originalHash});
      await adapter.purgeExternalRecords(lock,locked.target,current.p.ids);
      await adapter.purgeUnreferencedHistoricalChunks(lock,locked.target,current.p.ids);
      const proof=await adapter.independentlyVerifyPurge(lock,locked.target,current.p.ids);
      if(!canReleaseSerial(proof,boundProject)||proof.targetId!==request.id)
        fail('Cleanup verification failed; serial remains quarantined.');
      // Atomic release of all confirmed serials + close operation + unlock.
      // A failed write MUST leave the quarantine intact.
      await adapter.finalizeAndRelease(lock,proof,current.p.ids);
      return {status:'verified-deleted',projectId:boundProject,id:request.id};
    }catch(e){
      // No rollback that could resurrect deleted authentication or old data.
      // Keep write fence and reservation until a server-side reconciler rechecks.
      await adapter.quarantine(lock,'cleanup-incomplete').catch(()=>{});
      throw new Error('Deletion incomplete; target remains quarantined; serial not released.');
    }
  }
  return Object.freeze({inspect,execute});
}
