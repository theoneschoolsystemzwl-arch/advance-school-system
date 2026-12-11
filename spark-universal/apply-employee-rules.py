"""Narrow the reviewed legacy login rules and add EMP binding rules, staging only."""
from pathlib import Path
import argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('input',type=Path)
parser.add_argument('output',type=Path)
args=parser.parse_args()
if args.output.exists():
    parser.error('Output must be a new file')
s=args.input.read_text()
def once(before,after):
    global s
    if s.count(before)!=1:
        raise SystemExit('Reviewed rules anchor changed: '+before[:90])
    s=s.replace(before,after,1)
anchor='match /databases/{database}/documents {'
once(anchor,anchor+'\n'+Path(__file__).with_name('employee-login.rules').read_text())
# These are additional denials only. Existing actual-owner writes and member claim
# rules remain intact. Legacy non-EMP accounts retain their existing access.
once("resource.data.alias == get(roleDoc(id)).data.alias);",
     "resource.data.alias == get(roleDoc(id)).data.alias &&\n        !tossEmployeeId(get(roleDoc(id)).data.profile.get('loginId','')));")
once("allow update: if owner() || claim() || managerUpdate() || roleEdit();",
     "allow update: if owner() || claim() || (!tossEmployeeId(resource.data.profile.get('loginId','')) && (managerUpdate() || roleEdit()));")
args.output.write_text(s)
