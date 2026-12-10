"""Only a reviewed, privileged cleanup proof can free an EMP number. Staging only."""
from pathlib import Path
import argparse
p=argparse.ArgumentParser(description=__doc__);p.add_argument('input',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
if a.output.exists():p.error('Output must be new')
s=a.input.read_text()
def once(old,new):
 global s
 if s.count(old)!=1:raise SystemExit('Reviewed anchor changed: '+old[:90])
 s=s.replace(old,new,1)
once("function tossEmployeeRegistry() {", """function tossCleanupProof(id) {
  return /databases/$(database)/documents/advanceVerifiedEmployeeCleanup/$(id);
}
function tossIdentityKey(key) {
  return key is string && key.matches('[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}');
}
function tossCleanupVerified(id,emp,old) {
  let p = get(tossCleanupProof(id)).data;
  let workspace = /databases/$(database)/documents/advanceOwnerWorkspace/$(request.auth.uid);
  return p.verified == true && p.authDeleted == true && p.workspacePurged == true && p.privateRecordsPurged == true &&
    p.roleId == id && p.employeeId == emp && p.identityKey == old.profile.identityKey && p.uid == old.uid &&
    p.alias == old.alias && p.retiredAliases == old.get('retiredAliases',[]) &&
    get(workspace).data.revision == p.workspaceRevision && getAfter(workspace).data.revision == p.workspaceRevision &&
    tossIdentityKey(p.identityKey) && p.projectId is string && p.projectId.matches('[a-z0-9-]+') &&
    old.alias.matches('school-[a-f0-9]{48}@' + p.projectId + '[.]firebaseapp[.]com') && p.workspaceSha256.matches('[a-f0-9]{64}') && p.workspaceRevision is int && p.workspaceRevision > 0;
}
function tossEmployeeReleaseAllowed(emp) {
  let b = get(tossEmployeeBinding(emp)).data;
  let before = get(tossEmployeeAccount(b.roleId)).data;
  let reg = getAfter(tossEmployeeRegistry()).data;
  return owner() && before.status == 'deleted' && reg.freeEmp[emp] == b.roleId &&
    reg.retiredIds[b.roleId] == emp && !(b.roleId in reg.ids) &&
    tossCleanupVerified(b.roleId,emp,before);
}
match /advanceVerifiedEmployeeCleanup/{id} {
  allow get: if owner();
  allow list, create, update, delete: if false;
}
function tossEmployeeRegistry() {""")
# exact collection-specific delete policies
once("allow delete: if false;\n}\nmatch /advanceEmployeeLoginBindings/{emp}","allow delete: if tossEmployeeReleaseAllowed(emp);\n}\nmatch /advanceEmployeeLoginBindings/{emp}")
once("tossEmployeeWriteValid(emp,request.resource.data,getAfter(tossEmployeeRoute(emp)).data);\n  allow delete: if false;","tossEmployeeWriteValid(emp,request.resource.data,getAfter(tossEmployeeRoute(emp)).data);\n  allow delete: if tossEmployeeReleaseAllowed(emp);")
once("['ids','nextEmp','nextRole','revision','retiredIds','lastTransfer']","['ids','nextEmp','nextRole','revision','retiredIds','lastTransfer','freeEmp','lastRelease','lastReuse']")
once("d.get('lastTransfer',{}) is map &&","""d.get('lastTransfer',{}) is map &&
          d.get('freeEmp',{}) is map && d.get('freeEmp',{}).size() <= 5000 &&
          !d.ids.values().hasAny(d.get('freeEmp',{}).keys()) &&
          d.get('lastRelease',{}) is map && d.get('lastReuse',{}) is map &&""")
once("request.resource.data.get('lastTransfer',{}).size() == 0 &&","""request.resource.data.get('lastTransfer',{}).size() == 0 &&
        request.resource.data.get('freeEmp',{}).size() == 0 &&
        request.resource.data.get('lastRelease',{}).size() == 0 &&
        request.resource.data.get('lastReuse',{}).size() == 0 &&""")
once("""          request.resource.data.get('lastTransfer',{}) == resource.data.get('lastTransfer',{})) ||
         (owner() && validEmployeeTransfer(resource.data,request.resource.data)));""",
"""          request.resource.data.get('lastTransfer',{}) == resource.data.get('lastTransfer',{}) &&
          sameRecycleFields(resource.data,request.resource.data)) ||
         (owner() && ((sameRecycleFields(resource.data,request.resource.data) && validEmployeeTransfer(resource.data,request.resource.data)) ||
           validEmployeeRelease(resource.data,request.resource.data) || validEmployeeReuse(resource.data,request.resource.data))));
      function sameRecycleFields(old,n) {
        return n.get('freeEmp',{}) == old.get('freeEmp',{}) &&
          n.get('lastRelease',{}) == old.get('lastRelease',{}) &&
          n.get('lastReuse',{}) == old.get('lastReuse',{});
      }
      function validEmployeeRelease(old,n) {
        let t = n.lastRelease;
        let diff = n.ids.diff(old.ids);
        let retired = n.retiredIds.diff(old.get('retiredIds',{}));
        let free = n.freeEmp.diff(old.get('freeEmp',{}));
        return t.keys().hasOnly(['emp','from','revision']) && t.revision == n.revision &&
          tossEmployeeId(t.emp) && t.from.matches('[ATE][1-9][0-9]{0,8}') &&
          old.ids[t.from] == t.emp && diff.removedKeys().size() == 1 &&
          diff.removedKeys().hasOnly([t.from]) && diff.addedKeys().size() == 0 && diff.changedKeys().size() == 0 &&
          retired.addedKeys().size() == 1 && retired.addedKeys().hasOnly([t.from]) &&
          retired.removedKeys().size() == 0 && retired.changedKeys().size() == 0 && n.retiredIds[t.from] == t.emp &&
          free.addedKeys().size() == 1 && free.addedKeys().hasOnly([t.emp]) && n.freeEmp[t.emp] == t.from &&
          free.changedKeys().size() == 0 && free.removedKeys().size() == 0 &&
          n.nextEmp == old.nextEmp && n.nextRole == old.nextRole &&
          n.get('lastTransfer',{}) == old.get('lastTransfer',{}) && n.get('lastReuse',{}) == old.get('lastReuse',{}) &&
          validReleaseAccounts(t);
      }
      function validReleaseAccounts(t) {
        let before = get(tossEmployeeAccount(t.from)).data;
        let after = getAfter(tossEmployeeAccount(t.from)).data;
        return before.status == 'deleted' && before.profile.loginId == t.emp &&
          tossCleanupVerified(t.from,t.emp,before) &&
          after.keys().hasOnly(['id','role','status','uid','alias','identityKey','updatedAt']) &&
          after.id == t.from && after.role == before.role && after.status == 'deleted' &&
          after.uid == '' && after.alias == '' && after.identityKey == before.profile.identityKey &&
          !existsAfter(tossEmployeeRoute(t.emp)) && !existsAfter(tossEmployeeBinding(t.emp));
      }
      function validEmployeeReuse(old,n) {
        let t = n.lastReuse;
        let diff = n.ids.diff(old.ids);
        let free = n.freeEmp.diff(old.get('freeEmp',{}));
        return t.keys().hasOnly(['emp','from','to','revision']) && t.revision == n.revision &&
          tossEmployeeId(t.emp) && t.from.matches('[ATE][1-9][0-9]{0,8}') && t.to.matches('E[1-9][0-9]{0,8}') &&
          old.freeEmp[t.emp] == t.from && old.retiredIds[t.from] == t.emp && n.ids[t.to] == t.emp &&
          diff.addedKeys().size() == 1 && diff.addedKeys().hasOnly([t.to]) &&
          diff.removedKeys().size() == 0 && diff.changedKeys().size() == 0 &&
          free.removedKeys().size() == 1 && free.removedKeys().hasOnly([t.emp]) &&
          free.addedKeys().size() == 0 && free.changedKeys().size() == 0 &&
          n.retiredIds == old.retiredIds && n.nextEmp == old.nextEmp &&
          n.nextRole.E == old.nextRole.E + 1 && n.nextRole.A == old.nextRole.A && n.nextRole.T == old.nextRole.T &&
          n.get('lastTransfer',{}) == old.get('lastTransfer',{}) && n.get('lastRelease',{}) == old.get('lastRelease',{}) &&
          !exists(tossEmployeeAccount(t.to)) && validReuseProof(t);
      }
      function validReuseProof(t) {
        let before = get(tossEmployeeAccount(t.from)).data;
        let p = get(tossCleanupProof(t.from)).data;
        return before.status == 'deleted' && before.uid == '' && before.alias == '' &&
          p.verified == true && p.authDeleted == true && p.workspacePurged == true && p.privateRecordsPurged == true &&
          p.identityKey == before.identityKey && p.roleId == t.from && p.employeeId == t.emp;
      }""")
once("target.profile.role == target.role && tossEmployeeType(t.to,target.role) &&",
     "target.profile.role == target.role && tossIdentityKey(before.profile.identityKey) && target.profile.identityKey == before.profile.identityKey && tossEmployeeType(t.to,target.role) &&")
once("function tossEmployeeReleaseAllowed(emp) {",
 """function tossIncarnationUnchanged(id,before,after) {
  let profile = before.get('profile',{});
  let key = profile.get('identityKey','');
  return !tossIdentityKey(key) || after.get('profile',{}).get('identityKey','') == key ||
    (owner() && after.status == 'deleted' && after.get('identityKey','') == key &&
      getAfter(tossEmployeeRegistry()).data.freeEmp[profile.loginId] == id &&
      tossCleanupVerified(id,profile.loginId,before));
}
function tossEmployeeReleaseAllowed(emp) {""")
once("allow update: if (!tossRetiredRole(id) || (owner() && request.resource.data.status in ['blocked','deleted'] &&",
     "allow update: if tossIncarnationUnchanged(id,resource.data,request.resource.data) && (!tossRetiredRole(id) || (owner() && request.resource.data.status in ['blocked','deleted'] &&")
once("allow create: if (owner() && schoolId(id)) || (manageId(id) && validPending() && (request.resource.data.role != 'Admin' || fullPermissions(request.resource.data.profile.permissions)));",
     """allow create: if (!tossEmployeeId(request.resource.data.profile.get('loginId','')) || tossIdentityKey(request.resource.data.profile.get('identityKey',''))) &&
       ((owner() && schoolId(id)) || (manageId(id) && validPending() && (request.resource.data.role != 'Admin' || fullPermissions(request.resource.data.profile.permissions))));""")
a.output.write_text(s)
