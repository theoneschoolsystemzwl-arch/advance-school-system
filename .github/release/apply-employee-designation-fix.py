"""Owner-only designation chooser and visible authority controls.
Apply after the reviewed full EMP agreement patch. No rules changes.
"""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'employee.js';s=p.read_text()
def once(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a))
 s=s.replace(a,b,1)
once("function basicEmployeeRegistration(reuse=null){","function basicEmployeeRegistration(reuse=null,preferred='Employee'){")
once("return agreement('Employee',null,null,true,{reuse});","return agreement(reuse?'Employee':preferred,null,null,true,{reuse});")
once("if(q.intake)return basicEmployeeRegistration(q.intake.reuse);","if(q.intake)return basicEmployeeRegistration(q.intake.reuse,q.role);")
once("if(intake&&(!owner()||role!=='Employee'||existing||source))","if(intake&&(!owner()||!['Admin','Teacher','Employee'].includes(role)||intake.reuse&&role!=='Employee'||existing||source))")
once("if(r||intake)choices.hidden=true;\n if(intake){\n  choices.style.setProperty('display','none','important');for(const i of choices.querySelectorAll('input'))i.disabled=true;",
"""if(r||intake?.reuse)choices.hidden=true;
 if(intake){
  choices.querySelector('legend').textContent='Designation · عہدہ (select before filling the form)';
  for(const i of choices.querySelectorAll('input')){
   if(i.value==='Owner'||intake.reuse){i.disabled=true;if(i.value==='Owner')i.closest('label').style.setProperty('display','none','important');}
  }
  if(intake.reuse)choices.style.setProperty('display','none','important');""")
once("preview.textContent=unifiedStaffPreview(role);\n });","preview.textContent=intake?'Selected designation: '+(role==='Employee'?'Worker':role)+' · EMP number assigned on Save':unifiedStaffPreview(role);\n });")
once("if(intake){designation.value='';designation.disabled=true;}","if(intake||r&&role!=='Owner'){designation.value=r?.designation||'';designation.disabled=true;}")
once("if(intake&&!owner())throw Error('Actual Owner only');","if(intake&&(!owner()||!['Admin','Teacher','Employee'].includes(selected)||intake.reuse&&selected!=='Employee'))throw Error('Actual Owner only');")
once("role,...(intake?{designation:''}:{}),photo:","role,...(intake?{designation:role==='Employee'?'':role}:r&&role!=='Owner'?{designation:r.designation||''}:{}),photo:")
once("Designation and authorities are assigned separately by Owner after registration. EMP1 is reserved for Owner.","Choose Admin, Teacher or Worker above. This controls the actual staff list. Change designation later from the employee profile. EMP1 is reserved for Owner.")
once("fields([...(neutral?[]:['designation']),'joiningDate'","fields([...(role==='Owner'?['designation']:[]),'joiningDate'")
once("if(parts.authorityPanel&&role==='Admin'){const more=E('details');more.append(E('summary','Admin authority'));sections[2].append(more);move(parts.authorityPanel,more)}",
"""if(parts.authorityPanel&&role==='Admin'){const more=E('details');more.open=true;more.append(E('summary','Admin Equal to Owner Authority'));sections[appointmentIndex].append(more);move(parts.authorityPanel,more)}""")
once("if(parts.teacherControls?.p){const docs=parts.teacherControls.p.querySelector('.teacher-agreement-private');if(docs){const more=E('details');more.append(E('summary','Optional supporting documents'));sections[2].append(more);",
"if(parts.teacherControls?.p){const docs=parts.teacherControls.p.querySelector('.teacher-agreement-private');if(docs){const more=E('details');more.append(E('summary','Optional supporting documents'));sections[appointmentIndex].append(more);")
# Make the owner-only designation button prominent before the long profile.
once("box.append(B('Edit agreement',()=>agreement(r.role,id)),print,pdfButton);advanceCompactStaffProfile(box,r);",
"""box.append(B('Edit agreement',()=>agreement(r.role,id)),print,pdfButton);
 if(r.role!=='Owner'&&owner()){
  employeeDesignationControls(box,r);
  if(r.role==='Admin'){box.append(B('Admin Equal to Owner · Authority',()=>permissions(id)));void appendAdminOwnerAuthority(box,r);}
 }
 advanceCompactStaffProfile(box,r);""")
