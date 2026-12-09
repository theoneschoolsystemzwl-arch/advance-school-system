/**
 * Concrete Firebase Admin SDK read-only adapter for School 17.
 * This module has no mutation methods and cannot enable permanent deletion.
 * A server-owned service identity and exact Owner UID are required. No key files,
 * browser tokens or private records are persisted or logged.
 */
import { createHash } from 'node:crypto';
import { validateTarget, planWorkspace } from './core.mjs';
import { classifyExternalRecord } from './external-cleanup.mjs';
import { assertProject } from './project-scope.mjs';
const fail=msg=>{throw new Error(msg)};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const data=s=>s?.exists?s.data():null;
const roots=new Set('advanceAdminBindings advanceAnnualIncentive advanceApplicantIntake advanceApplicants advanceClassGrants advanceDiaryFamilies advanceDiaryIdentity advanceDiaryTeacherBindings advanceEmploymentPrivate advanceFamilyDashboards advanceFamilyMessages advanceFamilyProfileEdits advanceLogoFile advanceMonthlyPayPolicies advanceOwnerWorkspace advancePublicCompress advancePublicHeight advancePublicSchool advanceRoleAuthority advanceRolePanels advanceSalaryAssessments advanceSalaryPolicy advanceSparkAccounts advanceSparkRoutes advanceStaffPayroll advanceStaffRegistry advanceStudentDiaries advanceTeacherAgreementPrivate advanceTeacherBasicProfiles advanceTeacherBindings advanceTeacherPayroll advanceTeacherPunches advanceThemePresets advanceVisitorCounters advanceVisitorLogins advanceVisitorProfiles advanceVisitorRequests advanceVisitorUids advancePermanentDeleteQueue advancePermanentDeleteRequests advancePermanentDeleteConfirmations advancePermanentDeleteReceipts advancePermanentDeleteControl advancePermanentDeleteEpoch advancePermanentDeleteOperations advancePermanentDeleteReservations advancePermanentDeleteSerials advancePermanentDeleteWriteStamps'.split(' '));
const UPPER=/^(?:AC|ST|EMP|[ATE]|[TPA]V|V)[1-9]\d{0,8}$/;
const isVisitor=role=>role.startsWith('Visitor');
const metaKey=(snap)=>snap.updateTime?String(snap.updateTime.seconds)+':'+String(snap.updateTime.nanoseconds):'missing';
const validManifestId=id=>/^g[a-f0-9]{32}-0$/.test(id);
/** Matches data strings (including serialized JSON payloads) without prefix
 * collisions such as AC1/AC10. Unclassified hits are blockers, not deletions.
 */
