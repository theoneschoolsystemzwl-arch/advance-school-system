"""Stage fresh-school Owner registration and designation UI (do not publish)."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'employee.js'
s=p.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new,1)
anchor='function agreement(role,existing=null,source=null,mount=false){'
once(anchor,Path(__file__).with_name('employee-role-workspace.js').read_text()+'\n'+Path(__file__).with_name('employee-role-ui.js').read_text()+'\n'+anchor+
 "if(!existing&&!source&&role!=='Owner')return basicEmployeeRegistration();")
once("box.append(B('Role Edit',()=>permissions(id)),", "employeeDesignationControls(box,r);box.append(B('Role Edit',()=>permissions(id)),")
once("function unifiedStaffLabel(r){return [unifiedStaffId(r.id),r.id,r.name].filter(Boolean).join(' · ')}",
 "function unifiedStaffLabel(r){return [unifiedStaffId(r.id)||r.id,r.name].filter(Boolean).join(' · ')}")
once("E('small',r.name||r.id),E('small',r.id)","E('small',r.name||r.id)")
once('window.AdvanceEmployee={visitorAlertsMount,','window.AdvanceEmployee={employeeIdentitySettings,visitorAlertsMount,')
p.write_text(s)
