"""Stage an Owner-only atomic role reassignment on the reviewed registry.
Never modifies the old role account authorization for non-EMP users.
"""
from pathlib import Path
import argparse
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('input',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
if a.output.exists():p.error('Output must be a new file')
s=a.input.read_text()
def once(old,new):
 global s
 if s.count(old)!=1:raise SystemExit('Registry anchor changed')
 s=s.replace(old,new,1)
once("d.keys().hasOnly(['ids','nextEmp','nextRole','revision']) &&",
 """d.keys().hasOnly(['ids','nextEmp','nextRole','revision','retiredIds','lastTransfer']) &&
          d.get('retiredIds',{}) is map && d.get('retiredIds',{}).size() <= 5000 &&
          !d.ids.keys().hasAny(d.get('retiredIds',{}).keys()) &&
          d.get('lastTransfer',{}) is map &&""")
once("allow create: if registryAdmin() && validRegistry(request.resource.data) && request.resource.data.revision == 1;",
 """allow create: if registryAdmin() && validRegistry(request.resource.data) &&
        request.resource.data.get('retiredIds',{}).size() == 0 &&
        request.resource.data.get('lastTransfer',{}).size() == 0 && request.resource.data.revision == 1;""")
once("""        request.resource.data.ids.diff(resource.data.ids).removedKeys().size() == 0 &&
        request.resource.data.ids.diff(resource.data.ids).changedKeys().size() == 0;""",
 """        ((request.resource.data.ids.diff(resource.data.ids).removedKeys().size() == 0 &&
          request.resource.data.ids.diff(resource.data.ids).changedKeys().size() == 0 &&
          request.resource.data.get('retiredIds',{}) == resource.data.get('retiredIds',{}) &&
          request.resource.data.get('lastTransfer',{}) == resource.data.get('lastTransfer',{})) ||
         (owner() && validEmployeeTransfer(resource.data,request.resource.data)));
      function validEmployeeTransfer(old,n) {
        let t = n.lastTransfer;
        let diff = n.ids.diff(old.ids);
        let retired = n.get('retiredIds',{}).diff(old.get('retiredIds',{}));
        return t.keys().hasOnly(['from','to','emp','revision']) && t.revision == n.revision &&
          tossEmployeeId(t.emp) && t.from.matches('[ATE][1-9][0-9]{0,8}') &&
          t.to.matches('[ATE][1-9][0-9]{0,8}') && t.from != t.to &&
          old.ids[t.from] == t.emp && n.ids[t.to] == t.emp &&
          diff.removedKeys().size() == 1 && diff.removedKeys().hasOnly([t.from]) &&
          diff.addedKeys().size() == 1 && diff.addedKeys().hasOnly([t.to]) &&
          diff.changedKeys().size() == 0 && retired.addedKeys().size() == 1 &&
          retired.addedKeys().hasOnly([t.from]) && retired.changedKeys().size() == 0 &&
          retired.removedKeys().size() == 0 && n.retiredIds[t.from] == t.emp &&
          !(t.to in old.get('retiredIds',{})) && n.nextEmp == old.nextEmp &&
          validEmployeeTransferAccounts(t);
      }
      function validEmployeeTransferAccounts(t) {
        let before = get(tossEmployeeAccount(t.from)).data;
        let after = getAfter(tossEmployeeAccount(t.from)).data;
        let target = getAfter(tossEmployeeAccount(t.to)).data;
        let binding = getAfter(tossEmployeeBinding(t.emp)).data;
        return before.status in ['active','pending'] && before.profile.loginId == t.emp &&
          !exists(tossEmployeeAccount(t.to)) &&
          after.status == 'blocked' && after.diff(before).affectedKeys().hasOnly(['status','updatedAt']) &&
          target.status == 'pending' && target.uid == '' && target.id == t.to &&
          target.profile.id == t.to && target.profile.loginId == t.emp &&
          target.profile.role == target.role && tossEmployeeType(t.to,target.role) &&
          !tossEmployeeType(t.from,target.role) && target.alias != before.alias &&
          binding.roleId == t.to && binding.alias == target.alias &&
          target.expiresAt > request.time && target.expiresAt <= request.time + duration.value(20,'m');
      }""")
once("allow update: if owner() || claim() || (!tossEmployeeId(resource.data.profile.get('loginId','')) && (managerUpdate() || roleEdit()));",
 """allow update: if (!tossRetiredRole(id) || (owner() && request.resource.data.status in ['blocked','deleted'] &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','updatedAt']))) &&
          (owner() || claim() || (!tossEmployeeId(resource.data.profile.get('loginId','')) && (managerUpdate() || roleEdit())));""")
once("function tossEmployeeRegistry() {",
 """function tossRetiredRole(roleId) {
  return roleId.matches('[ATE][1-9][0-9]{0,8}') && exists(tossEmployeeRegistry()) &&
    roleId in get(tossEmployeeRegistry()).data.get('retiredIds',{});
}
function tossEmployeeRegistry() {""")
a.output.write_text(s)
