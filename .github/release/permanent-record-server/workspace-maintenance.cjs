'use strict';
// Server-only workspace rewrite primitive. Not exposed as an endpoint.
// The caller must establish a reviewed school-wide fence (including old clients),
// reserve all affected IDs and persist the operation before calling this adapter.
const {createHash}=require('node:crypto');
const {readWorkspace}=require('./firebase-preview.cjs');
const {prepareWorkspaceRemoval}=require('./workspace.cjs');
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
const CHUNK_SIZE=180000, MAX_CHUNKS=160;
const validChunk=/^g[a-f0-9]{32}-(0|[1-9][0-9]{0,2})$/;
const validOperation=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const fail=m=>{throw Error(m)};
const data=s=>s?.exists?s.data():null;
function encodeWorkspace(snapshot,revision,updatedAt){
 if(!Number.isSafeInteger(revision)||revision<1)fail('Invalid workspace revision');
 const text=JSON.stringify(snapshot),chunks=new Map();
 if(Buffer.byteLength(text,'utf8')<=700000)return {manifest:{snapshot:text,revision,updatedAt},chunks,textHash:hash(text)};
 const ids=[];let part='',count=0;
 const append=()=>{const id='g'+hash(part).slice(0,32)+'-0';
  if(chunks.has(id)&&chunks.get(id)!==part)fail('Workspace content collision');
  ids.push(id);chunks.set(id,part);part='';count=0;
  if(ids.length>MAX_CHUNKS)fail('Workspace exceeds supported chunk capacity');
 };
 // Iterate Unicode code points, not UTF-16 units; each chunk <=720000 UTF-8 bytes.
 for(const cp of text){part+=cp;if(++count===CHUNK_SIZE)append()}
 if(count)append();
 return {manifest:{format:3,chunkIds:ids,revision,updatedAt},chunks,textHash:hash(text)};
}
function createWorkspaceMaintenance({db,projectId,ownerUid,serverTimestamp,certifyFence,maxChunks=25000}){
 if(!db||!projectId||!ownerUid||ownerUid.includes('/')||typeof serverTimestamp!=='function'||typeof certifyFence!=='function')fail('Trusted school configuration required');
 if(db.projectId&&db.projectId!==projectId)fail('School isolation mismatch');
 const root=db.doc('advanceOwnerWorkspace/'+ownerUid),control=db.doc('advancePermanentDeleteControl/state');
 function verifyArgs(operation,expected){
  if(!validOperation.test(operation)||!Number.isSafeInteger(expected)||expected<1||expected>=Number.MAX_SAFE_INTEGER)fail('Invalid maintenance operation');
 }
 // Every write transaction verifies the live server-owned fence and current root revision.
 async function checked(tx,operation,expected,id){
  const lock=data(await tx.get(control)),manifest=data(await tx.get(root));
  if(!lock||lock.projectId!==projectId||lock.ownerUid!==ownerUid||lock.operation!==operation||lock.recordId!==id||lock.phase!=='active'||lock.gcApproved!==true)fail('Exclusive approved workspace fence missing');
  if(!manifest||manifest.revision!==expected)fail('Workspace revision conflict');
  return manifest;
 }
 async function gate(operation){
  if(await certifyFence(projectId,ownerUid,operation)!==true)fail('Deployed school write fence not certified');
 }
 async function rewrite({operation,expectedRevision,recordId,expectedHash,staffRegistry={}}){
  verifyArgs(operation,expectedRevision);await gate(operation);
  if(!/^[a-f0-9]{64}$/.test(expectedHash||''))fail('Confirmed workspace content hash required');
  const before=await readWorkspace(db,ownerUid);
  if(before.revision!==expectedRevision||before.textHash!==expectedHash)fail('Confirmed workspace changed');
  const removal=prepareWorkspaceRemoval(before.data,recordId,staffRegistry);
  if(removal.blockers.length||!removal.changed||removal.linkedIds.includes('EMP1')||removal.linkedIds.includes('O1'))fail('Workspace removal not safe');
  const next=encodeWorkspace(removal.snapshot,expectedRevision+1,serverTimestamp());
  for(const [id,content] of next.chunks){
   await db.runTransaction(async tx=>{
    await checked(tx,operation,expectedRevision,removal.id);
    const ref=db.doc(root.path+'/chunks/'+id),stored=data(await tx.get(ref));
    if(stored){if(stored.content!==content)fail('Existing workspace chunk mismatch')}
    else tx.create(ref,{content,createdAt:serverTimestamp()});
   });
  }
  await db.runTransaction(async tx=>{
   await checked(tx,operation,expectedRevision,removal.id);
   for(const [id,content] of next.chunks){
    const existing=data(await tx.get(db.doc(root.path+'/chunks/'+id)));
    if(existing?.content!==content)fail('Staged workspace chunk missing or corrupt');
   }
   tx.set(root,next.manifest);
  });
  const verified=await readWorkspace(db,ownerUid);
  if(verified.revision!==expectedRevision+1||verified.textHash!==next.textHash)fail('Published workspace verification failed');
  return {recordId:removal.id,revision:verified.revision,textHash:verified.textHash,changes:removal.changes.length};
 }
 // Removing obsolete chunk generations is separately approved, only under the same
 // fence. This never touches current chunks or formal archived sessions in the snapshot.
 async function purge({operation,revision,recordId,textHash}){
  verifyArgs(operation,revision);await gate(operation);
  const verified=await readWorkspace(db,ownerUid);
  if(verified.revision!==revision||verified.textHash!==textHash)fail('Published workspace not verified');
  const refs=await root.collection('chunks').listDocuments();
  if(refs.length>maxChunks)fail('Workspace chunk inventory exceeds limit');
  // Reject unknown shapes before any purge, including orphaned descendant collections.
  for(const ref of refs){
   if(!ref.path.startsWith(root.path+'/chunks/')||ref.path.split('/').length!==4||!validChunk.test(ref.id)|| (await ref.listCollections()).length)fail('Unreviewed workspace chunk shape');
  }
  let removed=0;
  for(const ref of refs){
   const deleted=await db.runTransaction(async tx=>{
    const manifest=await checked(tx,operation,revision,recordId);
    const live=typeof manifest.snapshot==='string'?[]:manifest.format===3?manifest.chunkIds:null;
    if(!Array.isArray(live))fail('Unsupported published manifest');
    if(live.includes(ref.id))return false;
    if(!(await tx.get(ref)).exists)return false;
    tx.delete(ref);return true;
   });
   if(deleted)removed++;
  }
  const after=await readWorkspace(db,ownerUid);
  if(after.revision!==revision||after.textHash!==textHash)fail('Workspace integrity changed during purge');
  const manifest=data(await root.get()),live=new Set(manifest.chunkIds||[]);
  for(const ref of await root.collection('chunks').listDocuments())if(!live.has(ref.id))fail('Obsolete workspace chunks remain');
  return {removed,verified:true};
 }
 return {rewrite,purge};
}
module.exports={encodeWorkspace,createWorkspaceMaintenance};
