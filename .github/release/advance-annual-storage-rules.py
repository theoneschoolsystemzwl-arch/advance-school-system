from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
marker='    // Confidential payroll: no access for shared-workspace Teachers.'
assert s.count(marker)==1
s=s.replace(marker,'''    // Conditional incentive ledger. Month entries are immutable, cross-session.
    match /advanceAnnualIncentive/{employeeId} {
      function annualId() { return employeeId.matches('O1|[ATE][1-9][0-9]{0,8}'); }
      function annualReader() { return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin()); }
      function annualWriter(month) {
        return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin() &&
          exists(/databases/$(database)/documents/advanceMonthlyPayPolicies/$(employeeId)) &&
          get(/databases/$(database)/documents/advanceMonthlyPayPolicies/$(employeeId)).data.confirmed == true &&
          get(/databases/$(database)/documents/advanceMonthlyPayPolicies/$(employeeId)).data.effectiveMonth <= month);
      }
      function annualEntry(d) { return getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(employeeId)/months/$(d.lastMonth)).data; }
      function annualSum(d) { return annualEntry(d).sundayPaisa + annualEntry(d).extraPaisa - annualEntry(d).forfeitedPaisa; }
      function priorSunday() { return resource.data.get('sundayBalancePaisa',0); }
      function priorExtra() { return resource.data.get('extraBalancePaisa',resource.data.balancePaisa); }
      function validSplit(d) {
        return (!('sundayBalancePaisa' in d) && !('extraBalancePaisa' in d)) ||
          (d.sundayBalancePaisa is int && d.sundayBalancePaisa >= 0 && d.extraBalancePaisa is int &&
          d.extraBalancePaisa >= 0 && d.balancePaisa == d.sundayBalancePaisa + d.extraBalancePaisa);
      }
      function ledgerValid(d) {
        return annualId() && d.keys().hasOnly(['employeeId','count','balancePaisa','lastMonth','revision','sundayBalancePaisa','extraBalancePaisa']) &&
          d.employeeId == employeeId && d.count is int && d.count >= 0 && d.count <= 11 && validSplit(d) &&
          d.balancePaisa is int && d.balancePaisa >= 0 && d.balancePaisa <= 120000000000 &&
          d.lastMonth is string && d.lastMonth.matches('[0-9]{4}-(0[1-9]|1[0-2])') &&
          d.revision is int && d.revision > 0 &&
          (d.count != 0 || d.balancePaisa == 0) &&
          existsAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(employeeId)/months/$(d.lastMonth)) &&
          getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(employeeId)/months/$(d.lastMonth)).data.revision == d.revision;
      }
      allow get: if annualReader();
      allow create: if annualWriter(request.resource.data.lastMonth) && ledgerValid(request.resource.data) && request.resource.data.revision == 1 && request.resource.data.count == 1 && request.resource.data.balancePaisa == annualSum(request.resource.data) && annualEntry(request.resource.data).forfeitedPaisa == 0 && (!('sundayBalancePaisa' in request.resource.data) || (request.resource.data.sundayBalancePaisa == annualEntry(request.resource.data).sundayPaisa && request.resource.data.extraBalancePaisa == annualEntry(request.resource.data).extraPaisa));
      allow update: if annualWriter(request.resource.data.lastMonth) && ledgerValid(request.resource.data) &&
        request.resource.data.revision == resource.data.revision + 1 &&
        request.resource.data.lastMonth > resource.data.lastMonth &&
        request.resource.data.count == (resource.data.count == 11 ? 0 : resource.data.count + 1) &&
        annualEntry(request.resource.data).forfeitedPaisa <= priorSunday() &&
        (!('sundayBalancePaisa' in request.resource.data) || resource.data.count == 11 ||
          (request.resource.data.sundayBalancePaisa == priorSunday() + annualEntry(request.resource.data).sundayPaisa - annualEntry(request.resource.data).forfeitedPaisa &&
           request.resource.data.extraBalancePaisa == priorExtra() + annualEntry(request.resource.data).extraPaisa)) &&
        (resource.data.count == 11 ?
          annualEntry(request.resource.data).payoutPaisa >= resource.data.balancePaisa + annualSum(request.resource.data) &&
          annualEntry(request.resource.data).payoutPaisa <= resource.data.balancePaisa + annualSum(request.resource.data) + 99 :
          request.resource.data.balancePaisa == resource.data.balancePaisa + annualSum(request.resource.data));
      allow list, delete: if false;
      match /months/{month} {
        function annualMoney(v) { return v is int && v >= 0 && v <= 120000000000; }
        function teacherPayRef(d) { return /databases/$(database)/documents/advanceTeacherPayroll/$(d.sessionId)/months/$(employeeId + '_' + month); }
        function staffPayRef(d) { return /databases/$(database)/documents/advanceStaffPayroll/$(d.sessionId)/months/$(employeeId + '_' + month); }
        function payslipValid(d) {
          let p = employeeId.matches('T[1-9][0-9]{0,8}') ? teacherPayRef(d) : staffPayRef(d);
          return !exists(p) && existsAfter(p) && getAfter(p).data.annualPayoutPaisa == d.payoutPaisa &&
            getAfter(p).data.annualCycleMonth == d.cycleMonth && getAfter(p).data.revision == 1;
        }
        function monthValid(d) {
          return annualId() && d.keys().hasOnly(['employeeId','sessionId','month','cycleMonth','sundayPaisa','extraPaisa','forfeitedPaisa','payoutPaisa','qualifiedSundays','extraMinutes','payPackage','revision']) &&
          d.employeeId == employeeId && d.month == month && month.matches('[0-9]{4}-(0[1-9]|1[0-2])') &&
          d.sessionId is string && d.sessionId.matches('[-a-zA-Z0-9_]{1,100}') &&
          d.cycleMonth is int && d.cycleMonth >= 1 && d.cycleMonth <= 12 &&
          annualMoney(d.sundayPaisa) && annualMoney(d.extraPaisa) && annualMoney(d.forfeitedPaisa) &&
          (d.forfeitedPaisa == 0 || (exists(/databases/$(database)/documents/advanceMonthlyPayPolicies/$(employeeId)) &&
          get(/databases/$(database)/documents/advanceMonthlyPayPolicies/$(employeeId)).data.forfeitureConfirmed == true &&
          get(/databases/$(database)/documents/advanceMonthlyPayPolicies/$(employeeId)).data.effectiveMonth <= month)) &&
          annualMoney(d.payoutPaisa) && (d.cycleMonth == 12 || d.payoutPaisa == 0) &&
          d.qualifiedSundays is list && d.qualifiedSundays.size() <= 5 &&
          d.extraMinutes is int && d.extraMinutes >= 0 && d.extraMinutes <= 44640 &&
          d.payPackage in ['silver','gold','platinum'] && payslipValid(d) &&
          d.revision == getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(employeeId)).data.revision &&
          month == getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(employeeId)).data.lastMonth &&
          (d.cycleMonth == 12 ? getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(employeeId)).data.count == 0 : getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(employeeId)).data.count == d.cycleMonth);
        }
        allow get, list: if annualReader();
        allow create: if annualWriter(month) && monthValid(request.resource.data);
        allow update, delete: if false;
      }
    }
'''+marker,1)
# Optional annual payout fields for new staff records. Preserve immutable values when subsequent payment edits occur.
s=s.replace("'net','balance','revision']) &&","'net','balance','revision','annualPayoutPaisa','annualCycleMonth']) &&",1)
needle="d.revision is int && d.revision > 0;\n      }\n      allow get, list: if staffPayrollAdmin();"
assert s.count(needle)==1
s=s.replace(needle,"""d.revision is int && d.revision > 0 &&
          (!('annualPayoutPaisa' in d) || (staffAmount(d.annualPayoutPaisa) && d.annualCycleMonth is int && d.annualCycleMonth in [1,2,3,4,5,6,7,8,9,10,11,12]));
      }
      allow get, list: if staffPayrollAdmin();""")
