"""Stage version-bound authenticated encrypted backup headers in a reviewed COPY."""
from pathlib import Path
import sys
if len(sys.argv)!=2:raise SystemExit('Usage: stage-backup-envelope.py copied-developer-release.js')
p=Path(sys.argv[1]);s=p.read_text()
capture="ownerUid:record.ownerUid,revision:record.revision,createdAt:record.createdAt};"
open_check="if(header.projectId!==scope.projectId||header.ownerUid!==scope.ownerUid)throw Error('This backup belongs to another school.');"
if s.count(capture)!=1 or s.count(open_check)!=1 or 'tossDataEpoch' in s:raise SystemExit('Unreviewed backup envelope shape')
s=s.replace(capture,"ownerUid:record.ownerUid,tossDataEpoch:record.tossDataEpoch??null,revision:record.revision,createdAt:record.createdAt};",1)
s=s.replace(open_check,open_check+"\n if((header.tossDataEpoch??null)!==(scope.tossDataEpoch??null))throw Error('This backup predates a data generation change. Automatic restore refused; no data changed.');",1)
p.write_text(s)
print('Staged epoch-bound authenticated backup envelope; no deployment.')
