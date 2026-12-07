from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
marker='    // Confidential payroll: no access for shared-workspace Teachers.'
assert s.count(marker)==1
Path('/tmp/pre-staff-pay.rules').write_text(s)
p.write_text(s.replace(marker,'''    // Permanent school-local employee serials, independent of role login IDs.
    match /advanceStaffRegistry/identity {
      function registryAdmin() {
        return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());
      }
      function validRegistry(d) {
        return d.keys().hasOnly(['ids','nextEmp','nextRole','revision']) &&
          d.ids is map && d.ids.O1 == 'EMP1' && d.ids.size() <= 5000 &&
          d.nextEmp is int && d.nextEmp >= 2 && d.nextEmp <= 1000000000 &&
          d.nextRole is map && d.nextRole.keys().hasOnly(['A','T','E']) &&
          d.nextRole.A is int && d.nextRole.T is int && d.nextRole.E is int &&
          d.nextRole.A >= 1 && d.nextRole.T >= 1 && d.nextRole.E >= 1 &&
          d.revision is int && d.revision > 0;
      }
      allow get: if registryAdmin();
      allow create: if registryAdmin() && validRegistry(request.resource.data) && request.resource.data.revision == 1;
      allow update: if registryAdmin() && validRegistry(request.resource.data) &&
        request.resource.data.revision == resource.data.revision + 1 &&
        request.resource.data.nextEmp >= resource.data.nextEmp &&
        request.resource.data.nextRole.A >= resource.data.nextRole.A &&
        request.resource.data.nextRole.T >= resource.data.nextRole.T &&
        request.resource.data.nextRole.E >= resource.data.nextRole.E &&
        request.resource.data.ids.diff(resource.data.ids).removedKeys().size() == 0 &&
        request.resource.data.ids.diff(resource.data.ids).changedKeys().size() == 0;
      allow list, delete: if false;
    }
    // Confidential Admin and Employee payroll, independent of Teacher pay.
    match /advanceStaffPayroll/{sessionId}/months/{payId} {
      function staffPayrollAdmin() {
        return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());
      }
      function staffAmount(v) { return v is int && v >= 0 && v <= 9999999999; }
      function validStaffPayroll(d) {
        return sessionId.matches('[-a-zA-Z0-9_]{1,100}') &&
          d.keys().hasOnly(['sessionId','role','staffId','staffName','month','payDate','basic','bonus','deduction','paid','net','balance','revision']) &&
          d.sessionId == sessionId && d.staffId is string &&
          ((d.role == 'Owner' && d.staffId == 'O1') ||
           (d.role == 'Admin' && d.staffId.matches('A[1-9][0-9]{0,8}')) ||
           (d.role == 'Employee' && d.staffId.matches('E[1-9][0-9]{0,8}'))) &&
          d.staffName is string && d.staffName.size() <= 250 &&
          d.month is string && d.month.matches('[0-9]{4}-(0[1-9]|1[0-2])') &&
          payId == d.staffId + '_' + d.month && d.payDate is string &&
          d.payDate.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}') &&
          staffAmount(d.basic) && staffAmount(d.bonus) && staffAmount(d.deduction) &&
          staffAmount(d.paid) && d.net == d.basic + d.bonus - d.deduction &&
          d.paid <= d.net && d.balance == d.net - d.paid &&
          d.revision is int && d.revision > 0;
      }
      allow get, list: if staffPayrollAdmin();
      allow create: if staffPayrollAdmin() && validStaffPayroll(request.resource.data) && request.resource.data.revision == 1;
      allow update: if staffPayrollAdmin() && validStaffPayroll(request.resource.data) &&
        request.resource.data.revision == resource.data.revision + 1;
      allow delete: if false;
    }
'''+marker,1))
