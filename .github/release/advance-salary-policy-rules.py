"""Review-only rules; compile and emulator-audit before production release."""
from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
marker='    // Confidential payroll: no access for shared-workspace Teachers.'
assert s.count(marker)==1
p.write_text(s.replace(marker,'''    // Owner controls the school-wide assessment point value.
    match /advanceSalaryPolicy/current {
      function policyValid(d) {
        return d.keys().hasOnly(['pointRate','revision']) &&
          d.pointRate is int && d.pointRate >= 0 && d.pointRate <= 100000 &&
          d.revision is int && d.revision > 0;
      }
      allow get: if owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());
      allow create: if owner() && policyValid(request.resource.data) && request.resource.data.revision == 1;
      allow update: if owner() && policyValid(request.resource.data) &&
        request.resource.data.revision == resource.data.revision + 1;
      allow list, delete: if false;
    }
'''+marker,1))
