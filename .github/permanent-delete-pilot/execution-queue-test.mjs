import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateConfirmation} from './execution-queue.mjs';
const projectId='toss-school-seventeen',ownerUid='synthetic-owner',requestId='12345678-1234-1234-1234-123456789abc',now=10000000;
const timestamp=n=>({toMillis:()=>n});
const d={projectId,ownerUid,previewId:requestId,id:'A1',role:'Admin',cascadeChildren:false,fingerprint:'a'.repeat(64),confirmation:'DELETE A1',status:'execute-requested',createdAt:timestamp(now-1000)};
const p={projectId,ownerUid,id:'A1',role:'Admin',cascadeChildren:false,status:'preview-ready',finishedAt:timestamp(now-2000),result:{projectId,id:'A1',role:'Admin',executionEnabled:true,fingerprint:d.fingerprint,blockers:[]}};
const verify=(a=d,b=p,c={})=>validateConfirmation(a,b,{projectId,ownerUid,requestId,now,...c});
test('exact fresh Owner confirmation binds target generation and receipt',()=>assert.equal(verify().queueReceiptId,requestId));
test('forged, changed, protected and expired confirmations fail closed',()=>{
 for(const extra of [{ownerUid:'other'},{projectId:'toss-school-one'},{fingerprint:'b'.repeat(64)},{cascadeChildren:true},{id:'O1'},{confirmation:'DELETE A10'},{createdAt:timestamp(now-31*60000)},{extra:true},{previewId:'other'}])assert.throws(()=>verify({...d,...extra}));
 for(const extra of [{executionEnabled:false},{blockers:['unsafe']},{fingerprint:'b'.repeat(64)}])assert.throws(()=>verify(d,{...p,result:{...p.result,...extra}}));
 assert.throws(()=>verify(d,{...p,finishedAt:timestamp(now-46*60000)}));
});
