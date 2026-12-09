/** Spark-compatible, school-local Owner request protocol.
 * UI sends ONLY a preview request through owner-only Firestore rules.
 * Trusted scheduled GitHub worker reads requests using project-local WIF.
 * This module processes previews only; it cannot delete or release IDs.
 */
import {randomUUID} from 'node:crypto';
import {assertProject} from './project-scope.mjs';
import {validateTarget,planWorkspace} from './core.mjs';
import {createHash} from 'node:crypto';
const fail=m=>{throw Error(m)};
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const keys=['ownerUid','projectId','role','id','cascadeChildren','status','createdAt'];
const coverage=['workspace','legacyChunks','firestore','authentication','storage','cachesAndBackups','uidBindings','writeFence','serialAllocator'];
function time(t){return t&&typeof t.toMillis==='function'?t.toMillis():NaN;}
export function validateQueuedPreview(d,{projectId,ownerUid,now=Date.now()}){
 assertProject(projectId);
 if(!d||Object.keys(d).length!==keys.length||keys.some(k=>!Object.hasOwn(d,k))||
  d.ownerUid!==ownerUid||d.projectId!==projectId||typeof d.cascadeChildren!=='boolean'||d.status!=='preview-requested')fail('Invalid owner preview request.');
 validateTarget(d,projectId);
 const age=now-time(d.createdAt);
 if(!Number.isFinite(age)||age< -30000||age>86400000)fail('Expired or invalid request.');
 if(d.role!=='Parent'&&d.cascadeChildren)fail('Only a parent may request linked-child cascade.');
 return {projectId,role:d.role,id:d.id,cascadeChildren:d.cascadeChildren};
}
export function safePreview(input,req){
 if(input?.target?.id!==req.id||input?.target?.role!==req.role||input.target.protected||input.target.uid&&input.target.uid===input.ownerUid||typeof input.target.generation!=='string'||!input.target.generation||!Number.isSafeInteger(input.revision)||input.revision<1||! /^[a-f0-9]{64}$/.test(input.inventoryHash||''))fail('Target identity not verified.');
 const p=planWorkspace(input.workspace,req,req.projectId);
 const blockers=[...coverage.filter(k=>input.coverage?.[k]!==true).map(k=>'Unverified '+k),...(p.blockers.length?['Unreviewed workspace references']:[]),...(input.ambiguousReferences!==0?['Ambiguous external references']:[])];
 const fingerprint=createHash('sha256').update(JSON.stringify([req,p.originalHash,p.nextHash,input.revision,input.inventoryHash,input.target.generation])).digest('hex');
 return {projectId:req.projectId,role:req.role,id:req.id,affectedSessions:p.sessionsAffected,childCount:p.studentCount,serials:p.ids,
  blockerCount:blockers.length,blockers,fingerprint,executionEnabled:false};
}
export function createPreviewQueue({db,adapter,projectId,ownerUid,timestamp}){
 assertProject(projectId);
 if(!db||db.projectId&&db.projectId!==projectId||adapter?.projectId!==projectId||adapter?.ownerUid!==ownerUid||typeof timestamp!=='function')fail('Incorrect preview worker scope.');
 const col=db.collection('advancePermanentDeleteRequests');
 const state=db.doc('advancePermanentDeleteQueue/state');
 async function processOne(){
  // This opt-in server-only state cannot be initialized by a browser.
  const config=(await state.get()).data();
  if(config?.projectId!==projectId||config?.ownerUid!==ownerUid||config?.previewEnabled!==true)return {status:'disabled'};
  const items=await col.where('status','==','preview-requested').limit(1).get();
  if(items.empty)return {status:'idle'};
  const doc=items.docs[0],lease=randomUUID();
  if(!idPattern.test(doc.id))fail('Malformed request document ID.');
  let request,invalid=false;
  await db.runTransaction(async tx=>{
   const [cfg,s]=await Promise.all([tx.get(state),tx.get(doc.ref)]);
   const c=cfg.data();
   if(c?.previewEnabled!==true||c.projectId!==projectId||c.ownerUid!==ownerUid)fail('Queue unavailable.');
   if(s.data()?.status!=='preview-requested')fail('Preview already claimed.');
   try{request=validateQueuedPreview(s.data(),{projectId,ownerUid})}catch{invalid=true;tx.update(doc.ref,{status:'preview-rejected',finishedAt:timestamp()});return;}
   tx.update(doc.ref,{status:'preview-running',lease,startedAt:timestamp()});
  });
  if(invalid)return {status:'preview-rejected'};
  let result;
  try{
   const input=await adapter.inspect(request);
   result=safePreview(input,request);
  }catch{result={projectId,role:request.role,id:request.id,executionEnabled:false,affectedSessions:0,childCount:0,serials:[],blockerCount:1,blockers:['Preview could not verify complete identity or record inventory.']}}
  await db.runTransaction(async tx=>{
   const [cfg,s]=await Promise.all([tx.get(state),tx.get(doc.ref)]);
   if(cfg.data()?.previewEnabled!==true||s.data()?.status!=='preview-running'||s.data()?.lease!==lease)fail('Preview lease lost.');
   tx.update(doc.ref,{status:'preview-ready',result,finishedAt:timestamp()});
  });
  return {status:'preview-ready',blockerCount:result.blockerCount};
 }
 return Object.freeze({processOne});
}
