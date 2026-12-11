"""Enable designation selection and Save on the same existing employee form."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'employee.js';s=p.read_text()
def once(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
# Saved employee form: use its existing category checkboxes and Save buttons.
# Keep actual-owner and historical/active-session transaction checks unchanged.
once("function employeeDesignationControls(box,r){",
"""async function commitEmployeeDesignation(r,target){
 if(!owner()||!BOOT.cloud||r.employeeId==='EMP1'||r.role==='Owner'||!['Admin','Teacher','Employee'].includes(target))throw Error('Actual Owner only; select a non-owner designation');
 await BOOT.flush();
 const existing=await window.AdvanceRoles.ownerCall({action:'employeeRoleTransitionStatus',id:r.id});
 if(existing){if(existing.role!==target)throw Error('An earlier transfer to '+existing.role+' already exists. Select that designation to recover.');return existing}
 const current=await window.AdvanceRoles.ownerCall({action:'status',id:r.id});
 await freshEmployeeWorkspace(r,target,current);
 if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');
 if(current.status==='not-provisioned'){
  await window.AdvanceRoles.ownerCall({action:'create',id:r.id,name:r.name,photo:r.photo||'',designation:r.designation||''});
 }else if(current.status==='active'&&current.loginId!==r.employeeId){
  await window.AdvanceRoles.ownerCall({action:'employeeLoginAlias',id:r.id});
 }
 return window.AdvanceRoles.ownerCall({action:'employeeRoleTransition',id:r.id,role:target});
}
function employeeDesignationControls(box,r){""")
a=s.index("const existing=await window.AdvanceRoles.ownerCall({action:'employeeRoleTransitionStatus',id:r.id});",s.index("function employeeDesignationControls"))
b=s.index("   await finish(result);",a)
s=s[:a]+"const result=await commitEmployeeDesignation(r,select.value);\n"+s[b:]
once("if(existing){unifiedStaffRosterPanel(box,role,existing);if(r&&role!=='Owner'&&owner())employeeDesignationControls(box,r);}",
"""if(existing)unifiedStaffRosterPanel(box,role,existing);
 const inlineRoleEdit=!!(r&&role!=='Owner'&&owner()&&r.employeeId!=='EMP1'&&/^EMP[1-9][0-9]{0,8}$/.test(r.employeeId||''));
 let pendingRole=role;""")
once("radio.disabled=!!r||!!source?.avVisitor||!unifiedStaffCanEdit(kind)||(kind==='Owner'&&!!d.records.O1);",
"radio.disabled=(!!r&&!inlineRoleEdit)||!!source?.avVisitor||!unifiedStaffCanEdit(kind)||(kind==='Owner'&&(!!d.records.O1||inlineRoleEdit));")
once(" const previous=role;for(const other of choices.querySelectorAll('input'))other.checked=other===radio;",
""" for(const other of choices.querySelectorAll('input'))other.checked=other===radio;
 if(inlineRoleEdit){pendingRole=kind;preview.textContent=unifiedStaffLabel(r)+(kind!==role?' → '+(kind==='Employee'?'Worker':kind):'');return}
 const previous=role;""")
once("if(r||intake?.reuse){choices.hidden=true;choices.style.setProperty('display','none','important');}",
"if((r&&!inlineRoleEdit)||intake?.reuse){choices.hidden=true;choices.style.setProperty('display','none','important');}")
once(" f.append(choices,preview);",
""" if(inlineRoleEdit){
  choices.querySelector('legend').textContent='Designation · عہدہ تبدیل کریں';
  const note=E('p','Select Admin, Teacher or Worker and press Save. A designation change uses the saved profile, not unsaved edits. Complete the new role agreement and login activation afterwards.');
  choices.append(note);
  f.advanceDesignationTarget=()=>pendingRole!==role?pendingRole:null;
  f.advanceDesignationSubmit=async(target,m)=>{
   if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');
   if(!confirm('Change '+r.employeeId+' to '+target+'? Old login will be blocked. Saved profile is retained; other unsaved edits are not applied.'))return;
   const result=await commitEmployeeDesignation(r,target);
   await reconcileEmployeeDesignation(()=>data().records,v=>{data().records=v},result,persist);
   m.textContent='Designation saved: '+result.loginId+' · '+result.role;
   selectedFolder=result.role;selectedProfile=result.id;ensureDirectory();profileView(result.id);
  };
 }
 f.append(choices,preview);""")
once(" choices.addEventListener('change',initializeAgreement);",
" choices.addEventListener('change',()=>{if(!inlineRoleEdit)initializeAgreement()});")
once("  const setupError=setup();if(setupError){fail(setupError);return}",
"""  const target=form.advanceDesignationTarget?.();
  if(target){
   const categories=[...form.querySelectorAll('[name=employeeRole]')],disabled=categories.map(n=>n.disabled);
   saving=true;b.disabled=top.disabled=true;categories.forEach(n=>n.disabled=true);m.dataset.error='false';m.textContent='Saving designation…';
   try{await form.advanceDesignationSubmit(target,m)}catch(e){fail(e?.message||'Unable to change designation; reopen or retry.')}finally{saving=false;b.disabled=top.disabled=false;categories.forEach((n,i)=>n.disabled=disabled[i])}
   return;
  }
  const setupError=setup();if(setupError){fail(setupError);return}""")
p.write_text(s)
