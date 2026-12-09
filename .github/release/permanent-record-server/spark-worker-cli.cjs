'use strict';
// Configure this in a trusted user-controlled Node worker with firebase-admin installed.
// No Firebase credential, service account key, user record or ID may enter GitHub logs.
const {initializeApp,applicationDefault}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {getAuth}=require('firebase-admin/auth');
const {createFirebasePreview}=require('./firebase-preview.cjs');
const {QUEUE,createSparkQueueWorker}=require('./spark-queue.cjs');
async function main(){
 const projectId=process.env.TOSS_WORKER_PROJECT,ownerUid=process.env.TOSS_WORKER_OWNER_UID;
 if(process.env.TOSS_ENABLE_READ_ONLY_QUEUE!=='true')throw Error('Queue worker not explicitly enabled');
 if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId||'')||!ownerUid||ownerUid.includes('/')||ownerUid.length>128)throw Error('School scope not configured');
 const app=initializeApp({projectId,credential:applicationDefault()}),db=getFirestore(app),auth=getAuth(app);
 const plan=createFirebasePreview({db,auth,projectId,ownerUid});
 const worker=createSparkQueueWorker({db,auth,projectId,ownerUid,plan,serverTimestamp:()=>FieldValue.serverTimestamp()});
 const rows=await db.collection(QUEUE).where('status','==','requested').limit(1).get();
 if(rows.empty){console.log('No pending verified preview requests.');return}
 const result=await worker(rows.docs[0].ref);
 console.log('Queue preview result:',result.status);
}
main().catch(()=>{console.error('Preview worker unavailable. No permanent deletion executed.');process.exitCode=1});