needle="request.resource.data.revision == resource.data.revision + 1;\n      allow delete: if false;\n    }\n    // Conditional incentive ledger."
assert s.count(needle)==1
s=s.replace(needle,"request.resource.data.revision == resource.data.revision + 1 && (!('annualPayoutPaisa' in resource.data) || (request.resource.data.annualPayoutPaisa == resource.data.annualPayoutPaisa && request.resource.data.annualCycleMonth == resource.data.annualCycleMonth && request.resource.data.bonus == resource.data.bonus));\n      allow delete: if false;\n    }\n    // Conditional incentive ledger.")
needle="(!resource.data.frozen || (!request.resource.data.frozen &&"
assert s.count(needle)==1
s=s.replace(needle,"(!('annualPayoutPaisa' in resource.data) || (request.resource.data.annualPayoutPaisa == resource.data.annualPayoutPaisa && request.resource.data.annualCycleMonth == resource.data.annualCycleMonth && request.resource.data.net == resource.data.net)) && "+needle)
# Link optional payroll metadata to immutable monthly ledger. Unrelated legacy pay records remain unchanged.
staffNeedle="(!('annualPayoutPaisa' in d) || (staffAmount(d.annualPayoutPaisa) && d.annualCycleMonth is int && d.annualCycleMonth in [1,2,3,4,5,6,7,8,9,10,11,12]))"
assert s.count(staffNeedle)==1
s=s.replace(staffNeedle,"((!('annualPayoutPaisa' in d) && !('annualCycleMonth' in d)) || (staffAmount(d.annualPayoutPaisa) && d.annualCycleMonth is int && d.annualCycleMonth in [1,2,3,4,5,6,7,8,9,10,11,12] && getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(d.staffId)/months/$(d.month)).data.sessionId == sessionId && getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(d.staffId)/months/$(d.month)).data.payoutPaisa == d.annualPayoutPaisa && getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(d.staffId)/months/$(d.month)).data.cycleMonth == d.annualCycleMonth))")
teacherNeedle="d.frozen is bool;\n      }\n      allow get, list: if payrollAdmin();"
assert s.count(teacherNeedle)==1
s=s.replace(teacherNeedle,"""d.frozen is bool &&
          ((!('annualPayoutPaisa' in d) && !('annualCycleMonth' in d)) ||
          (d.annualPayoutPaisa is int && d.annualPayoutPaisa >= 0 && d.annualCycleMonth is int &&
          getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(d.teacherId)/months/$(d.month)).data.sessionId == sessionId &&
          getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(d.teacherId)/months/$(d.month)).data.payoutPaisa == d.annualPayoutPaisa &&
          getAfter(/databases/$(database)/documents/advanceAnnualIncentive/$(d.teacherId)/months/$(d.month)).data.cycleMonth == d.annualCycleMonth));
      }
      allow get, list: if payrollAdmin();""")
p.write_text(s)
