/** School-local production deletion adapter. Not connected to a live execution
 * queue: a separately verified activation and Owner confirmation route are
 * mandatory. Unlike the synthetic adapter, no coverage is hardcoded before
 * cloud readiness, retention, identity inventory and reference scans pass.
 */
import {createHash} from 'node:crypto';
import {createFirebaseReadOnlyAdapter,loadWorkspace,containsReference} from './firebase-inspector.mjs';
import {createFenceStore} from './fence-store.mjs';
import {createAuthStore} from './auth-store.mjs';
import {createWorkspaceStore} from './workspace-store.mjs';
import {createExternalStore} from './external-store.mjs';
import {planWorkspace} from './core.mjs';
import {createProductionReadinessVerifier} from './production-readiness.mjs';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const fail=m=>{throw Error(m)};
export function createProductionDeletionAdapter({db,auth,projectId,ownerUid,timestamp,readDeploymentProof,inspectRetention}){
 if(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)fail('Production adapter cannot bind an emulator.');
 const verifyReady=createProductionReadinessVerifier({db,projectId,ownerUid,readDeploymentProof,inspectRetention});
 if(auth.app?.options?.projectId!==projectId)fail('Authentication project mismatch.');
 async function verifyAuthInventory(){
  const ids=new Set([ownerUid]),aliases=new Set();
  // Only reviewed account and route roots are permitted identity sources.
  for(const root of ['advanceSparkAccounts','advanceSparkRoutes','advanceVisitorProfiles','advanceVisitorLogins']){
   const refs=await db.collection(root).listDocuments();
   if(refs.length>4000)fail('Identity inventory cap exceeded.');
   for(let i=0;i<refs.length;i+=40)for(const snap of await db.getAll(...refs.slice(i,i+40))){
    if(!snap.exists)continue;const d=snap.data();
    if(typeof d.uid==='string'&&d.uid)ids.add(d.uid);
    if(typeof d.alias==='string'&&d.alias)aliases.add(d.alias);
    if(Array.isArray(d.retiredAliases))for(const a of d.retiredAliases)if(typeof a==='string'&&a)aliases.add(a);
   }
  }
  let page;
  for(let i=0;i<20;i++){
   const r=await auth.listUsers(1000,page);
   for(const u of r.users)if(!ids.has(u.uid)&&!(u.email&&aliases.has(u.email)))fail('Unmapped authentication identity.');
   page=r.pageToken;if(!page)return true;
  }
  fail('Authentication inventory cap exceeded.');
 }
 const fence=createFenceStore({db,projectId,ownerUid,atomicStamp:true});
 const authStore=createAuthStore({db,auth,projectId,ownerUid});
 const workspaceStore=createWorkspaceStore({db,projectId,ownerUid,timestamp});
 const external=createExternalStore({db,projectId,ownerUid});
 let evidence=null,active=null,expected=null;
 const inspector=createFirebaseReadOnlyAdapter({db,auth,projectId,ownerUid,
  captureEvidence:value=>{evidence=value},
  inspectRetention});
 async function check(lock){
  if(!lock||!active||lock.operationId!==active.operationId||lock.fingerprint!==active.fingerprint)fail('No active production operation');
  await verifyReady(lock);
  const state=(await db.doc('advancePermanentDeleteControl/state').get()).data();
  const op=(await db.doc('advancePermanentDeleteOperations/'+lock.operationId).get()).data();
  if(state?.projectId!==projectId||state.locked!==true||state.epoch!==lock.epoch||state.operationId!==lock.operationId||op?.status!=='locked')fail('School fence lost');
 }
 async function inspect(request,lock=null){
  if(lock)await check(lock);else await verifyReady();
  evidence=null;
  const result=await inspector.inspect(request,lock);
  if(!evidence)fail('Missing reviewed evidence');
  const ready=await verifyReady(lock);
  const authComplete=await verifyAuthInventory();
  const exact=result.ambiguousReferences===0&&result.counts?.unknownRoots===0&&result.counts?.unresolvedReferences===0&&result.managedRetention?.storageEmpty===true&&result.managedRetention?.managedBackupsAbsent===true;
  result.coverage={workspace:result.coverage.workspace===true,legacyChunks:exact,firestore:exact,authentication:authComplete&&result.coverage.authentication===true,storage:exact,cachesAndBackups:exact,uidBindings:exact&&authComplete,writeFence:!!ready,serialAllocator:!!ready};
  if(lock){expected={...evidence,plan:planWorkspace(result.workspace,request,projectId)};}
  return result;
 }
 function plan(lock){if(!expected||!active||lock.operationId!==active.operationId)fail('Reviewed lock evidence missing');return expected}
 async function verifyAbsent(uid){try{await auth.getUser(uid);return false}catch(e){if(e.code==='auth/user-not-found')return true;throw e}}
 async function verifyAliasAbsent(alias){try{await auth.getUserByEmail(alias);return false}catch(e){if(e.code==='auth/user-not-found')return true;throw e}}
 return Object.freeze({projectId,ownerUid,verifyOwner:inspector.verifyOwner,inspect,
  acquireFence:async args=>{await verifyReady();active=await fence.acquireFence(args);expected=null;return active},
  revokeTargetAccess:async lock=>{await check(lock);return authStore.purgeReviewed(lock,plan(lock).authRecords)},
  commitWorkspace:async(lock,req)=>{await check(lock);if(digest(req.workspace)!==plan(lock).plan.nextHash)fail('Workspace plan mismatch');return workspaceStore.commitWorkspace(lock,req)},
  purgeExternalRecords:async(lock,target,ids)=>{await check(lock);const p=plan(lock);return external.applyReviewed(lock,p.scope,p.externalRecords)},
  purgeUnreferencedHistoricalChunks:async lock=>{
   await check(lock);const p=plan(lock),now=await loadWorkspace(db,ownerUid);
   // Verified obsolete content fragments only, after active manifest replacement.
   // Current sessions and active chunks are preserved. No external backup deletion.
   return workspaceStore.purgeReviewedChunks(lock,p.historicalChunks.filter(x=>!now.activeChunks.includes(x.id)));
  },
  independentlyVerifyPurge:async(lock,target,ids)=>{
   await check(lock);await verifyReady(lock);const p=plan(lock),now=await loadWorkspace(db,ownerUid);
   if(now.revision!==lock.revision+1||digest(now.workspace)!==p.plan.nextHash)fail('Workspace verification mismatch');
   const refs=new Set([...p.scope.ids,...p.scope.uids,...p.scope.aliases]);
   if(containsReference(now.workspace,refs))fail('Residual workspace identity');
   for(const uid of p.scope.uids)if(!await verifyAbsent(uid))fail('Old UID remains');
   for(const alias of p.scope.aliases)if(!await verifyAliasAbsent(alias))fail('Old alias remains');
   let scanned=0;
   async function walk(col){
    const docs=await col.listDocuments();
   for(let i=0;i<docs.length;i+=12){
    const batch=docs.slice(i,i+12);
    scanned+=batch.length;if(scanned>4000)fail('Verification scan limit');
    const [snaps,children]=await Promise.all([db.getAll(...batch),Promise.all(batch.map(ref=>ref.listCollections()))]);
    for(let j=0;j<batch.length;j++){
     const ref=batch[j],snap=snaps[j];
     if(snap.exists&&ref.path!=='advancePermanentDeleteOperations/'+lock.operationId&&ref.path!=='advancePermanentDeleteControl/state'&&ref.path!==now.ref.path){
      if(ref.path.startsWith(now.ref.path+'/chunks/')){
       if(!now.activeChunks.includes(ref.id))fail('Obsolete chunk still present');
      }else if(containsReference(ref.path,refs)||containsReference(snap.data(),refs))fail('Residual external record');
     }
     for(const child of children[j])await walk(child);
    }
   }
   }
   for(const col of await db.listCollections())await walk(col);
   await verifyReady(lock);await verifyAuthInventory();
   return {projectId,targetId:target.id,verifiedIds:ids,workspaceClean:true,oldChunksClean:true,firestoreClean:true,authClean:true,storageClean:true,noActiveReferences:true,oldSessionsRevoked:true,currentRevisionVerified:true,schoolIsolated:true};
  },
  finalizeAndRelease:async(lock,proof,ids)=>{await check(lock);await verifyReady(lock);return fence.finalizeAndRelease(lock,proof,ids)},
  quarantine:async lock=>fence.quarantine(lock)
 });
}
