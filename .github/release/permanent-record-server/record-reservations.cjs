'use strict';
// Server-side ID reservation journal. Only a trusted fenced backend can mutate it.
// Does not expose a client-side allocation endpoint or modify existing counters.
const {normalize}=require('../advance-permanent-record-preview.js');
const {PATH}=require('./maintenance-fence.cjs');
const COLLECTION='advancePermanentDeleteIds';
const hash=/^[a-f0-9]{64}$/;
const op=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const data=s=>s?.exists?s.data():null;
const fail=m=>{throw Error(m)};
const staffRole=/^[ATE][1-9][0-9]{0,8}$/;
const staffEmp=/^EMP[1-9][0-9]{0,8}$/;
function exactIds(ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>100)fail('Unsupported reservation size');
 const canonical=ids.map(id=>{if(id!==normalize(id))fail('Noncanonical ID');return id});
 if(new Set(canonical).size!==canonical.length)fail('Duplicate ID reservation');
 return canonical.sort();
}
function createRecordReservations({db,projectId,ownerUid,serverTimestamp,certifyFence}){
 if(!db||!projectId||!ownerUid||ownerUid.includes('/')||typeof serverTimestamp!=='function'||typeof certifyFence!=='function')fail('Trusted reservation configuration required');
 if(db.projectId&&db.projectId!==projectId)fail('School isolation mismatch');
 const control=db.doc(PATH),registry=db.doc('advanceStaffRegistry/identity');
 const ref=id=>db.doc(COLLECTION+'/'+id);
 async function gate(request){
  if(!op.test(request.operation)||!hash.test(request.planHash)||!Number.isSafeInteger(request.epoch)||request.epoch<1)fail('Invalid reservation scope');
  if(await certifyFence(projectId,ownerUid,request.operation)!==true)fail('School write fence not certified');
 }
 async function check(tx,request){
  const lock=data(await tx.get(control));
  if(!lock||lock.projectId!==projectId||lock.ownerUid!==ownerUid||lock.phase!=='active'||lock.operation!==request.operation||lock.planHash!==request.planHash||lock.epoch!==request.epoch||!request.ids.includes(lock.recordId))fail('Reservation lock mismatch');
  // Bind the full linked-number set, not only the selected record. Cannot alter
  // the reservation scope even if the caller accidentally omits a child.
  if(JSON.stringify(lock.expectedIds)!==JSON.stringify(request.ids)||lock.reservedIds&&JSON.stringify(lock.reservedIds)!==JSON.stringify(request.ids))fail('Confirmed ID set changed');
  return lock;
 }
 const matches=(r,q)=>r?.projectId===projectId&&r.operation===q.operation&&r.planHash===q.planHash&&r.epoch===q.epoch&&r.status==='reserved';
 async function reserve(request){
  const q={...request,ids:exactIds(request.ids)};await gate(q);
  return db.runTransaction(async tx=>{
   const lock=await check(tx,q);
   const rows=[];
   for(const id of q.ids)rows.push([id,data(await tx.get(ref(id)))]);
   for(const [id,r] of rows){
    // Existing free records are *not* active subjects that may be deleted again.
    if(r&&!matches(r,q)&&!(r.projectId===projectId&&r.status==='allocated'&&r.epoch<q.epoch))fail('ID already reserved or not allocated: '+id);
   }
   for(const [id,r] of rows)if(!matches(r,q))tx.set(ref(id),{projectId,status:'reserved',operation:q.operation,planHash:q.planHash,epoch:q.epoch,updatedAt:serverTimestamp()});
   if(!lock.reservedIds)tx.update(control,{reservedIds:q.ids});
   return {reserved:q.ids};
  });
 }
 // The registry links staff role number to employee number and intentionally
 // uses monotone counters. Remove exactly the reviewed pairs, never roll a counter
 // back (doing so would cause collisions with other staff).
 async function clearStaffMappings(request){
  const q={...request,ids:exactIds(request.ids)};await gate(q);
  const roles=q.ids.filter(id=>staffRole.test(id)),emps=q.ids.filter(id=>staffEmp.test(id));
  if(!roles.length&&!emps.length)return {removed:0};
  if(roles.length!==emps.length)fail('Unpaired staff identity');
  return db.runTransaction(async tx=>{
   const lock=await check(tx,q);if(!lock.reservedIds)fail('Reserve before removing registry mapping');
   for(const id of q.ids)if(!matches(data(await tx.get(ref(id))),q))fail('Missing ID reservation');
   const r=data(await tx.get(registry));
   if(!r||r.ids?.O1!=='EMP1'||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision>=Number.MAX_SAFE_INTEGER)fail('Staff registry not verified');
   const remaining={...r.ids},targets=new Set(emps),present=[];
   for(const [role,emp] of Object.entries(remaining)){
    if(roles.includes(role)||targets.has(emp)){
     if(!roles.includes(role)||!targets.has(emp))fail('Staff number maps to unrelated identity');
     if(present.some(x=>x[1]===emp))fail('Duplicate employee mapping');
     present.push([role,emp]);
    }
   }
   if(present.length===0&&lock.staffRegistryCleared===true)return {removed:0};
   if(present.length!==roles.length)fail('Staff registry changed since reservation');
   for(const [role] of present)delete remaining[role];
   tx.set(registry,{...r,ids:remaining,revision:r.revision+1});
   tx.update(control,{staffRegistryCleared:true});
   return {removed:present.length};
  });
 }
 // Proof must come from the server verifier. All reservations become available in
 // one transaction, not individually. Active maintenance still blocks allocation.
 async function release(request,proof){
  const q={...request,ids:exactIds(request.ids)};await gate(q);
  if(proof?.auth!==true||proof?.records!==true||proof?.chunks!==true||proof?.storage!==true||proof?.generation!==true||proof.epoch!==q.epoch||proof.planHash!==q.planHash)fail('Verified deletion proof required');
  return db.runTransaction(async tx=>{
   const lock=await check(tx,q);if(!lock.reservedIds)fail('Missing confirmed reservation list');
   const rows=[];for(const id of q.ids)rows.push([id,data(await tx.get(ref(id)))]);
   if(q.ids.some(id=>staffRole.test(id)||staffEmp.test(id))&&lock.staffRegistryCleared!==true)fail('Staff registry not cleared');
   // Idempotent within the same active operation, if the previous commit succeeded
   // but acknowledgement was lost. No reuse until the independently verified unlock.
   const free=r=>r?.projectId===projectId&&r.status==='free'&&r.epoch===q.epoch&&r.operation===q.operation&&r.planHash===q.planHash;
   if(rows.every(([,r])=>free(r))&&lock.idsReleased===true)return {released:q.ids};
   if(rows.some(([,r])=>!matches(r,q)))fail('ID reservation mismatch');
   for(const [id] of rows)tx.set(ref(id),{projectId,status:'free',operation:q.operation,planHash:q.planHash,epoch:q.epoch,updatedAt:serverTimestamp()});
   tx.update(control,{idsReleased:true});
   return {released:q.ids};
  });
 }
 return {reserve,clearStaffMappings,release};
}
module.exports={COLLECTION,createRecordReservations};
