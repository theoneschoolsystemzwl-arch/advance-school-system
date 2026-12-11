"""Stage the atomic designation transfer backend in the reviewed Spark role script."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'role-accounts.js'
source=p.read_text()
anchor='async function ownerCall(payload){'
assert source.count(anchor)==1
source=source.replace(anchor,Path(__file__).with_name('employee-role-transition.js').read_text()+'\n'+anchor,1)
anchor="if(action==='employeeLoginAlias'){"
assert source.count(anchor)==1
source=source.replace(anchor,"if(action==='employeeRoleTransition')return employeeRoleTransition(f,id,payload.role);\nif(action==='employeeRoleTransitionStatus')return employeeRoleTransitionStatus(f,id);\n"+anchor,1)
p.write_text(source)

source=p.read_text()
anchor='window.AdvanceRoles={ownerCall,'
assert source.count(anchor)==1
p.write_text(source.replace(anchor,'window.AdvanceRoles={employeeCredentials:credential,ownerCall,',1))
