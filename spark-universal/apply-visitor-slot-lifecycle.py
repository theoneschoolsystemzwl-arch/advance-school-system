"""Add explicit owner-mediated reuse/cleanup rules to staged, UID-fenced rules."""
from pathlib import Path
import argparse
p=argparse.ArgumentParser();p.add_argument('rules',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
assert not a.output.exists();s=a.rules.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,(old[:100],s.count(old));s=s.replace(old,new,1)
anchor="    function avAccount(id) {"
once(anchor,"""    function avReuseMarker(id) { return /databases/$(database)/documents/advanceReusableVisitorSlots/$(id); }
    function avReuseFence(uid) { return /databases/$(database)/documents/advanceReusableUidFence/$(uid); }
    function avReuseCleaning(id) {
      let p=get(avP(id)).data;
      return exists(avReuseMarker(id)) && get(avReuseMarker(id)).data.state == 'cleaning' &&
        get(avReuseMarker(id)).data.uid == p.uid && get(avReuseFence(p.uid)).data.state == 'blocked';
    }
    function avReuseVacant(id) {
      return exists(avReuseMarker(id)) && get(avReuseMarker(id)).data.state in ['cleaning','vacant'];
    }
    match /advanceReusableVisitorSlots/{id} {
      function valid(d) {
        return owner() && id.matches('(tv|pv)[1-9][0-9]{0,8}') &&
          d.keys().hasOnly(['id','uid','alias','generation','state','updatedAt']) &&
          d.id == id && d.uid != request.auth.uid &&
          d.uid == getAfter(avP(id)).data.uid && d.alias == getAfter(avP(id)).data.alias &&
          d.generation == getAfter(avP(id)).data.identityKey && tossIdentityKey(d.generation) &&
          d.state in ['cleaning','vacant','invited'] && d.updatedAt == request.time &&
          getAfter(avReuseFence(d.uid)).data.generation == d.generation &&
          (d.state == 'invited' ? getAfter(avReuseFence(d.uid)).data.state == 'active' : getAfter(avReuseFence(d.uid)).data.state == 'blocked');
      }
      allow get, list: if owner();
      allow delete: if false;
      allow create: if valid(request.resource.data) && request.resource.data.state == 'cleaning';
      allow update: if valid(request.resource.data) && request.resource.data.uid == resource.data.uid &&
        request.resource.data.alias == resource.data.alias &&
        ((request.resource.data.state == 'cleaning' && resource.data.state in ['cleaning','invited'] && request.resource.data.generation == resource.data.generation) ||
          (request.resource.data.state == 'vacant' && resource.data.state == 'cleaning' && request.resource.data.generation == resource.data.generation) ||
          (request.resource.data.state == 'invited' && resource.data.state == 'vacant' && request.resource.data.generation != resource.data.generation));
    }
"""+anchor)
once("allow get: if avKey(id);","""allow get: if applicantManager() || (avKey(id) && exists(avP(id)) &&
        !get(avP(id)).data.get('blocked',false) && !avReuseVacant(id));""")
anchor="      function managerReset() {"
once(anchor,"""      function reusableOwnerReplace() {
        let n=request.resource.data;
        let marker=getAfter(avReuseMarker(id)).data;
        let oldMarker=get(avReuseMarker(id)).data;
        return owner() && n.uid == resource.data.uid && n.alias == resource.data.alias &&
          n.job == resource.data.job && n.admission == resource.data.admission &&
          n.name == 'Reserved visitor slot' && n.phone == '03000000000' && n.photo == '' &&
          n.resetRequired == true && n.reviewed == false && n.identityKey == marker.generation &&
          marker.uid == n.uid && marker.alias == n.alias && marker.updatedAt == request.time &&
          ((oldMarker.state == 'cleaning' && marker.state == 'vacant' && n.blocked == true && n.identityKey == resource.data.identityKey) ||
           (oldMarker.state == 'vacant' && marker.state == 'invited' && n.blocked == false && n.identityKey != resource.data.identityKey));
      }
      function reusableClaim() {
        let n=request.resource.data;
        let m=get(avReuseMarker(id)).data;
        return avAccount(id) && resource.data.resetRequired == true && resource.data.name == 'Reserved visitor slot' &&
          m.state == 'invited' && m.generation == resource.data.identityKey && m.uid == request.auth.uid &&
          n.resetRequired == false && n.name != 'Reserved visitor slot' &&
          n.diff(resource.data).affectedKeys().hasOnly(['name','phone','resetRequired','updatedAt']);
      }
"""+anchor)
once("allow update: if avProfileValid(request.resource.data,id) && (selfUpdate() || managerReset() || managerFlags());",
"""allow update: if avProfileValid(request.resource.data,id) &&
        (reusableOwnerReplace() || (!avReuseVacant(id) && ((resource.data.name != 'Reserved visitor slot' && selfUpdate()) || (!exists(avReuseMarker(id)) && managerReset()) || managerFlags() || reusableClaim())) ||
         (owner() && avReuseCleaning(id) && managerFlags() && request.resource.data.blocked == true));""")
# prevent owner/manager edits and new writes while cleanup is in progress;
# allow exact owner deletion only under the cleaning marker.
a1=s.index("      match /applications/{kind} {",s.index("    match /advanceVisitorProfiles/{id} {"))
a2=s.index("    // Only school-wide point value",a1)
section=s[a1:a2]
assert section.count("allow delete: if false;")==1
section=section.replace("allow delete: if false;","allow delete: if owner() && avReuseCleaning(id);")
assert section.count("allow update, delete: if false;")==2
section=section.replace("allow update, delete: if false;","allow update: if false;\n        allow delete: if owner() && avReuseCleaning(id);")
section=section.replace("allow update: if validApplication()","allow update: if !avReuseVacant(id) && validApplication()")
section=section.replace("allow create: if request.resource.data.keys().hasAll(['sender','text','createdAt'])","allow create: if !avReuseVacant(id) && request.resource.data.keys().hasAll(['sender','text','createdAt'])")
s=s[:a1]+section+s[a2:]
# A public count reveals no identity or UID and prevents allocating additional Auth accounts while a reusable number is waiting.
once("    function avC(kind) {", """    function avVacantCount(kind) {
      let p=/databases/$(database)/documents/advanceVisitorVacancy/$(kind);
      return exists(p) ? get(p).data.count : 0;
    }
    match /advanceVisitorVacancy/{kind} {
      allow get: if kind in ['Teacher','Parent'];
      allow list, delete: if false;
      allow create, update: if owner() && kind in ['Teacher','Parent'] &&
        request.resource.data.keys().hasOnly(['count','updatedAt']) &&
        request.resource.data.count is int && request.resource.data.count >= 0 &&
        request.resource.data.count <= 5000 && request.resource.data.updatedAt == request.time;
    }
    function avC(kind) {""")
once("return avPasswordAuth() && kind in ['Teacher','Parent'] && d.keys()", "return avPasswordAuth() && kind in ['Teacher','Parent'] && avVacantCount(kind) == 0 && d.keys()")
a.output.write_text(s)
