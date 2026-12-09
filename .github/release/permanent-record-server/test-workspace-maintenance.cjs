'use strict';
const assert=require('node:assert/strict');
const {createHash,randomUUID}=require('node:crypto');
const {encodeWorkspace,createWorkspaceMaintenance}=require('./workspace-maintenance.cjs');
const {readWorkspace}=require('./firebase-preview.cjs');
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
const owner='owner-test',project='school-test',operation=randomUUID(),root='advanceOwnerWorkspace/'+owner,control='advancePermanentDeleteControl/state';
const sample=()=>({academic:{familyRegistry:{parents:{AC1:{name:'Removed'},AC2:{name:'Retained'}},students:{ST1:{account:'AC1'},ST2:{account:'AC2'}}},sessions:[{id:'2026',familyAccounts:{AC1:{},AC2:{}},familyEnrollments:{ST1:{account:'AC1'},ST2:{account:'AC2'}}}],archivedSessions:[{id:'2023',familyAccounts:{AC1:{},AC2:{}},familyEnrollments:{ST1:{account:'AC1'},ST2:{account:'AC2'}}}]}});
function harness(snapshot){
 const rows=new Map(),writeLog=[];
 const ref=path=>({path,id:path.split('/').at(-1),get:async()=>read(path),collection:name=>({listDocuments:async()=>[...rows.keys()].filter(p=>p.startsWith(path+'/'+name+'/')&&p.split('/').length===4).map(ref)}),listCollections:async()=>[]});
 const read=path=>({exists:rows.has(path),data:()=>structuredClone(rows.get(path))});
 const original=encodeWorkspace(snapshot,7,0);rows.set(root,original.manifest);
 for(const [id,content] of original.chunks)rows.set(root+'/chunks/'+id,{content});
 const abandoned='g'+'a'.repeat(32)+'-0',other='advanceOwnerWorkspace/other/chunks/'+abandoned;
 rows.set(root+'/chunks/'+abandoned,{content:'old version'});rows.set(other,{content:'unrelated school'});
 rows.set(control,{projectId:project,ownerUid:owner,operation,recordId:'AC1',phase:'active',gcApproved:true});
 const db={projectId:project,doc:ref,runTransaction:async fn=>{
  const pending=[];let written=false;
  const tx={get:async r=>{assert(!written,'reads precede writes');return read(r.path)},create:(r,d)=>{written=true;assert(!rows.has(r.path));pending.push([r.path,d])},set:(r,d)=>{written=true;pending.push([r.path,d])},delete:r=>{written=true;pending.push([r.path,undefined])}};
  const result=await fn(tx);for(const [p,d] of pending){writeLog.push(p);if(d===undefined)rows.delete(p);else rows.set(p,d)}return result;
 }};
 let certified=true;
 const maintenance=createWorkspaceMaintenance({db,projectId:project,ownerUid:owner,serverTimestamp:()=>1,certifyFence:async()=>certified});
 const request={operation,recordId:'AC1',expectedRevision:7,expectedHash:original.textHash};
 return {db,rows,other,abandoned,maintenance,request,writeLog,setCertified:v=>certified=v};
}
(async()=>{
 for(const large of [false,true]){
  const snapshot=sample();if(large)snapshot.other='😀'.repeat(400000);
  const h=harness(snapshot);
  assert.equal(!!h.rows.get(root).chunkIds,large);
  h.setCertified(false);await assert.rejects(h.maintenance.rewrite(h.request),/not certified/);h.setCertified(true);
  await assert.rejects(h.maintenance.rewrite({...h.request,operation:randomUUID()}),/fence missing/);
  await assert.rejects(h.maintenance.rewrite({...h.request,expectedRevision:6}),/changed/);
  await assert.rejects(h.maintenance.rewrite({...h.request,expectedHash:'0'.repeat(64)}),/changed/);
  await assert.rejects(h.maintenance.rewrite({...h.request,recordId:'O1'}));
  assert.equal(h.writeLog.length,0);
  const result=await h.maintenance.rewrite(h.request);
  const after=await readWorkspace(h.db,owner);
  assert.equal(after.revision,8);assert.equal(after.textHash,result.textHash);
  assert(!after.data.academic.familyRegistry.parents.AC1);
  assert(!after.data.academic.archivedSessions[0].familyEnrollments.ST1);
  assert.deepEqual(after.data.academic.archivedSessions[0].familyAccounts.AC2,{});
  assert.equal(after.data.other,snapshot.other);
  const live=h.rows.get(root).chunkIds||[];
  const purgeArgs={operation,recordId:'AC1',revision:8,textHash:result.textHash};
  h.rows.get(control).gcApproved=false;
  await assert.rejects(h.maintenance.purge(purgeArgs),/fence missing/);
  h.rows.get(control).gcApproved=true;
  const bad=root+'/chunks/unrecognized';h.rows.set(bad,{content:'unknown'});
  await assert.rejects(h.maintenance.purge(purgeArgs),/Unreviewed/);h.rows.delete(bad);
  const result2=await h.maintenance.purge(purgeArgs);
  assert(result2.verified&&result2.removed>=1);
  assert(!h.rows.has(root+'/chunks/'+h.abandoned));assert(h.rows.has(h.other));
  for(const id of live)assert(h.rows.has(root+'/chunks/'+id));
  assert.equal((await readWorkspace(h.db,owner)).textHash,result.textHash);
 }
 assert.throws(()=>createWorkspaceMaintenance({db:{projectId:'another-school'},projectId:project,ownerUid:owner,serverTimestamp:()=>0,certifyFence:()=>true}),/isolation/);
 console.log('PASS inline and multibyte chunk rewrite, historical family removal, unrelated records preserved, verified obsolete-generation purge, stale hash/revision/fence and school isolation.');
})().catch(e=>{console.error(e);process.exitCode=1});
