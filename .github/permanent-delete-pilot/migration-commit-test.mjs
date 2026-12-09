import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {stageInitialMigration} from './migration-commit.mjs';
const projectId='toss-school-seventeen',ownerUid='synthetic-owner';
const workspace={employeeDirectory:{records:{A1:{role:'Admin',id:'A1'},T1:{role:'Teacher',id:'T1'}}},academic:{familyRegistry:{parents:{},students:{},nextAccount:1,nextAdmission:1},sessions:[],archivedSessions:[]},unrelated:{keep:'unchanged'}};
const root='advanceOwnerWorkspace/'+ownerUid;
const registry='advanceStaffRegistry/identity';
const source={snapshot:JSON.stringify(workspace),revision:1,extra:'preserve'};
const hash=createHash('sha256').update(source.snapshot).digest('hex');
function fixture({race=false,pool=false}={}){
 const data=new Map([[root,source]]);let clock=1;
 if(pool)data.set('advancePermanentDeleteSerials/A',{projectId,next:99,released:[]});
 const ref=path=>({path,collection:n=>({doc:id=>ref(path+'/'+n+'/'+id)}),get:async()=>snap(path)});
 const snap=path=>({exists:data.has(path),data:()=>data.get(path),updateTime:{seconds:clock,nanoseconds:0}});
 const db={projectId,doc:ref,async runTransaction(fn){
  if(race){data.set(root,{...source,revision:2});clock++;}
  const writes=[];await fn({get:async r=>snap(r.path),create:(r,v)=>{if(data.has(r.path))throw Error('exists');writes.push([r.path,v]);},set:(r,v)=>writes.push([r.path,v])});
  for(const [p,v] of writes)data.set(p,v);clock++;
 }};
 return {db,data};
}
function run(db,opts={}){return stageInitialMigration({db,projectId,ownerUid,historicalIds:['A10','EMP20'],accountIds:['A1','T1'],visitorIds:[],visitorCounters:{},timestamp:()=>0,expectedRevision:1,expectedHash:hash,inventoryVerified:true,...opts});}
test('dry run has no writes; atomic migration preserves every unrelated field and seeds only empty release pools',async()=>{
 const {db,data}=fixture();
 assert.equal((await run(db)).status,'candidate');assert.equal(data.size,1);
 const r=await run(db,{commit:true});assert.equal(r.status,'prepared-inactive');assert.equal(r.mapped,2);assert.equal(r.pools,10);
 const next=JSON.parse(data.get(root).snapshot);
 assert.deepEqual(next.unrelated,workspace.unrelated);assert.deepEqual(next.academic,workspace.academic);assert.equal(data.get(root).extra,'preserve');
 assert.equal(next.employeeDirectory.records.A1.employeeId,'EMP21');assert.equal(next.employeeDirectory.records.T1.employeeId,'EMP22');
 assert.equal(data.get(registry).ids.O1,'EMP1');
 assert.equal(data.get('advancePermanentDeleteSerials/A').next,11);
 assert.equal(data.get('advancePermanentDeleteControl/state'),undefined);assert.equal(data.get('advancePermanentDeleteEpoch/state'),undefined);
 for(const [p,v] of data)if(p.startsWith('advancePermanentDeleteSerials/'))assert.deepEqual(v.released,[]);
 await assert.rejects(run(db,{commit:true}),/changed/);
});
test('revision race, existing pool or absent evidence cannot partially commit',async()=>{
 for(const flags of [{race:true},{pool:true}]){const {db,data}=fixture(flags);await assert.rejects(run(db,{commit:true}),/precondition/);assert.equal(data.has(registry),false);}
 const {db,data}=fixture();await assert.rejects(run(db,{inventoryVerified:false,commit:true}),/Verified/);assert.equal(data.size,1);
});