once("employeeDesignationControls(box,r);box.append(B('Role Edit',()=>permissions(id))","box.append(B('Role Edit',()=>permissions(id))")
once("const section=E('section');section.className='panel';section.append(E('h3','Owner · Change designation'),","const section=E('section');section.className='panel';section.dataset.employeeDesignation='true';section.append(E('h3','Change Designation · عہدہ تبدیل کریں'),")
once("const select=E('select');for(const role of ['Admin','Teacher','Employee'].filter(v=>v!==r.role||!r.designation))select.append(E('option',role));section.append(select);",
"""const select=E('select');select.setAttribute('aria-label','Change designation');for(const role of ['Admin','Teacher','Employee'].filter(v=>v!==r.role||!r.designation)){const o=E('option',role==='Employee'?'Worker':role);o.value=role;select.append(o)}section.append(E('p','Current designation: '+(r.role==='Employee'?'Worker':r.role)),select);""")
# Move after verified cloud save. Credentials remain accessible on the new profile.
once("section.append(B('Open new profile',()=>{selectedFolder=result.role;selectedProfile=result.id;ensureDirectory();profileView(result.id)}));",
"""section.append(B('Open '+result.role+' profile',()=>{selectedFolder=result.role;selectedProfile=result.id;ensureDirectory();profileView(result.id)}));
 section.append(E('p','The employee is now listed under '+result.role+'. Open the new profile to complete its agreement and activation.'));""")
# Always render the checkbox, including pending/unprovisioned Administrators.
# Existing server authorityStatus and fullOwnerAuthority remain the only grant path.
start=s.index(" if(r.role==='Admin'&&owner()){",s.index('async function permissions(id)'))
end=s.index(" if(r.role==='Admin')editable=false;",start)
s=s[:start]+s[end:]
once("const box=panel(id+' · Permissions');if(r.role==='Teacher')","const box=panel((r.employeeId||id)+' · Permissions');if(r.role==='Admin'&&owner())void appendAdminOwnerAuthority(box,r);if(r.role==='Teacher')")
helper="""async function appendAdminOwnerAuthority(box,r){
 if(!owner()||r.role!=='Admin'||r.id==='O1')return;
 const full=E('section');full.className='panel full-owner-authority';
 const label=E('label');const check=E('input');check.type='checkbox';check.name='full-owner-authority';check.disabled=true;check.setAttribute('aria-label','Admin Equal to Owner Authority');label.append(check,E('strong','Admin Equal to Owner Authority · ایڈمن برابر مالک'));
 const note=E('p','Checking verified account status…');const save=B('Save Owner Authority',()=>commitFullOwnerAuthority(check,note,r.id,save));save.disabled=true;
 full.append(label,E('p','School operations and settings only. Actual Owner identity, Developer settings and this grant remain protected.'),note,save);box.append(full);
 try{const info=await window.AdvanceRoles.ownerCall({action:'authorityStatus',id:r.id});if(!full.isConnected)return;check.checked=info.fullOwnerAuthority===true;
  check.disabled=save.disabled=info.active!==true;note.textContent=info.active!==true?'Activate the Admin login, then reopen this screen to enable the checkbox.':check.checked?'Enabled · verified':'Disabled · Owner can enable';
  check.addEventListener('change',()=>void commitFullOwnerAuthority(check,note,r.id,save));
 }catch(e){note.textContent='Authority verification unavailable: '+e.message;}
}
"""
once("async function authoritySettings(onlyId='',host=null){",helper+"async function authoritySettings(onlyId='',host=null){")
once("['requestedFullOwnerAuthority','Full Owner Authority']","['requestedFullOwnerAuthority','Admin Equal to Owner Authority']") if "['requestedFullOwnerAuthority','Full Owner Authority']" in s else None
# The actual Owner must still pass the previous fresh-workspace gate for transfers.
# Expose the reason inline rather than losing it in a transient toast.
once("  if(select.value!==r.role||r.designation)freshEmployeeWorkspace();else if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');\n  if(!confirm(",
"""  try{if(select.value!==r.role||r.designation)freshEmployeeWorkspace();else if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');}
  catch(e){status.textContent=e.message;return}
  if(!confirm(""")
p.write_text(s)
# Existing rule already limits manual vacancy changes and requested allocations to actual Owner.
# Keep reserved/retired ID checks and current non-owner server denial unchanged.
p=Path(sys.argv[1])/'bootstrap.js';s=p.read_text()
once("if(requested&&(allocateRole!=='Employee'||existingId))throw Error('Manual number only for new Employee registration.');","if(requested&&(!['Admin','Teacher','Employee'].includes(allocateRole)||existingId))throw Error('Manual number only for new non-owner staff registration.');")
p.write_text(s)
