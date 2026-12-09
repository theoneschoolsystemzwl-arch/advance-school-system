/** Actual school-local read-only ID migration inventory. Aggregate counts only.
 * No ID, alias, UID, personal data, credential, or document body logged.
 * No allocator state initialized; historical and client-path proof is separate.
 */
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {loadWorkspace} from './firebase-inspector.mjs';
import {assertProject} from './project-scope.mjs';
import {stageAllocatorMigration} from './allocator-migration.mjs';
import {planLegacyStaffMigration} from './legacy-staff-migration.mjs';
const projectId=process.env.GOOGLE_CLOUD_PROJECT,ownerUid=process.env.TOSS_OWNER_UID;
assertProject(projectId);if(!ownerUid||ownerUid.includes('/'))throw Error('School-local Owner required.');
const app=initializeApp({projectId,credential:applicationDefault()});
const valid=/^(?:EMP|AC|ST|TV|PV|AV|[ATEV])[1-9]\d{0,8}(?:-[FM])?$/;
const role=/^(?:O1|[ATE][1-9]\d{0,8})$/;
const emp=/^EMP[1-9]\d{0,8}$/;
const int=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000000;
try{
 const db=getFirestore(app),auth=getAuth(app),loaded=await loadWorkspace(db,ownerUid),w=loaded.workspace;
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
 let migrationStatus='requires verified existing counters',legacyMappingsPlanned=null;
 if(int(family.nextAccount)&&int(family.nextAdmission)&&!malformed){
  try{
   let candidate=w,registry=registrySnap.exists?registrySnap.data():null;
   if(!registry){
    const legacy=planLegacyStaffMigration({projectId,workspace:w,historicalIds:[...historical],accountIds});
    candidate=legacy.workspace;registry=legacy.registry;legacyMappingsPlanned=legacy.newMappingCount;
   }
   const plan=stageAllocatorMigration({projectId,workspace:candidate,registry,visitorCounters:Object.fromEntries(counters),accountIds,visitorIds,extraHistoricalIds:[...historical]});
   if(Object.keys(plan.pools).length===10&&Object.values(plan.pools).every(x=>x.released.length===0))migrationStatus='candidate generated; no writes';
  }catch{migrationStatus='review required; no writes'}
 }
 console.log('School allocator preflight:',JSON.stringify({staffCount:staffEntries.length,staffMissingIdentityCount:requiredStaffMissing,duplicateEmployeeIdCount:empIds.length-new Set(empIds).size,ownerEmployeeIdentityPresent:staffOwnerPresent,staffRegistryPresent:registrySnap.exists,
  parentCounterPresent:int(family.nextAccount),studentCounterPresent:int(family.nextAdmission),accountDocumentCount:accounts.length,routeDocumentCount:routes.length,visitorDocumentCount:visitors.length,visitorCounterCount:counters.length,malformedIdCount:malformed,
  historicalChunkCount:chunks.length,historicalSerialTokenCount:historical.size,authInventory,authCount:authInventory==='complete'?authCount:null,unmappedAuthCount:authInventory==='complete'?unmapped:null,legacyMappingsPlanned,migrationStatus}));
}catch{console.error('School allocation preflight failed closed; no changes.');process.exitCode=1}
finally{await deleteApp(app)}
