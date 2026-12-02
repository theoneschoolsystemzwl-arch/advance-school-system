'use strict';
// Staged vertical slice: actual legacy School Timing data via trusted server.
// No client access to the shared school snapshot. No automatic legacy grant expansion.
// Only inline snapshots supported; chunked snapshots deliberately fail closed.
// Deploy only after account migration, API wiring, emulator tests and production review.
const policy=require('./permission-policy-v2.cjs');
const key='settings.school-timing';
const fields=['schoolOpen','assemblyTime','schoolOff','schoolClose'];
function timings(input){
 const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
 if(!exact(input,['winter','summer']))throw Error('Invalid timing seasons');
 const result={};
 for(const season of ['winter','summer']){
   if(!exact(input[season],['regular','friday']))throw Error('Invalid timing days');
   result[season]={};
   for(const day of ['regular','friday']){
     const row=input[season][day];
     if(!exact(row,fields)||fields.some(k=>typeof row[k]!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row[k])))throw Error('Invalid school time');
     if(fields.some((k,i)=>i>0&&row[fields[i-1]]>row[k]))throw Error('School times must be in order');
     result[season][day]=Object.fromEntries(fields.map(k=>[k,row[k]]));
   }
 }
 return result;
}
function createTimingService({db,auth,ownerUid,serverTimestamp,today}){
 if(!ownerUid||!db||!auth||typeof serverTimestamp!=='function'||typeof today!=='function')throw Error('Missing trusted configuration');
 const ref=(c,id)=>db.collection(c).doc(id);
 const data=async(tx,r)=>{const s=await tx.get(r);return s.exists?s.data():null};
 async function verified(token){
   if(typeof token!=='string'||!token)throw Error('Authentication required');
   const u=await auth.verifyIdToken(token,true);
   if(!u?.uid)throw Error('Authentication required');
   return u;
 }
 async function actor(tx,u,id){
   if(u.uid===ownerUid)return {id:'O1',uid:u.uid,role:'Owner',status:'active'};
   if(typeof id!=='string'||! /^(?:A|T|E)[1-9][0-9]{0,8}$/.test(id))throw Error('Staff ID required');
   const a=await data(tx,ref('advanceSparkAccounts',id));
   const expectedRole={A:'Admin',T:'Teacher',E:'Employee'}[id[0]];
   if(a?.id!==id||a.role!==expectedRole||a.status!=='active'||a.uid!==u.uid||!u.email||a.alias!==u.email)throw Error('Active staff identity required');
   const g=await data(tx,ref('advancePermissionGrantsV2',id));
   if(g?.id!==id||g.role!==a.role||!policy.validMap(g.permissions))throw Error('Explicit module permissions required');
   return {id,uid:u.uid,role:a.role,status:a.status,permissions:g.permissions};
 }
 async function load(tx){
   const r=ref('advanceOwnerWorkspace',ownerUid),d=await data(tx,r);
   if(!d||!Number.isSafeInteger(d.revision)||typeof d.snapshot!=='string'||d.format===2)throw Error('Inline workspace unavailable; chunked migration required');
   const state=JSON.parse(d.snapshot),a=state.academic;
   const session=a?.sessions?.find(s=>s.id===a.activeId&&s.status==='Active');
   if(!session||!session.end||session.end<today()||!session.wizardSettings?.step5?.schoolTimings)throw Error('No editable saved active session timing');
   return {r,d,state,session};
 }
 async function read(token,{accountId}={}){
   const u=await verified(token);
   return db.runTransaction(async tx=>{
     const a=await actor(tx,u,accountId);
     if(!policy.canAccess(a,key,'read'))throw Error('Read permission required');
     const {d,session}=await load(tx);
     return {module:key,sessionId:session.id,sessionName:session.name||session.year||'',revision:d.revision,canWrite:policy.canAccess(a,key,'write'),schoolTimings:timings(session.wizardSettings.step5.schoolTimings)};
   });
 }
 async function write(token,{accountId,sessionId,expectedRevision,schoolTimings}={}){
   const u=await verified(token);
   return db.runTransaction(async tx=>{
     const a=await actor(tx,u,accountId);
     if(!policy.canAccess(a,key,'write'))throw Error('Write permission required');
     const {r,d,state,session}=await load(tx);
     if(session.id!==sessionId||d.revision!==expectedRevision)throw Error('Session changed; reopen before saving');
     const before=timings(session.wizardSettings.step5.schoolTimings),after=timings(schoolTimings);
     session.wizardSettings.step5={...session.wizardSettings.step5,schoolTimings:after};
     const snapshot=JSON.stringify(state);
     if(Buffer.byteLength(snapshot,'utf8')>700000)throw Error('Workspace requires chunk-aware save');
     const at=serverTimestamp(),revision=d.revision+1;
     tx.set(r,{snapshot,revision,updatedAt:at});
     tx.create(db.collection('advancePermissionAuditV2').doc(),{action:'module.updated',module:key,actorId:a.id,actorUid:a.uid,sessionId,revision,before,after,at});
     return {ok:true,revision};
   });
 }
 return {read,write};
}
module.exports={createTimingService,timings};
