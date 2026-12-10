"""Owner-selectable unused EMP numbers, preserving reserved and retired incarnations."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('bootstrap',type=Path);p.add_argument('employee',type=Path);p.add_argument('rules',type=Path);p.add_argument('output',type=Path)
a=p.parse_args();a.output.mkdir(parents=True,exist_ok=False)
b=a.bootstrap.read_text();e=a.employee.read_text();r=a.rules.read_text()
def once(s,old,new):
 assert s.count(old)==1,(old[:100],s.count(old))
 return s.replace(old,new,1)
b=once(b,"function advanceStaffIdentityState(prior,existing,used,allocateRole,existingId){","function advanceStaffIdentityState(prior,existing,used,allocateRole,existingId,requested=null){")
b=once(b," const retired=next.retiredIds||{};",""" const retired=next.retiredIds||{};
 const vacancies=new Set(prior?.manualEmpVacancies||[]);
 const isVacant=emp=>/^EMP[1-9][0-9]{0,8}$/.test(emp)&&emp!=='EMP1'&&!Object.values(next.ids).includes(emp)&&!Object.values(retired).includes(emp)&&!(emp in (next.freeEmp||{}));
 if([...vacancies].some(v=>!isVacant(v)||Number(v.slice(3))>=next.nextEmp))throw Error('Reserved employee vacancy registry needs review.');
