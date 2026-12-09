/** Workspace mutation primitives under an already established server write
 * fence. The caller is responsible for a reviewed deletion plan. This module
 * preserves active data, verifies a revision and content-addressed manifest,
 * and never guesses which historical chunks may be deleted.
 */
import { createHash } from 'node:crypto';
import { assertProject } from './project-scope.mjs';
import { loadWorkspace } from './firebase-inspector.mjs';
const hash=data=>createHash('sha256').update(data).digest('hex');
const fail=msg=>{throw Error(msg)};
const MAX_BYTES=180000*4, MAX_CHUNKS=160;
function partsFor(snapshot){
 const text=JSON.stringify(snapshot),bytes=Buffer.byteLength(text);
 if(bytes<=700000)return {snapshot:text,parts:[]};
 // Split by Unicode code points, never in the middle of a surrogate pair;
 // use byte limits to stay inside the existing Firestore chunk constraints.
 const parts=[];let value='',size=0;
 for(const cp of text){
  const n=Buffer.byteLength(cp);
  if(size+n>MAX_BYTES){parts.push(value);value='';size=0;}
  value+=cp;size+=n;
 }
 if(value)parts.push(value);
 if(parts.length>MAX_CHUNKS)fail('Workspace chunk limit exceeded.');
 return {parts:parts.map(content=>({id:'g'+hash(content).slice(0,32)+'-0',content}))};
}
export function createWorkspaceStore({db,projectId,ownerUid,timestamp}){
 assertProject(projectId);
 if(!db||!ownerUid||ownerUid.includes('/')||db.projectId&&db.projectId!==projectId||typeof timestamp!=='function')fail('Invalid project workspace adapter.');
 const root=db.doc('advanceOwnerWorkspace/'+ownerUid),control=db.doc('advancePermanentDeleteControl/state');
 const validFence=(s,lock)=>s?.projectId===projectId&&s.locked===true&&s.operationId===lock.operationId&&s.fingerprint===lock.fingerprint&&s.epoch===lock.epoch;
 async function commitWorkspace(lock,{expectedRevision,workspace,expectedHash}){
  if(lock.projectId!==projectId||lock.revision!==expectedRevision||!workspace||typeof workspace!=='object'||!/^([a-f0-9]{64})$/.test(expectedHash||''))fail('Invalid workspace commit request.');
  const prior=await loadWorkspace(db,ownerUid);
  if(prior.revision!==expectedRevision||prior.manifestHash!==expectedHash)fail('Workspace changed before commit.');
  const plan=partsFor(workspace);
  // Create content-addressed chunks only through a fence-checked transaction.
  // In case of failure, the unchanged manifest remains valid.
  for(const p of new Map(plan.parts.map(p=>[p.id,p])).values()){
   await db.runTransaction(async tx=>{
    const ref=root.collection('chunks').doc(p.id);
    const [state,existing]=await Promise.all([tx.get(control),tx.get(ref)]);
    if(!validFence(state.data(),lock))fail('Workspace write fence lost.');
    if(existing.exists){if(existing.data().content!==p.content)fail('Chunk hash collision.');return;}
    tx.create(ref,{content:p.content,createdAt:timestamp()});
   });
  }
  await db.runTransaction(async tx=>{
   const [state,current]=await Promise.all([tx.get(control),tx.get(root)]);
   if(!validFence(state.data(),lock)||current.data()?.revision!==expectedRevision||String(current.updateTime?.seconds)+':'+String(current.updateTime?.nanoseconds)!==prior.updateTime)fail('Workspace revision or fence changed.');
   const payload=plan.snapshot!==undefined?{snapshot:plan.snapshot}:{format:3,chunkIds:plan.parts.map(p=>p.id)};
   const metadata={...current.data()};
   for(const k of ['snapshot','format','chunkIds','generation','chunkCount','revision','updatedAt'])delete metadata[k];
   tx.set(root,{...metadata,...payload,revision:expectedRevision+1,updatedAt:timestamp()});
  });
  const after=await loadWorkspace(db,ownerUid);
  if(after.revision!==expectedRevision+1||after.manifestHash!==hash(JSON.stringify(workspace)))fail('Committed workspace cannot be verified.');
  return {revision:after.revision,activeChunks:after.activeChunks};
 }
 async function purgeReviewedChunks(lock,reviewed){
  if(lock.projectId!==projectId||!Array.isArray(reviewed)||reviewed.some(x=>!/^g[a-f0-9]{32}-[0-9]{1,3}$/.test(x.id)||!/^[a-f0-9]{64}$/.test(x.hash)))fail('Reviewed historical chunk evidence required.');
  if(new Set(reviewed.map(x=>x.id)).size!==reviewed.length)fail('Duplicate historical chunk evidence.');
  const current=await loadWorkspace(db,ownerUid);
  if(current.revision!==lock.revision+1||reviewed.some(record=>current.activeChunks.includes(record.id)))fail('Cannot purge a live or unverified chunk.');
  // Verify the fixed manifest once, then use its exact update time inside
  // every transaction. Reloading the whole workspace for each of hundreds
  // of obsolete chunks makes a fenced operation unnecessarily slow.
  for(let start=0;start<reviewed.length;start+=10){
   const batch=reviewed.slice(start,start+10);
   await db.runTransaction(async tx=>{
    const refs=batch.map(record=>root.collection('chunks').doc(record.id));
    const [state,manifest,...snapshots]=await Promise.all([tx.get(control),tx.get(root),...refs.map(ref=>tx.get(ref))]);
    if(!validFence(state.data(),lock)||manifest.data()?.revision!==current.revision||String(manifest.updateTime?.seconds)+':'+String(manifest.updateTime?.nanoseconds)!==current.updateTime)fail('Historical cleanup fence changed.');
    for(let i=0;i<batch.length;i++){
     const snapshot=snapshots[i],record=batch[i];
     if(!snapshot.exists)continue;
     if(typeof snapshot.data().content!=='string'||hash(snapshot.data().content)!==record.hash)fail('Historical chunk changed after review.');
    }
    for(let i=0;i<batch.length;i++)if(snapshots[i].exists)tx.delete(refs[i]);
   });
  }
 }
 return Object.freeze({commitWorkspace,purgeReviewedChunks});
}
