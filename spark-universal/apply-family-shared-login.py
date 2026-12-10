"""Stage new family login issuance as AC-only; retain existing legacy records for verified migration."""
from pathlib import Path
import argparse
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('source',type=Path)
p.add_argument('rules',type=Path)
p.add_argument('out',type=Path)
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=False)
s=a.source.read_text()
anchor="if(action==='create'||action==='reset'){"
assert s.count(anchor)==1,'Account issuance anchor changed'
s=s.replace(anchor,"if(['create','reset'].includes(action)&&/^(?:ST[1-9][0-9]{0,8}|AC[1-9][0-9]{0,8}-[FM])$/.test(id))throw Error('Use the shared AC family login; students are records only');\n"+anchor,1)
rules=a.rules.read_text()
anchor="allow create: if (!tossEmployeeId(request.resource.data.profile.get('loginId',''))"
assert rules.count(anchor)==1,'Account creation rule anchor changed'
rules=rules.replace(anchor,"allow create: if !id.matches('ST[1-9][0-9]{0,8}|AC[1-9][0-9]{0,8}-[FM]') && (!tossEmployeeId(request.resource.data.profile.get('loginId',''))",1)
# Existing legacy sign-ins are not erased, but no legacy pending account may be
# activated, reset, or rebound to a different Firebase UID. Blocking and deleting
# remain available to the Owner so that migration can be completed safely.
anchor="allow update: if tossIncarnationUnchanged(id,resource.data,request.resource.data)"
assert rules.count(anchor)==1,'Account update rule anchor changed'
rules=rules.replace(anchor,"allow update: if (!id.matches('ST[1-9][0-9]{0,8}|AC[1-9][0-9]{0,8}-[FM]') || request.resource.data.status in ['blocked','deleted'] || (resource.data.status == 'active' && request.resource.data.status == 'active' && request.resource.data.uid == resource.data.uid && request.resource.data.alias == resource.data.alias)) && tossIncarnationUnchanged(id,resource.data,request.resource.data)",1)
(a.out/'role-accounts.js').write_text(s)
(a.out/'firestore.rules').write_text(rules)
