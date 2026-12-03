"""Patch the reviewed production bootstrap, retaining legacy read compatibility."""
from pathlib import Path
import sys
p=Path(sys.argv[1] if len(sys.argv)>1 else 'bootstrap.js')
s=p.read_text()
def once(a,b):
    global s
    assert s.count(a)==1,(a[:100],s.count(a))
    s=s.replace(a,b,1)
once("let lastSaved=null,lastFailure=null;", "let lastSaved=null,lastFailure=null;\nlet confirmedChunkContents=new Map(),confirmedChunkIds=[];")
old="else{if(d.format!==2||!/^g[a-f0-9]{32}$/.test(d.generation)||!Number.isSafeInteger(d.chunkCount)||d.chunkCount<1||d.chunkCount>MAX_CHUNKS)throw Error('Invalid cloud manifest. No data changed.');let parts=[];for(let start=0;start<d.chunkCount;start+=12){const group=await Promise.all(Array.from({length:Math.min(12,d.chunkCount-start)},(_,i)=>f.db.getDocFromServer(chunkRef(f,d.generation,start+i))));for(const p of group){if(!p.exists()||typeof p.data().content!=='string')throw Error('Cloud record incomplete. Retry; no data changed.');parts.push(p.data().content)}}text=parts.join('')}"
once(old,"else{text=await readWorkspaceChunks(f,d)}")
# There is no incompatible rewrite at login. Legacy records are still read with the same checks.
i=s.index("async function saveCloud(snapshot){")
j=s.index("\n",i)
old=s[i:j]
assert "const generation='g'" in old and "actual!==expected" in old
new=r'''// Content-defined immutable chunks remain stable when a record is inserted or
// edited. Only changed chunks are written; a revision-checked manifest publishes
// the entire new snapshot atomically. Old chunks are never deleted.
function reusableWorkspaceParts(snapshot){
 const parts=[];let start=0,count=0,hash=0;
 for(let i=0;i<snapshot.length;){
  const code=snapshot.codePointAt(i);i+=code>0xFFFF?2:1;count++;
  hash=((hash<<1)+Math.imul((code^0x9e3779b9)>>>0,0x85ebca6b))>>>0;
  if(count>=CHUNK_SIZE||(count>=90000&&(hash&65535)===0)){parts.push(snapshot.slice(start,i));start=i;count=0;hash=0}
 }
 if(start<snapshot.length)parts.push(snapshot.slice(start));
 // Preserve the previous maximum capacity even if content-defined cuts create too many parts.
 return parts.length>MAX_CHUNKS?splitCloudSnapshot(snapshot,CHUNK_SIZE):parts;
}
// Preserve confirmed boundaries around a localized edit instead of allowing
// a small insertion to shift subsequent chunks. Both plans use format 3.
function chooseWorkspaceParts(snapshot){
 const normal=reusableWorkspaceParts(snapshot);
 if(typeof lastSaved!=='string'||!confirmedChunkIds.length)return normal;
 const prior=confirmedChunkIds.map(id=>confirmedChunkContents.get(id));
 if(prior.some(x=>typeof x!=='string')||prior.reduce((n,x)=>n+x.length,0)!==lastSaved.length)return normal;
 let prefix=0,suffix=0,limit=Math.min(lastSaved.length,snapshot.length);
 while(prefix<limit&&lastSaved.charCodeAt(prefix)===snapshot.charCodeAt(prefix))prefix++;
 while(suffix<limit-prefix&&lastSaved.charCodeAt(lastSaved.length-1-suffix)===snapshot.charCodeAt(snapshot.length-1-suffix))suffix++;
 let first=0,left=0,last=prior.length,right=0;
 while(first<prior.length&&left+prior[first].length<=prefix)left+=prior[first++].length;
 while(last>first&&right+prior[last-1].length<=suffix)right+=prior[--last].length;
 // Boundaries originate in valid Unicode chunks and never cut a surrogate pair.
 const middle=snapshot.slice(left,snapshot.length-right);
 const localized=prior.slice(0,first).concat(middle?reusableWorkspaceParts(middle):[],prior.slice(last));
 if(!localized.length||localized.length>MAX_CHUNKS||localized.join('')!==snapshot)return normal;
 const cached=new Set(confirmedChunkContents.values());
 const missing=parts=>[...new Set(parts)].filter(x=>!cached.has(x)).length;
 // Do not fragment the manifest merely to break even on writes.
 // Limit growth to at most one additional chunk per edit.
 return localized.length<=normal.length+1&&missing(localized)<missing(normal)?localized:normal;
}
async function workspaceContentId(content){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content));
 return 'g'+Array.from(new Uint8Array(digest).subarray(0,16),x=>x.toString(16).padStart(2,'0')).join('')+'-0';
}
function workspaceChunkRef(f,id){return f.db.doc(database(f),'advanceOwnerWorkspace',OWNER_UID,'chunks',id)}
async function readWorkspaceChunks(f,d){
 if(d.format===2){
  if(!/^g[a-f0-9]{32}$/.test(d.generation)||!Number.isSafeInteger(d.chunkCount)||d.chunkCount<1||d.chunkCount>MAX_CHUNKS)throw Error('Invalid cloud manifest. No data changed.');
  let parts=[];for(let start=0;start<d.chunkCount;start+=12){const group=await Promise.all(Array.from({length:Math.min(12,d.chunkCount-start)},(_,i)=>f.db.getDocFromServer(chunkRef(f,d.generation,start+i))));for(const p of group){if(!p.exists()||typeof p.data().content!=='string')throw Error('Cloud record incomplete. Retry; no data changed.');parts.push(p.data().content)}}
  confirmedChunkContents=new Map();confirmedChunkIds=[];return parts.join('');
 }
 if(d.format!==3||!Array.isArray(d.chunkIds)||d.chunkIds.length<1||d.chunkIds.length>MAX_CHUNKS||!d.chunkIds.every(id=>typeof id==='string'&&/^g[a-f0-9]{32}-0$/.test(id)))throw Error('Invalid cloud manifest. No data changed.');
 const unique=[...new Set(d.chunkIds)],contents=new Map();
 for(let start=0;start<unique.length;start+=12)await Promise.all(unique.slice(start,start+12).map(async id=>{
  const p=await f.db.getDocFromServer(workspaceChunkRef(f,id));
  const value=p.exists()?p.data().content:null;
  if(typeof value!=='string'||await workspaceContentId(value)!==id)throw Error('Cloud record incomplete or invalid. No data changed.');
  contents.set(id,value);
 }));
 confirmedChunkContents=contents;confirmedChunkIds=d.chunkIds.slice();
 return d.chunkIds.map(id=>contents.get(id)).join('');
}
async function prepareWorkspaceChunks(f,snapshot){
 const parts=chooseWorkspaceParts(snapshot);
 if(parts.length<1||parts.length>MAX_CHUNKS)throw Error('Workspace capacity exceeded. No data overwritten; contact support.');
 const ids=await Promise.all(parts.map(workspaceContentId)),next=new Map();
 for(let i=0;i<ids.length;i++){
  if(next.has(ids[i])&&next.get(ids[i])!==parts[i])throw Error('Chunk integrity mismatch. No data changed.');
  next.set(ids[i],parts[i]);
 }
 const missing=[...next].filter(([id,content])=>confirmedChunkContents.get(id)!==content);
 // Atomic get-or-create per missing part handles concurrent saves and retries.
 for(let i=0;i<missing.length;i+=8){
  await Promise.all(missing.slice(i,i+8).map(([id,content])=>f.db.runTransaction(database(f),async tx=>{
   const r=workspaceChunkRef(f,id),old=await tx.get(r);
   if(old.exists()){if(old.data().content!==content)throw Error('Chunk integrity mismatch. No data changed.');return}
   tx.set(r,{content,createdAt:f.db.serverTimestamp()});
  })));
 }
 return {ids,next};
}
async function saveCloud(snapshot){
 const f=cloud;
 if(!f||!f.authentication.currentUser||(mode==='owner'&&f.authentication.currentUser.uid!==OWNER_UID)||!['owner','admin'].includes(mode))throw Error('Workspace session expired');
 if(snapshot===lastSaved)return;
 const expected=rev,db=database(f);let payload,nextChunks=new Map();
 if(snapshot.length<=700000&&new TextEncoder().encode(snapshot).length<=700000){
  payload={snapshot,revision:expected+1,updatedAt:f.db.serverTimestamp()};
 }else{
  const plan=await prepareWorkspaceChunks(f,snapshot);nextChunks=plan.next;
  payload={format:3,chunkIds:plan.ids,revision:expected+1,updatedAt:f.db.serverTimestamp()};
 }
 await f.db.runTransaction(db,async tx=>{
  const current=await tx.get(f.ref),actual=current.exists()?current.data().revision:0;
  if(actual!==expected)throw Error('Workspace changed on another device. Preserve your unsaved changes and reload.');
  tx.set(f.ref,payload);
 });
 rev=expected+1;lastSaved=snapshot;confirmedChunkContents=nextChunks;confirmedChunkIds=payload.chunkIds||[];
}'''
s=s[:i]+new+s[j:]
# Clear in-memory reuse evidence on loading a different workspace / inline revision.
once("let data=null,loadedSnapshot=null;if(d){","let data=null,loadedSnapshot=null;confirmedChunkContents=new Map();confirmedChunkIds=[];if(d){")
# Authenticate and check the root before redirecting, but do not load all chunks
# twice (the actual dashboard loads and validates the entire snapshot after reload).
once("await loadCloud(f);sessionStorage.removeItem('advance-enter-demo-once')",
     "await verifyWorkspaceLogin(f);sessionStorage.removeItem('advance-enter-demo-once')")
