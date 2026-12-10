"""Stage a school-local UID session fence. Reuse still requires verified record cleanup."""
import argparse,re
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('rules',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
assert not a.output.exists()
s=a.rules.read_text()
m=re.search(r"    function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '[^']+'; \}",s)
assert m
owner=m.group()
marker='__TOSS_EXACT_OWNER__';s=s.replace(owner,marker)
s=s.replace('request.auth != null','tossUidSessionAllowed()')
s=s.replace(marker,owner+"""
    // Every authenticated non-owner rule is fenced for reused credentials.
    // Existing accounts without a fence retain their current policy.
    function tossUidFence() {
      return /databases/$(database)/documents/advanceReusableUidFence/$(request.auth.uid);
    }
    function tossUidSessionAllowed() {
      return request.auth != null && (owner() || !exists(tossUidFence()) ||
        (get(tossUidFence()).data.state == 'active' &&
          request.auth.token.auth_time is int &&
          request.auth.token.auth_time > get(tossUidFence()).data.cutoff));
    }
    match /advanceReusableUidFence/{uid} {
      function validFence(d) {
        return owner() && uid != request.auth.uid &&
          d.keys().hasOnly(['slot','generation','state','cutoff','updatedAt']) &&
          d.slot is string && d.slot.matches('(EMP|AC|TV|PV)[1-9][0-9]{0,8}') && d.slot != 'EMP1' &&
          tossIdentityKey(d.generation) && d.state in ['blocked','active'] &&
          d.cutoff is int && d.cutoff >= 0 && d.cutoff * 1000 <= request.time.toMillis() &&
          d.updatedAt == request.time;
      }
      allow get: if owner();
      allow list, delete: if false;
      allow create: if validFence(request.resource.data) && request.resource.data.state == 'blocked';
      allow update: if validFence(request.resource.data) &&
        request.resource.data.slot == resource.data.slot &&
        request.resource.data.cutoff >= resource.data.cutoff &&
        (request.resource.data.state == 'blocked' ||
          (resource.data.state == 'blocked' &&
            request.resource.data.generation != resource.data.generation &&
            request.resource.data.cutoff > resource.data.cutoff));
    }
""")
a.output.write_text(s)
