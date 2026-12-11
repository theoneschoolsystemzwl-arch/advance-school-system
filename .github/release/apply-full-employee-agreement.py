"""Restore the original agreement controls to the neutral EMP registration.
Run only on the final reviewed universal-ID generated employee.js.
No deployment, data access, or authority/rules changes.
"""
from pathlib import Path
import sys

def apply(p):
    p=Path(p);s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:110],s.count(a))
        s=s.replace(a,b,1)
    start=s.index('function basicEmployeeRegistration(reuse=null){')
    end=s.index('function employeeDesignationControls(',start)
    s=s[:start]+"""function basicEmployeeRegistration(reuse=null){
 guard();if(!owner())throw Error('Only Owner can register a new Employee');
 return agreement('Employee',null,null,true,{reuse});
}
"""+s[end:]
    once("if(tab===16){const q=unifiedStaffRegistration;if(!q.existing&&!q.source)",
         "if(tab===16){const q=unifiedStaffRegistration;if(q.intake)return basicEmployeeRegistration(q.intake.reuse);if(!q.existing&&!q.source)")
    once("function agreement(role,existing=null,source=null,mount=false){if(!existing&&!source&&role!=='Owner')return basicEmployeeRegistration();guard();",
         "function agreement(role,existing=null,source=null,mount=false,intake=null){if(!intake&&!existing&&!source&&role!=='Owner')return basicEmployeeRegistration();guard();if(intake&&(!owner()||role!=='Employee'||existing||source))throw Error('Actual Owner only for neutral Employee registration');")
    once("unifiedStaffRegistration={role,existing,source};","unifiedStaffRegistration={role,existing,source,intake};")
    once("const f=E('form');f.className='form';box.append(f);const choices=E('fieldset');",
         "const f=E('form');f.className='form';if(intake)f.dataset.neutralEmployeeIntake='true';box.append(f);const choices=E('fieldset');")
    once("if(r)choices.hidden=true;f.append(choices,preview);",
         """if(r||intake)choices.hidden=true;
 if(intake){
  choices.style.setProperty('display','none','important');for(const i of choices.querySelectorAll('input'))i.disabled=true;
  preview.textContent=intake.reuse?'Employee ID: '+intake.reuse.employeeId:'Employee ID: EMP number assigned on Save';
 }
 f.append(choices,preview);
 if(intake&&!intake.reuse){const number=input(f,'Employee ID (blank = Auto)','employeeNumber','text',false);number.placeholder='EMP2, EMP5…';number.pattern='EMP[1-9][0-9]{0,8}';number.maxLength=12;
  void BOOT.advanceStaffIdentity(unifiedStaffSeed(),unifiedStaffUsed(),'Employee',null,null,true).then(result=>{if(number.isConnected&&!number.value)number.value=result.employeeId}).catch(()=>{});
 }""")
    once("const designation=f.querySelector('[name=designation]');let teacherControls",
         "const designation=f.querySelector('[name=designation]');if(intake){designation.value='';designation.disabled=true;}let teacherControls")
    once("const selected=r?.role||role;if(!roleReady",
         "const selected=r?.role||role;if(intake&&!owner())throw Error('Actual Owner only');if(!roleReady")
    once("const reserved=allocation||await unifiedStaffAllocate(role,r?.id||null);allocation=reserved;const id=reserved.id;",
         """let requested=null;
 if(intake&&!r&&!allocation){
  requested=String(fd.get('employeeNumber')||'').trim().toUpperCase()||null;
  if(requested==='EMP1'||requested&&!/^EMP[1-9][0-9]{0,8}$/.test(requested))throw Error('Choose a valid non-owner Employee number.');
  if(intake.reuse&&Object.values(d.records).some(v=>v.employeeId===intake.reuse.employeeId&&v.status!=='Deleted'))throw Error('Employee number still linked to a local profile. Reconcile school records first.');
 }
 const reserved=allocation||(intake?.reuse&&!r?await window.AdvanceRoles.ownerCall({action:'employeeReuseNumber',id:intake.reuse.oldId,employeeId:intake.reuse.employeeId}):await unifiedStaffAllocate(role,r?.id||null,requested));
 allocation=reserved;const id=reserved.id;if(intake&&!r&&d.records[id])throw Error('Employee record already exists');""")
    once("role,photo:image||r?.photo||source?.photo||",
         "role,...(intake?{designation:''}:{}),photo:image||r?.photo||source?.photo||")
    once("unifiedStaffApplyIds(reserved.next.ids);r=entry;", "unifiedStaffApplyIds(reserved.next?.ids||{[id]:reserved.employeeId});r=entry;")
    once("ensureDirectory();profileView(id,!oldRecord);","ensureDirectory();profileView(id,!intake&&!oldRecord);")
    # Keep all legacy edit/visitor routes in their original layout. The new EMP
    # form has A personal, B skill assessment, C salary/package, D appointment.
    once("const moves=[],sections=[],grids=[];",
         """const moves=[],sections=[],grids=[],neutral=form.dataset.neutralEmployeeIntake==='true';
 const payIndex=neutral?2:1,appointmentIndex=neutral?3:2;""")
    once("for(const [letter,title] of [['A',(role==='Employee'?'Worker':role)+' Information'],['B','Point & Skill Based Salary'],['C','Appointment & Status']])",
         "for(const [letter,title] of (neutral?[['A','Employee Information'],['B','Point & Skill Based Salary'],['C','Salary & Package'],['D','Appointment & Status']]:[['A',(role==='Employee'?'Worker':role)+' Information'],['B','Point & Skill Based Salary'],['C','Appointment & Status']]))")
    once("fields(['name','cnic','dob','maritalStatus','phone','email','address','photo','marriageDate'],grids[0]);",
         """fields([...(neutral?['employeeNumber']:[]),'name','cnic','dob','maritalStatus','phone','email','address','photo','marriageDate'],grids[0]);
 if(neutral){const note=E('p','Designation and authorities are assigned separately by Owner after registration. EMP1 is reserved for Owner.');grids[0].before(note);}""")
    once("if(summary){move(summary,sections[1]);sections[1].append(summary);}","if(summary){move(summary,sections[payIndex]);sections[payIndex].append(summary);}")
    once("'overtimeRateMode'],grids[1]);","'overtimeRateMode'],grids[payIndex]);")
    once("move(parts.salaryBasisControls.section,sections[1]);sections[1].insertBefore(parts.salaryBasisControls.section,sections[1].children[1]);",
         "move(parts.salaryBasisControls.section,sections[payIndex]);sections[payIndex].insertBefore(parts.salaryBasisControls.section,sections[payIndex].children[1]);")
    once("sections[1].append(grids[1]);","sections[payIndex].append(grids[payIndex]);")
    once("move(card,sections[1]);const heading=card.querySelector('h3');","move(card,sections[payIndex]);const heading=card.querySelector('h3');")
    once("sections[1].append(more);move(card,more);","sections[payIndex].append(more);move(card,more);")
    once("fields(['designation','joiningDate','leavingDate','terms','confirmed'],grids[2]);",
         "fields([...(neutral?[]:['designation']),'joiningDate','leavingDate','terms','confirmed'],grids[appointmentIndex]);")
    once("move(parts.appointmentSection,sections[2]);","move(parts.appointmentSection,sections[appointmentIndex]);")
    once("top.textContent='Save '+({Owner:'Owner',Admin:'Admin',Teacher:'Teacher',Employee:'Worker'}[role]||'Staff')+' Form · Cloud';",
         "top.textContent=form.dataset.neutralEmployeeIntake==='true'?'Save Employee Form · Cloud':'Save '+({Owner:'Owner',Admin:'Admin',Teacher:'Teacher',Employee:'Worker'}[role]||'Staff')+' Form · Cloud';")
    once("for(const [i,step] of ['Personal & Family','Salary & Agreement','Appointment & Documents'].entries())add(sections[i],step);",
         "for(const [i,step] of (sections.length===4?['Personal & Family','Skills & Education','Salary & Package','Appointment & Documents']:['Personal & Family','Salary & Agreement','Appointment & Documents']).entries())add(sections[i],step);")
    # The role is locked and not passed as an editable designation.
    p.write_text(s)

if __name__=='__main__':apply(sys.argv[1])
