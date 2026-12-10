"""Fix the real Staff panel navigation, not just the isolated intake dialog."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
p=root/'employee.js'
s=p.read_text()
def once(old,new):
    global s
    assert s.count(old)==1,(old[:100],s.count(old))
    s=s.replace(old,new,1)
# The default Staff registration tab must never enter the old role-picker.
once("if(tab===16){const q=unifiedStaffRegistration;return agreement(q.role||unifiedStaffStartRole(),q.existing,q.source,true)}",
     "if(tab===16){const q=unifiedStaffRegistration;if(!q.existing&&!q.source){if(!owner()){panel('Employee Registration').append(E('p','Only the actual Owner may register employee IDs.'));return}return basicEmployeeRegistration()}return agreement(q.role||unifiedStaffStartRole(),q.existing,q.source,true)}")
once("function folder(){guard();unifiedStaffRegistration={role:unifiedStaffStartRole(),existing:null,source:null};agreement(unifiedStaffRegistration.role)}",
     "function folder(){guard();if(!owner())throw Error('Actual Owner only');unifiedStaffRegistration={role:'Employee',existing:null,source:null};if(tab!==16||group!==3||!academicContentOpen){group=3;tab=16;academicContentOpen=true;ownerSettingsOpen=false;render();return}return basicEmployeeRegistration()}")
# Existing agreements retain their stored role without showing a category selector.
once("f.append(choices,preview);const selectedAgreement=",
     "if(r)choices.hidden=true;f.append(choices,preview);const selectedAgreement=")
# The user sees only the public EMP number, never a predicted A/T/E identifier.
once("box.append(E('p','Designation and authorities are assigned separately by Owner after registration.'),f);",
     "box.append(E('h3',reuse?'Employee ID: '+reuse.employeeId:'Employee ID: EMP number assigned on Save'),E('p','Designation and authorities are assigned separately by Owner after registration.'),f);")
# Handle a new neutral intake's worker designation without provisioning an account.
once("freshEmployeeWorkspace();\n  if(!confirm(", "if(select.value!==r.role||r.designation)freshEmployeeWorkspace();else if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');\n  if(!confirm(")
once("for(const role of ['Admin','Teacher','Employee'].filter(v=>v!==r.role))",
     "for(const role of ['Admin','Teacher','Employee'].filter(v=>v!==r.role||!r.designation))")
once("const existing=await window.AdvanceRoles.ownerCall({action:'employeeRoleTransitionStatus',id:r.id});",
     "if(select.value===r.role&&!r.designation){r.designation=r.role;try{await persist()}catch(e){r.designation='';throw e}status.textContent='Designation saved: '+r.employeeId+' · '+r.role;action.disabled=false;return}const existing=await window.AdvanceRoles.ownerCall({action:'employeeRoleTransitionStatus',id:r.id});")
p.write_text(s)
p=root/'app.js';s=p.read_text()
once("[[16,'Agreement Form'],[43,'Owner']","[[16,'Employee Registration'],[43,'Owner']")
p.write_text(s)
