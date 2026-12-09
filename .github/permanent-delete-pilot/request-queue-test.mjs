import test from 'node:test';
import assert from 'node:assert/strict';
import {validateQueuedPreview,safePreview} from './request-queue.mjs';
const projectId='toss-school-seventeen',ownerUid='test-owner',now=Date.now();
const request={ownerUid,projectId,role:'Admin',id:'A1',cascadeChildren:false,status:'preview-requested',createdAt:{toMillis:()=>now-1000}};
const opts={projectId,ownerUid,now};
test('queue requires actual owner, exact school, fresh input, known target and schema',()=>{
 assert.deepEqual(validateQueuedPreview(request,opts),{projectId,role:'Admin',id:'A1',cascadeChildren:false});
 for(const r of [{...request,ownerUid:'other'},{...request,projectId:'toss-school-one'},{...request,id:'O1'},{...request,status:'confirmed'},{...request,cascadeChildren:true},{...request,createdAt:{toMillis:()=>now-90000000}},{...request,token:'secret'},{...request,paths:['arbitrary']}])
   assert.throws(()=>validateQueuedPreview(r,opts));
});
test('preview cannot expose workspace or enable execution even if adapter claims all coverage',()=>{
 const req=validateQueuedPreview(request,opts);
 const state={academic:{familyRegistry:{parents:{},students:{}},sessions:[]},employeeDirectory:{records:{A1:{role:'Admin',employeeId:'EMP2',name:'sensitive test name'}}}};
 const i={target:{id:'A1',role:'Admin',generation:'test'},ownerUid,workspace:state,revision:1,inventoryHash:'a'.repeat(64),coverage:Object.fromEntries(['workspace','legacyChunks','firestore','authentication','storage','cachesAndBackups','uidBindings','writeFence','serialAllocator'].map(k=>[k,true])),ambiguousReferences:0};
 const p=safePreview(i,req);
 assert.equal(p.executionEnabled,false);assert.equal(p.blockerCount,0);assert.ok(!JSON.stringify(p).includes('sensitive test name'));assert.deepEqual(p.serials,['A1','EMP2']);
 assert.throws(()=>safePreview({...i,target:{...i.target,uid:ownerUid}},req));
});
