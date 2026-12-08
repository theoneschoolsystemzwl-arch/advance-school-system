from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
Path('/tmp/pre-family-login.rules').write_text(s)
old='AC[1-9][0-9]{0,8}-[FM]'
assert s.count(old)==3,s.count(old)
s=s.replace(old,'AC[1-9][0-9]{0,8}(-[FM])?')
# Require full Owner authority for delegated management of canonical family accounts.
old="function manageId(id) { return schoolId(id) && staffManager(); }"
assert s.count(old)==1
s=s.replace(old,"function manageId(id) { return schoolId(id) && staffManager() && (!id.matches('AC[1-9][0-9]{0,8}') || fullOwnerAuthority()); }")
p.write_text(s)
