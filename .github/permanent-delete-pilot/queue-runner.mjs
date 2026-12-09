/** Server-side read-only preview job. No execute or IAM mutation.
 * For use in restricted scheduled worker with WIF identity, not browser.
 */
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {createFirebaseReadOnlyAdapter} from './firebase-inspector.mjs';
import {createPreviewQueue} from './request-queue.mjs';
import {inspectManagedRetention} from './managed-retention.mjs';
import {assertProject} from './project-scope.mjs';
const projectId=process.env.GOOGLE_CLOUD_PROJECT,ownerUid=process.env.TOSS_OWNER_UID;
assertProject(projectId);
if(!ownerUid||ownerUid.includes('/'))throw Error('School-local Owner UID configuration required.');
const app=initializeApp({projectId,credential:applicationDefault()});
try{
 const retention=()=>inspectManagedRetention({projectId,tokenProvider:()=>app.options.credential.getAccessToken()});
 if(process.argv.includes('--metadata-only')){
  const result=await retention();
  console.log('Managed retention SDK probe:',JSON.stringify({bucketCount:result.bucketCount,backupCount:result.backupCount,scheduleCount:result.scheduleCount,pitrEnabled:result.pitrEnabled,storageEmpty:result.storageEmpty,managedBackupsAbsent:result.managedBackupsAbsent}));
 }else{
 const db=getFirestore(app),adapter=createFirebaseReadOnlyAdapter({db,auth:getAuth(app),projectId,ownerUid,inspectRetention:retention});
 const queue=createPreviewQueue({db,adapter,projectId,ownerUid,timestamp:()=>FieldValue.serverTimestamp()});
 const outcome=await queue.processOne();
 console.log('Queue outcome:',outcome.status,'blocker count:',outcome.blockerCount??0);
 }
}catch{console.error('Queue failed closed; no deletion attempted.');process.exitCode=1}
finally{await deleteApp(app)}
