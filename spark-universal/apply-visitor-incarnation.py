"""Add immutable visitor identity generation, preserving historical profile access."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('source',type=Path);p.add_argument('rules',type=Path);p.add_argument('output',type=Path)
a=p.parse_args();a.output.mkdir(parents=True,exist_ok=False)
s=a.source.read_text();r=a.rules.read_text()
old="const profile={uid:user.uid,name:n,phone:p,photo:'',alias,resetRequired:false"
assert s.count(old)==1,'Visitor registration changed'
s=s.replace(old,"const profile={identityKey:crypto.randomUUID(),uid:user.uid,name:n,phone:p,photo:'',alias,resetRequired:false",1)
old="d.keys().hasOnly(['uid','name','phone','photo','alias','resetRequired','job','admission','createdAt','updatedAt','blocked','reviewed']) &&"
assert r.count(old)==1,'Visitor profile rule changed'
r=r.replace(old,"d.keys().hasOnly(['uid','name','phone','photo','alias','resetRequired','job','admission','createdAt','updatedAt','blocked','reviewed','identityKey']) && (!('identityKey' in d) || tossIdentityKey(d.identityKey)) &&",1)
old="allow create: if avPasswordAuth() && avProfileValid(request.resource.data,id) &&"
assert r.count(old)==1,'Visitor create rule changed'
r=r.replace(old,old+" tossIdentityKey(request.resource.data.identityKey) &&",1)
(a.output/'employee.js').write_text(s);(a.output/'firestore.rules').write_text(r)
