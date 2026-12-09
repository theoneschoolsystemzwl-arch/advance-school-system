/** Temporary initial migration fence. No mutation of user data. Only a
 * verified School 17 certificate and previously dormant queue may create it.
 * Rollback is permitted only before the atomic migration transaction commits. */
import {randomUUID} from 'node:crypto';
const fail=m=>{throw Error(m)};
export function createInitialActivationLock({db,projectId,ownerUid,clock=()=>Date.now()}){
 if(projectId!=='toss-school-seventeen'||!ownerUid||db.projectId&&db.projectId!==projectId)fail('School 17 only.');
 const state=db.doc('advancePermanentDeleteControl/state'),mirror=db.doc('advancePermanentDeleteEpoch/state'),queue=db.doc('advancePermanentDeleteQueue/state'),registry=db.doc('advanceStaffRegistry/identity'),receipt=db.doc('advancePermanentDeleteOperations/initial-migration');
 const refs=[state,mirror,queue,registry,receipt];
 async function begin(certificate){
  if(certificate?.projectId!==projectId||certificate.ownerUid!==ownerUid||!['rulesHash','hostingHash','writerAuditHash'].every(k=>/^[a-f0-9]{64}$/.test(certificate[k]||''))||!['allWritesReviewed','backupRestoreEpochReviewed','serialAllocationReviewed'].every(k=>certificate[k]===true))fail('Verified complete school certificate mandatory.');
  const nonce=randomUUID();
  await db.runTransaction(async tx=>{
   const [s,m,q,r,p]=await Promise.all(refs.map(ref=>tx.get(ref)));
   const c=q.data();if(s.exists||m.exists||p.exists||c?.projectId!==projectId||c.ownerUid!==ownerUid||c.previewEnabled!==true||c.executionEnabled!==false)fail('School is not dormant or already migrated.');
   const registryVersion=r.exists?String(r.updateTime.seconds)+':'+String(r.updateTime.nanoseconds):'missing';
   tx.create(state,{projectId,ownerUid,activationNonce:nonce,activationStartedAt:clock(),registryVersion,locked:true,migrationReady:false,epoch:1});
   tx.create(mirror,{projectId,locked:true,epoch:1});
  });
  return {nonce,certificate};
 }
 async function rollback(activation){
  await db.runTransaction(async tx=>{
   const [s,m,q,r,p]=await Promise.all(refs.map(ref=>tx.get(ref)));
   const a=s.data(),b=m.data(),c=q.data();
   if(!a||a.projectId!==projectId||a.ownerUid!==ownerUid||a.activationNonce!==activation?.nonce||a.locked!==true||a.migrationReady!==false||a.epoch!==1||b?.epoch!==1||b.locked!==true||(r.exists?String(r.updateTime.seconds)+':'+String(r.updateTime.nanoseconds):'missing')!==a.registryVersion||p.exists||c?.executionEnabled!==false)fail('Cannot rollback: migration state changed or already committed.');
   tx.delete(state);tx.delete(mirror);
  });
 }
 async function recoverExpired(){
  const a=(await state.get()).data();
  if(!a||a.migrationReady!==false||a.locked!==true||a.projectId!==projectId||a.ownerUid!==ownerUid||typeof a.activationNonce!=='string'||!Number.isSafeInteger(a.activationStartedAt)||clock()-a.activationStartedAt<10*60*1000)return false;
  await rollback({nonce:a.activationNonce});
  return true;
 }
 return Object.freeze({begin,rollback,recoverExpired});
}
