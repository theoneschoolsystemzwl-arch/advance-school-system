'use strict';
const assert=require('node:assert/strict');
const {createHash,randomUUID}=require('node:crypto');
const {prepareCloudRecords,createCloudRecordMaintenance}=require('./cloud-record-maintenance.cjs');
const {PATH}=require('./maintenance-fence.cjs');
const projectId='school-test',ownerUid='owner',operation=randomUUID();
const version={seconds:123,nanoseconds:456};
const records=[
 {path:'advanceSparkAccounts/A1',data:{uid:'uid-1',alias:'a1@example.invalid'},updateTime:version},
 {path:'advanceSparkRoutes/A1',data:{alias:'a1@example.invalid'},updateTime:version},
 {path:'advanceFamilyMessages/AC1',data:{id:'AC1'},updateTime:version},
 {path:'advanceFamilyMessages/AC1/messages/m1',data:{id:'AC1'},updateTime:version},
 {path:'advanceSparkAccounts/A10',data:{uid:'uid-10',alias:'a10@example.invalid'},updateTime:version}
];
(async()=>{
 const cloudRecords=prepareCloudRecords(records,{linkedIds:['A1'],authIds:['A1']},ownerUid);
 assert.deepEqual(cloudRecords.map(x=>x.path),['advanceSparkAccounts/A1','advanceSparkRoutes/A1']);
 const family=prepareCloudRecords(records,{linkedIds:['AC1'],authIds:['AC1']},ownerUid);
 assert.equal(family.length,2);
 const plan={projectId,ownerUid,id:'AC1',linkedIds:['AC1'],complete:true,blockers:[],cloudRecords:family};
 const hash=createHash('sha256').update(JSON.stringify(plan)).digest('hex');
 const rows=new Map(records.map(r=>[r.path,r]));
 rows.set(PATH,{data:{projectId,ownerUid,phase:'active',operation,recordId:'AC1',planHash:hash,reservedIds:['AC1']}});
 const snapshot=p=>({exists:rows.has(p),data:()=>rows.get(p)?.data,updateTime:rows.get(p)?.updateTime});
 const direct=(prefix,depth)=>[...new Set([...rows.keys()].filter(p=>p.startsWith(prefix+'/')).map(p=>p.split('/').slice(0,depth).join('/')))];
 const ref=path=>({path,get:async()=>snapshot(path),listCollections:async()=>direct(path,path.split('/').length+1).map(p=>({listDocuments:async()=>direct(p,p.split('/').length+1).map(ref)}))});
 const deleted=[];
 const db={projectId,doc:ref,runTransaction:async fn=>{
  const pending=[];const result=await fn({get:async r=>snapshot(r.path),delete:r=>pending.push(r.path)});
  for(const p of pending){rows.delete(p);deleted.push(p)}return result;
 }};
 let certified=false;
 const adapter=createCloudRecordMaintenance({db,projectId,ownerUid,certifyFence:async()=>certified});
 await assert.rejects(adapter.remove(operation,plan),/not certified/);certified=true;
 await assert.rejects(adapter.remove(operation,{...plan,cloudRecords:[...plan.cloudRecords,{path:'advanceSparkAccounts/A10',version:'123:456'}]}),/lock missing/);
 const child='advanceFamilyMessages/AC1/messages/unplanned';rows.set(child,{data:{},updateTime:version});
 await assert.rejects(adapter.remove(operation,plan),/Unclassified/);rows.delete(child);assert.equal(deleted.length,0);
 const parent='advanceFamilyMessages/AC1';rows.set(parent,{data:{},updateTime:{seconds:123,nanoseconds:457}});
 await assert.rejects(adapter.remove(operation,plan),/changed/);assert.equal(deleted.length,0);
 rows.set(parent,{data:{},updateTime:version});
 const result=await adapter.remove(operation,plan);assert.equal(result.removed,2);
 assert.deepEqual(deleted,['advanceFamilyMessages/AC1/messages/m1',parent]);
 assert(rows.has('advanceSparkAccounts/A1')&&rows.has('advanceSparkAccounts/A10'));
 assert.equal((await adapter.remove(operation,plan)).removed,0);
 console.log('PASS confirmed cloud path deletion, precise version preconditions, omitted descendant blocking, child-first removal, replay and unrelated-account isolation.');
})().catch(e=>{console.error(e);process.exitCode=1});
