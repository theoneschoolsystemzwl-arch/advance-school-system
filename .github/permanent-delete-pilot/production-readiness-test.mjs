import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductionReadinessVerifier} from './production-readiness.mjs';
const projectId='toss-school-seventeen',ownerUid='synthetic-owner',now=1000000,hash='a'.repeat(64);
function fixture(){
 const cert={projectId,ownerUid,rulesHash:hash,hostingHash:hash,writerAuditHash:hash,allWritesReviewed:true,backupRestoreEpochReviewed:true,serialAllocationReviewed:true};
 const docs=new Map([['advancePermanentDeleteControl/state',{projectId,epoch:2,locked:false,migrationReady:true,activationCertificate:cert}],['advancePermanentDeleteEpoch/state',{projectId,epoch:2,locked:false}],['advanceStaffRegistry/identity',{ids:{O1:'EMP1'},nextEmp:2,nextRole:{A:1,T:1,E:1}}]]);
 for(const p of ['A','T','E','EMP','AC','ST','TV','PV','AV','V'])docs.set('advancePermanentDeleteSerials/'+p,{projectId,next:3,released:[]});
 const deployment={projectId,ownerUid,rulesHash:hash,hostingHash:hash,writerAuditHash:hash,checkedAt:now};
 const retention={projectId,bucketCount:0,storageEmpty:true,managedBackupsAbsent:true,backupCount:0,scheduleCount:0,pitrEnabled:false};
 const verify=createProductionReadinessVerifier({db:{projectId,doc:p=>p,getAll:async(...p)=>p.map(name=>({exists:docs.has(name),data:()=>docs.get(name)}))},projectId,ownerUid,clock:()=>now,readDeploymentProof:async()=>deployment,inspectRetention:async()=>retention});
 return {verify,docs,deployment,retention};
}
test('complete exact school certificate can be verified read-only',async()=>{const f=fixture();assert.equal((await f.verify()).epoch,2)});
test('dormant or stale/changed cloud proof can never authorize production execution',async()=>{
 for(const change of [f=>f.docs.delete('advancePermanentDeleteControl/state'),f=>f.docs.get('advancePermanentDeleteEpoch/state').epoch++,f=>f.deployment.rulesHash='b'.repeat(64),f=>f.deployment.checkedAt=0,f=>f.retention.bucketCount=1,f=>f.docs.get('advancePermanentDeleteSerials/EMP').released=[1]]){const f=fixture();change(f);await assert.rejects(f.verify())}
});
test('operation lock is bound to exact active fingerprint and epoch',async()=>{
 const f=fixture();Object.assign(f.docs.get('advancePermanentDeleteControl/state'),{locked:true,operationId:'op',fingerprint:hash});f.docs.get('advancePermanentDeleteEpoch/state').locked=true;
 await assert.rejects(f.verify());await assert.rejects(f.verify({operationId:'wrong',fingerprint:hash,epoch:2}));assert.equal((await f.verify({operationId:'op',fingerprint:hash,epoch:2})).locked,true);
});
