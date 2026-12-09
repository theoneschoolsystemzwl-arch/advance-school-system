/** Trusted, school-local production readiness verification.
 * No writes, no client input accepted. The control certificate may only be
 * created by a separately reviewed activation job after deployment and complete
 * writer/allocator audit. It is intentionally absent in the dormant release.
 */
import {assertProject} from './project-scope.mjs';
const prefixes=['A','T','E','EMP','AC','ST','TV','PV','AV','V'];
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fail=m=>{throw Error(m);};
export function createProductionReadinessVerifier({db,projectId,ownerUid,readDeploymentProof,inspectRetention,clock=()=>Date.now()}){
 assertProject(projectId);
 if(!db||db.projectId&&db.projectId!==projectId||!ownerUid||ownerUid.includes('/')||typeof readDeploymentProof!=='function'||typeof inspectRetention!=='function')fail('Trusted school readiness dependencies required.');
 return async function verify(lock=null){
  const refs=['advancePermanentDeleteControl/state','advancePermanentDeleteEpoch/state','advanceStaffRegistry/identity',...prefixes.map(p=>'advancePermanentDeleteSerials/'+p)].map(path=>db.doc(path));
  const [state,mirror,registry,...pools]=(await db.getAll(...refs)).map(s=>s.exists?s.data():null);
  const a=state?.activationCertificate;
  if(state?.projectId!==projectId||state.migrationReady!==true||!Number.isSafeInteger(state.epoch)||state.epoch<1||typeof state.locked!=='boolean'||!a||a.projectId!==projectId||a.ownerUid!==ownerUid||!hex(a.rulesHash)||!hex(a.hostingHash)||!hex(a.writerAuditHash)||a.allWritesReviewed!==true||a.backupRestoreEpochReviewed!==true||a.serialAllocationReviewed!==true)fail('Production activation certificate absent or incomplete.');
  if(mirror?.projectId!==projectId||mirror.epoch!==state.epoch||mirror.locked!==state.locked)fail('Public school generation not synchronized.');
  if(state.locked!==Boolean(lock)||lock&&(state.operationId!==lock.operationId||state.fingerprint!==lock.fingerprint||state.epoch!==lock.epoch))fail('School write fence state changed.');
  if(registry?.ids?.O1!=='EMP1'||!Number.isSafeInteger(registry.nextEmp)||!registry.nextRole||new Set(Object.values(registry.ids)).size!==Object.keys(registry.ids).length)fail('Staff identity registry incomplete.');
  for(let i=0;i<prefixes.length;i++){
   const p=pools[i],min=prefixes[i]==='EMP'?2:1;
   if(p?.projectId!==projectId||!Number.isSafeInteger(p.next)||p.next<min||p.next>1000000000||!Array.isArray(p.released)||new Set(p.released).size!==p.released.length||p.released.some(n=>!Number.isSafeInteger(n)||n<min||n>=p.next))fail('School serial pool invalid.');
  }
  const d=await readDeploymentProof();
  if(!d||d.projectId!==projectId||d.ownerUid!==ownerUid||d.rulesHash!==a.rulesHash||d.hostingHash!==a.hostingHash||d.writerAuditHash!==a.writerAuditHash||!Number.isSafeInteger(d.checkedAt)||Math.abs(clock()-d.checkedAt)>5*60*1000)fail('Fresh verified cloud deployment required.');
  const r=await inspectRetention();
  if(r?.projectId!==projectId||r.bucketCount!==0||r.storageEmpty!==true||r.managedBackupsAbsent!==true||r.backupCount!==0||r.scheduleCount!==0||r.pitrEnabled!==false)fail('Managed storage and backup absence not verified.');
  return Object.freeze({projectId,epoch:state.epoch,locked:state.locked,activationCertificate:a});
 };
}
