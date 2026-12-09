'use strict';
// Only schema-reviewed containers may be modified. Refuse unresolved references;
// a generic string-based cascade would destroy unrelated school data.
const {normalize,inventory}=require('../advance-permanent-record-preview.js');
const own=(v,k)=>Object.hasOwn(v||{},k);
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const entries=v=>Object.entries(v||{});
const copy=v=>JSON.parse(JSON.stringify(v));
function prepareWorkspaceRemoval(snapshot,requested,staffRegistry={}){
 const id=normalize(requested),before=copy(snapshot),out=copy(snapshot);
 const inv=inventory(out,id,staffRegistry),prefix=id.match(/^[A-Z]+/)[0],ids=new Set(inv.linkedIds);
 const isFamily=prefix==='AC',isStudent=prefix==='ST',isStaff=/^(A|T|E|EMP)$/.test(prefix);
 const kids=new Set([...ids].filter(x=>/^ST\d+$/.test(x)));
 const staff=new Set([...ids].filter(x=>/^(A|T|E|EMP)\d+$/.test(x)));
 const accounts=new Set(isFamily?[id]:[]);
 const a=out.academic||{},reg=a.familyRegistry||{},sessions=[...(a.sessions||[]),...(a.archivedSessions||[])];
 const changes=[],blockers=[];
 const remove=(map,keys,label)=>{
  if(map===undefined||map===null)return;
  if(!obj(map)){blockers.push(label+': unsupported map format');return}
  for(const k of keys)if(own(map,k)){delete map[k];changes.push(label+'/'+k)}
 };
 const filter=(parent,key,fn,label)=>{
  if(!own(parent,key))return;
  if(!Array.isArray(parent[key])){blockers.push(label+': unsupported list format');return}
  const old=parent[key];parent[key]=old.filter(x=>!fn(x));if(old.length!==parent[key].length)changes.push(label+' ('+(old.length-parent[key].length)+')');
 };
 const belongs=(row,keys,fields)=>obj(row)&&fields.some(k=>typeof row[k]==='string'&&keys.has(row[k]));
 // An individual child's historical receipts are pooled. Do not silently erase siblings' payments.
 if(isStudent){
  const affectedFamilies=new Set([reg.students?.[id]?.account,...sessions.map(s=>s.familyEnrollments?.[id]?.account)].filter(Boolean));
  for(const s of sessions)for(const ac of affectedFamilies){
   const p=s.familyAccounts?.[ac];
   if(p&&(['feeLedgerMonths','feeLedgerPayments','feeLedgerLocks','feeLedgerLockAudit'].some(k=>Object.keys(p[k]||{}).length)||Number(p.previousBalanceCents||0)!==0))
    blockers.push('Shared fee history requires reconciliation: '+String(s.id)+' / '+ac);
  }
 }
 remove(reg.parents,accounts,'familyRegistry/parents');
 remove(reg.students,kids,'familyRegistry/students');
 if(Array.isArray(reg.transfers)){
  const next=[];
  for(const transfer of reg.transfers){
   if(isFamily&&accounts.has(transfer.account)){changes.push('familyRegistry/transfers');continue}
   const tm=copy(transfer);if(Array.isArray(tm.children)){const old=tm.children.length;tm.children=tm.children.filter(k=>!kids.has(k));if(old!==tm.children.length)changes.push('familyRegistry/transfers/children')}
   next.push(tm);
  }reg.transfers=next;
 }
 for(const s of sessions){
  const base='session/'+String(s.id);
  remove(s.familyAccounts,accounts,base+'/familyAccounts');
  remove(s.familyEnrollments,kids,base+'/familyEnrollments');
  remove(s.yearResults,kids,base+'/yearResults');
  for(const [date,marks] of entries(s.fridayExamResults))remove(marks,kids,base+'/fridayExamResults/'+date);
  for(const key of ['advanceAttendance','tossAttendance']){
   remove(s[key]?.student,kids,base+'/'+key+'/student');
   for(const role of ['teacher','admin','employee','worker'])remove(s[key]?.[role],staff,base+'/'+key+'/'+role);
  }
  remove(s.teacherMembership,staff,base+'/teacherMembership');
  remove(s.staffMembership,staff,base+'/staffMembership');
  // Family-specific previous balance rows are never removed for an individual ST.
  filter(s,'openingLedger',r=>belongs(r,accounts,['account','accountId']),base+'/openingLedger');
  filter(s,'enrollments',r=>belongs(r,kids,['id','ad','studentId','studentNumber']),base+'/enrollments');
  filter(s,'promotions',r=>belongs(r,kids,['id','ad','studentId','studentNumber']),base+'/promotions');
 }
 if(isStaff){
  remove(out.employeeDirectory?.records,staff,'employeeDirectory/records');
  filter(out,'users',r=>belongs(r,staff,['id','roleId','employeeId']),'users');
 }
 // On a family purge, remove any canonical or legacy login rows from the local users array.
 if(isFamily||isStudent)filter(out,'users',r=>belongs(r,new Set(inv.authIds),['id','loginId']),'users');
 // Do not mutate arbitrary matching references. Block and extend the reviewed schema instead.
 const exactIds=new Set([...inv.linkedIds,...inv.authIds].map(x=>x.toUpperCase()));
 const residual=[];
 function scan(node,path=[]){
  if(typeof node==='string'){
   if(exactIds.has(node.toUpperCase()))residual.push(path.join('/'));
   return;
  }
  if(!node||typeof node!=='object')return;
  for(const [key,value] of entries(node)){
   const p=[...path,key];
   if(exactIds.has(key.toUpperCase()))residual.push(p.join('/'));
   scan(value,p);
  }
 }
 scan(out);
 if(residual.length)blockers.push('Unresolved workspace record references: '+[...new Set(residual)].slice(0,12).join(', '));
 if(isStaff&&!staff.size)blockers.push('Staff identity unresolved');
 if(prefix==='EMP'&&!inv.authIds.length)blockers.push('Employee-to-role mapping unresolved');
 if(prefix==='PV')blockers.push('PV/AV deployed visitor prefix needs explicit verification');
 return {id,linkedIds:inv.linkedIds,authIds:inv.authIds,affected:inv.affected,changes,blockers:[...new Set(blockers)],snapshot:out,changed:JSON.stringify(before)!==JSON.stringify(out)};
}
module.exports={prepareWorkspaceRemoval};
