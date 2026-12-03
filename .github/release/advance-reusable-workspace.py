"""Patch the reviewed production bootstrap, retaining legacy read compatibility."""
from pathlib import Path
import sys
p=Path(sys.argv[1] if len(sys.argv)>1 else 'bootstrap.js')
s=p.read_text()
def once(a,b):
    global s
    assert s.count(a)==1,(a[:100],s.count(a))
    s=s.replace(a,b,1)
once("let lastSaved=null,lastFailure=null;", "let lastSaved=null,lastFailure=null;\nlet confirmedChunkContents=new Map();")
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
async function workspaceContentId(content){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(content));
 return 'g'+Array.from(new Uint8Array(digest).subarray(0,16),x=>x.toString(16).padStart(2,'0')).join('')+'-0';
}
function workspaceChunkRef(f,id){return f.db.doc(database(f),'advanceOwnerWorkspace',OWNER_UID,'chunks',id)}
async function readWorkspaceChunks(f,d){
 if(d.format===2){
  if(!/^g[a-f0-9]{32}$/.test(d.generation)||!Number.isSafeInteger(d.chunkCount)||d.chunkCount<1||d.chunkCount>MAX_CHUNKS)throw Error('Invalid cloud manifest. No data changed.');
  let parts=[];for(let start=0;start<d.chunkCount;start+=12){const group=await Promise.all(Array.from({length:Math.min(12,d.chunkCount-start)},(_,i)=>f.db.getDocFromServer(chunkRef(f,d.generation,start+i))));for(const p of group){if(!p.exists()||typeof p.data().content!=='string')throw Error('Cloud record incomplete. Retry; no data changed.');parts.push(p.data().content)}}
  confirmedChunkContents=new Map();return parts.join('');
 }
 if(d.format!==3||!Array.isArray(d.chunkIds)||d.chunkIds.length<1||d.chunkIds.length>MAX_CHUNKS||!d.chunkIds.every(id=>typeof id==='string'&&/^g[a-f0-9]{32}-0$/.test(id)))throw Error('Invalid cloud manifest. No data changed.');
 const unique=[...new Set(d.chunkIds)],contents=new Map();
 for(let start=0;start<unique.length;start+=12)await Promise.all(unique.slice(start,start+12).map(async id=>{
  const p=await f.db.getDocFromServer(workspaceChunkRef(f,id));
  const value=p.exists()?p.data().content:null;
  if(typeof value!=='string'||await workspaceContentId(value)!==id)throw Error('Cloud record incomplete or invalid. No data changed.');
  contents.set(id,value);
 }));
 confirmedChunkContents=contents;
 return d.chunkIds.map(id=>contents.get(id)).join('');
}
async function prepareWorkspaceChunks(f,snapshot){
 const parts=reusableWorkspaceParts(snapshot);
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
 rev=expected+1;lastSaved=snapshot;confirmedChunkContents=nextChunks;
}'''
s=s[:i]+new+s[j:]
# Clear in-memory reuse evidence on loading a different workspace / inline revision.
once("let data=null,loadedSnapshot=null;if(d){","let data=null,loadedSnapshot=null;confirmedChunkContents=new Map();if(d){")
p.write_text(s)
