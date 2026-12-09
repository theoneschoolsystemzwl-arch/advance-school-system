'use strict';
// Explicit, preconditioned deletion of server-classified Firestore documents.
// Never exposed to browser requests; does not use recursiveDelete or wildcards.
const {createHash}=require('node:crypto');
const {planCloudDocuments}=require('./cloud-plan.cjs');
const {PATH}=require('./maintenance-fence.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const data=s=>s?.exists?s.data():null;
const fail=m=>{throw Error(m)};
const operationPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const allowedRoot=new Set(['advanceSparkAccounts','advanceSparkRoutes','advanceRoleAuthority','advanceRolePanels','advanceClassGrants','advanceTeacherPunches','advanceTeacherBasicProfiles','advanceFamilyDashboards','advanceFamilyMessages','advanceFamilyProfileEdits','advanceDiaryFamilies','advanceEmploymentPrivate','advanceAnnualIncentive','advanceSalaryAssessments','advanceMonthlyPayPolicies','advanceVisitorProfiles','advanceVisitorLogins','advanceAdminBindings','advanceTeacherBindings','advanceDiaryIdentity','advanceDiaryTeacherBindings','advanceVisitorUids','advanceTeacherAgreementPrivate','advanceTeacherPayroll','advanceStaffPayroll']);
function version(timestamp){
 if(!timestamp||!Number.isSafeInteger(timestamp.seconds)||!Number.isInteger(timestamp.nanoseconds)||timestamp.nanoseconds<0||timestamp.nanoseconds>=1000000000)fail('Missing precise document version');
 return timestamp.seconds+':'+timestamp.nanoseconds;
}
function validPath(path){
 const p=typeof path==='string'?path.split('/'):[];
 return p.length>=2&&p.length%2===0&&p.length<=20&&p.every(x=>x&&x!=='.'&&x!=='..')&&allowedRoot.has(p[0]);
}
// Complete inventory comes from trusted Firestore scanning; use the established
// ownership classifier, not human-entered document paths or arbitrary field matches.
function prepareCloudRecords(documents,workspace,ownerUid){
 const c=planCloudDocuments(documents,workspace,ownerUid);
 if(c.blockers.length||c.historical.length)fail('Cloud ownership or historical UID needs review');
 const rows=new Map(documents.map(d=>[d.path,d]));
 if(rows.size!==documents.length)fail('Duplicate cloud inventory');
 return c.paths.map(path=>{
  if(!validPath(path)||!rows.has(path))fail('Unsupported classified document');
  return {path,version:version(rows.get(path).updateTime)};
 });
}
function createCloudRecordMaintenance({db,projectId,ownerUid,certifyFence}){
 if(!db||!projectId||!ownerUid||typeof certifyFence!=='function')fail('Trusted cloud configuration required');
 if(db.projectId&&db.projectId!==projectId)fail('School isolation mismatch');
 const control=db.doc(PATH);
 async function checkLock(tx,plan,operation){
  const lock=data(await tx.get(control));
  if(!lock||lock.projectId!==projectId||lock.ownerUid!==ownerUid||lock.phase!=='active'||lock.operation!==operation||lock.recordId!==plan.id||lock.planHash!==hash(plan)||JSON.stringify(lock.reservedIds)!==JSON.stringify([...plan.linkedIds].sort()))fail('Confirmed cloud deletion lock missing');
 }
 async function remove(operation,plan){
  if(!operationPattern.test(operation)||plan?.projectId!==projectId||plan.ownerUid!==ownerUid||plan.complete!==true||plan.blockers?.length||!Array.isArray(plan.cloudRecords)||plan.cloudRecords.length>25000||!Array.isArray(plan.linkedIds)||!plan.linkedIds.includes(plan.id)||plan.linkedIds.includes('EMP1')||plan.linkedIds.includes('O1'))fail('Incomplete school-scoped cloud plan');
  if(await certifyFence(projectId,ownerUid,operation)!==true)fail('Deployed school write fence not certified');
  const paths=new Set();
  for(const r of plan.cloudRecords){
   if(!validPath(r.path)||typeof r.version!=='string'||!/^\d+:\d+$/.test(r.version)||paths.has(r.path))fail('Invalid classified cloud record');
   paths.add(r.path);
  }
  // Full preflight first. Reject concurrent changes, missing subcollection coverage,
  // and unverified descendants before mutating the first document.
  await db.runTransaction(async tx=>checkLock(tx,plan,operation));
  let reviewed=new Set();
  async function reviewChildren(ref){
   if(reviewed.has(ref.path))return;
   if(reviewed.size>=25000||ref.path.split('/').length>20)fail('Cloud descendant review exceeds limit');
   reviewed.add(ref.path);
   for(const col of await ref.listCollections()){
    for(const child of await col.listDocuments()){
     const observed=await child.get();
     if(observed.exists&&!paths.has(child.path))fail('Unclassified descendant of confirmed record');
     await reviewChildren(child);
    }
   }
  }
  const ordered=[...plan.cloudRecords].sort((a,b)=>b.path.split('/').length-a.path.split('/').length||a.path.localeCompare(b.path));
  for(const r of ordered){
   const ref=db.doc(r.path),s=await ref.get();
   if(s.exists&&version(s.updateTime)!==r.version)fail('Confirmed cloud document changed');
   await reviewChildren(ref);
  }
  let removed=0;
  for(const r of ordered){
   const done=await db.runTransaction(async tx=>{
    await checkLock(tx,plan,operation);
    const ref=db.doc(r.path),s=await tx.get(ref);
    if(!s.exists)return false;
    if(version(s.updateTime)!==r.version)fail('Cloud document changed during deletion');
    tx.delete(ref);return true;
   });
   if(done)removed++;
  }
  reviewed=new Set();
  for(const r of ordered){
   const ref=db.doc(r.path);
   if((await ref.get()).exists)fail('Cloud record still present');
   await reviewChildren(ref);
  }
  return {removed,verified:true};
 }
 return {remove};
}
module.exports={prepareCloudRecords,createCloudRecordMaintenance};
