/** Initial verified School 17 allocator migration. No actual user deletion.
 * Only the exact previously reviewed live release may be activated. */
import {readFile} from 'node:fs/promises';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {scanActivationInventory} from './activation-inventory.mjs';
import {stageInitialMigration} from './migration-commit.mjs';
import {createInitialActivationLock} from './activation-lock.mjs';
import {createProductionReadinessVerifier} from './production-readiness.mjs';
import {inspectManagedRetention} from './managed-retention.mjs';
const projectId=process.env.GOOGLE_CLOUD_PROJECT,ownerUid=process.env.TOSS_OWNER_UID;
if(projectId!=='toss-school-seventeen'||!ownerUid||process.env.TOSS_ACTIVATE_S17!=='true'||!process.env.TOSS_DEPLOYMENT_PROOF)throw Error('Explicit reviewed School 17 activation required.');
const app=initializeApp({projectId,credential:applicationDefault()});
let activation=null,committed=false,lock=null;
try{
 const notBefore=Number(process.env.TOSS_CACHE_SAFE_AFTER||0);
 if(!Number.isSafeInteger(notBefore)||notBefore<1)throw Error('Old on-device paper link expiry deadline required.');
 const proof=JSON.parse(await readFile(process.env.TOSS_DEPLOYMENT_PROOF,'utf8'));
 if(proof.projectId!==projectId||proof.ownerUid!==ownerUid||Math.abs(Date.now()-proof.checkedAt)>300000||proof.rulesHash!==process.env.TOSS_EXPECT_RULES||proof.hostingHash!==process.env.TOSS_EXPECT_HOSTING||proof.writerAuditHash!==process.env.TOSS_EXPECT_WRITERS)throw Error('Reviewed exact release proof mismatch.');
 const db=getFirestore(app),auth=getAuth(app);
 const retention=()=>inspectManagedRetention({projectId,tokenProvider:()=>app.options.credential.getAccessToken()});
 const r=await retention();
 if(r.bucketCount!==0||r.backupCount!==0||r.scheduleCount!==0||r.pitrEnabled!==false||!r.storageEmpty||!r.managedBackupsAbsent)throw Error('Retention inventory incomplete.');
 const cfgRef=db.doc('advancePermanentDeleteQueue/state'),controlRef=db.doc('advancePermanentDeleteControl/state');
 const [cfgBefore,gBefore]=await db.getAll(cfgRef,controlRef);
 const before=cfgBefore.data(),g=gBefore.data();
 if(before?.projectId!==projectId||before.ownerUid!==ownerUid||before.previewEnabled!==true)throw Error('School-local queue required.');
 const ready=createProductionReadinessVerifier({db,projectId,ownerUid,readDeploymentProof:async()=>proof,inspectRetention:retention});
 if(before.executionEnabled===true){
  await ready();console.log('Verified active School 17 queue; no migration repeated.');
 }else{
 let result={mapped:0,pools:10};
 if(g?.migrationReady!==true){
  // Never interrupt a recent live school editing session. This is a read of
  // existing aggregate presence only; no names or private records are logged.
  const p=(await db.doc('advancePublicSchool/presence').get()).data();
  const seen=p?.seenAt?.toMillis?.()??(typeof p?.seenAt==='string'?Date.parse(p.seenAt):0);
  if(Number.isFinite(seen)&&Date.now()-seen<5*60*1000){console.log('Activation deferred: recent live school activity. No data changed.');process.exitCode=2;throw Error('Recent school activity');}
  const cert={projectId,ownerUid,rulesHash:proof.rulesHash,hostingHash:proof.hostingHash,writerAuditHash:proof.writerAuditHash,allWritesReviewed:true,backupRestoreEpochReviewed:true,serialAllocationReviewed:true};
  lock=createInitialActivationLock({db,projectId,ownerUid});
  await lock.recoverExpired();
  activation=await lock.begin(cert);
  const inventory=await scanActivationInventory({db,auth,projectId,ownerUid});
  result=await stageInitialMigration({db,projectId,ownerUid,...inventory,timestamp:()=>FieldValue.serverTimestamp(),commit:true,activation});
  committed=true;
 }
 await ready();
 const cfg=db.doc('advancePermanentDeleteQueue/state'),control=db.doc('advancePermanentDeleteControl/state'),mirror=db.doc('advancePermanentDeleteEpoch/state');
 await db.runTransaction(async tx=>{
  const [q,c,m]=await Promise.all([cfg,control,mirror].map(ref=>tx.get(ref)));
  const s=q.data(),g=c.data(),e=m.data();
  if(s?.projectId!==projectId||s.ownerUid!==ownerUid||s.executionEnabled!==false||s.previewEnabled!==true||g?.migrationReady!==true||g.locked!==false||g.epoch!==1||e?.epoch!==1||e.locked!==false||g.activationCertificate?.rulesHash!==proof.rulesHash||g.activationCertificate?.hostingHash!==proof.hostingHash||g.activationCertificate?.writerAuditHash!==proof.writerAuditHash)throw Error('Initial activation verification changed.');
  // User instruction authorizes enabling the feature, not processing a real
  // user's deletion. Every future deletion still needs explicit Owner UI confirmation.
  tx.update(cfg,{executionEnabled:true,executionNotBefore:notBefore,activatedAt:FieldValue.serverTimestamp()});
 });
 console.log('PASS: School 17 initial migration verified, actual data preserved, permanent-delete confirmation queue enabled; no user deletion.',JSON.stringify({mapped:result.mapped,pools:result.pools,epoch:1,executionNotBefore:notBefore}));
 }
}catch{
 if(activation&&!committed&&lock){
  try{await lock.rollback(activation);console.error('Uncommitted initial migration rolled back safely.')}catch{console.error('Initial migration state changed; inspect before recovery.')}
 }
 console.error('Activation did not complete normally; no real deletion request executed.');if(!process.exitCode)process.exitCode=1;
}finally{await deleteApp(app)}
