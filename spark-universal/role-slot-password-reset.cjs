'use strict';
// Same-person reset only. Does not clear or reassign any school profile.
function roleSlotPasswordReset(sdk,db,ownerAuth,ownerUid,projectId){
 const key=/^(?:[ATE]|AC)[1-9][0-9]{0,8}$/,emp=/^EMP[1-9][0-9]{0,8}$/,alias=/^[a-z0-9.]+[+]toss-role-[a-f0-9]{32}@gmail[.]com$/;
 const owner=()=>{if(ownerAuth.currentUser?.uid!==ownerUid||ownerAuth.app.options.projectId!==projectId)throw Error('Actual school Owner only')};
 const ref=(c,id)=>sdk.doc(db,c,id);
 async function binding(tx,id){
  owner();if(!key.test(id))throw Error('Invalid role account');
  const a=(await tx.get(ref('advanceSparkAccounts',id))).data();
  const cfg=(await tx.get(ref('advanceVisitorRecovery','settings'))).data();
  const slot=a?.profile?.loginId;
  if(!a||a.id!==id||a.profile?.id!==id||a.status!=='active'||!a.uid||a.uid===ownerUid||!alias.test(a.alias||'')||!cfg?.mailbox||a.alias.split('+')[0]!==cfg.mailbox.split('@')[0]||
     !(id.startsWith('AC')?slot===id:emp.test(slot)&&slot!=='EMP1'))throw Error('Active recoverable role account required');
  const route=(await tx.get(ref('advanceSparkRoutes',id))).data();
  if(route?.alias!==a.alias)throw Error('Role login route needs review');
  if(!id.startsWith('AC')){
   const b=(await tx.get(ref('advanceEmployeeLoginBindings',slot))).data(),r=(await tx.get(ref('advanceEmployeeLoginRoutes',slot))).data(),registry=(await tx.get(ref('advanceStaffRegistry','identity'))).data();
   if(b?.roleId!==id||b.alias!==a.alias||r?.alias!==a.alias||registry?.ids?.[id]!==slot)throw Error('EMP binding changed');
  }
  const prior=(await tx.get(ref('advanceReusableUidFence',a.uid))).data();
  if(prior&&prior.slot!==slot)throw Error('UID was assigned to another slot');
  const marker=(await tx.get(ref('advanceReusableRoleReset',a.uid))).data();
  return {scope:{slot,email:a.alias,uid:a.uid,ownerUid,phase:'vacate'},prior,marker};
 }
 async function begin(id,newGeneration){
  owner();return sdk.runTransaction(db,async tx=>{
   const {scope,prior,marker}=await binding(tx,id);
   if(prior?.state==='blocked'){
    if(marker?.state!=='waiting'||marker.roleId!==id||marker.slot!==scope.slot||marker.generation!==prior.generation)throw Error('Another operation blocked this account');
    return scope; // resume only the same reset operation
   }
   const generation=prior?.generation||newGeneration;
   tx.set(ref('advanceReusableUidFence',scope.uid),{slot:scope.slot,generation,state:'blocked',cutoff:prior?.cutoff||0,updatedAt:sdk.serverTimestamp()});
   tx.set(ref('advanceReusableRoleReset',scope.uid),{roleId:id,slot:scope.slot,generation,state:'waiting',updatedAt:sdk.serverTimestamp()});
   return scope;
  })
 }
 async function complete(id,scope,reset,newGeneration){
  owner();if(reset?.uid!==scope.uid||!Number.isInteger(reset.authTime)||reset.authTime<=0||Object.hasOwn(reset,'temporaryPassword'))throw Error('Hidden password rotation not verified');
  return sdk.runTransaction(db,async tx=>{
   const current=await binding(tx,id),prior=current.prior;
   if(current.scope.uid!==scope.uid||current.scope.email!==scope.email||current.scope.slot!==scope.slot||scope.ownerUid!==ownerUid||prior?.state!=='blocked'||current.marker?.state!=='waiting'||current.marker.roleId!==id||current.marker.generation!==prior.generation||reset.authTime<=prior.cutoff||newGeneration===prior.generation)throw Error('Reset scope changed');
   tx.set(ref('advanceReusableUidFence',scope.uid),{slot:scope.slot,generation:newGeneration,state:'active',cutoff:reset.authTime,updatedAt:sdk.serverTimestamp()});
   tx.set(ref('advanceReusableRoleReset',scope.uid),{roleId:id,slot:scope.slot,generation:newGeneration,state:'complete',updatedAt:sdk.serverTimestamp()});
   return {slot:scope.slot,uid:scope.uid};
  })
 }
 return {begin,complete};
}
module.exports={roleSlotPasswordReset};
