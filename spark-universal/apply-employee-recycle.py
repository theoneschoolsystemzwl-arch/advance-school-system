"""Stage the verified cleanup-gated release and new backing-key allocation."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'role-accounts.js'
s=p.read_text()
anchor='async function ownerCall(payload){'
assert s.count(anchor)==1
s=s.replace(anchor,Path(__file__).with_name('employee-number-recycle.js').read_text()+'\n'+anchor,1)
anchor="if(action==='employeeRoleTransition')"
assert s.count(anchor)==1
s=s.replace(anchor,"if(action==='employeeReleaseNumber')return employeeReleaseNumber(f,id);\nif(action==='employeeReuseNumber')return employeeReuseNumber(f,id,payload.employeeId);\n"+anchor,1)
p.write_text(s)
s=p.read_text()
anchor='window.AdvanceRoles={employeeCredentials:credential,'
assert s.count(anchor)==1
p.write_text(s.replace(anchor,anchor+'employeeReleasedNumberInventory:async()=>employeeReleasedNumberInventory((await context()).f),',1))
