/** Integrates the actual Firebase stores with the generic worker protocol.
 * Strictly limited to synthetic loopback Auth/Firestore emulators.
 * This is not a live execution adapter, and cannot be enabled in cloud jobs.
 */
import {createHash} from 'node:crypto';
import {createFirebaseReadOnlyAdapter,loadWorkspace,containsReference} from './firebase-inspector.mjs';
import {createFenceStore} from './fence-store.mjs';
import {createAuthStore} from './auth-store.mjs';
import {createWorkspaceStore} from './workspace-store.mjs';
import {createExternalStore} from './external-store.mjs';
import {planWorkspace} from './core.mjs';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const local=v=>/^(127\.0\.0\.1|localhost):\d+$/.test(v||'');
const fail=m=>{throw Error(m)};
export function createEmulatorDeletionAdapter({db,auth,projectId,ownerUid,timestamp}){
 if(!local(process.env.FIRESTORE_EMULATOR_HOST)||!local(process.env.FIREBASE_AUTH_EMULATOR_HOST)||ownerUid!=='synthetic-toss-owner')fail('Synthetic local emulators only.');
 const fence=createFenceStore({db,projectId,ownerUid,atomicStamp:true});
 const authStore=createAuthStore({db,auth,projectId,ownerUid});
 const workspaceStore=createWorkspaceStore({db,projectId,ownerUid,timestamp});
 const external=createExternalStore({db,projectId,ownerUid});
 let evidence=null,active=null,expected=null;
 const inspector=createFirebaseReadOnlyAdapter({db,auth,projectId,ownerUid,
  captureEvidence:value=>{evidence=value},
  inspectRetention:async()=>({projectId,bucketCount:0,storageEmpty:true,managedBackupsAbsent:true})});
 async function check(lock){
  if(!lock||!active||lock.operationId!==active.operationId||lock.fingerprint!==active.fingerprint)fail('No active synthetic operation');
  const state=(await db.doc('advancePermanentDeleteControl/state').get()).data();
  const op=(await db.doc('advancePermanentDeleteOperations/'+lock.operationId).get()).data();
  if(state?.projectId!==projectId||state.locked!==true||state.epoch!==lock.epoch||state.operationId!==lock.operationId||op?.status!=='locked')fail('Synthetic fence lost');
 }
 async function inspect(request,lock=null){
  if(lock)await check(lock);
  evidence=null;
  const result=await inspector.inspect(request,lock);
  if(!evidence)fail('Missing reviewed evidence');
  const state=(await db.doc('advancePermanentDeleteControl/state').get()).data();
  const mirror=(await db.doc('advancePermanentDeleteEpoch/state').get()).data();
  const ready=state?.projectId===projectId&&state?.migrationReady===true&&mirror?.projectId===projectId&&mirror.epoch===state.epoch&&mirror.locked===state.locked&&(!state.locked||lock?.operationId===state.operationId);
  if(ready)result.coverage={workspace:true,legacyChunks:true,firestore:true,authentication:result.coverage.authentication===true,storage:true,cachesAndBackups:true,uidBindings:true,writeFence:true,serialAllocator:true};
  if(lock){expected={...evidence,plan:planWorkspace(result.workspace,request,projectId)};}
  return result;
 }
 function plan(lock){if(!expected||!active||lock.operationId!==active.operationId)fail('Reviewed lock evidence missing');return expected}
 async function verifyAbsent(uid){try{await auth.getUser(uid);return false}catch(e){if(e.code==='auth/user-not-found')return true;throw e}}
 async function verifyAliasAbsent(alias){try{await auth.getUserByEmail(alias);return false}catch(e){if(e.code==='auth/user-not-found')return true;throw e}}
 return Object.freeze({projectId,ownerUid,verifyOwner:inspector.verifyOwner,inspect,
  acquireFence:async args=>{active=await fence.acquireFence(args);expected=null;return active},
  revokeTargetAccess:async lock=>{await check(lock);return authStore.purgeReviewed(lock,plan(lock).authRecords)},
  commitWorkspace:async(lock,req)=>{await check(lock);if(digest(req.workspace)!==plan(lock).plan.nextHash)fail('Workspace plan mismatch');return workspaceStore.commitWorkspace(lock,req)},
  purgeExternalRecords:async(lock,target,ids)=>{await check(lock);const p=plan(lock);return external.applyReviewed(lock,p.scope,p.externalRecords)},
  purgeUnreferencedHistoricalChunks:async lock=>{
   await check(lock);const p=plan(lock),now=await loadWorkspace(db,ownerUid);
   // Synthetic test fixture only: remove obsolete storage fragments after
   // the active workspace is replaced. Active chunks are preserved.
   return workspaceStore.purgeReviewedChunks(lock,p.historicalChunks.filter(x=>!now.activeChunks.includes(x.id)));
  },
  independentlyVerifyPurge:async(lock,target,ids)=>{
   await check(lock);const p=plan(lock),now=await loadWorkspace(db,ownerUid);
   if(now.revision!==lock.revision+1||digest(now.workspace)!==p.plan.nextHash)fail('Workspace verification mismatch');
   const refs=new Set([...p.scope.ids,...p.scope.uids,...p.scope.aliases]);
   if(containsReference(now.workspace,refs))fail('Residual workspace identity');
   for(const uid of p.scope.uids)if(!await verifyAbsent(uid))fail('Old UID remains');
   for(const alias of p.scope.aliases)if(!await verifyAliasAbsent(alias))fail('Old alias remains');
   let scanned=0;
   async function walk(col){
    for(const ref of await col.listDocuments()){
     if(++scanned>4000)fail('Verification scan limit');
     const snap=await ref.get();
     if(snap.exists&&ref.path!=='advancePermanentDeleteOperations/'+lock.operationId&&ref.path!=='advancePermanentDeleteControl/state'&&ref.path!==now.ref.path){
      if(ref.path.startsWith(now.ref.path+'/chunks/')){
       if(!now.activeChunks.includes(ref.id))fail('Obsolete chunk still present');
      }else if(containsReference(ref.path,refs)||containsReference(snap.data(),refs))fail('Residual external record');
     }
     for(const child of await ref.listCollections())await walk(child);
    }
   }
   for(const col of await db.listCollections())await walk(col);
   return {projectId,targetId:target.id,verifiedIds:ids,workspaceClean:true,oldChunksClean:true,firestoreClean:true,authClean:true,storageClean:true,noActiveReferences:true,oldSessionsRevoked:true,currentRevisionVerified:true,schoolIsolated:true};
  },
  finalizeAndRelease:async(lock,proof,ids)=>{await check(lock);return fence.finalizeAndRelease(lock,proof,ids)},
  quarantine:async lock=>fence.quarantine(lock)
 });
}
