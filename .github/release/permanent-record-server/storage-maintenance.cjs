'use strict';
// Server-only Storage maintenance. Inventory and classification must come from a
// project-scoped trusted adapter, never from a browser or a supplied path prefix.
const {createHash}=require('node:crypto');
const {PATH}=require('./maintenance-fence.cjs');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=m=>{throw Error(m)};
const decimal=x=>typeof x==='string'&&/^[1-9]\d{0,29}$/.test(x);
const operationPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function objectKey(o){return JSON.stringify([o.bucket,o.name,o.generation])}
function canonical(o,bucketName){
 if(!o||o.bucket!==bucketName||typeof o.name!=='string'||!o.name.length||Buffer.byteLength(o.name,'utf8')>1024||o.name.includes('\0')||!decimal(o.generation)||!decimal(o.metageneration))fail('Unverified storage object identity');
 return {bucket:o.bucket,name:o.name,generation:o.generation,metageneration:o.metageneration};
}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function ordered(xs){return [...xs].sort((a,b)=>objectKey(a).localeCompare(objectKey(b)))}
function createStorageMaintenance({db,projectId,ownerUid,bucketName,certifyFence,inventory,classify,deleteExact}){
 if(!db||!projectId||!ownerUid||typeof bucketName!=='string'||![projectId+'.appspot.com',projectId+'.firebasestorage.app'].includes(bucketName)||[certifyFence,inventory,classify,deleteExact].some(f=>typeof f!=='function'))fail('Trusted school-local storage configuration required');
 if(db.projectId&&db.projectId!==projectId)fail('School isolation mismatch');
 const control=db.doc(PATH);
 async function assertLock(operation,plan){
  if(!operationPattern.test(operation)||plan?.projectId!==projectId||plan.ownerUid!==ownerUid||plan.complete!==true||plan.blockers?.length||!Array.isArray(plan.linkedIds)||!plan.linkedIds.includes(plan.id)||plan.linkedIds.includes('O1')||plan.linkedIds.includes('EMP1'))fail('Incomplete storage plan');
  if(await certifyFence(projectId,ownerUid,operation)!==true)fail('Storage write fence not certified');
  const snapshot=await control.get(),lock=snapshot.exists?snapshot.data():null;
  if(!lock||lock.projectId!==projectId||lock.ownerUid!==ownerUid||lock.phase!=='active'||lock.operation!==operation||lock.recordId!==plan.id||lock.planHash!==digest(plan)||!same(lock.reservedIds,[...plan.linkedIds].sort()))fail('Storage operation lock missing');
 }
 async function scan(plan){
  const result=await inventory({projectId,bucketName});
  // Incomplete pagination or unverifiable retention/soft-delete status is a blocker.
  // The adapter must enumerate both live and historical generations. A versioned
  // bucket may be supported, but retained/soft-deleted objects must block ID release.
  if(!result||result.projectId!==projectId||result.bucketName!==bucketName||result.complete!==true||result.allGenerations!==true||result.softDeletedChecked!==true||!Array.isArray(result.objects)||result.objects.length>25000)fail('Incomplete storage inventory');
  const targets=[],seen=new Set();
  for(const o of result.objects){
   const entry=canonical(o,bucketName),key=objectKey(entry);
   if(seen.has(key))fail('Duplicate storage generation');seen.add(key);
   const classification=await classify(o,plan);
   if(classification==='unrelated')continue;
   if(classification!=='target')fail('Unresolved storage ownership');
   if(o.retentionBlocked!==false||o.softDeleted!==false||result.softDeleteEnabled!==false)fail('Storage retention or soft-delete prevents permanent removal');
   targets.push(entry);
  }
  return {targets:ordered(targets),seen};
 }
 async function prepare(plan){return (await scan(plan)).targets}
 function confirmed(plan){
  if(!Array.isArray(plan.storageObjects)||plan.storageObjects.length>25000)fail('Missing confirmed storage inventory');
  const rows=ordered(plan.storageObjects.map(o=>canonical(o,bucketName)));
  if(new Set(rows.map(objectKey)).size!==rows.length)fail('Duplicate confirmed storage generation');
  return rows;
 }
 async function remove({operation,plan}){
  await assertLock(operation,plan);
  const expected=confirmed(plan), scanned=await scan(plan), observed=scanned.targets, expectedMap=new Map(expected.map(o=>[objectKey(o),o]));
  const targetKeys=new Set(observed.map(objectKey));
  for(const o of expected)if(scanned.seen.has(objectKey(o))&&!targetKeys.has(objectKey(o)))fail('Previously confirmed storage ownership changed');
  // The whole current target inventory must be a verified subset of the bound
  // plan (allows retries after a previous exact deletion). Reject replacements,
  // changed metadata, or newly discovered targets before the first delete.
  for(const o of observed)if(!same(o,expectedMap.get(objectKey(o))))fail('Storage object changed after confirmation');
  for(const o of observed){
   await assertLock(operation,plan);
   await deleteExact({projectId,bucket:o.bucket,name:o.name,generation:o.generation,ifGenerationMatch:o.generation,ifMetagenerationMatch:o.metageneration});
  }
  return verify({operation,plan});
 }
 async function verify({operation,plan}){
  await assertLock(operation,plan);const expected=confirmed(plan);
  const remaining=await scan(plan);
  if(remaining.targets.length||expected.some(o=>remaining.seen.has(objectKey(o))))fail('Storage removal not verified');
  return {verified:true};
 }
 return {prepare,remove,verify};
}
module.exports={createStorageMaintenance};
