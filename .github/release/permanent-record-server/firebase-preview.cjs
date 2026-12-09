'use strict';
const {createHash}=require('node:crypto');
const {prepareWorkspaceRemoval}=require('./workspace.cjs');
const {planCloudDocuments,resolveAuthIdentities,inspectHistoricalAuth}=require('./cloud-plan.cjs');
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
const snapData=s=>s?.exists?s.data():null;
async function readWorkspace(db,ownerUid){
 const ref=db.doc('advanceOwnerWorkspace/'+ownerUid),s=await ref.get(),d=snapData(s);
 if(!d||!Number.isSafeInteger(d.revision)||d.revision<1)throw Error('No verified workspace revision');
 let text;
 if(typeof d.snapshot==='string')text=d.snapshot;
 else{
  let ids;
  if(d.format===2&&/^g[a-f0-9]{32}$/.test(d.generation||'')&&Number.isSafeInteger(d.chunkCount)&&d.chunkCount>0&&d.chunkCount<=600){
   ids=Array.from({length:d.chunkCount},(_,i)=>d.generation+'-'+i);
  }else if(d.format===3&&Array.isArray(d.chunkIds)&&d.chunkIds.length>0&&d.chunkIds.length<=600&&d.chunkIds.every(x=>typeof x==='string'&&/^g[a-f0-9]{32}-0$/.test(x)))ids=d.chunkIds;
  else throw Error('Unsupported workspace manifest');
  const contents=new Map();
  for(const id of new Set(ids)){
   const c=snapData(await db.doc(ref.path+'/chunks/'+id).get());
   if(typeof c?.content!=='string')throw Error('Incomplete workspace');
   if(d.format===3&&'g'+hash(c.content).slice(0,32)+'-0'!==id)throw Error('Workspace chunk integrity mismatch');
   contents.set(id,c.content);
  }
  text=ids.map(id=>contents.get(id)).join('');
 }
 const data=JSON.parse(text);if(!data||Array.isArray(data)||typeof data!=='object')throw Error('Malformed workspace');
 return {ref,revision:d.revision,data,textHash:hash(text)};
}
// Enumerate direct documents and orphaned subcollections. Never silently truncate.
async function scanSchoolDocuments(db,{max=25000}={}){
 const documents=[],seen=new Set();let scanned=0;
 async function scanCollection(collection){
  for(const ref of await collection.listDocuments()){
   if(seen.has(ref.path))continue;seen.add(ref.path);
   if(++scanned>max)throw Error('School inventory exceeds reviewed scan limit. No deletion planned.');
   // Workspace chunks are read through the verified manifest. Old chunks are separately fenced for purge.
   if(ref.path.startsWith('advanceOwnerWorkspace/')&&ref.path.split('/').length===2)continue;
   const snapshot=await ref.get();
   if(snapshot.exists)documents.push({path:ref.path,data:snapshot.data(),updateTime:snapshot.updateTime});
   for(const child of await ref.listCollections())await scanCollection(child);
  }
 }
 for(const collection of await db.listCollections())await scanCollection(collection);
 return documents;
}
function createFirebasePreview({db,auth,projectId,ownerUid,limit=25000}){
 if(!db||!auth||!projectId||!ownerUid)throw Error('School-local Admin SDK configuration required');
 return async (requestedProject,id)=>{
  if(requestedProject!==projectId)throw Error('School isolation mismatch');
  const before=await readWorkspace(db,ownerUid),documents=await scanSchoolDocuments(db,{max:limit});
  const staff=documents.find(x=>x.path==='advanceStaffRegistry/identity')?.data?.ids||{};
  const workspace=prepareWorkspaceRemoval(before.data,id,staff),cloud=planCloudDocuments(documents,workspace,ownerUid);
  const proved=await resolveAuthIdentities(auth,cloud.identities,ownerUid);
  const historical=await inspectHistoricalAuth(auth,cloud.historical,ownerUid);
  const after=await before.ref.get();
  if(!after.exists||after.data().revision!==before.revision)throw Error('School workspace changed during scan. Retry.');
  const blockers=[...workspace.blockers,...cloud.blockers,
   ...(historical.active?['Historical Authentication accounts still exist and require ownership verification before deletion.']:[]),
   'Historical alias inventory, storage ownership, old chunks, write fence, and safe ID allocation have not yet been certified for this deployment.'];
  // Production must remain fail-closed until complete-path coverage and fence certification.
  // Return no PII, raw data, aliases, or client-selectable deletion paths.
  return {id:workspace.id,ownerUid,projectId,revision:before.revision,linkedIds:workspace.linkedIds,uids:proved.map(x=>x.uid).sort(),exists:workspace.changed||cloud.paths.length>0,counts:{workspaceLocations:workspace.changes.length,cloudDocuments:cloud.paths.length,authAccounts:proved.length,historicalAuthAccounts:historical.active,historicalAuthMissing:historical.missing,sessions:workspace.affected.length},blockers,complete:false};
 };
}
module.exports={readWorkspace,scanSchoolDocuments,createFirebasePreview};
