from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
marker='    // Confidential payroll: no access for shared-workspace Teachers.'
assert s.count(marker)==1
p.write_text(s.replace(marker,'''    // Private staff personal data and salary receipts, isolated from shared workspace.
    match /advanceEmploymentPrivate/{employeeId}/records/{recordKey} {
      function empReader() { return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin()); }
      function legalText(x) { return x is string && x.size() <= 250; }
      function validDetails(d) {
        return d is map && d.keys().hasOnly(['motherName','familyFatherPhone','brotherCount','sisterCount','marriageDate','siblings','education','experienceHistory','bankName','accountNumber']) &&
          legalText(d.motherName) && legalText(d.familyFatherPhone) && legalText(d.brotherCount) &&
          legalText(d.sisterCount) && legalText(d.marriageDate) && legalText(d.bankName) && legalText(d.accountNumber) &&
          d.siblings is list && d.siblings.size() <= 50 && d.education is list && d.education.size() <= 50 &&
          d.experienceHistory is list && d.experienceHistory.size() <= 50;
      }
      function validReceipt(d) {
        return d is map && d.keys().hasOnly(['name','mime','base64']) && legalText(d.name) &&
          d.mime in ['image/jpeg','image/png','application/pdf'] && d.base64 is string && d.base64.size() <= 164000;
      }
      function validEmployment(d) {
        return employeeId.matches('O1|[ATE][1-9][0-9]{0,8}') && d.employeeId == employeeId && d.recordKey == recordKey &&
          d.revision is int && d.revision > 0 &&
          ((recordKey == 'agreement' && d.keys().hasOnly(['employeeId','recordKey','revision','details']) && validDetails(d.details)) ||
           (recordKey.matches('receipt_[-a-zA-Z0-9_]{1,100}_[0-9]{4}-(0[1-9]|1[0-2])') &&
            d.keys().hasOnly(['employeeId','recordKey','revision','receipt']) && validReceipt(d.receipt)));
      }
      allow get: if empReader();
      allow create: if empReader() && validEmployment(request.resource.data) && request.resource.data.revision == 1;
      allow update: if empReader() && validEmployment(request.resource.data) && request.resource.data.revision == resource.data.revision + 1;
      allow list, delete: if false;
    }
'''+marker,1))

# Save the exact previous release rules before compiling scoped class grants.
Path('/tmp/pre-class-scope.rules').write_text(p.read_text())
import runpy
runpy.run_path(str(Path(__file__).with_name('advance-class-scope-rules.py')))

# The same verified school-local authority controls Add Role class permissions.
from pathlib import Path
m=runpy.run_path(str(Path(__file__).with_name('advance-full-owner-classes-rules.py')))
p.write_text(m['add'](p.read_text()))
