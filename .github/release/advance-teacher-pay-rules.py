from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
marker='    match /advancePublicSchool/branding {'
assert s.count(marker)==1
s=s.replace(marker,'''    // Private teacher agreement attachments and bank information, per school/session.
    match /advanceTeacherAgreementPrivate/{sessionId}/teachers/{teacherId} {
      function agreementAdmin() {
        return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());
      }
      function validAttachment(v) {
        return v is map && v.keys().hasOnly(['name','mime','base64']) &&
          v.name is string && v.name.size() <= 250 &&
          v.mime in ['application/pdf','image/jpeg','image/png'] &&
          v.base64 is string && v.base64.size() <= 164000;
      }
      function validAgreement(d) {
        return sessionId.matches('[-a-zA-Z0-9_]{1,100}') &&
          teacherId.matches('T[1-9][0-9]{0,8}') &&
          d.keys().hasOnly(['sessionId','teacherId','bankName','accountNumber','documents','revision']) &&
          d.sessionId == sessionId && d.teacherId == teacherId && d.revision is int &&
          d.bankName is string && d.bankName.size() <= 250 &&
          d.accountNumber is string && d.accountNumber.size() <= 250 &&
          d.documents is map && d.documents.keys().hasOnly(['qualification','idCard','medical']) &&
          (!('qualification' in d.documents) || validAttachment(d.documents.qualification)) &&
          (!('idCard' in d.documents) || validAttachment(d.documents.idCard)) &&
          (!('medical' in d.documents) || validAttachment(d.documents.medical));
      }
      allow get, list: if agreementAdmin();
      allow create: if agreementAdmin() && validAgreement(request.resource.data) && request.resource.data.revision == 1;
      allow update: if agreementAdmin() && validAgreement(request.resource.data) &&
        request.resource.data.revision == resource.data.revision + 1;
      allow delete: if false;
    }
    // Confidential payroll: no access for shared-workspace Teachers.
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

# Test the UID-bound, reversible full authority migration with the existing emulator.
import runpy
previous=p.read_text()
Path('/tmp/pre-full-owner.rules').write_text(previous)
migration=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))
desired=migration['add_full_owner_authority'](previous)
assert migration['prior_full_owner_authority'](desired)==previous
p.write_text(desired)
