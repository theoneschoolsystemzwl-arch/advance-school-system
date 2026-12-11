"""Expose saved staff designation conversion on agreement; strictly gate active-session correction.
No Firebase rule or release-gate edits, no production data operation here.
"""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'employee.js';s=p.read_text()
def once(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
once("function freshEmployeeWorkspace(){\n if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');\n if(!Array.isArray(S.academic?.sessions)||S.academic.sessions.length)throw Error('This designation transfer is verified only for a fresh-start school with no academic sessions. Existing school records require reviewed migration.');\n}",
"""// An academic session alone does not make a mistaken, unused Worker historical.
// Only an unused, unactivated Worker may be corrected inside an existing session.
// Other transfers still require the original fresh-workspace gate.
function employeeReference(value,id,emp){
 const matches=v=>typeof v==='string'&&(v===id||v===emp||v.startsWith(id+'_')||v.startsWith(emp+'_'));
 if(matches(value))return true;
 if(Array.isArray(value))return value.some(v=>employeeReference(v,id,emp));
 if(value&&typeof value==='object')return Object.entries(value).some(([k,v])=>matches(k)||employeeReference(v,id,emp));
 return false;
}
async function freshEmployeeWorkspace(r,target,current){
 if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');
 const sessions=S.academic?.sessions;
 if(!Array.isArray(sessions))throw Error('Academic session status unavailable. Refresh and retry.');
 if(!sessions.length)return;
 if(r.role!=='Employee'||!['Admin','Teacher'].includes(target))throw Error('Role transfer with historical sessions requires a reviewed migration.');
 if(!['not-provisioned','pending'].includes(current?.status)||r.authStatus!=='Not provisioned'||r.identityRetired||r.status!=='Agreement saved')throw Error('This Worker already has an active or historical identity. A reviewed transfer is required.');
 if(Object.keys(r.attendance||{}).length)throw Error('This Worker has attendance history; transfer requires review.');
 const {employeeDirectory,...workspace}=S;
 const {records={},...directory}=employeeDirectory||{};
 const others=Object.fromEntries(Object.entries(records).filter(([id])=>id!==r.id));
 if(employeeReference({workspace,directory,others},r.id,r.employeeId))throw Error('This Worker has linked school records; transfer requires review.');
 if(typeof BOOT.staffPayRead!=='function')throw Error('Payroll verification unavailable; transfer not attempted.');
 for(const session of sessions){
  if(!session||typeof session.id!=='string'||!session.id)throw Error('Academic session identity unavailable.');
  const rows=await BOOT.staffPayRead(session.id);
  if(!Array.isArray(rows)||rows.some(row=>employeeReference(row,r.id,r.employeeId)))throw Error('Worker has payroll history or payroll verification failed; transfer requires review.');
 }
}""")
# Show actual conversion directly on existing agreement, not a misleading disabled selector.
once("if(existing)unifiedStaffRosterPanel(box,role,existing);const f=E('form');",
"""if(existing){unifiedStaffRosterPanel(box,role,existing);if(r&&role!=='Owner'&&owner())employeeDesignationControls(box,r);}
 const f=E('form');""")
once("if(r||intake?.reuse)choices.hidden=true;",
"""if(r||intake?.reuse){choices.hidden=true;choices.style.setProperty('display','none','important');}
 if(role!=='Owner')for(const i of choices.querySelectorAll('input'))if(i.value==='Owner'){i.disabled=true;i.closest('label').style.setProperty('display','none','important');}""")
once("  try{if(select.value!==r.role||r.designation)freshEmployeeWorkspace();else if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');}\n  catch(e){status.textContent=e.message;return}\n  if(!confirm(",
"""  if(!owner()||!BOOT.cloud){status.textContent='Actual Owner only';return}
  if(action.disabled)return;
  if(!confirm(""")
# Recover completed transitions before checking current workspace eligibility; do not
# start a new transaction until owner-bound account and active-session audits pass.
once("   const current=await window.AdvanceRoles.ownerCall({action:'status',id:r.id});\n   if(current.status==='not-provisioned'){",
"""   const current=await window.AdvanceRoles.ownerCall({action:'status',id:r.id});
   await freshEmployeeWorkspace(r,select.value,current);
   if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');
   if(current.status==='not-provisioned'){""")
# Freeze the selected target while async verification runs.
once("  action.disabled=true;\n  try{\n   await BOOT.flush();","  action.disabled=true;select.disabled=true;\n  try{\n   await BOOT.flush();")
once("status.textContent='Designation saved: '+r.employeeId+' · '+r.role;action.disabled=false;return}","status.textContent='Designation saved: '+r.employeeId+' · '+r.role;action.disabled=false;select.disabled=false;return}")
once("Retry or reopen the previous profile to recover.';action.disabled=false;}","Retry or reopen the previous profile to recover.';action.disabled=false;select.disabled=false;}")
once("Change Designation · عہدہ تبدیل کریں","Convert / Change Designation · عہدہ تبدیل کریں")
p.write_text(s)
