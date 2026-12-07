from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
marker='    // Confidential payroll: no access for shared-workspace Teachers.'
assert s.count(marker)==1
s=s.replace(marker,'''    // Confidential qualification and experience evidence; teacher cannot read or modify.
    match /advanceSalaryAssessments/{employeeId} {
      function assessmentReader() { return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin()); }
      function assessmentValid(d) {
        return employeeId.matches('O1|[ATE][1-9][0-9]{0,8}') && d.employeeId == employeeId &&
          d.keys().hasOnly(['employeeId','payload','pointRate','policyRevision','effectiveMonth','revision']) &&
          d.payload is string && d.payload.size() <= 90000 &&
          d.pointRate is int && d.pointRate >= 0 && d.pointRate <= 100000 &&
          d.policyRevision is int && d.policyRevision >= 0 &&
          d.effectiveMonth is string && d.effectiveMonth.matches('[0-9]{4}-(0[1-9]|1[0-2])') &&
          d.revision is int && d.revision > 0;
      }
      allow get: if assessmentReader();
      allow create: if owner() && assessmentValid(request.resource.data) && request.resource.data.revision == 1;
      allow update: if owner() && assessmentValid(request.resource.data) && request.resource.data.revision == resource.data.revision + 1;
      allow list, delete: if false;
      match /evidence/{fileId} {
        function evidenceValid(d) {
          return employeeId.matches('O1|[ATE][1-9][0-9]{0,8}') && fileId.matches('[a-z0-9-]{1,64}') &&
            d.keys().hasOnly(['name','mime','base64','kind']) &&
            d.name is string && d.name.size() <= 250 && d.mime in ['application/pdf','image/jpeg','image/png'] &&
            d.base64 is string && d.base64.size() <= 164000 &&
            d.kind in ['experience','leaving','good','qualification'];
        }
        allow get: if assessmentReader();
        allow create: if owner() && evidenceValid(request.resource.data);
        allow list, update, delete: if false;
      }
    }
    // Prospective daily payroll policy, owner-confirmed applicable statutory floor.
    match /advanceMonthlyPayPolicies/{employeeId} {
      function policyReader() { return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin()); }
      function monthlyValid(d) {
        return employeeId.matches('O1|[ATE][1-9][0-9]{0,8}') && d.employeeId == employeeId &&
          d.keys().hasOnly(['employeeId','effectiveMonth','minimumPaisa','payPackage','confirmed','forfeitureConfirmed','revision','previous']) &&
          d.effectiveMonth is string && d.effectiveMonth.matches('[0-9]{4}-(0[1-9]|1[0-2])') &&
          d.minimumPaisa is int && d.minimumPaisa > 0 && d.minimumPaisa <= 10000000000 &&
          d.payPackage in ['silver','gold','platinum'] && d.confirmed == true && d.forfeitureConfirmed is bool &&
          d.previous is list && d.previous.size() <= 100 && d.revision is int && d.revision > 0;
      }
      allow get: if policyReader();
      allow create: if owner() && monthlyValid(request.resource.data) && request.resource.data.revision == 1 && request.resource.data.previous.size() == 0;
      allow update: if owner() && monthlyValid(request.resource.data) &&
        request.resource.data.revision == resource.data.revision + 1 &&
        request.resource.data.effectiveMonth > resource.data.effectiveMonth &&
        request.resource.data.previous.size() == resource.data.previous.size() + 1 &&
        request.resource.data.previous[resource.data.previous.size()].effectiveMonth == resource.data.effectiveMonth &&
        request.resource.data.previous[resource.data.previous.size()].minimumPaisa == resource.data.minimumPaisa &&
        request.resource.data.previous[resource.data.previous.size()].payPackage == resource.data.payPackage &&
        request.resource.data.previous.hasAll(resource.data.previous);
      allow list, delete: if false;
    }
'''+marker,1)
p.write_text(s)
