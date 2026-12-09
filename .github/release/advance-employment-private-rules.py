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

# Per-class read-only flags: legacy ACLs without flags retain their existing rights.
# The same class grant controls direct Firestore writes, including Diary.
Path('/tmp/pre-class-permission-modes.rules').write_text(p.read_text())
source=p.read_text()
def replace_permission(a,b):
    global source
    assert source.count(a)==1,(a,source.count(a))
    source=source.replace(a,b,1)
replace_permission("d.module in grant().modules && (!('modules' in a) || d.module in a.modules) &&",
    "d.module in grant().modules && (!('modules' in a) || d.module in a.modules) && (!('readOnly' in a) || !(d.module in a.readOnly)) &&")
replace_permission("'diaryDates','modules','syllabusSlots','calendarDates']",
    "'diaryDates','modules','syllabusSlots','calendarDates','readOnly']")
replace_permission("request.resource.data.acl.attendanceDates.size() <= 1100",
    """request.resource.data.acl.attendanceDates.size() <= 1100 &&
            (!('readOnly' in request.resource.data.acl) ||
              (request.resource.data.acl.readOnly is list &&
               'modules' in request.resource.data.acl &&
               request.resource.data.acl.readOnly.hasOnly(request.resource.data.acl.modules)))""")
replace_permission("(!canWrite || grant.duty == 'Teacher')",
    "(!canWrite || (grant.duty == 'Teacher' && (!('readOnly' in cls.acl) || !('diary' in cls.acl.readOnly))))")
# The same registry is the class ACL allowlist; no new class tab is implicitly granted.
activities=runpy.run_path(str(Path(__file__).with_name('advance-class-permission-modes.py')))['ACTIVITIES']
assert set(activities)=={'studentAttendance','friday','exams','diary','syllabus','calendar'}, 'Register and audit server authorization for every new activity'
p.write_text(source)

# Personal attendance is private, timestamped and audited before hosting publication.
runpy.run_path(str(Path(__file__).with_name('advance-teacher-punch-rules.py')))
# Canonical AC family IDs, preserving the migration baseline.
runpy.run_path(str(Path(__file__).with_name('advance-family-login-rules.py')))

runpy.run_path(str(Path(__file__).with_name('advance-family-dashboard-rules.py')))

# Keep the exact prior production rules for the fail-closed publisher.
Path('/tmp/pre-owner-pay-family.rules').write_text(p.read_text())
parity=runpy.run_path(str(Path(__file__).with_name('advance-owner-pay-family-parity.py')))
p.write_text(parity['apply_rules'](p.read_text()))

# Two-stage Applicant account and private message access.
Path('/tmp/pre-applicant-portal.rules').write_text(p.read_text())
applicant=runpy.run_path(str(Path(__file__).with_name('advance-applicant-build.py')))
p.write_text(applicant['apply_rules'](p.read_text()))
Path('/tmp/pre-self-applicant-portal.rules').write_text(applicant['remove_self_rules'](p.read_text()))
Path('/tmp/pre-numbered-visitor.rules').write_text(p.read_text().replace((Path(__file__).parent/'advance-self-applicant-rules.txt').read_text(),(Path(__file__).parent/'advance-self-applicant-previous-rules.txt').read_text(),1))
Path('/tmp/pre-simple-visitor.rules').write_text(p.read_text().replace((Path(__file__).parent/'advance-self-applicant-rules.txt').read_text(),(Path(__file__).parent/'advance-self-applicant-numbered-rules.txt').read_text(),1))
Path('/tmp/pre-separated-visitor.rules').write_text(p.read_text().replace((Path(__file__).parent/'advance-self-applicant-rules.txt').read_text(),(Path(__file__).parent/'advance-self-applicant-simple-rules.txt').read_text(),1))
