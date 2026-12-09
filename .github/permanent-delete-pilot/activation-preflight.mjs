/** Read-only live migration dry-run with complete project-local allocation inventory.
 * No control lock, database writes or deletion. */
import {readFile} from 'node:fs/promises';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {stageInitialMigration} from './migration-commit.mjs';
import {scanActivationInventory} from './activation-inventory.mjs';
import {inspectManagedRetention} from './managed-retention.mjs';
const projectId=process.env.GOOGLE_CLOUD_PROJECT,ownerUid=process.env.TOSS_OWNER_UID;
if(projectId!=='toss-school-seventeen'||!ownerUid||!process.env.TOSS_DEPLOYMENT_PROOF)throw Error('Exact project and proof required.');
const app=initializeApp({projectId,credential:applicationDefault()});
try{
 const proof=JSON.parse(await readFile(process.env.TOSS_DEPLOYMENT_PROOF,'utf8'));
 if(proof.projectId!==projectId||proof.ownerUid!==ownerUid||Math.abs(Date.now()-proof.checkedAt)>300000)throw Error('Current release proof missing.');
 const db=getFirestore(app),auth=getAuth(app),r=await inspectManagedRetention({projectId,tokenProvider:()=>app.options.credential.getAccessToken()});
 if(r.bucketCount!==0||r.backupCount!==0||r.scheduleCount!==0||r.pitrEnabled!==false||!r.storageEmpty||!r.managedBackupsAbsent)throw Error('Retention inventory incomplete.');
 const [state,mirror,queue]=await db.getAll(...['advancePermanentDeleteControl/state','advancePermanentDeleteEpoch/state','advancePermanentDeleteQueue/state'].map(p=>db.doc(p)));
 const c=queue.data();if(state.exists||mirror.exists||c?.projectId!==projectId||c?.ownerUid!==ownerUid||c.previewEnabled!==true||c.executionEnabled!==false)throw Error('School is not dormant.');
 const inventory=await scanActivationInventory({db,auth,projectId,ownerUid});
 const result=await stageInitialMigration({db,projectId,ownerUid,...inventory,timestamp:()=>FieldValue.serverTimestamp()});
 console.log('PASS: complete live migration dry-run, no writes:',JSON.stringify({counts:inventory.counts,mapped:result.mapped,pools:result.pools,status:result.status}));
}catch{console.error('Activation preflight rejected; no writes.');process.exitCode=1}
finally{await deleteApp(app)}
