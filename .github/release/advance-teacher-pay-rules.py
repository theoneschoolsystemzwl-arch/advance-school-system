from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
marker='    match /advancePublicSchool/branding {'
assert s.count(marker)==1
s=s.replace(marker,'''    // Confidential payroll: no access for shared-workspace Teachers.
    match /advanceTeacherPayroll/{sessionId}/months/{payId} {
      function payrollAdmin() {
        return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());
      }
      function validPayroll(d) {
        return sessionId.matches('[-a-zA-Z0-9_]{1,100}') &&
          d.sessionId == sessionId && d.teacherId is string &&
          d.teacherId.matches('T[1-9][0-9]{0,8}') &&
          d.month is string && d.month.matches('[0-9]{4}-(0[1-9]|1[0-2])') &&
          payId == d.teacherId + '_' + d.month &&
          d.revision is int && d.revision > 0 &&
          d.basic is int && d.basic >= 0 && d.basic <= 100000000 &&
          d.net is int && d.net >= 0 && d.paid is int && d.paid >= 0 &&
          d.paid <= d.net && d.balance == d.net - d.paid &&
          d.frozen is bool;
      }
      allow get, list: if payrollAdmin();
      allow create: if payrollAdmin() && validPayroll(request.resource.data) && request.resource.data.revision == 1;
      allow update: if payrollAdmin() && validPayroll(request.resource.data) &&
        request.resource.data.revision == resource.data.revision + 1 &&
        (!resource.data.frozen || (!request.resource.data.frozen &&
         request.resource.data.diff(resource.data).affectedKeys().hasOnly(['frozen','paymentUnlocked','revision'])));
      allow delete: if false;
    }
'''+marker)
p.write_text(s)
