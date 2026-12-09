/** Firestore transaction primitives for a school-local destructive worker.
 * No production execution path imports this until rules, token refresh, every
 * writer, external cleanup and allocator integration are separately certified.
 * The server identity, not a browser, owns all operation/control documents.
 */
import { randomUUID } from 'node:crypto';
import { assertProject } from './project-scope.mjs';
import { canReleaseSerial, reserveSerial, releaseVerifiedSerial } from './core.mjs';
const fail=msg=>{throw new Error(msg)};
const serialPattern=/^(EMP|AC|ST|TV|PV|AV|[ATEV])([1-9]\d{0,8})$/;
export function createFenceStore({db,projectId,ownerUid,atomicStamp=false}){
  assertProject(projectId);
  if(!db||!ownerUid||typeof ownerUid!=='string'||ownerUid.includes('/')||db.projectId&&db.projectId!==projectId)fail('Incorrect school-local server configuration.');
  const stateRef=db.doc('advancePermanentDeleteControl/state');
  const workspaceRef=db.doc('advanceOwnerWorkspace/'+ownerUid);
  const epochRef=db.doc('advancePermanentDeleteEpoch/state');
  const verifyMirror=(state,mirror)=>{if(atomicStamp&&(mirror?.projectId!==projectId||mirror?.epoch!==state.epoch||mirror?.locked!==state.locked))fail('Public epoch mirror not synchronized.');};
  const opRef=id=>db.doc('advancePermanentDeleteOperations/'+id);
  const poolRef=prefix=>db.doc('advancePermanentDeleteSerials/'+prefix);
  function validateLock(lock,state,op){
    if(!lock||lock.projectId!==projectId||state?.projectId!==projectId||!state.locked||state.operationId!==lock.operationId||
      state.fingerprint!==lock.fingerprint||state.epoch!==lock.epoch||op?.fingerprint!==lock.fingerprint||op.status!=='locked')
      fail('Operation fence absent, stale or mismatched.');
  }
  async function acquireFence(request){
    if(request.projectId!==projectId||request.ownerUid!==ownerUid||!Array.isArray(request.ids)||!request.ids.length||
      !/^[a-f0-9]{64}$/.test(request.fingerprint||'')||!Number.isSafeInteger(request.revision)||request.revision<1)fail('Invalid fence request.');
    const id=randomUUID();
    return db.runTransaction(async tx=>{
      const [control,workspace,mirror]=await Promise.all([tx.get(stateRef),tx.get(workspaceRef),atomicStamp?tx.get(epochRef):null]);
      const state=control.data();
      // Missing/uncertified migration state is never initialized implicitly.
      if(state?.projectId!==projectId||state?.locked!==false||state?.migrationReady!==true||!Number.isSafeInteger(state.epoch)||state.epoch<1)
        fail('Project write-gate migration has not been certified or another operation is locked.');
      verifyMirror(state,mirror?.data());
      if(workspace.data()?.revision!==request.revision)fail('Workspace revision changed.');
      const lock={projectId,operationId:id,fingerprint:request.fingerprint,epoch:state.epoch,enforced:true,
        ids:[...new Set(request.ids)].sort(),revision:request.revision};
      tx.create(opRef(id),{projectId,epoch:state.epoch,fingerprint:lock.fingerprint,status:'locked',ids:lock.ids,revision:lock.revision});
      tx.set(stateRef,{...state,locked:true,operationId:id,fingerprint:lock.fingerprint});
      if(atomicStamp)tx.set(epochRef,{projectId,locked:true,epoch:state.epoch});
      return lock;
    });
  }
  async function quarantine(lock){
    await db.runTransaction(async tx=>{
      const [control,operation]=await Promise.all([tx.get(stateRef),tx.get(opRef(lock.operationId))]);
      validateLock(lock,control.data(),operation.data());
      tx.update(opRef(lock.operationId),{status:'quarantined'});
      // Retain the school write gate; only a separately certified recovery
      // procedure may continue or reopen this operation.
    });
  }
  async function finalizeAndRelease(lock,proof,ids){
    if(!canReleaseSerial(proof,projectId)||!Array.isArray(proof.verifiedIds)||
      JSON.stringify([...new Set(proof.verifiedIds)].sort())!==JSON.stringify(lock.ids)||
      JSON.stringify([...new Set(ids)].sort())!==JSON.stringify(lock.ids))fail('Every related serial requires independent proof.');
    const serials=lock.ids.filter(id=>serialPattern.test(id));
    // Legacy non-serial aliases (AC1-F, AC1-M, old random visitor IDs) are
    // purged but not returned to allocators.
    if(serials.includes('EMP1'))fail('Owner serial protected.');
    return db.runTransaction(async tx=>{
      const [control,operation,workspace,mirror]=await Promise.all([tx.get(stateRef),tx.get(opRef(lock.operationId)),tx.get(workspaceRef),atomicStamp?tx.get(epochRef):null]);
      const state=control.data(),op=operation.data();
      validateLock(lock,state,op);
      verifyMirror(state,mirror?.data());
      if(workspace.data()?.revision!==lock.revision+1)fail('Updated workspace revision not certified.');
      const prefixes=[...new Set(serials.map(id=>id.match(serialPattern)[1]))];
      const pools=await Promise.all(prefixes.map(prefix=>tx.get(poolRef(prefix))));
      for(let i=0;i<prefixes.length;i++){
        const prefix=prefixes[i],p=pools[i].data();
        // Allocator state must be initialized and migrated before release.
        if(!p||p.projectId!==projectId||!Number.isSafeInteger(p.next)||p.next<1||!Array.isArray(p.released))fail('Serial allocator not migrated.');
        let next=p.released;
        for(const id of serials.filter(x=>x.match(serialPattern)[1]===prefix)){
          const serial=Number(id.match(serialPattern)[2]);
          next=releaseVerifiedSerial({prefix,serial,pool:next,proof:{...proof,targetId:id}},projectId);
        }
        tx.set(poolRef(prefix),{...p,released:next,epoch:state.epoch+1});
      }
      tx.update(opRef(lock.operationId),{status:'verified-deleted'});
      // Epoch advances in the SAME transaction as release; previously
      // authenticated clients cannot resume writes using an old token.
      tx.set(stateRef,{...state,locked:false,operationId:null,fingerprint:null,epoch:state.epoch+1});
      if(atomicStamp)tx.set(epochRef,{projectId,locked:false,epoch:state.epoch+1});
      return {projectId,epoch:state.epoch+1,released:serials};
    });
  }
  async function reserve(prefix,occupied){
    if(!Array.isArray(occupied)||!serialPattern.test(prefix+'1'))fail('Invalid allocator request.');
    return db.runTransaction(async tx=>{
      const [control,snapshot]=await Promise.all([tx.get(stateRef),tx.get(poolRef(prefix))]);
      const state=control.data(),p=snapshot.data();
      if(state?.projectId!==projectId||state.locked!==false||state.migrationReady!==true||p?.projectId!==projectId)fail('Allocator not enabled.');
      const allocation=reserveSerial({prefix,next:p.next,released:p.released,occupied});
      tx.set(poolRef(prefix),{...p,next:allocation.next,released:allocation.released,epoch:state.epoch});
      return allocation.id;
    });
  }
  return Object.freeze({acquireFence,quarantine,finalizeAndRelease,reserve});
}