""")
b=once(b," const add=id=>{if(retired[id])throw Error('Retired role key cannot be reused.');if(!next.ids[id]){if(next.nextEmp>999999999)throw Error('Employee ID limit reached.');next.ids[id]='EMP'+next.nextEmp++}};",
""" const add=(id,choice=null)=>{
  if(retired[id])throw Error('Retired role key cannot be reused.');
  if(next.ids[id]){if(choice&&next.ids[id]!==choice)throw Error('Existing employee number is fixed');return;}
  let emp;
  if(choice){
   if(!isVacant(choice))throw Error('Employee number is occupied or reserved.');
   const n=Number(choice.slice(3));
   if(n<next.nextEmp&&!vacancies.has(choice))throw Error('Historical number requires verified release.');
   if(n-next.nextEmp>5000||vacancies.size+Math.max(0,n-next.nextEmp)>5000)throw Error('Choose a closer employee number.');
   for(let i=next.nextEmp;i<n;i++)vacancies.add('EMP'+i);
   emp=choice;next.nextEmp=Math.max(next.nextEmp,n+1);
  }else if(vacancies.size){emp=[...vacancies].sort((a,b)=>Number(a.slice(3))-Number(b.slice(3)))[0];}
  else {if(next.nextEmp>999999999)throw Error('Employee ID limit reached.');emp='EMP'+next.nextEmp++;}
  if(!isVacant(emp))throw Error('Employee number not available.');
  vacancies.delete(emp);next.ids[id]=emp;
 };""")
b=once(b," if(id)add(id);\n return {next,id,employeeId:id?next.ids[id]:null};",
""" if(requested&&(allocateRole!=='Employee'||existingId))throw Error('Manual number only for new Employee registration.');
 if(id)add(id,requested);
 if(vacancies.size||prior?.manualEmpVacancies)next.manualEmpVacancies=[...vacancies].sort((a,b)=>Number(a.slice(3))-Number(b.slice(3)));
 return {next,id,employeeId:id?next.ids[id]:null};""")
b=once(b,"async function advanceStaffIdentity(existing,used,role=null,id=null){","async function advanceStaffIdentity(existing,used,role=null,id=null,requested=null,preview=false){")
b=once(b," const {f}=teacherPayCloudRef('staff-registry');\n if(role==='Owner'"," const {f}=teacherPayCloudRef('staff-registry');\n if(requested&&f.authentication.currentUser?.uid!==OWNER_UID)throw Error('Actual Owner only');\n if(role==='Owner'")
b=once(b,"advanceStaffIdentityState(prior,existing,used,role,id);","advanceStaffIdentityState(prior,existing,used,role,id,requested);if(preview)return result;")
# Allow non-owner existing automatic allocation only when no manual vacancy metadata changes.
# Actual employee form registers owner only, so the user-facing path remains valid.
e=once(e,"async function unifiedStaffAllocate(role,id){const result=await BOOT.advanceStaffIdentity(unifiedStaffSeed(),unifiedStaffUsed(),role,id);","async function unifiedStaffAllocate(role,id,requested=null){const result=await BOOT.advanceStaffIdentity(unifiedStaffSeed(),unifiedStaffUsed(),role,id,requested);")
e=once(e,"if(reuse)box.append(E('p','Verified released ID: '+reuse.employeeId));","""if(reuse)box.append(E('p','Verified released ID: '+reuse.employeeId));
 if(!reuse){const number=input(f,'Employee ID (blank = Auto)','employeeNumber','text',false);number.placeholder='EMP2, EMP5…';number.pattern='EMP[1-9][0-9]{0,8}';number.maxLength=12;
  void BOOT.advanceStaffIdentity(unifiedStaffSeed(),unifiedStaffUsed(),'Employee',null,null,true).then(result=>{if(number.isConnected&&!number.value)number.value=result.employeeId}).catch(()=>{});
  box.append(E('p','Choose an unused EMP number, or leave blank for the first available number. EMP1 belongs to Owner. Previously occupied numbers must be verified before release.'));}""")
e=once(e,"const reserved=reuse?await window.AdvanceRoles.ownerCall({action:'employeeReuseNumber',id:reuse.oldId,employeeId:reuse.employeeId}):await unifiedStaffAllocate('Employee',null);",
"""const chosen=String(fd.get('employeeNumber')||'').trim().toUpperCase();if(chosen==='EMP1'||chosen&&!/^EMP[1-9][0-9]{0,8}$/.test(chosen))throw Error('Choose a valid non-owner Employee number.');
  const reserved=reuse?await window.AdvanceRoles.ownerCall({action:'employeeReuseNumber',id:reuse.oldId,employeeId:reuse.employeeId}):await unifiedStaffAllocate('Employee',null,chosen||null);""")
r=once(r,"'lastRelease','lastReuse']) &&","'lastRelease','lastReuse','manualEmpVacancies']) &&")
r=once(r,"d.ids is map && d.ids.O1 == 'EMP1' && d.ids.size() <= 5000 &&",
"""d.get('manualEmpVacancies',[]) is list && d.get('manualEmpVacancies',[]).size() <= 5000 &&
          d.get('manualEmpVacancies',[]).toSet().size() == d.get('manualEmpVacancies',[]).size() &&
          !d.get('manualEmpVacancies',[]).hasAny(d.ids.values()) && !d.get('manualEmpVacancies',[]).hasAny(d.get('retiredIds',{}).values()) &&
          !d.get('manualEmpVacancies',[]).hasAny(d.get('freeEmp',{}).keys()) &&
          d.ids is map && d.ids.O1 == 'EMP1' && d.ids.size() <= 5000 &&
          d.ids.values().toSet().size() == d.ids.size() &&""")
r=once(r,"request.resource.data.get('lastReuse',{}).size() == 0 && request.resource.data.revision == 1;",
"""request.resource.data.get('lastReuse',{}).size() == 0 &&
        (request.resource.data.get('manualEmpVacancies',[]).size() == 0 || owner()) && request.resource.data.revision == 1;""")
r=once(r,"request.resource.data.revision == resource.data.revision + 1 &&\n        request.resource.data.nextEmp",
"""request.resource.data.revision == resource.data.revision + 1 &&
        (owner() || request.resource.data.get('manualEmpVacancies',[]) == resource.data.get('manualEmpVacancies',[])) &&
        request.resource.data.nextEmp""")
(a.output/'bootstrap.js').write_text(b);(a.output/'employee.js').write_text(e);(a.output/'firestore.rules').write_text(r)
