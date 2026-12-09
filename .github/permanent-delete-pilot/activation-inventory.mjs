/** Read all allocation sources under temporary migration fence; no writes or raw logs. */
import {loadWorkspace} from './firebase-inspector.mjs';
import {assertProject} from './project-scope.mjs';
const valid=/^(?:EMP|AC|ST|TV|PV|AV|[ATEV])[1-9]\d{0,8}(?:-[FM])?$/;
const role=/^(?:O1|[ATE][1-9]\d{0,8})$/;
const emp=/^EMP[1-9]\d{0,8}$/;
const int=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000000;
export async function scanActivationInventory({db,auth,projectId,ownerUid}){
 assertProject(projectId);
 if(projectId!=='toss-school-seventeen'||db.projectId&&db.projectId!==projectId||auth.app?.options?.projectId!==projectId)throw Error('School-bound inventory required.');
 const loaded=await loadWorkspace(db,ownerUid),w=loaded.workspace;
 const owner=await auth.getUser(ownerUid);if(owner.disabled||owner.uid!==ownerUid)throw Error('Owner identity not verified');
 async function records(root){
  const rows=await db.collection(root).listDocuments();
  if(rows.length>4000)throw Error('Bounded allocator inventory exceeded');
  const result=[];
  for(let i=0;i<rows.length;i+=40){
   const batch=await db.getAll(...rows.slice(i,i+40));
   for(const s of batch)if(s.exists)result.push([s.id,s.data()]);
  }
  return result;
 }
 const [accounts,routes,visitors,counters,registrySnap]=await Promise.all([
  records('advanceSparkAccounts'),records('advanceSparkRoutes'),records('advanceVisitorProfiles'),records('advanceVisitorCounters'),db.doc('advanceStaffRegistry/identity').get()]);
 const family=w.academic?.familyRegistry||{},staff=w.employeeDirectory?.records||{},staffEntries=Object.entries(staff);
 const empIds=staffEntries.map(([,r])=>r?.employeeId).filter(x=>emp.test(x||''));
 const requiredStaffMissing=staffEntries.filter(([id,r])=>!role.test(id)||!emp.test(r?.employeeId||'')).length;
 const staffOwnerPresent=staff.O1?.employeeId==='EMP1';
 const accountIds=accounts.map(([id])=>id.toUpperCase()),visitorIds=visitors.map(([id])=>id.toUpperCase());
 const rootIds=[...Object.keys(family.parents||{}),...Object.keys(family.students||{}),...staffEntries.map(([id])=>id)];
 const malformed=[...rootIds,...accountIds,...visitorIds].filter(id=>id!=='O1'&&!valid.test(id)&&!/^V[A-F0-9]{20}$/.test(id)).length;
 const knownUids=new Set([ownerUid]),knownAliases=new Set();
 for(const [,v] of [...accounts,...visitors,...routes]){
  if(typeof v.uid==='string'&&v.uid)knownUids.add(v.uid);
  if(typeof v.alias==='string'&&v.alias)knownAliases.add(v.alias);
  if(Array.isArray(v.retiredAliases))for(const a of v.retiredAliases)if(typeof a==='string')knownAliases.add(a);
 }
 let authCount=0,unmapped=0,authInventory='complete',pageToken;
 try{
  for(let i=0;i<20;i++){
   const r=await auth.listUsers(1000,pageToken);
   for(const u of r.users){
    authCount++;
    if(!knownUids.has(u.uid)&&!(u.email&&knownAliases.has(u.email)))unmapped++;
   }
   pageToken=r.pageToken;if(!pageToken)break;
  }
  if(pageToken)authInventory='bounded-incomplete';
 }catch{authInventory='unavailable'}
 const historical=new Set(),chunks=await loaded.ref.collection('chunks').listDocuments();
 if(chunks.length>4000)throw Error('Historical chunk inventory exceeds cap');
 for(let i=0;i<chunks.length;i+=12){
  const batch=await db.getAll(...chunks.slice(i,i+12),{fieldMask:['content']});
  for(const s of batch){
   if(!s.exists||typeof s.data().content!=='string')continue;
   const text=s.data().content;
   for(const m of text.matchAll(/(?:^|[^A-Z0-9])((?:EMP|AC|ST|TV|PV|AV|[ATEV])[1-9]\d{0,8})(?=$|[^0-9A-Z])/g))historical.add(m[1]);
  }
 }

 if(authInventory!=='complete'||unmapped||malformed||!int(family.nextAccount)||!int(family.nextAdmission)||registrySnap.exists||empIds.length!==new Set(empIds).size)throw Error('Incomplete initial allocation inventory.');
 // Every school root is scanned for historical serial tokens. Missing or
 // malformed chunks are not silently ignored. No data leaves the process.
 let scanned=0;
 function collect(v){
  if(typeof v==='string')for(const m of v.matchAll(/(?:^|[^A-Z0-9])((?:EMP|AC|ST|TV|PV|AV|[ATEV])[1-9]\d{0,8})(?=$|[^0-9A-Z])/g))historical.add(m[1]);
  else if(Array.isArray(v))for(const q of v)collect(q);
  else if(v&&Object.getPrototypeOf(v)===Object.prototype)for(const [k,q] of Object.entries(v)){collect(k);collect(q)}
 }
 async function walk(col){
  const refs=await col.listDocuments();
  if(scanned+refs.length>4000)throw Error('Historical allocator inventory exceeds cap.');
  scanned+=refs.length;
  for(let i=0;i<refs.length;i+=12){
   const batch=refs.slice(i,i+12);
   const [snaps,children]=await Promise.all([db.getAll(...batch),Promise.all(batch.map(r=>r.listCollections()))]);
   for(let j=0;j<batch.length;j++){
    const s=snaps[j];if(s.exists){collect(s.ref.path);const d=s.data();if(col.id==='chunks'&&col.path.startsWith(loaded.ref.path+'/')&&typeof d.content!=='string')throw Error('Invalid historical chunk');collect(d);}
    for(const child of children[j])await walk(child);
   }
  }
 }
 for(const col of await db.listCollections())await walk(col);
 const after=await loadWorkspace(db,ownerUid);
 if(after.revision!==loaded.revision||after.manifestHash!==loaded.manifestHash)throw Error('Workspace changed while fenced.');
 return {expectedRevision:loaded.revision,expectedHash:loaded.manifestHash,historicalIds:[...historical],accountIds,visitorIds,visitorCounters:Object.fromEntries(counters),inventoryVerified:true,counts:{staff:staffEntries.length,accounts:accounts.length,visitors:visitors.length,authCount,scanned}};
}
