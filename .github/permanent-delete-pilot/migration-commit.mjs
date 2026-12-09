/** Atomic, additive initial staff/allocator migration. No deletion or activation.
 * A reviewed snapshot and complete school-specific inventory are mandatory.
 * No write occurs if the workspace revision, active content, or an existing allocator changed.
 * Prepared pools are NOT an activation certificate: live legacy writers can
 * still allocate IDs afterwards. A fresh complete inventory under a certified
 * write fence is required before any future control-state activation.
 */
import {createHash} from 'node:crypto';
import {assertProject} from './project-scope.mjs';
import {planLegacyStaffMigration} from './legacy-staff-migration.mjs';
import {stageAllocatorMigration} from './allocator-migration.mjs';
import {loadWorkspace} from './firebase-inspector.mjs';
const digest=s=>createHash('sha256').update(s).digest('hex');
const fail=s=>{throw Error(s);};
const version=s=>s.updateTime?String(s.updateTime.seconds)+':'+String(s.updateTime.nanoseconds):'missing';
function encode(workspace){
 const json=JSON.stringify(workspace);
 // Single transaction conservatively bounded. No partial chunk writes.
 if(Buffer.byteLength(json)>6*1024*1024)fail('Migration exceeds atomic write budget.');
 if(Buffer.byteLength(json)<=700000)return {json,parts:[],payload:{snapshot:json}};
 const parts=[];let content='',size=0;
 for(const cp of json){
  const n=Buffer.byteLength(cp);if(size+n>600000){parts.push(content);content='';size=0;}
  content+=cp;size+=n;
 }
 if(content)parts.push(content);
 const entries=parts.map(content=>({id:'g'+digest(content).slice(0,32)+'-0',content}));
 return {json,parts:entries,payload:{format:3,chunkIds:entries.map(p=>p.id)}};
}
export async function stageInitialMigration({db,projectId,ownerUid,historicalIds,accountIds,visitorIds,visitorCounters,timestamp,expectedRevision,expectedHash,inventoryVerified=false,commit=false,activation=null}){
 assertProject(projectId);
 if(!db||db.projectId&&db.projectId!==projectId||!ownerUid||ownerUid.includes('/')||typeof timestamp!=='function'||inventoryVerified!==true||!Number.isSafeInteger(expectedRevision)||!/^[a-f0-9]{64}$/.test(expectedHash||''))fail('Verified school-local migration input required.');
 if(activation&&(!commit||projectId!=='toss-school-seventeen'||typeof activation.nonce!=='string'||!activation.certificate||activation.certificate.projectId!==projectId||activation.certificate.ownerUid!==ownerUid||!['rulesHash','hostingHash','writerAuditHash'].every(k=>/^[a-f0-9]{64}$/.test(activation.certificate[k]||''))||!['allWritesReviewed','backupRestoreEpochReviewed','serialAllocationReviewed'].every(k=>activation.certificate[k]===true)))fail('Verified activation certificate required.');
 const prior=await loadWorkspace(db,ownerUid);
 if(prior.revision!==expectedRevision||prior.manifestHash!==expectedHash)fail('Workspace changed after inventory.');
 const initialRegistry=await db.doc('advanceStaffRegistry/identity').get(),alreadyMapped=initialRegistry.exists;
 let legacy;
 if(alreadyMapped){
  const r=initialRegistry.data(),staff=Object.entries(prior.workspace.employeeDirectory?.records||{});
  const validId=/^(?:O1|[ATE][1-9]\d{0,8})$/,validEmp=/^EMP[1-9]\d{0,8}$/;
  if(r.ids?.O1!=='EMP1'||!Number.isSafeInteger(r.revision)||r.revision<1||!Number.isSafeInteger(r.nextEmp)||r.nextEmp<2||!r.nextRole||Object.entries(r.ids).some(([id,emp])=>!validId.test(id)||!validEmp.test(emp))||new Set(Object.values(r.ids)).size!==Object.keys(r.ids).length||staff.some(([id,p])=>!validId.test(id)||p?.employeeId!==r.ids[id]||!validEmp.test(p?.employeeId||'')))fail('Existing staff registry does not exactly match existing staff identities.');
  legacy={workspace:prior.workspace,registry:r,newMappingCount:0};
 }else legacy=planLegacyStaffMigration({projectId,workspace:prior.workspace,historicalIds,accountIds});
 const plan=stageAllocatorMigration({projectId,workspace:legacy.workspace,registry:legacy.registry,visitorCounters,accountIds,visitorIds,extraHistoricalIds:historicalIds});
 const candidate=alreadyMapped?{parts:[],json:JSON.stringify(prior.workspace)}:encode(legacy.workspace);
 const result={projectId,mapped:legacy.newMappingCount,pools:Object.keys(plan.pools).length,oldRevision:expectedRevision,newRevision:expectedRevision+(alreadyMapped?0:1),hash:alreadyMapped?expectedHash:digest(candidate.json),activated:false};
 if(!commit)return {...result,status:'candidate'};
 const root=prior.ref,registry=db.doc('advanceStaffRegistry/identity'),control=db.doc('advancePermanentDeleteControl/state'),mirror=db.doc('advancePermanentDeleteEpoch/state'),receipt=db.doc('advancePermanentDeleteOperations/initial-migration');
 const pools=Object.entries(plan.pools).map(([prefix,pool])=>({ref:db.doc('advancePermanentDeleteSerials/'+prefix),pool}));
 const active=prior.activeChunks.map(id=>root.collection('chunks').doc(id));
 const target=[...new Map(candidate.parts.map(p=>[p.id,p])).values()].map(p=>({...p,ref:root.collection('chunks').doc(p.id)}));
 await db.runTransaction(async tx=>{
  const [current,reg,gate,epoch,existingReceipt,...rest]=await Promise.all([root,registry,control,mirror,receipt,...pools.map(p=>p.ref),...active,...target.map(p=>p.ref)].map(r=>tx.get(r)));
  const locked=gate.data(),mirrored=epoch.data();
  const validGate=activation?locked?.projectId===projectId&&locked.ownerUid===ownerUid&&locked.activationNonce===activation.nonce&&locked.locked===true&&locked.migrationReady===false&&locked.epoch===1&&locked.registryVersion===version(reg)&&mirrored?.projectId===projectId&&mirrored.locked===true&&mirrored.epoch===1:!gate.exists&&!epoch.exists;
  if(!current.exists||current.data().revision!==expectedRevision||version(current)!==prior.updateTime||reg.exists!==alreadyMapped||version(reg)!==version(initialRegistry)||!validGate||existingReceipt.exists||rest.slice(0,pools.length).some(s=>s.exists))fail('Migration precondition changed; no writes.');
  if(activation){
   const q=await tx.get(db.doc('advancePermanentDeleteQueue/state'));
   const data=q.data();
   if(data?.projectId!==projectId||data.ownerUid!==ownerUid||data.previewEnabled!==true||data.executionEnabled!==false)fail('Dormant school-local queue required.');
  }
  const activeSnapshots=rest.slice(pools.length,pools.length+active.length);
  if(activeSnapshots.some(s=>!s.exists||typeof s.data().content!=='string'))fail('Active snapshot incomplete.');
  const contents=active.length?activeSnapshots.map(s=>s.data().content).join(''):current.data().snapshot;
  if(typeof contents!=='string'||digest(contents)!==expectedHash)fail('Active content changed; no writes.');
  const targets=rest.slice(pools.length+active.length);
  for(let i=0;i<target.length;i++){
   const t=target[i],s=targets[i];
   if(s.exists&&s.data().content!==t.content)fail('Content-addressed chunk collision.');
   if(!s.exists)tx.create(t.ref,{content:t.content,createdAt:timestamp()});
  }
  if(!alreadyMapped)tx.create(registry,legacy.registry);
  for(const p of pools)tx.create(p.ref,p.pool);
  // Preserve pre-existing manifest metadata while removing obsolete format keys.
  const metadata={...current.data()};
  for(const k of ['snapshot','format','chunkIds','generation','chunkCount','revision','updatedAt'])delete metadata[k];
  if(!alreadyMapped)tx.set(root,{...metadata,...candidate.payload,revision:expectedRevision+1,updatedAt:timestamp()});
  tx.create(receipt,{projectId,status:activation?'migration-verified':'prepared-inactive',revision:result.newRevision,hash:result.hash});
  if(activation){
   tx.set(control,{projectId,locked:false,migrationReady:true,epoch:1,activationCertificate:activation.certificate});
   tx.set(mirror,{projectId,locked:false,epoch:1});
  }
 });
 const after=await loadWorkspace(db,ownerUid);
 if(after.revision!==result.newRevision||after.manifestHash!==result.hash)fail('Migration committed but workspace changed; inspect before further work.');
 return {...result,activated:!!activation,status:activation?'migration-verified':'prepared-inactive'};
}
