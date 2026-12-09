/** Owner-only queued production execution protocol. No public endpoint and no
 * Firebase ID token stored in Firestore. Require exact server-created preview,
 * authenticated-rules-created confirmation and independently certified worker.
 * A click must never authorize a different identity generation.
 */
import {randomUUID} from 'node:crypto';
import {assertProject} from './project-scope.mjs';
import {validateTarget} from './core.mjs';
import {createWorker} from './worker.mjs';
const fail=m=>{throw Error(m)};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hex=/^[a-f0-9]{64}$/;
const millis=t=>typeof t?.toMillis==='function'?t.toMillis():NaN;
const keys=['projectId','ownerUid','previewId','id','role','cascadeChildren','fingerprint','confirmation','status','createdAt'];
export function validateConfirmation(d,p,{projectId,ownerUid,requestId,now=Date.now()}){
 assertProject(projectId);
 if(!uuid.test(requestId||'')||!d||Object.keys(d).length!==keys.length||keys.some(k=>!Object.hasOwn(d,k))||
 d.projectId!==projectId||d.ownerUid!==ownerUid||d.previewId!==requestId||d.status!=='execute-requested'||typeof d.cascadeChildren!=='boolean'||
 !hex.test(d.fingerprint||'')||d.confirmation!=='DELETE '+d.id)fail('Invalid exact Owner confirmation.');
 validateTarget(d,projectId);
 if(d.role!=='Parent'&&d.cascadeChildren)fail('Invalid cascade.');
 if(!p||p.projectId!==projectId||p.ownerUid!==ownerUid||p.status!=='preview-ready'||p.id!==d.id||p.role!==d.role||p.cascadeChildren!==d.cascadeChildren||
 p.result?.projectId!==projectId||p.result?.id!==d.id||p.result?.role!==d.role||p.result?.executionEnabled!==true||
 p.result?.fingerprint!==d.fingerprint||!Array.isArray(p.result?.blockers)||p.result.blockers.length)fail('Confirmed preview is incomplete or changed.');
 const age=now-millis(d.createdAt),previewAge=now-millis(p.finishedAt);
 if(!Number.isFinite(age)||!Number.isFinite(previewAge)||age< -30000||age>30*60*1000||previewAge< -30000||previewAge>45*60*1000||millis(d.createdAt)<millis(p.finishedAt))fail('Confirmation or preview expired.');
 return {projectId,id:d.id,role:d.role,cascadeChildren:d.cascadeChildren,fingerprint:d.fingerprint,confirmation:d.confirmation,queueReceiptId:requestId};
}
export function createExecutionQueue({db,auth,adapter,projectId,ownerUid,timestamp}){
 assertProject(projectId);
 if(!db||db.projectId&&db.projectId!==projectId||auth?.app?.options?.projectId!==projectId||adapter?.projectId!==projectId||adapter?.ownerUid!==ownerUid||typeof timestamp!=='function')fail('Isolated production queue dependencies required.');
 const cfg=db.doc('advancePermanentDeleteQueue/state');
 const previews=db.collection('advancePermanentDeleteRequests');
 const confirms=db.collection('advancePermanentDeleteConfirmations');
 const receipt=id=>db.doc('advancePermanentDeleteReceipts/'+id);
 const enabled=c=>c?.projectId===projectId&&c?.ownerUid===ownerUid&&c?.previewEnabled===true&&c?.executionEnabled===true&&(c.executionNotBefore===undefined||Number.isSafeInteger(c.executionNotBefore)&&Date.now()>=c.executionNotBefore);
 // The private symbol cannot be serialized or supplied by a browser. The
 // worker's only authority is a validated exact Owner queue record and an
 // active actual Firebase Owner. The production adapter still checks readiness.
 let authority=null;
 const credential=Symbol('school-local authenticated confirmation');
 const worker=createWorker({...adapter,verifyOwner:async token=>{
   if(token!==credential||authority!==true)return null;
   const u=await auth.getUser(ownerUid);
   return u.uid===ownerUid&&!u.disabled?{projectId,uid:ownerUid,isActualOwner:true}:null;
 }},{executionEnabled:true});
 async function withOwner(fn){
  if(authority!==null)fail('Queue is busy.');
  authority=true;
  try{return await fn()}finally{authority=null}
 }
 async function previewOne(){
  if(!enabled((await cfg.get()).data()))return {status:'disabled'};
  const items=await previews.where('status','==','preview-requested').limit(1).get();
  if(items.empty)return {status:'idle'};
  const doc=items.docs[0],lease=randomUUID();
  if(!uuid.test(doc.id))fail('Invalid preview identifier');
  let req,invalid=false;
  await db.runTransaction(async tx=>{
   const [c,s]=await Promise.all([tx.get(cfg),tx.get(doc.ref)]);
   if(!enabled(c.data())||s.data()?.status!=='preview-requested')fail('Preview no longer available');
   const {validateQueuedPreview}=await import('./request-queue.mjs');
   try{req=validateQueuedPreview(s.data(),{projectId,ownerUid})}catch{invalid=true;tx.update(doc.ref,{status:"preview-rejected",finishedAt:timestamp()});return;}
   tx.update(doc.ref,{status:'preview-running',lease,startedAt:timestamp()});
  });
  if(invalid)return {status:"preview-rejected"};
  let result;
  try{result=await withOwner(()=>worker.inspect(req,credential));if(result.blockers.length)result={...result,executionEnabled:false}}
  catch{result={projectId,id:req.id,role:req.role,affectedSessions:0,childCount:0,serials:[],blockers:['Production verification incomplete; no deletion enabled.'],executionEnabled:false}}
  await db.runTransaction(async tx=>{
   const [c,s]=await Promise.all([tx.get(cfg),tx.get(doc.ref)]);
   if(!enabled(c.data())||s.data()?.status!=='preview-running'||s.data().lease!==lease)fail('Preview lease changed');
   tx.update(doc.ref,{status:'preview-ready',finishedAt:timestamp(),result});
  });
  return {status:'preview-ready',blockerCount:result.blockers.length};
 }
 async function executeOne(){
  if(!enabled((await cfg.get()).data()))return {status:'disabled'};
  const rows=await confirms.where('status','==','execute-requested').limit(1).get();
  if(rows.empty)return {status:'idle'};
  const doc=rows.docs[0],id=doc.id,lease=randomUUID();
  if(!uuid.test(id))fail('Invalid confirmation identifier.');
  const prior=previews.doc(id),r=receipt(id);
  let req,invalid=false;
  await db.runTransaction(async tx=>{
   const [c,confirmation,p,result]=await Promise.all([tx.get(cfg),tx.get(doc.ref),tx.get(prior),tx.get(r)]);
   if(!enabled(c.data())||result.exists)fail('Execution already completed or disabled.');
   try{req=validateConfirmation(confirmation.data(),p.data(),{projectId,ownerUid,requestId:id})}catch{invalid=true;tx.update(doc.ref,{status:"execution-unverified",finishedAt:timestamp()});tx.create(r,{projectId,ownerUid,status:"execution-unverified"});return;}
   tx.update(doc.ref,{status:'executing',lease,startedAt:timestamp()});
  });
  if(invalid)return {status:"execution-unverified"};
  try{
   const out=await withOwner(()=>worker.execute(req,credential));
   if(out.status!=='verified-deleted')fail('Deletion not verified.');
   // The fence must atomically write the non-identifying receipt together
   // with serial release. No second execution based on an old confirmation.
   const saved=(await r.get()).data();
   if(saved?.projectId!==projectId||saved.ownerUid!==ownerUid||saved.status!=='verified-deleted')fail('Atomic receipt missing.');
   return {status:'verified-deleted'};
  }catch{
   // Preserve any successful atomic receipt if a later read failed. A
   // quarantined operation remains fenced, never releases serials on error.
   const status=await db.runTransaction(async tx=>{
    const [saved,confirmation]=await Promise.all([tx.get(r),tx.get(doc.ref)]);
    if(saved.exists)return saved.data().status==="verified-deleted"?"verified-deleted":"execution-unverified";
    if(confirmation.exists&&confirmation.data().lease===lease)tx.update(doc.ref,{status:'execution-unverified',finishedAt:timestamp()});
    tx.create(r,{projectId,ownerUid,status:'execution-unverified'});
    return 'execution-unverified';
   });
   return {status};
  }
 }
 return Object.freeze({previewOne,executeOne});
}
