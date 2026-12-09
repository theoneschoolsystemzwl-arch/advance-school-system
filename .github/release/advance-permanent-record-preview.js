// Read-only inventory. No writes, login changes, or ID release are performed here.
(function (root) {
 'use strict';
 const kinds={AC:'Family account',ST:'Student',A:'Admin',T:'Teacher',EMP:'Employee',E:'Worker',TV:'Teacher visitor',PV:'Parent visitor',AV:'Admission visitor'};
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
 const normalize=value=>{
  const id=String(value||'').trim().toUpperCase();
  if(!/^(?:AC|ST|EMP|TV|PV|AV|A|T|E)[1-9][0-9]{0,8}$/.test(id)||id==='EMP1')
   throw Error('Enter a valid record number. The primary Owner (EMP1) is protected.');
  return id;
 };
 const fieldIds=new Set(['id','number','ad','account','accountId','accountNumber','studentId','studentNumber','staffId','teacherId','employeeId','loginId','parentId','roleId','visitorId','visitorApplicationId','adminId','workerId']);
 const entries=o=>Object.entries(o||{});
 function inventory(state,value,registry={}){
  const id=normalize(value),prefix=id.match(/^[A-Z]+/)[0],ids=new Set([id]),authIds=new Set(),blockers=[];
  const a=state.academic||{},family=a.familyRegistry||{},sessions=[...(a.sessions||[]),...(a.archivedSessions||[])];
  const people=state.employeeDirectory?.records||{};
  const exact=(v,x)=>typeof v==='string'&&v.toUpperCase()===x;
  if(prefix==='AC'){
   authIds.add(id);authIds.add(id+'-F');authIds.add(id+'-M');
   for(const [key,row] of entries(family.students))if(exact(row?.account,id))ids.add(normalize(key));
   for(const session of sessions)for(const [key,row] of entries(session.familyEnrollments))if(exact(row?.account,id))ids.add(normalize(key));
   for(const kid of ids)if(kid.startsWith('ST'))authIds.add(kid);
  }else if(prefix==='ST'){
   authIds.add(id);blockers.push('Shared family login must be retained; historical pooled fee receipts require separate review.');
  }else if(['A','T','E','EMP'].includes(prefix)){
   const staffMap={...registry,...Object.fromEntries(entries(people).filter(([,p])=>p?.employeeId).map(([k,p])=>[k,p.employeeId]))};
   for(const [role,emp] of entries(staffMap))if(exact(role,id)||exact(emp,id)){
    if(role==='O1'||emp==='EMP1')throw Error('The primary Owner is protected.');
    if(!/^[ATE][1-9][0-9]{0,8}$/.test(role)||!/^EMP[1-9][0-9]{0,8}$/.test(emp))throw Error('Staff identity mapping requires review.');
    ids.add(role);ids.add(emp);authIds.add(role);
   }
   if(prefix!=='EMP')authIds.add(id);
   if(prefix==='EMP'&&!authIds.size)blockers.push('Employee-to-role identity has not been verified.');
  }else{
   authIds.add(id.toLowerCase());
   if(prefix==='PV')blockers.push('Verify the parent visitor mapping. Some deployed versions use AV rather than PV.');
  }
  const hit=v=>typeof v==='string'&&ids.has(v.toUpperCase());
  const occurrences=[];
  function walk(node,path){
   if(!node||typeof node!=='object')return;
   if(Array.isArray(node)){
    node.forEach((v,i)=>{
     if(obj(v)&&entries(v).some(([k,x])=>fieldIds.has(k)&&hit(x)))occurrences.push({path:[...path,String(i)],kind:'record'});
     walk(v,[...path,String(i)]);
    });return;
   }
   for(const [k,v] of entries(node)){
    const next=[...path,k];
    if(hit(k))occurrences.push({path:next,kind:'key'});
    else if(fieldIds.has(k)&&hit(v))occurrences.push({path:next,kind:'reference'});
    else if(['children','studentIds','staffIds','teacherIds'].includes(k)&&Array.isArray(v))
     v.forEach((x,i)=>{if(hit(x))occurrences.push({path:[...next,String(i)],kind:'reference'})});
    walk(v,next);
   }
  }
  walk(state,[]);
  const affected=sessions.filter(s=>{
   const scoped=[];const prior=occurrences.length;walk(s,['session']);
   scoped.push(...occurrences.splice(prior));return scoped.length>0;
  }).map(s=>({id:String(s.id),label:String(s.name||s.year||s.start||s.id)}));
  const names=[];
  for(const x of ids){
   for(const r of [family.parents?.[x],family.students?.[x],people[x],...(state.users||[]).filter(u=>u.id===x)])
    if(r?.name&&!names.includes(r.name))names.push(String(r.name));
  }
  // No inference from arbitrary text or substring matching; inventory is never an execution plan.
  return {id,category:kinds[prefix],linkedIds:[...ids].sort(),authIds:[...authIds].sort(),names,affected,occurrences,blockers,complete:false};
 }
 const api={normalize,inventory};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.AdvancePermanentRecordInventory=api;
})(typeof window!=='undefined'?window:globalThis);
