"""Give every new EMP account a unique employment incarnation; preserve on reset."""
from pathlib import Path
import sys
p=Path(sys.argv[1])/'role-accounts.js'
s=p.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new,1)
once("const universalEmployeeId=id=>","const employeeIncarnation=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);\nconst universalEmployeeId=id=>")
once("profile:{...a.profile,loginId:emp}","profile:{...a.profile,loginId:emp,identityKey:employeeIncarnation(a.profile?.identityKey)?a.profile.identityKey:crypto.randomUUID()}")
once("profile.loginId=issuedLogin;tx.set(account,","profile.loginId=issuedLogin;if(emp&&!employeeIncarnation(profile.identityKey))profile.identityKey=crypto.randomUUID();tx.set(account,")
# Keep the incarnation stable across role transfer and refuse old-to-new recovery.
once("const profile={id:to,loginId:emp,role:target,","const identityKey=previous.profile.identityKey;if(!employeeIncarnation(identityKey))throw Error('Employee identity requires a verified login upgrade or reset');\n  const profile={id:to,loginId:emp,identityKey,role:target,")
once("target.profile?.loginId!==emp||target.role!==roleOf(to)","target.profile?.loginId!==emp||target.role!==roleOf(to)||!employeeIncarnation(old.profile?.identityKey)||target.profile?.identityKey!==old.profile.identityKey")
p.write_text(s)
