/* Three-way merge against the last local view, never blindly overwrite a newer workspace. */
function advanceWorkspaceMerge(base,local,remote,path=[]){
 const eq=syllabusEqual,obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 if(eq(local,base))return remote;
 if(eq(remote,base)||eq(local,remote))return local;
 const conflict=()=>{const e=Error('The same record was changed on another device. Your edits are preserved. Review the latest record before saving again.');e.code='workspace-conflict';e.recordPath=path.join(' / ');throw e};
 // A financial month is one transaction, not an arbitrary collection of independent fields.
 if(path.length>=2&&['feeLedgerMonths','feeLedgerLocks'].includes(path.at(-2)))return conflict();
 if([base,local,remote].every(obj)){
  if(path.at(-2)==='familyAccounts'){
   const financial=v=>['feeLedgerMonths','feeLedgerPayments','feeLedgerLocks','feeLedgerLockAudit'].map(k=>v[k]);
   const [b,l,r]=[base,local,remote].map(financial);
   if(!eq(b,l)&&!eq(b,r)&&!eq(l,r))return conflict();
  }
  const out={};for(const k of new Set([...Object.keys(remote),...Object.keys(local),...Object.keys(base)])){
   const v=advanceWorkspaceMerge(base[k],local[k],remote[k],[...path,k]);
   if(v!==undefined)Object.defineProperty(out,k,{value:v,enumerable:true,writable:true,configurable:true});
  }return out;
 }
 if(base===undefined&&obj(local)&&obj(remote)){
  // Newly created keyed rows with the same identifier are not independently mergeable.
  if(['parents','students','familyAccounts','familyEnrollments'].includes(path.at(-2)))return conflict();
  return advanceWorkspaceMerge({},local,remote,path);
 }
 if(base===undefined&&Array.isArray(local)&&Array.isArray(remote))return advanceWorkspaceMerge([],local,remote,path);
 if([base,local,remote].every(Array.isArray)){
  const all=[base,local,remote];
  const key=['id','classId','number','ad','monthKey','date'].find(k=>all.every(a=>a.every(v=>obj(v)&&['string','number'].includes(typeof v[k])&&String(v[k]))&&new Set(a.map(v=>String(v[k]))).size===a.length));
  if(key){
   const maps=all.map(a=>new Map(a.map(v=>[String(v[key]),v]))),out=[];
   const common=[...maps[0].keys()].filter(k=>maps[1].has(k)&&maps[2].has(k));
   const order=m=>[...m.keys()].filter(k=>common.includes(k));
   const lo=order(maps[1]),ro=order(maps[2]);
   if(!eq(common,lo)&&!eq(common,ro)&&!eq(lo,ro))return conflict();
   const first=!eq(common,lo)?maps[1]:maps[2],second=first===maps[1]?maps[2]:maps[1];
   for(const k of new Set([...first.keys(),...second.keys(),...maps[0].keys()])){
    // Two users independently creating the same ID need review, not a fabricated combined row.
    if(!maps[0].has(k)&&maps[1].has(k)&&maps[2].has(k)&&!eq(maps[1].get(k),maps[2].get(k)))return conflict();
    const v=advanceWorkspaceMerge(...maps.map(m=>m.get(k)),[...path,k]);if(v!==undefined)out.push(v);
   }return out;
  }
  if(['banners','slides'].includes(path.at(-1))&&base.length===local.length&&base.length===remote.length)return base.map((v,i)=>advanceWorkspaceMerge(v,local[i],remote[i],[...path,String(i)]));
 }
 // Only counters are monotone; fee totals and mark values are never summed or guessed.
 if(['nextAccount','nextAdmission'].includes(path.at(-1))&&[base,local,remote].every(Number.isSafeInteger))return Math.max(local,remote);
 return conflict();
}
function advanceWorkspaceTextMerge(base,local,remote){
 const b=base?JSON.parse(base):{},l=JSON.parse(local),r=remote?JSON.parse(remote):{},merged=advanceWorkspaceMerge(b,l,r);
 // A concurrent merge may introduce a cross-record collision that neither form saw.
 const pairs=data=>{
  const result=new Set(),sessions=data.academic?.sessions||[];
  for(let i=0;i<sessions.length;i++)for(let j=i+1;j<sessions.length;j++){
   const a=sessions[i],b=sessions[j];
   if(a.start&&a.end&&b.start&&b.end&&a.start<=b.end&&b.start<=a.end)result.add('session:'+JSON.stringify([String(a.id),String(b.id)].sort()));
  }
  for(const s of sessions){
   const seen=new Map();for(const [id,e] of Object.entries(s.familyEnrollments||{})){
    if(!e.classId||!(Number(e.roll)>0))continue;const k=JSON.stringify([e.classId,Number(e.roll)]);
    for(const prior of seen.get(k)||[])result.add('roll:'+JSON.stringify([s.id,k,...[id,prior].sort()]));
    seen.set(k,[...(seen.get(k)||[]),id]);
   }
  }return result;
 };
 const existing=new Set([...pairs(l),...pairs(r)]);
 if([...pairs(merged)].some(k=>!existing.has(k))){const e=Error('Two simultaneous entries would create overlapping sessions or duplicate roll numbers. Review the latest records before saving.');e.code='workspace-conflict';throw e;}
 return JSON.stringify(merged);
}
let advanceWorkspaceLiveCallback=null,advanceWorkspaceWatch=null;
function advanceWorkspaceNotify(){if(syllabusLocalBaseline===null||syllabusLocalBaseline===lastSaved)return;try{advanceWorkspaceLiveCallback?.()}catch(e){console.warn('Workspace display refresh pending',e)}}
async function advanceWorkspaceAccept(f,snap){
 if(!snap.exists())return false;
 const d=snap.data();if(!Number.isSafeInteger(d.revision)||d.revision<1)throw Error('Invalid workspace revision.');
 if(d.revision<=rev)return false;
 // Preserve the baseline even when the live server snapshot arrives before any local save.
 if(syllabusLocalBaseline===null)syllabusLocalBaseline=lastSaved??'{}';
 const fresh=typeof d.snapshot==='string'?d.snapshot:await readWorkspaceChunks(f,d);
 const parsed=JSON.parse(fresh);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Invalid school workspace.');
 if(typeof d.snapshot==='string'){confirmedChunkContents=new Map();confirmedChunkIds=[];}
 lastSaved=fresh;rev=d.revision;return true;
}
function advanceWorkspaceStart(callback){
 if(!cloud||!['owner','admin'].includes(mode)||advanceWorkspaceWatch)return;
 advanceWorkspaceLiveCallback=callback;
 const f=cloud;
 advanceWorkspaceWatch=f.db.onSnapshot(f.ref,{includeMetadataChanges:true},snap=>{
  if(snap.metadata.fromCache||snap.metadata.hasPendingWrites||backupRestoreLock)return;
  if(!snap.exists()||snap.data().revision<=rev)return;
  const task=queue.catch(()=>{}).then(async()=>{if(backupRestoreLock)return;if(await advanceWorkspaceAccept(f,snap))advanceWorkspaceNotify()});
  queue=task.catch(e=>{console.warn('Live update pending',e)});
 },e=>console.warn('Live workspace connection',e.code||e.message));
}
// Safe refresh of one clean local view. Dirty forms keep their original merge baseline.
function advanceWorkspaceView(local,apply){
 if(!lastSaved||pending||failed||backupRestoreLock)return false;
 const base=syllabusLocalBaseline??lastSaved;
 if(base===lastSaved)return true;
 try{const next=advanceWorkspaceTextMerge(base,local,lastSaved);apply(JSON.parse(next));syllabusLocalBaseline=lastSaved;return true;}catch(e){if(e.code==='workspace-conflict')return false;throw e;}
}

