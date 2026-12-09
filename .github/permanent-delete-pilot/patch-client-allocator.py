"""Add exact authenticated serial-pool consumption rules to staged atomic fence.
No production deployment or state initialization.
"""
from pathlib import Path
import sys
if len(sys.argv)!=3:raise SystemExit('Usage: patch-client-allocator.py atomic.rules candidate.rules')
src,dst=map(Path,sys.argv[1:])
if src.resolve()==dst.resolve():raise SystemExit('Separate output required')
s=src.read_text()
anchor="match /advancePermanentDeleteSerials/{doc=**} { allow read, write: if false; }"
if s.count(anchor)!=1 or 'getAfter(tossPermanentMarkerPath())' not in s:raise SystemExit('Exact atomic fence required')
for name in ('owner','adminBinding','delegatedAdmin','fullOwnerAuthority'):
 if 'function '+name+'(' not in s:raise SystemExit('Reviewed role helper missing')
replacement="""match /advancePermanentDeleteSerials/{prefix} {
      function serialStaffManager() {
        return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());
      }
      function serialFamilyManager() {
        return owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority());
      }
      function serialManager() {
        return (prefix in ['A','T','E','EMP'] && serialStaffManager()) ||
          (prefix in ['AC','ST'] && serialFamilyManager());
      }
      function safeConsume() {
        let previous = resource.data;
        let next = request.resource.data;
        let used = previous.released.size() - next.released.size();
        let increased = next.next - previous.next;
        return next.keys().hasOnly(['projectId','next','released','epoch']) &&
          next.keys().hasAll(['projectId','next','released','epoch']) &&
          next.projectId == previous.projectId &&
          next.projectId == get(tossPermanentStatePath()).data.projectId &&
          next.epoch == get(tossPermanentStatePath()).data.epoch &&
          next.next is int && next.next <= 1000000000 &&
          next.next >= (prefix == 'EMP' ? 2 : 1) &&
          increased >= 0 && used >= 0 && used + increased >= 1 && used + increased <= 6 &&
          next.released is list && next.released.toSet().size() == next.released.size() &&
          next.released.toSet().difference(previous.released.toSet()).size() == 0 &&
          (increased == 0 || next.released.size() == 0);
      }
      allow get: if serialManager() && exists(tossPermanentStatePath()) &&
        get(tossPermanentStatePath()).data.migrationReady == true;
      allow update: if serialManager() && exists(tossPermanentStatePath()) &&
        get(tossPermanentStatePath()).data.migrationReady == true &&
        tossPermanentWriteGate() && safeConsume();
      allow list, create, delete: if false;
    }"""
dst.write_text(s.replace(anchor,replacement))
print('Staged authenticated pool consumption only; visitor and release writes remain server-only.')
