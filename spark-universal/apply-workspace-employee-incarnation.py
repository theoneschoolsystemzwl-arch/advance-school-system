"""Bind new Employee workspace records and Auth profiles to the same immutable identity key."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('employee',type=Path);p.add_argument('roles',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
a.output.mkdir(parents=True,exist_ok=False)
s=a.employee.read_text();r=a.roles.read_text()
def once(src,o,n):
 assert src.count(o)==1,(o[:100],src.count(o));return src.replace(o,n,1)
s=once(s,"d.records[reserved.id]={...profile,id:reserved.id,employeeId:reserved.employeeId,role:'Employee',",
"d.records[reserved.id]={...profile,id:reserved.id,employeeId:reserved.employeeId,identityKey:crypto.randomUUID(),role:'Employee',")
s=once(s,"const entry={...r,...profile,id,employeeId:reserved.employeeId,role,",
"const entry={...r,...profile,id,employeeId:reserved.employeeId,...(!r&&role!=='Owner'?{identityKey:crypto.randomUUID()}:r?.identityKey?{identityKey:r.identityKey}:{}),role,")
# Designation transfer is the same person. Its workspace key must not be replaced.
s=once(s,"'nationality','joiningDate'])","'nationality','joiningDate','identityKey'])")
r=once(r,"if(emp&&!employeeIncarnation(profile.identityKey))profile.identityKey=crypto.randomUUID();",
"""if(emp){
 const workspaceKey=S.employeeDirectory?.records?.[id]?.identityKey;
 if(workspaceKey!==undefined&&!employeeIncarnation(workspaceKey))throw Error('Invalid Employee workspace identity');
 if(employeeIncarnation(profile.identityKey)&&workspaceKey&&profile.identityKey!==workspaceKey)throw Error('Employee workspace identity changed; review before reset');
 if(!employeeIncarnation(profile.identityKey))profile.identityKey=workspaceKey||crypto.randomUUID();
}""")
(a.output/'employee.js').write_text(s);(a.output/'role-accounts.js').write_text(r)