// A compact read-only preview of server changes while a local form remains open.
function advanceWorkspaceChanges(){
 const base=syllabusLocalBaseline;if(!base||!lastSaved||base===lastSaved)return [];
 const out=[],safe=v=>typeof v==='string'?(v.startsWith('data:')?'Updated file':v.slice(0,90)):String(v??'');
 const walk=(a,b,path)=>{
  if(out.length>=12||syllabusEqual(a,b)||path.some(k=>/password|token|secret|photo|image|logo|document|email|phone|alias|credential|pin|code|cnic|passport/i.test(k)))return;
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
   if(Array.isArray(a)&&Array.isArray(b)){
    const key=['id','classId','number','ad','monthKey','date'].find(k=>[a,b].every(list=>list.every(x=>x&&typeof x==='object'&&x[k]!==undefined)&&new Set(list.map(x=>String(x[k]))).size===list.length));
    if(key){const ma=new Map(a.map(x=>[String(x[key]),x])),mb=new Map(b.map(x=>[String(x[key]),x]));for(const k of new Set([...ma.keys(),...mb.keys()]))walk(ma.get(k),mb.get(k),[...path,k]);return;}
    out.push({field:path.slice(-4).join(' · '),value:'Updated list'});return;
   }
   if(!Array.isArray(a)&&!Array.isArray(b)){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],[...path,k]);return;}
  }
  if(b&&typeof b==='object')out.push({field:path.slice(-4).join(' · '),value:'New or updated record'});
  else if(b===undefined)out.push({field:path.slice(-4).join(' · '),value:'Removed'});
  else out.push({field:path.slice(-4).join(' · '),value:safe(b)});
 };walk(JSON.parse(base),JSON.parse(lastSaved),[]);return out;
}
