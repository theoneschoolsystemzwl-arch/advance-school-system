"""Add the proof-gated free-number picker to Owner Settings (staged only)."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'employee.js'
s=p.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new,1)
once("function basicEmployeeRegistration(){","function basicEmployeeRegistration(reuse=null){")
once("box.append(E('p','Designation and authorities are assigned separately by Owner after registration.'),f);",
 "box.append(E('p','Designation and authorities are assigned separately by Owner after registration.'),f);if(reuse)box.append(E('p','Verified released ID: '+reuse.employeeId));")
once("const image=await imageFile(fd.get('photo')),reserved=await unifiedStaffAllocate('Employee',null),d=data();",
 """const image=await imageFile(fd.get('photo')),d=data();
  if(reuse&&Object.values(d.records).some(v=>v.employeeId===reuse.employeeId&&v.status!=='Deleted'))throw Error('Employee number still linked to a local profile. Reconcile school records first.');
  const reserved=reuse?await window.AdvanceRoles.ownerCall({action:'employeeReuseNumber',id:reuse.oldId,employeeId:reuse.employeeId}):await unifiedStaffAllocate('Employee',null);""")
once("box.append(E('p','Each Employee has one EMP login. Assign designation and permissions here.'),list,detail);",
 """box.append(E('p','Each Employee has one EMP login. Assign designation and permissions here.'),list,detail);
 const released=E('section');released.className='panel';released.append(E('h3','Verified released employee numbers'),E('p','Only fully verified cleanup makes a number available. No live data is deleted from this screen.'));box.append(released);
 void window.AdvanceRoles.employeeReleasedNumberInventory().then(numbers=>{
  if(!released.isConnected)return;
  if(!numbers.length)released.append(E('p','No verified released numbers.'));
  for(const entry of numbers)released.append(B('Register new person as '+entry.employeeId,()=>basicEmployeeRegistration(entry)));
 }).catch(e=>released.append(E('p','Released numbers unavailable: '+e.message)));""")
p.write_text(s)