export function containsReference(value,ids,limit=100000){
  const tokens=[...ids].filter(Boolean).map(x=>String(x));
  let seen=0;
  function match(s){
    if(typeof s!=='string')return false;
    return tokens.some(t=>{
      if(s.toUpperCase()===t.toUpperCase())return true;
      const esc=t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      return new RegExp('(^|[^A-Za-z0-9])'+esc+'($|[^A-Za-z0-9])','i').test(s);
    });
  }
  function walk(v){
    if(++seen>limit)fail('Reference scan exceeded safety limit.');
    if(typeof v==='string')return match(v);
    if(!v||typeof v!=='object')return false;
    if(v instanceof Uint8Array)return false;
    if(Array.isArray(v))return v.some(walk);
    if(Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null){
      // SDK metadata values including Timestamp/GeoPoint are not recursively traversed.
      if(typeof v.path==='string')return match(v.path);
      return false;
    }
    return Object.entries(v).some(([k,x])=>match(k)||walk(x));
  }
  return walk(value);
}
export async function loadWorkspace(db,ownerUid){
  const ref=db.doc('advanceOwnerWorkspace/'+ownerUid),snap=await ref.get(),manifest=data(snap);
  if(!manifest||!Number.isSafeInteger(manifest.revision)||manifest.revision<1)fail('No verified Owner workspace revision.');
  let contents,activeChunks=[];
  if(typeof manifest.snapshot==='string'&&manifest.format===undefined){
    contents=manifest.snapshot;
  }else{
    if(manifest.format===2){
      if(!/^g[a-f0-9]{32}$/.test(manifest.generation)||!Number.isSafeInteger(manifest.chunkCount)||manifest.chunkCount<1||manifest.chunkCount>160)fail('Invalid legacy workspace manifest.');
      activeChunks=Array.from({length:manifest.chunkCount},(_,i)=>manifest.generation+'-'+i);
    }else if(manifest.format===3&&Array.isArray(manifest.chunkIds)&&manifest.chunkIds.length>=1&&manifest.chunkIds.length<=160&&manifest.chunkIds.every(validManifestId)){
      activeChunks=manifest.chunkIds;
    }else fail('Unknown workspace manifest format.');
    const map=new Map();
    const unique=[...new Set(activeChunks)];
    for(let start=0;start<unique.length;start+=12){
      const ids=unique.slice(start,start+12),refs=ids.map(id=>ref.collection('chunks').doc(id));
      const snapshots=typeof db.getAll==='function'?await db.getAll(...refs):await Promise.all(refs.map(r=>r.get()));
      if(snapshots.length!==ids.length)fail('Workspace chunk batch incomplete.');
      for(let i=0;i<ids.length;i++){
        const id=ids[i],snap=snapshots[i],chunk=data(snap);
        if(snap.ref&&snap.ref.path!==refs[i].path)fail('Unexpected workspace chunk order.');
        if(typeof chunk?.content!=='string')fail('Workspace chunk missing.');
        if(manifest.format===3&&'g'+hash(chunk.content).slice(0,32)+'-0'!==id)fail('Workspace chunk integrity invalid.');
        map.set(id,chunk.content);
      }
    }
    contents=activeChunks.map(id=>map.get(id)).join('');
  }
  if(Buffer.byteLength(contents)>80*1024*1024)fail('Workspace limit exceeded.');
  let workspace;try{workspace=JSON.parse(contents)}catch{fail('Workspace JSON invalid.')}
  // Reject a concurrent manifest change, including content changed without correct revision.
  const after=await ref.get();
  if(!after.exists||after.data().revision!==manifest.revision||metaKey(after)!==metaKey(snap))fail('Workspace changed during inspection; retry.');
  return {workspace,revision:manifest.revision,activeChunks,ref,manifestHash:hash(contents),updateTime:metaKey(snap)};
}
export function createFirebaseReadOnlyAdapter({db,auth,projectId,ownerUid,maxDocs=4000,inspectRetention=null,captureEvidence=null}){
  assertProject(projectId);
  if(!db||!auth||typeof ownerUid!=='string'||!ownerUid||ownerUid.includes('/'))fail('Isolated TOSS Firebase configuration required.');
  if(db.projectId&&db.projectId!==projectId||auth.app?.options?.projectId&&auth.app.options.projectId!==projectId)fail('Firebase SDK project mismatch.');
  if(!Number.isSafeInteger(maxDocs)||maxDocs<1||maxDocs>10000)fail('Invalid bounded inventory limit.');
  async function verifyOwner(token){
    if(typeof token!=='string'||token.length>10000)return null;
    try{
      const decoded=await auth.verifyIdToken(token,true);
      return {projectId:decoded.aud,uid:decoded.uid,isActualOwner:decoded.aud===projectId&&decoded.uid===ownerUid&&decoded.iss==='https://securetoken.google.com/'+projectId};
    }catch{return null}
  }
  async function inspect(request,lock=null){
    validateTarget(request,projectId);
    const loaded=await loadWorkspace(db,ownerUid),p=planWorkspace(loaded.workspace,request,projectId),ids=new Set(p.ids);
    const evidence=[],uids=new Set(),aliases=new Set();let ambiguous=0,foundVisitor=false,externalHits=0,historicalHits=0;
    const addAccount=(account,path)=>{
      if(!account)return;
      if(account.id&&typeof account.id==='string'&&!ids.has(account.id)&&(path!=='visitor-profile'||!ids.has(account.id.toUpperCase()))){ambiguous++;return;}
      if(account.uid){if(typeof account.uid!=='string'||account.uid===ownerUid)fail('Protected or invalid user UID.');uids.add(account.uid)}
      if(typeof account.alias==='string')aliases.add(account.alias);
      if(Array.isArray(account.retiredAliases))for(const v of account.retiredAliases)if(typeof v==='string')aliases.add(v);
      evidence.push([path,hash(JSON.stringify({uid:account.uid||null,alias:account.alias||null,status:account.status||null}))]);
    };
    if(isVisitor(request.role)){
      const key=request.id.toLowerCase(),snap=await db.doc('advanceVisitorProfiles/'+key).get();
      const visitor=data(snap);
      if(!visitor)fail('Visitor profile not found; legacy visitor inventory required.');
      foundVisitor=true;addAccount(visitor,'visitor-profile');
      if(typeof visitor.uid!=='string')ambiguous++;
      const route=data(await db.doc('advanceVisitorLogins/'+key).get());
      const link=visitor.uid?data(await db.doc('advanceVisitorUids/'+visitor.uid).get()):null;
      if(!route||route.alias!==visitor.alias||link?.id!==key)ambiguous++;
      if(request.role==='Visitor Teacher'&&!key.startsWith('tv')||request.role==='Visitor Parent'&&!/^(pv|av)/.test(key))ambiguous++;
    }else{
      for(const id of ids){
        if(!UPPER.test(id)&&!/^AC[1-9]\d{0,8}-[FM]$/.test(id)||id.startsWith('EMP'))continue;
        const a=data(await db.doc('advanceSparkAccounts/'+id).get());
        addAccount(a,'account:'+id);
      }
    }
    // Resolve all retired aliases to the original Authentication UIDs before
    // even considering release. User-not-found is evidence, other errors block.
    const authEvidence=[],authRecords=new Map();
    for(const alias of aliases){
      if(!alias.endsWith('@'+projectId+'.firebaseapp.com')){ambiguous++;continue;}
      try{
        const u=await auth.getUserByEmail(alias);
        if(u.uid===ownerUid)fail('Protected Owner identity in alias history.');
        uids.add(u.uid);authEvidence.push(hash(u.uid+':'+alias));
        if(typeof u.metadata?.creationTime!=='string'||u.email!==alias)ambiguous++;else authRecords.set(u.uid,{uid:u.uid,alias,creationTime:u.metadata.creationTime});
      }catch(e){if(e.code!=='auth/user-not-found')throw e}
    }
    for(const uid of uids){
      try{const u=await auth.getUser(uid);if(u.uid===ownerUid)fail('Protected Owner identity.');authEvidence.push(hash(u.uid+':'+String(u.email||'')));if(typeof u.email!=='string'||!aliases.has(u.email)||typeof u.metadata?.creationTime!=='string')ambiguous++;else authRecords.set(u.uid,{uid:u.uid,alias:u.email,creationTime:u.metadata.creationTime})}
      catch(e){if(e.code!=='auth/user-not-found')throw e}
    }
    const refs=new Set([...ids,...uids,...aliases]);
    // Never issue any write. Scan bounded inventory and return only counts/hashes;
    // raw snapshots, document paths, emails, UID values and personal data stay server-side.
    let docs=0;const visited=[],externalPlan={delete:0,patch:0,block:0,keep:0,separate:0};
    const cleanupScope={ids:[...ids],uids:[...uids],aliases:[...aliases],ownerUid,projectId,activeOperationId:lock?.operationId??null};
    const externalRecords=[],historicalChunks=[];
    async function walk(collection){
      const list=await collection.listDocuments();
      for(let start=0;start<list.length;start+=12){
        const batch=list.slice(start,start+12);
        // A workspace may contain hundreds of large historical chunks. Batch
        // only 12 at a time to bound reply size and speed up exact inventory.
        if(docs+batch.length>maxDocs)fail('School inventory exceeds read-only pilot scan limit.');
        docs+=batch.length;
        const snapshots=typeof db.getAll==='function'?await db.getAll(...batch):await Promise.all(batch.map(ref=>ref.get()));
        const children=await Promise.all(batch.map(ref=>ref.listCollections()));
        if(snapshots.length!==batch.length||children.length!==batch.length)fail('Incomplete collection inventory.');
        for(let j=0;j<batch.length;j++){
        const ref=batch[j],snap=snapshots[j],v=data(snap);
        if(snap.ref&&snap.ref.path!==ref.path)fail('Unexpected batch document order.');
        if(v){
          // The operation lock and preview request state necessarily change
          // between preview and inspection under fence. Their authorization is
          // checked separately; only application data enters stable fingerprint.
          if(!ref.path.startsWith('advancePermanentDelete'))visited.push([hash(ref.path),metaKey(snap)]);
          if(ref.path.startsWith(loaded.ref.path+'/chunks/')){
            const id=ref.id;
            if(!loaded.activeChunks.includes(id)&&containsReference(v.content,refs))historicalHits++;
            if(typeof v.content!=='string'||!/^g[a-f0-9]{32}-[0-9]{1,3}$/.test(id))ambiguous++;
            else historicalChunks.push({id,hash:hash(v.content),active:loaded.activeChunks.includes(id)});
          }else if(ref.path!==loaded.ref.path){
            if(containsReference(ref.path,refs)||containsReference(v,refs))externalHits++;
            const plan=classifyExternalRecord({path:ref.path,data:v,updateTime:metaKey(snap)},cleanupScope,containsReference);
            externalPlan[plan.action]++;
            if(['delete','patch'].includes(plan.action))externalRecords.push({path:ref.path,action:plan.action,updateTime:metaKey(snap)});
          }
        }
        for(const c of children[j])await walk(c);
        }
      }
    }
    const collections=await db.listCollections();
    const unknownRoots=collections.filter(c=>!roots.has(c.id));
    for(const c of collections)await walk(c);
    const after=await loaded.ref.get();
    if(!after.exists||after.data().revision!==loaded.revision||metaKey(after)!==loaded.updateTime)fail('Workspace changed during inspection; retry.');
    // These proofs remain false until a separate mutation adapter and rules
    // enforce all writers, storage, backups, old snapshots, and key quarantine.
    // This adapter cannot manufacture a complete purge certification.
    let retention=null;
    if(typeof inspectRetention==='function')try{const r=await inspectRetention();if(r?.projectId===projectId)retention=r}catch{}
    if(typeof captureEvidence==='function')captureEvidence({scope:cleanupScope,authRecords:[...authRecords.values()],externalRecords,historicalChunks,workspaceHash:loaded.manifestHash,revision:loaded.revision});
    return {workspace:loaded.workspace,revision:loaded.revision,workspaceHash:loaded.manifestHash,ownerUid,
      target:{id:request.id,role:request.role,generation:hash(JSON.stringify([p.originalHash,evidence,authEvidence.sort(),foundVisitor])),uid:uids.size===1?[...uids][0]:undefined},
      inventoryHash:hash(JSON.stringify([loaded.manifestHash,visited.sort((a,b)=>a[0].localeCompare(b[0])),authEvidence.sort(),historicalHits])),
      ambiguousReferences:ambiguous+unknownRoots.length+externalPlan.block,
      coverage:{workspace:true,legacyChunks:false,firestore:false,authentication:ambiguous===0,storage:retention?.storageEmpty===true&&retention.bucketCount===0,cachesAndBackups:false,uidBindings:false,writeFence:false,serialAllocator:false},
      managedRetention:retention?{storageEmpty:retention.storageEmpty===true,managedBackupsAbsent:retention.managedBackupsAbsent===true}:null,
      counts:{documentsScanned:docs,matchedExternalDocuments:externalHits,matchedHistoricalChunks:historicalHits,authIdentities:uids.size,unknownRoots:unknownRoots.length,externalCleanupCandidates:externalPlan.delete,sharedPatches:externalPlan.patch,unresolvedReferences:externalPlan.block}};
  }
  return Object.freeze({projectId,ownerUid,verifyOwner,inspect});
}
