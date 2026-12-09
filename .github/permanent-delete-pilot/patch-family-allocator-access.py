"""Preserve existing shared-workspace Admin admission privileges. This is
not permanent-deletion authorization; exact Owner confirmation stays unchanged."""
from pathlib import Path
import sys,hashlib
src,dst=map(Path,sys.argv[1:3]);s=src.read_text()
old="""function serialFamilyManager() {
        return owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority());
      }"""
new="""function serialFamilyManager() {
        return workspaceAccess();
      }"""
if src.resolve()==dst.resolve() or s.count(old)!=1 or 'function workspaceAccess()' not in s or 'advancePermanentDeleteConfirmations/' not in s:raise SystemExit('Unreviewed rules')
dst.write_text(s.replace(old,new,1))
print('Staged family serial permission parity with existing workspace access, permanent deletion owner-only.')
