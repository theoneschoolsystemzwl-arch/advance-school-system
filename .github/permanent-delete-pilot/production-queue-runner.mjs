/** School-local trusted queue entrypoint. Production only when separately
 * certified, active queue config and verified current rules/Hosting proof.
 * Cannot create activation certificates or perform a deletion on invocation
 * without a fresh, exact Owner confirmation. */
import {readFile} from 'node:fs/promises';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {createProductionDeletionAdapter} from './production-deletion-adapter.mjs';
import {createExecutionQueue} from './execution-queue.mjs';
import {createInitialActivationLock} from './activation-lock.mjs';
import {inspectManagedRetention} from './managed-retention.mjs';
const projectId=process.env.GOOGLE_CLOUD_PROJECT,ownerUid=process.env.TOSS_OWNER_UID,proofPath=process.env.TOSS_DEPLOYMENT_PROOF;
if(projectId!=='toss-school-seventeen'||!ownerUid||ownerUid.includes('/')||!proofPath)throw Error('School 17 trusted proof and actual Owner required.');
const app=initializeApp({projectId,credential:applicationDefault()});
try{
 const db=getFirestore(app),auth=getAuth(app);
 const c=(await db.doc('advancePermanentDeleteQueue/state').get()).data();
 if(!(c?.projectId===projectId&&c?.ownerUid===ownerUid&&c?.previewEnabled===true&&c?.executionEnabled===true)){
  const recovered=await createInitialActivationLock({db,projectId,ownerUid}).recoverExpired();
  console.log('Execution disabled; no deletion attempted. Expired uncommitted activation recovered:',recovered);
 }else{
  const adapter=createProductionDeletionAdapter({db,auth,projectId,ownerUid,timestamp:()=>FieldValue.serverTimestamp(),
   readDeploymentProof:async()=>JSON.parse(await readFile(proofPath,'utf8')),
   inspectRetention:()=>inspectManagedRetention({projectId,tokenProvider:()=>app.options.credential.getAccessToken()})});
  const q=createExecutionQueue({db,auth,adapter,projectId,ownerUid,timestamp:()=>FieldValue.serverTimestamp()});
  // Execute previously confirmed request first; never auto-confirm a preview.
  const result=await q.executeOne();
  console.log('Execution queue:',result.status);
  if(result.status==='idle'){
   const p=await q.previewOne();
   console.log('Preview queue:',p.status,'blocker count:',p.blockerCount??0);
  }
 }
}catch{console.error('Production queue failed closed; inspect state before resuming.');process.exitCode=1}
finally{await deleteApp(app)}
