"""Immutable school-local identities for new AC/ST records and AC authentication."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('academic',type=Path);p.add_argument('roles',type=Path);p.add_argument('rules',type=Path);p.add_argument('output',type=Path)
a=p.parse_args();a.output.mkdir(parents=True,exist_ok=False)
def once(s,old,new):
 assert s.count(old)==1,('Reviewed anchor changed',old[:100],s.count(old))
 return s.replace(old,new,1)
s=a.academic.read_text()
# This happens only for a new admission, after the form and async photo data have
# been revalidated. Existing edits and transfers retain their prior identities.
s=once(s,"loginId:z.account,loginStatus:'Not provisioned'};registry.parents[z.account]=parent;",
 "loginId:z.account,loginStatus:'Not provisioned',identityKey:crypto.randomUUID()};registry.parents[z.account]=parent;")
s=once(s,"let child=z.children[i];child.p.loginId=z.account;registry.students[child.p.ad]=child.p;",
 "let child=z.children[i];child.p.loginId=z.account;child.p.identityKey=crypto.randomUUID();registry.students[child.p.ad]=child.p;")
s=once(s,"profile.loginId=a;delete profile.loginStatus;x.familyEnrollments[id]",
 "if(!r&&!e)profile.identityKey=crypto.randomUUID();profile.loginId=a;delete profile.loginStatus;x.familyEnrollments[id]")
r=a.roles.read_text()
r=once(r,"if(emp&&!employeeIncarnation(profile.identityKey))profile.identityKey=crypto.randomUUID();tx.set(account,",
 """if(emp&&!employeeIncarnation(profile.identityKey))profile.identityKey=crypto.randomUUID();
if(familyId(id)){
 const key=S.academic?.familyRegistry?.parents?.[id]?.identityKey;
 if(key!==undefined&&!employeeIncarnation(key))throw Error('Family identity requires review');
 if(employeeIncarnation(profile.identityKey)&&key&&profile.identityKey!==key)throw Error('Family record changed; verify the existing identity before reset');
 if(!employeeIncarnation(profile.identityKey))profile.identityKey=key||crypto.randomUUID();
}
tx.set(account,""")
rules=a.rules.read_text()
rules=once(rules,"(!tossEmployeeId(request.resource.data.profile.get('loginId','')) || tossIdentityKey(request.resource.data.profile.get('identityKey','')))",
 "((!id.matches('AC[1-9][0-9]{0,8}') && !tossEmployeeId(request.resource.data.profile.get('loginId',''))) || tossIdentityKey(request.resource.data.profile.get('identityKey','')))")
(a.output/'academic.js').write_text(s);(a.output/'role-accounts.js').write_text(r);(a.output/'firestore.rules').write_text(rules)
