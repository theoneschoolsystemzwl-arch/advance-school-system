'use strict';
// Owner-mediated reuse. Firebase-only; never creates an Auth account.
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const validSlot=id=>typeof id==='string'&&/^(tv|pv)[1-9][0-9]{0,8}$/.test(id);
function visitorSlotLifecycle(sdk,db,ownerAuth,ownerUid){
 if(ownerAuth.currentUser?.uid!==ownerUid)throw Error('Actual Owner only');
 const refs=id=>({profile:sdk.doc(db,'advanceVisitorProfiles',id),route:sdk.doc(db,'advanceVisitorLogins',id),slot:sdk.doc(db,'advanceReusableVisitorSlots',id)});
 const fence=uid=>sdk.doc(db,'advanceReusableUidFence',uid),link=uid=>sdk.doc(db,'advanceVisitorUids',uid);
 const children=['applications','documents','messages'];
 const vacancy=id=>sdk.doc(db,'advanceVisitorVacancy',id.startsWith('tv')?'Teacher':'Parent');
 function requireSlot(id,p){if(!validSlot(id)||!p||p.uid===ownerUid||!uuid.test(p.identityKey||'')||typeof p.alias!=='string'||!p.alias||p.job!==(id.startsWith('tv'))||p.admission!==(id.startsWith('pv')))throw Error('Visitor identity needs review');}
 function verifyOwner(){if(ownerAuth.currentUser?.uid!==ownerUid)throw Error('Actual Owner only')}
 const state=(id,p,status)=>({id,uid:p.uid,alias:p.alias,generation:p.identityKey,state:status,updatedAt:sdk.serverTimestamp()});
 const resetScope=(id,p,phase)=>({slot:id.toUpperCase(),email:p.alias,uid:p.uid,ownerUid,phase});
 async function begin(id,expected){
  verifyOwner();requireSlot(id,expected);const r=refs(id);
  // A transferred identity may be connected to an employee or family; do not erase it.
  const roles=await sdk.getDocsFromServer(sdk.collection(db,'advanceSparkAccounts'));
  if(roles.docs.some(d=>d.data().uid===expected.uid))throw Error('Visitor UID also belongs to employee/family');
  return sdk.runTransaction(db,async tx=>{
   const [p,route,l,slot,oldFence,teacher,admission]=await Promise.all([tx.get(r.profile),tx.get(r.route),tx.get(link(expected.uid)),tx.get(r.slot),tx.get(fence(expected.uid)),tx.get(sdk.doc(db,'advanceVisitorProfiles',id,'applications','Teacher')),tx.get(sdk.doc(db,'advanceVisitorProfiles',id,'applications','Admission'))]);
   const current=p.data(),prior=oldFence.data(),s=slot.data();
   requireSlot(id,current);
   if(current.uid!==expected.uid||current.alias!==expected.alias||current.identityKey!==expected.identityKey||route.data()?.alias!==current.alias||l.data()?.id!==id)throw Error('Visitor binding changed');
   if(s&&s.state!=='invited'&&s.state!=='cleaning')throw Error('Slot already vacant; issue new invitation instead');
   if(s?.state==='cleaning'&&s.generation!==current.identityKey)throw Error('Cleanup generation changed');
   if([teacher,admission].some(x=>['Accepted','Appointed successful','Admission successful'].includes(x.data()?.status)))throw Error('Accepted or transferred visitor requires separate review');
   if(prior&&prior.slot!==id.toUpperCase())throw Error('UID belongs to different slot');
   tx.set(fence(current.uid),{slot:id.toUpperCase(),generation:current.identityKey,state:'blocked',cutoff:prior?.cutoff||0,updatedAt:sdk.serverTimestamp()});
   tx.set(r.slot,state(id,current,'cleaning'));
   tx.update(r.profile,{blocked:true,updatedAt:sdk.serverTimestamp()});
   return resetScope(id,current,'vacate');
  });
 }
 async function purge(id,expected){
  verifyOwner();requireSlot(id,expected);const r=refs(id),s=(await sdk.getDocFromServer(r.slot)).data(),f=(await sdk.getDocFromServer(fence(expected.uid))).data();
  if(s?.state!=='cleaning'||s.generation!==expected.identityKey||s.uid!==expected.uid||f?.state!=='blocked')throw Error('Visitor is not fenced for cleanup');
  for(const name of children){
   const col=sdk.collection(db,'advanceVisitorProfiles',id,name),snap=await sdk.getDocsFromServer(col);
   if(snap.docs.length>2000)throw Error('Large visitor record needs reviewed cleanup');
   for(let i=0;i<snap.docs.length;i+=100){const batch=sdk.writeBatch(db);for(const doc of snap.docs.slice(i,i+100))batch.delete(doc.ref);await batch.commit()}
  }
  for(const name of children)if(!(await sdk.getDocsFromServer(sdk.collection(db,'advanceVisitorProfiles',id,name))).empty)throw Error('Visitor data cleanup not confirmed');
 }
 function placeholder(id,p,key,blocked){
  return {uid:p.uid,alias:p.alias,identityKey:key,name:'Reserved visitor slot',phone:'03000000000',photo:'',resetRequired:true,blocked,reviewed:false,job:id.startsWith('tv'),admission:id.startsWith('pv'),createdAt:sdk.serverTimestamp(),updatedAt:sdk.serverTimestamp()};
 }
 async function finishVacant(id,expected,reset){
  verifyOwner();requireSlot(id,expected);
  if(reset?.uid!==expected.uid||!Number.isInteger(reset.authTime)||reset.authTime<=0||Object.hasOwn(reset,'temporaryPassword'))throw Error('Hidden password reset not verified');
  await purge(id,expected);
  const r=refs(id);return sdk.runTransaction(db,async tx=>{
   const [p,s,f,v]=await Promise.all([tx.get(r.profile),tx.get(r.slot),tx.get(fence(expected.uid)),tx.get(vacancy(id))]);
   if(p.data()?.identityKey!==expected.identityKey||s.data()?.state!=='cleaning'||s.data()?.uid!==expected.uid||f.data()?.state!=='blocked')throw Error('Slot cleanup changed');
   tx.set(r.profile,placeholder(id,expected,expected.identityKey,true));
   tx.set(r.slot,state(id,expected,'vacant'));
   tx.set(vacancy(id),{count:(v.data()?.count||0)+1,updatedAt:sdk.serverTimestamp()});
   tx.set(fence(expected.uid),{slot:id.toUpperCase(),generation:expected.identityKey,state:'blocked',cutoff:Math.max(f.data().cutoff,reset.authTime),updatedAt:sdk.serverTimestamp()});
   return {id,uid:expected.uid,state:'vacant'};
  })
 }
 async function issue(id,expected,reset,newKey){
  verifyOwner();requireSlot(id,expected);
  if(reset?.uid!==expected.uid||!Number.isInteger(reset.authTime)||! /^[a-f0-9]{48}$/.test(reset.temporaryPassword||'')||!uuid.test(newKey)||newKey===expected.identityKey)throw Error('New activation credential not verified');
  const r=refs(id);return sdk.runTransaction(db,async tx=>{
   const [p,s,f,v]=await Promise.all([tx.get(r.profile),tx.get(r.slot),tx.get(fence(expected.uid)),tx.get(vacancy(id))]);
   if(!Number.isInteger(v.data()?.count)||v.data().count<1||p.data()?.identityKey!==expected.identityKey||s.data()?.state!=='vacant'||s.data()?.uid!==expected.uid||f.data()?.state!=='blocked'||reset.authTime<=f.data().cutoff)throw Error('Vacant slot or reset timestamp changed');
   tx.set(r.profile,placeholder(id,expected,newKey,false));
   tx.set(r.slot,state(id,{...expected,identityKey:newKey},'invited'));
   tx.set(vacancy(id),{count:v.data().count-1,updatedAt:sdk.serverTimestamp()});
   tx.set(fence(expected.uid),{slot:id.toUpperCase(),generation:newKey,state:'active',cutoff:reset.authTime,updatedAt:sdk.serverTimestamp()});
   return {id,uid:expected.uid,identityKey:newKey,temporaryPassword:reset.temporaryPassword};
  })
 }
 return {begin,purge,finishVacant,issue,resetScope};
}
module.exports={visitorSlotLifecycle};
