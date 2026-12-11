// Owner-only number release/reuse. The required cleanup proof must come from
// a reviewed privileged cleanup service, never the browser or this function.
function employeeCleanupProof(f,db,id){return f.db.doc(db,'advanceVerifiedEmployeeCleanup',id)}
function verifiedEmployeeCleanup(p,project,id,emp,a,workspace){
 return p?.verified===true&&p.authDeleted===true&&p.workspacePurged===true&&p.privateRecordsPurged===true&&
  p.projectId===project&&p.roleId===id&&p.employeeId===emp&&p.identityKey===a.profile?.identityKey&&p.uid===a.uid&&
  p.alias===a.alias&&Array.isArray(p.retiredAliases)&&JSON.stringify(p.retiredAliases)===JSON.stringify(a.retiredAliases||[])&&
  workspace?.revision===p.workspaceRevision&&
  typeof p.workspaceSha256==='string'&&/^[a-f0-9]{64}$/.test(p.workspaceSha256)&&Number.isSafeInteger(p.workspaceRevision)&&p.workspaceRevision>0;
}
async function employeeReleaseNumber(f,id){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner authorization required');
 const db=f.db.getFirestore(f.authentication.app),registryRef=f.db.doc(db,'advanceStaffRegistry','identity'),old=refs(f,f.authentication.app,id);
 return f.db.runTransaction(db,async tx=>{
  const registry=(await tx.get(registryRef)).data(),a=(await tx.get(old.account)).data(),p=(await tx.get(employeeCleanupProof(f,db,id))).data(),workspace=(await tx.get(f.db.doc(db,'advanceOwnerWorkspace',f.ownerUid))).data();
  const emp=registry?.ids?.[id];
  if(!universalEmployeeId(emp)||!a||a.id!==id||a.status!=='deleted'||a.profile?.loginId!==emp||!employeeIncarnation(a.profile?.identityKey)||
    a.uid===f.ownerUid||registry.retiredIds?.[id]||registry.freeEmp?.[emp]||Object.entries(registry.ids).some(([k,v])=>k!==id&&v===emp)||
    !verifiedEmployeeCleanup(p,f.config.projectId,id,emp,a,workspace))throw Error('Verified complete demo cleanup and Auth deletion required; number remains reserved');
  const er=employeeLoginRefs(f,f.authentication.app,emp);
  const b=(await tx.get(er.binding)).data(),r=(await tx.get(er.publicRoute)).data();
  if(b?.roleId!==id||b.alias!==a.alias||r?.alias!==a.alias)throw Error('Employee route requires review');
  const ids={...registry.ids};delete ids[id];const revision=registry.revision+1;
  tx.set(old.account,{id,role:a.role,status:'deleted',uid:'',alias:'',identityKey:a.profile.identityKey,updatedAt:f.db.serverTimestamp()});
  tx.set(old.route,{alias:''});
  tx.delete(er.publicRoute);tx.delete(er.binding);
  tx.set(registryRef,{...registry,ids,retiredIds:{...registry.retiredIds,[id]:emp},freeEmp:{...registry.freeEmp,[emp]:id},lastRelease:{emp,from:id,revision},revision});
  return {loginId:emp,status:'released',oldId:id};
 });
}
async function employeeReuseNumber(f,id,emp){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid||!universalEmployeeId(emp))throw Error('Actual Owner authorization required');
 const db=f.db.getFirestore(f.authentication.app),registryRef=f.db.doc(db,'advanceStaffRegistry','identity');
 return f.db.runTransaction(db,async tx=>{
  const registry=(await tx.get(registryRef)).data();
  if(registry?.freeEmp?.[emp]!==id||registry?.retiredIds?.[id]!==emp||Object.values(registry.ids).includes(emp))throw Error('Employee number is not available');
  const old=(await tx.get(refs(f,f.authentication.app,id).account)).data(),p=(await tx.get(employeeCleanupProof(f,db,id))).data();
  const to='E'+registry.nextRole.E;
  if(!/^[E][1-9][0-9]{0,8}$/.test(to)||registry.ids[to]||registry.retiredIds?.[to]||old?.status!=='deleted'||old?.uid!==''||
    old?.identityKey!==p?.identityKey||p?.verified!==true||p?.authDeleted!==true||p?.projectId!==f.config.projectId)throw Error('Released employee identity requires review');
  if((await tx.get(refs(f,f.authentication.app,to).account)).exists()||(await tx.get(refs(f,f.authentication.app,to).route)).exists())throw Error('New role key occupied');
  const freeEmp={...registry.freeEmp};delete freeEmp[emp];const revision=registry.revision+1;
  tx.set(registryRef,{...registry,ids:{...registry.ids,[to]:emp},freeEmp,nextRole:{...registry.nextRole,E:registry.nextRole.E+1},lastReuse:{emp,from:id,to,revision},revision});
  return {id:to,employeeId:emp,previousRoleId:id,previousIdentityKey:old.identityKey};
 });
}

async function employeeReleasedNumberInventory(f){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner authorization required');
 const db=f.db.getFirestore(f.authentication.app);
 const registry=(await f.db.getDocFromServer(f.db.doc(db,'advanceStaffRegistry','identity'))).data();
 if(!registry)return [];
 return Object.entries(registry.freeEmp||{}).map(([employeeId,oldId])=>{
  if(!universalEmployeeId(employeeId)||!/^([ATE])[1-9][0-9]{0,8}$/.test(oldId)||registry.retiredIds?.[oldId]!==employeeId||Object.values(registry.ids).includes(employeeId))
   throw Error('Released employee registry needs review');
  return {employeeId,oldId};
 }).sort((a,b)=>Number(a.employeeId.slice(3))-Number(b.employeeId.slice(3)));
}
