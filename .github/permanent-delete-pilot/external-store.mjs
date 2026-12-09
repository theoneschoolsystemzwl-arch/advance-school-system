/** Server-only Firestore mutation primitives; not enabled in the live app.
 * Reclassifies each exact record under a durable project-local fence.
 * No arbitrary user-provided document paths may reach this internal API.
 */
import { assertProject } from './project-scope.mjs';
import { classifyExternalRecord } from './external-cleanup.mjs';
import { containsReference } from './firebase-inspector.mjs';
const fail=m=>{throw Error(m)};
const key=s=>s.updateTime?String(s.updateTime.seconds)+':'+String(s.updateTime.nanoseconds):'missing';
const canonical=x=>JSON.stringify([...new Set(x)].sort());
export function createExternalStore({db,projectId,ownerUid}){
 assertProject(projectId);
 if(!db||!ownerUid||ownerUid.includes('/')||db.projectId&&db.projectId!==projectId)fail('Wrong project or Owner.');
 const control=db.doc('advancePermanentDeleteControl/state');
 function scopeCheck(lock,scope){
  if(!lock||lock.projectId!==projectId||typeof lock.operationId!=='string'||! /^[a-f0-9-]{36}$/.test(lock.operationId)||!scope||scope.ownerUid!==ownerUid||!Array.isArray(scope.ids)||!Array.isArray(scope.uids)||!Array.isArray(scope.aliases)||canonical(lock.ids)!==canonical(scope.ids)||scope.uids.includes(ownerUid)||scope.ids.includes('O1')||scope.ids.includes('EMP1'))fail('Invalid scoped cleanup.');
 }
 function verifyFence(lock,state,op){
  if(state?.projectId!==projectId||state.locked!==true||state.fingerprint!==lock.fingerprint||state.operationId!==lock.operationId||state.epoch!==lock.epoch||op?.status!=='locked'||op.projectId!==projectId||op.fingerprint!==lock.fingerprint||canonical(op.ids)!==canonical(lock.ids))fail('External cleanup fence lost.');
 }
 async function applyReviewed(lock,scope,records){
  scopeCheck(lock,scope);
  if(!Array.isArray(records)||records.length>10000||new Set(records.map(r=>r.path)).size!==records.length||records.some(r=>!['delete','patch'].includes(r.action)||typeof r.path!=='string'||typeof r.updateTime!=='string'))fail('Invalid reviewed external plan.');
  const operation=db.doc('advancePermanentDeleteOperations/'+lock.operationId);
  // Preflight all entries before performing any write. This does not replace
  // the transactional check immediately before each individual mutation.
  for(const r of records){
   const snapshot=await db.doc(r.path).get();
   if(!snapshot.exists||key(snapshot)!==r.updateTime)fail('Reviewed external record changed.');
   const classified=classifyExternalRecord({path:r.path,data:snapshot.data(),updateTime:key(snapshot)},scope,containsReference);
   if(classified.action!==r.action)fail('Reviewed external action mismatch.');
  }
  // Children before parents; Firestore document deletion does not delete its
  // subcollections. Completeness must additionally be checked independently.
  for(const r of [...records].sort((a,b)=>b.path.split('/').length-a.path.split('/').length)){
   const ref=db.doc(r.path);
   await db.runTransaction(async tx=>{
    const [cs,op,record]=await Promise.all([tx.get(control),tx.get(operation),tx.get(ref)]);
    verifyFence(lock,cs.data(),op.data());
    if(!record.exists||key(record)!==r.updateTime)fail('External record changed under fence.');
    const actual=classifyExternalRecord({path:r.path,data:record.data(),updateTime:key(record)},scope,containsReference);
    if(actual.action!==r.action)fail('External ownership changed under fence.');
    if(actual.action==='delete')tx.delete(ref);
    else tx.update(ref,actual.patch); // re-derived server-side, never caller data
   });
  }
  // Verify each write's immediate result. This is NOT full purge proof.
  for(const r of records){
   const snapshot=await db.doc(r.path).get();
   if(r.action==='delete'&&snapshot.exists)fail('External deletion could not be verified.');
   if(r.action==='patch'&&(!snapshot.exists||containsReference(snapshot.data(),new Set(scope.ids))))fail('Shared record patch could not be verified.');
  }
  return {projectId,deleted:records.filter(r=>r.action==='delete').length,patched:records.filter(r=>r.action==='patch').length};
 }
 return Object.freeze({applyReviewed});
}
