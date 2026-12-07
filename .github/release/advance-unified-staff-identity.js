// Stable, school-local identity allocation. Role IDs remain the existing login keys.
function advanceStaffIdentityState(prior,existing,used,allocateRole,existingId){
 const next={ids:{...(prior?.ids||{})},nextEmp:Math.max(2,Number(prior?.nextEmp)||2),nextRole:{A:1,T:1,E:1,...prior?.nextRole}};
 next.ids.O1='EMP1';
 const valid=id=>/^(?:O1|[ATE][1-9][0-9]{0,8})$/.test(id);
 const employed=Object.keys(next.ids).filter(valid);const numbers=new Set();
 for(const id of employed){
  const emp=next.ids[id];if(!/^EMP[1-9][0-9]{0,8}$/.test(emp)||numbers.has(emp)||id!=='O1'&&emp==='EMP1')throw Error('Staff identity registry needs review.');
  numbers.add(emp);next.nextEmp=Math.max(next.nextEmp,Number(emp.slice(3))+1);
 }
 const add=id=>{if(!next.ids[id]){if(next.nextEmp>999999999)throw Error('Employee ID limit reached.');next.ids[id]='EMP'+next.nextEmp++}};
 for(const id of [...used,...existing.map(x=>x.id),...employed])if(valid(id)&&id!=='O1')next.nextRole[id[0]]=Math.max(next.nextRole[id[0]],Number(id.slice(1))+1);
 for(const r of [...existing].filter(x=>valid(x.id)).sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||''))||a.id.localeCompare(b.id,undefined,{numeric:true})))add(r.id);
 let id=existingId||null;
 if(id&&!valid(id))throw Error('Invalid staff role ID.');
 if(!id&&allocateRole){const prefix={Owner:'O',Admin:'A',Teacher:'T',Employee:'E'}[allocateRole];if(!prefix)throw Error('Invalid designation.');if(prefix==='O')id='O1';else{if(next.nextRole[prefix]>999999999)throw Error('Role ID limit reached.');id=prefix+next.nextRole[prefix]++}}
 if(id)add(id);
 return {next,id,employeeId:id?next.ids[id]:null};
}
async function advanceStaffIdentity(existing,used,role=null,id=null){
 const {f}=teacherPayCloudRef('staff-registry');
 if(role==='Owner'&&mode!=='owner')throw Error('Only the actual Owner can register EMP1.');
 const ref=f.db.doc(database(f),'advanceStaffRegistry','identity');
 return f.db.runTransaction(database(f),async tx=>{
  const snap=await tx.get(ref),prior=snap.exists()?snap.data():null;
  const result=advanceStaffIdentityState(prior,existing,used,role,id);
  if(!prior||JSON.stringify(result.next.ids)!==JSON.stringify(prior.ids)||JSON.stringify(result.next.nextRole)!==JSON.stringify(prior.nextRole)||result.next.nextEmp!==prior.nextEmp)
   tx.set(ref,{...result.next,revision:(prior?.revision||0)+1});
  return result;
 });
}
