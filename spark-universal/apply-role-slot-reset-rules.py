"""Owner-only reset markers: distinguish password resets from other fencing operations."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
assert not a.output.exists()
s=a.source.read_text();anchor='    match /advanceReusableUidFence/{uid} {'
assert s.count(anchor)==1
s=s.replace(anchor,"""    match /advanceReusableRoleReset/{uid} {
      function validRoleReset(d) {
        let a=get(/databases/$(database)/documents/advanceSparkAccounts/$(d.roleId)).data;
        let f=getAfter(/databases/$(database)/documents/advanceReusableUidFence/$(uid)).data;
        return owner() && uid != request.auth.uid &&
          d.keys().hasOnly(['roleId','slot','generation','state','updatedAt']) &&
          d.roleId is string && d.roleId.matches('([ATE]|AC)[1-9][0-9]{0,8}') &&
          a.uid == uid && a.status == 'active' && a.profile.loginId == d.slot &&
          tossRoleRecoveryAlias(a.alias) && tossIdentityKey(d.generation) &&
          f.slot == d.slot && f.generation == d.generation && d.updatedAt == request.time &&
          ((d.state == 'waiting' && f.state == 'blocked') || (d.state == 'complete' && f.state == 'active'));
      }
      allow get: if owner();
      allow list, delete: if false;
      allow create: if validRoleReset(request.resource.data) && request.resource.data.state == 'waiting';
      allow update: if validRoleReset(request.resource.data) && request.resource.data.slot == resource.data.slot &&
        ((request.resource.data.state == 'waiting' && resource.data.state == 'complete') ||
         (request.resource.data.state == 'complete' && resource.data.state == 'waiting' &&
          request.resource.data.roleId == resource.data.roleId && request.resource.data.generation != resource.data.generation));
    }
"""+anchor)
a.output.write_text(s)