once("async function loadCloud(f,member=null){", """async function verifyWorkspaceLogin(f){
 const user=f.authentication.currentUser;
 if(!user||user.uid!==OWNER_UID)throw Error('This account is not authorized for the school workspace.');
 const root=await f.db.getDocFromServer(f.ref);
 if(!root.exists()&&localStorage.getItem(VAULT))throw Error('Existing encrypted Owner data must be migrated before creating a cloud workspace. No data was changed.');
 if(root.exists()&&(!Number.isSafeInteger(root.data().revision)||root.data().revision<1))throw Error('Invalid cloud revision. No data changed.');
}
async function loadCloud(f,member=null){""")
# Local diagnostics only: do not add Firestore documents, listeners or requests.
once("async function verifyWorkspaceLogin(f){", """// BEGIN WORKSPACE USAGE (no extra cloud calls)
let usageMemory=null;
const usageKey='advance-workspace-usage-v1:'+config.projectId;
function workspaceUsageDay(now=new Date()){
 const fields=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=k=>fields.find(x=>x.type===k).value;
 return get('year')+'-'+get('month')+'-'+get('day');
}
function workspaceUsageState(){
 const day=workspaceUsageDay();
 let stored=null;
 try{stored=JSON.parse(sessionStorage.getItem(usageKey)||'null')}catch{}
 const valid=v=>v&&v.day===day&&Number.isSafeInteger(v.reads)&&v.reads>=0&&Number.isSafeInteger(v.writes)&&v.writes>=0&&(v.bytes===null||(Number.isSafeInteger(v.bytes)&&v.bytes>=0));
 return valid(usageMemory)?usageMemory:valid(stored)?stored:{day,reads:0,writes:0,bytes:null};
}
function recordWorkspaceUsage(reads=0,writes=0,snapshot=null){
 try{
  const state=workspaceUsageState();
  usageMemory={...state,reads:state.reads+reads,writes:state.writes+writes,bytes:snapshot===null?state.bytes:new TextEncoder().encode(snapshot).length};
  try{sessionStorage.setItem(usageKey,JSON.stringify(usageMemory))}catch{}
 }catch{} // diagnostics must never block a save or sign-in
}
async function countedWorkspaceRead(f,ref){
 const doc=await f.db.getDocFromServer(ref);recordWorkspaceUsage(1);return doc;
}
window.AdvanceWorkspaceUsage=()=>{try{return {...workspaceUsageState(),projectId:config.projectId}}catch{return null}};
// END WORKSPACE USAGE
async function verifyWorkspaceLogin(f){""")
once("const root=await f.db.getDocFromServer(f.ref);","const root=await countedWorkspaceRead(f,f.ref);")
once("const snap=await f.db.getDocFromServer(f.ref);","const snap=await countedWorkspaceRead(f,f.ref);")
once("loadedSnapshot=text;data=JSON.parse(text);","loadedSnapshot=text;data=JSON.parse(text);")
once("rev=d?d.revision:0;lastSaved=loadedSnapshot;","recordWorkspaceUsage(0,0,loadedSnapshot);rev=d?d.revision:0;lastSaved=loadedSnapshot;")
once("f.db.getDocFromServer(chunkRef(f,d.generation,start+i))","countedWorkspaceRead(f,chunkRef(f,d.generation,start+i))")
once("f.db.getDocFromServer(workspaceChunkRef(f,id))","countedWorkspaceRead(f,workspaceChunkRef(f,id))")
once("const r=workspaceChunkRef(f,id),old=await tx.get(r);","const r=workspaceChunkRef(f,id),old=await tx.get(r);recordWorkspaceUsage(1);")
once("throw Error('Chunk integrity mismatch. No data changed.');return}","throw Error('Chunk integrity mismatch. No data changed.');return false}")
once("tx.set(r,{content,createdAt:f.db.serverTimestamp()});\n  })));","tx.set(r,{content,createdAt:f.db.serverTimestamp()});return true;\n  }).then(created=>{if(created)recordWorkspaceUsage(0,1)})));")
once("const current=await tx.get(f.ref),actual=current.exists()?current.data().revision:0;","const current=await tx.get(f.ref),actual=current.exists()?current.data().revision:0;recordWorkspaceUsage(1);")
once("rev=expected+1;lastSaved=snapshot;","recordWorkspaceUsage(0,1,snapshot);rev=expected+1;lastSaved=snapshot;")
# The backup API exposes only the authenticated owner's confirmed workspace.
# All real restores use the existing revision-checked save transaction.
once("function persist(snapshot){","function persist(snapshot){if(backupRestoreLock)throw Error('Recovery in progress; reload after recovery.');")
once("function script(src){", """// BEGIN WORKSPACE BACKUP API
let backupRestoreLock=false,backupRestoreComplete=false;
function backupOwner(){
 if(mode!=='owner'||!cloud||cloud.authentication.currentUser?.uid!==OWNER_UID)throw Error('Only the authenticated school owner can use backup and recovery.');
 return cloud;
}
function backupScope(){backupOwner();return {projectId:config.projectId,ownerUid:OWNER_UID}}
function validateBackupSnapshot(snapshot){
 if(typeof snapshot!=='string'||!snapshot.length||snapshot.length>MAX_CHUNKS*CHUNK_SIZE*2)throw Error('Invalid workspace backup size.');
 const data=JSON.parse(snapshot);
 if(!data||typeof data!=='object'||Array.isArray(data)||!data.school||typeof data.school!=='object'||Array.isArray(data.school))throw Error('Invalid school workspace backup.');
 for(const key of ['banners','codes','users','requests','terms','exams','holidays'])if(key in data&&!Array.isArray(data[key]))throw Error('Invalid school record structure.');
 if(reusableWorkspaceParts(snapshot).length>MAX_CHUNKS)throw Error('Workspace backup exceeds supported capacity.');
 return true;
}
async function captureBackup(){
 const f=backupOwner();if(backupRestoreLock)throw Error('Recovery in progress.');
 await flush();backupOwner();
 const snapshot=lastSaved,revision=rev;
 if(typeof snapshot!=='string'||!Number.isSafeInteger(revision)||revision<1)throw Error('No saved workspace is available. Save school data first.');
 const root=await countedWorkspaceRead(f,f.ref);
 backupOwner();
 if(pending||failed||rev!==revision||lastSaved!==snapshot||!root.exists()||root.data().revision!==revision)throw Error('Workspace changed or is not saved. Reload before backup.');
 validateBackupSnapshot(snapshot);
 return {...backupScope(),revision,snapshot,createdAt:new Date().toISOString()};
}
async function restoreBackup(candidate,expectedRevision){
 backupOwner();if(backupRestoreLock)throw Error('Recovery already in progress.');
 if(!candidate||candidate.projectId!==config.projectId||candidate.ownerUid!==OWNER_UID)throw Error('Backup belongs to a different school.');
 validateBackupSnapshot(candidate.snapshot);
 if(!Number.isSafeInteger(expectedRevision)||expectedRevision<1)throw Error('Current safety backup required.');
 backupRestoreLock=true;
 try{
  await flush();backupOwner();
  if(pending||failed||rev!==expectedRevision)throw Error('Workspace changed since safety backup. Reload and create a new safety backup.');
  const root=await countedWorkspaceRead(cloud,cloud.ref);backupOwner();
  if(!root.exists()||root.data().revision!==expectedRevision)throw Error('Workspace changed since safety backup. Reload and create a new safety backup.');
  await saveCloud(candidate.snapshot);
  // Do not allow any stale in-memory application state to save after recovery.
  backupRestoreComplete=true;return {revision:rev};
 }catch(error){backupRestoreLock=false;throw error}
}
window.AdvanceWorkspaceBackup=Object.freeze({scope:backupScope,capture:captureBackup,restore:restoreBackup});
// END WORKSPACE BACKUP API
function script(src){""")
once("window.AdvanceUpdateReady=async()=>{await flush();","window.AdvanceUpdateReady=async()=>{if(backupRestoreLock)throw Error('Recovery in progress; reload after recovery.');await flush();")
once("&&(pending||failed)){e.preventDefault();", "&&(pending||failed||(backupRestoreLock&&!backupRestoreComplete))){e.preventDefault();")
p.write_text(s)
