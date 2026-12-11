"""Fence stale member projections when a public identifier or UID is reused."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('rules',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
a.output.mkdir(parents=True,exist_ok=False)
s=a.source.read_text();r=a.rules.read_text()
def once(src,o,n):
 assert src.count(o)==1,(o[:120],src.count(o));return src.replace(o,n,1)
s=once(s,"const known=new Map(existing?.docs.map(s=>[s.id,s.data().payload])||[]);","const known=new Map(existing?.docs.map(s=>[s.id,s.data()])||[]);")
s=once(s,"if((target?(await f.db.getDocFromServer(ref)).data()?.payload:known.get(id))!==payload)await f.db.setDoc(ref,{payload});",
"""const identityKey=a.profile?.identityKey,prior=target?(await f.db.getDocFromServer(ref)).data():known.get(id);
    if(identityKey!==undefined&&!employeeIncarnation(identityKey))throw Error('Family identity needs review');
    if(prior?.payload!==payload||prior?.identityKey!==identityKey)await f.db.setDoc(ref,identityKey===undefined?{payload}:{payload,identityKey});""")
s=once(s,"if(checked&&((known?.payload===payload&&Date.now()-checked<600000)||(!known&&Date.now()-checked<120000)))continue;",
"""const workspaceKey=S.employeeDirectory?.records?.[id]?.identityKey||familyProjectionKey(id);
    if(checked&&((known?.payload===payload&&known?.identityKey===workspaceKey&&Date.now()-checked<600000)||(!known&&Date.now()-checked<120000)))continue;""")
s=once(s,"if(!a||a.status!=='active'||!a.uid||!['Teacher','Parent','Student'].includes(a.role)||!familyProjectionMatches(id,a))continue;",
"""if(!a||a.status!=='active'||!a.uid||!['Teacher','Parent','Student'].includes(a.role)||!familyProjectionMatches(id,a))continue;
    const identityKey=a.profile?.identityKey;
    if(identityKey!==undefined&&!employeeIncarnation(identityKey))continue;
    if(workspaceKey!==undefined&&identityKey!==workspaceKey)continue;""")
s=once(s,"if(known?.payload!==payload||known?.uid!==a.uid){const next={uid:a.uid,role:a.role,payload};",
"""if(known?.payload!==payload||known?.uid!==a.uid||known?.identityKey!==identityKey){const next={uid:a.uid,role:a.role,payload,...(identityKey===undefined?{}:{identityKey})};""")
s=once(s,"d=raw?JSON.parse(raw):await panelRecord(x,p);","d=raw?JSON.parse(raw):(p.identityKey?null:await panelRecord(x,p));")
r=once(r,"    match /advanceFamilyDashboards/{id} {","""    function roleProjectionIdentity(id,d) {
      let k=get(roleDoc(id)).data.profile.get('identityKey','');
      return d.get('identityKey','') == k && (k == '' || tossIdentityKey(k));
    }
    match /advanceFamilyDashboards/{id} {""")
r=once(r,"allow get: if familyManager() || familyMember(id);\n      allow list, delete: if familyManager();",
"""allow get: if familyManager() || (familyMember(id) && (!exists(/databases/$(database)/documents/advanceFamilyDashboards/$(id)) || roleProjectionIdentity(id,resource.data)));
      allow list, delete: if familyManager();""")
r=once(r,"request.resource.data.keys().hasOnly(['payload']) && request.resource.data.payload is string && request.resource.data.payload.size() <= 850000;",
"""request.resource.data.keys().hasOnly(['payload','identityKey']) && roleProjectionIdentity(id,request.resource.data) &&
        request.resource.data.payload is string && request.resource.data.payload.size() <= 850000;""")
r=once(r,"resource.data.uid == request.auth.uid && resource.data.role == get(roleDoc(id)).data.role))",
"resource.data.uid == request.auth.uid && resource.data.role == get(roleDoc(id)).data.role && roleProjectionIdentity(id,resource.data)))")
r=once(r,"request.resource.data.keys().hasOnly(['uid','role','payload']) &&",
"request.resource.data.keys().hasOnly(['uid','role','payload','identityKey']) && roleProjectionIdentity(id,request.resource.data) &&")
(a.output/'role-accounts.js').write_text(s);(a.output/'firestore.rules').write_text(r)
