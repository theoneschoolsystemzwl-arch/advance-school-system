'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {createStorageMaintenance}=require('./storage-maintenance.cjs');
const projectId='toss-school-seventeen',ownerUid='owner-synthetic',bucketName=projectId+'.firebasestorage.app',operation='12345678-1234-1234-1234-123456789abc';
function harness(){
 let rows=[{bucket:bucketName,name:'family/AC1/avatar',generation:'9223372036854775808',metageneration:'2',retentionBlocked:false,softDeleted:false,owner:'AC1'},{bucket:bucketName,name:'family/AC1/avatar',generation:'9',metageneration:'1',retentionBlocked:false,softDeleted:false,owner:'AC1'},{bucket:bucketName,name:'family/AC10/avatar',generation:'10',metageneration:'1',retentionBlocked:false,softDeleted:false,owner:'AC10'}],lock=null,enabled=true,complete=true,softDeleteEnabled=false,refuse=false,calls=[];
 const db={projectId,doc:()=>({get:async()=>({exists:!!lock,data:()=>lock})})};
 const s=createStorageMaintenance({db,projectId,ownerUid,bucketName,certifyFence:async()=>enabled,inventory:async()=>({projectId,bucketName,complete,allGenerations:true,softDeletedChecked:true,softDeleteEnabled,objects:structuredClone(rows)}),classify:async(o,p)=>o.owner===p.id?'target':o.owner==='AC10'?'unrelated':'unresolved',deleteExact:async o=>{calls.push(o);assert.equal(o.generation,o.ifGenerationMatch);assert.equal(typeof o.generation,'string');const i=rows.findIndex(x=>x.name===o.name&&x.generation===o.generation&&x.metageneration===o.ifMetagenerationMatch);assert(i>=0);if(!refuse)rows.splice(i,1)}});
 const plan={projectId,ownerUid,id:'AC1',linkedIds:['AC1'],complete:true,blockers:[]};
 const bind=()=>{lock={projectId,ownerUid,operation,phase:'active',recordId:plan.id,planHash:createHash('sha256').update(JSON.stringify(plan)).digest('hex'),reservedIds:['AC1']}};
 return {s,plan,bind,calls,rows:()=>rows,disable:()=>enabled=false,incomplete:()=>complete=false,soft:()=>softDeleteEnabled=true,refuse:()=>refuse=true};
}
(async()=>{
 const h=harness();h.plan.storageObjects=await h.s.prepare(h.plan);h.bind();assert.equal(h.plan.storageObjects.length,2);assert.deepEqual(await h.s.remove({operation,plan:h.plan}),{verified:true});assert.equal(h.rows().length,1);assert.equal(h.rows()[0].owner,'AC10');assert.equal(h.calls.length,2);await h.s.remove({operation,plan:h.plan});assert.equal(h.calls.length,2);
 for(const change of [h=>h.rows()[0].generation='123',h=>h.rows()[0].metageneration='99',h=>h.rows()[0].owner='unknown',h=>h.rows()[0].owner='AC10',h=>h.rows()[0].retentionBlocked=true,h=>h.rows()[0].softDeleted=true,h=>h.rows()[0].bucket='other-school.firebasestorage.app',h=>h.disable(),h=>h.incomplete(),h=>h.soft()]){const n=harness();n.plan.storageObjects=await n.s.prepare(n.plan);n.bind();change(n);await assert.rejects(n.s.remove({operation,plan:n.plan}));assert.equal(n.calls.length,0)}
 const b=harness();b.plan.storageObjects=await b.s.prepare(b.plan);b.bind();b.refuse();await assert.rejects(b.s.remove({operation,plan:b.plan}),/not verified/);assert.equal(b.rows().length,3);
 console.log('PASS school-local storage generations, complete inventory, exact owner classification, retention and soft-delete blockers, generation/metadata preconditions, retry, absence verification, and AC1/AC10 isolation.');
})().catch(e=>{console.error(e);process.exitCode=1});
