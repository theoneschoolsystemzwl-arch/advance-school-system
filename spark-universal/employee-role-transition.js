// Staged transaction: preserve the EMP login number, retire the old role key,
// and require fresh activation. Never invoke on production without workspace
// reconciliation and the reviewed rollout gate.
async function employeeRoleTransition(f,id,target){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner authorization required');
 const toPrefix=({Admin:'A',Teacher:'T',Employee:'E'})[target];
 if(!toPrefix||!/^[ATE][1-9][0-9]{0,8}$/.test(id)||id[0]===toPrefix)throw Error('Select a different employee designation');
 const db=f.db.getFirestore(f.authentication.app);
 const registryRef=f.db.doc(db,'advanceStaffRegistry','identity');
 return f.db.runTransaction(db,async tx=>{
  const snap=await tx.get(registryRef),registry=snap.data();
  const emp=registry?.ids?.[id];
  if(!universalEmployeeId(emp)||Object.entries(registry.ids).some(([k,v])=>k!==id&&v===emp))throw Error('Employee registry needs review');
  const number=registry.nextRole?.[toPrefix];
  if(!Number.isInteger(number)||number<1||number>999999999)throw Error('New role number unavailable');
  const to=toPrefix+number;
  if(registry.ids[to]||registry.retiredIds?.[to]||registry.retiredIds?.[id])throw Error('Role key is occupied or retired');
  const old=refs(f,f.authentication.app,id),next=refs(f,f.authentication.app,to),er=employeeLoginRefs(f,f.authentication.app,emp);
  const oldSnap=await tx.get(old.account),newSnap=await tx.get(next.account),nextRoute=await tx.get(next.route),bindingSnap=await tx.get(er.binding),employeeRoute=await tx.get(er.publicRoute);
  const previous=oldSnap.data(),binding=bindingSnap.data();
  if(newSnap.exists()||nextRoute.exists()||!previous||!['active','pending'].includes(previous.status)||previous.id!==id||previous.role!==roleOf(id)||
    previous.profile?.id!==id||previous.profile?.loginId!==emp||binding?.roleId!==id||
    binding.alias!==previous.alias||employeeRoute.data()?.alias!==previous.alias||previous.uid===f.ownerUid)throw Error('Existing EMP account needs review');
  if(previous.retiredAliases!==undefined&&!Array.isArray(previous.retiredAliases))throw Error('Account reset history needs review');
  if((previous.retiredAliases||[]).length>=3000)throw Error('Account reset history limit reached');
  let code,email;
  for(let i=0;i<64;i++){
   code=token(18);email=await alias(emp,code);
   if(email!==previous.alias&&!(previous.retiredAliases||[]).includes(email))break;
   code=null;
  }
  if(!code)throw Error('Could not issue a new activation code');
  const ids={...registry.ids};delete ids[id];ids[to]=emp;
  const revision=registry.revision+1;
  const profile={id:to,loginId:emp,role:target,name:previous.profile.name,photo:previous.profile.photo||'',designation:target,permissions:target==='Admin'?advanceAdminGatePermissions():{}};
  tx.update(old.account,{status:'blocked',updatedAt:f.db.serverTimestamp()});
  tx.set(next.account,{id:to,role:target,profile,alias:email,retiredAliases:[...new Set([...(previous.retiredAliases||[]),previous.alias])],status:'pending',uid:'',expiresAt:f.db.Timestamp.fromMillis(Date.now()+900000),updatedAt:f.db.serverTimestamp()});
  tx.set(next.route,{alias:email});tx.set(er.publicRoute,{alias:email});tx.set(er.binding,{roleId:to,alias:email});
  tx.set(registryRef,{...registry,ids,nextRole:{...registry.nextRole,[toPrefix]:number+1},retiredIds:{...registry.retiredIds,[id]:emp},lastTransfer:{from:id,to,emp,revision},revision});
  return {id:to,oldId:id,loginId:emp,password:formattedCode(code),status:'pending',role:target,revision};
 });
}

async function employeeRoleTransitionStatus(f,id){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner authorization required');
 const db=f.db.getFirestore(f.authentication.app),registry=(await f.db.getDocFromServer(f.db.doc(db,'advanceStaffRegistry','identity'))).data();
 const emp=registry?.retiredIds?.[id];if(!universalEmployeeId(emp))return null;
 const matches=Object.entries(registry.ids).filter(([,v])=>v===emp);
 if(matches.length!==1)throw Error('Transferred employee registry needs review');
 const to=matches[0][0],old=(await f.db.getDocFromServer(refs(f,f.authentication.app,id).account)).data(),target=(await f.db.getDocFromServer(refs(f,f.authentication.app,to).account)).data();
 if(!old||old.status!=='blocked'||!target||target.profile?.loginId!==emp||target.role!==roleOf(to))throw Error('Transferred employee accounts need review');
 return {oldId:id,id:to,loginId:emp,role:target.role,status:target.status};
}
