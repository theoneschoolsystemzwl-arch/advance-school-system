"""Stage an epoch-aware Firestore write fence without altering existing reads.
Input MUST be a reviewed rules file; output is a separate local candidate.
No live IAM or rules deployment.
"""
from pathlib import Path
import re,sys
if len(sys.argv)!=3: raise SystemExit('Usage: patch-write-fence.py original.rules candidate.rules')
src,dst=map(Path,sys.argv[1:])
if src.resolve()==dst.resolve(): raise SystemExit('Refuse in-place rule modification')
s=src.read_text()
if 'tossPermanentWriteGate' in s: raise SystemExit('Already patched')
# Mask quoted strings and comments while retaining exact character offsets.
def mask(text):
    out=list(text)
    pat=r"//[^\n]*|/\*[\s\S]*?\*/|'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\""
    for m in re.finditer(pat,text):
        for i in range(m.start(),m.end()):
            if out[i]!='\n':out[i]=' '
    return ''.join(out)
masked=mask(s)
anchor='match /databases/{database}/documents {'
if masked.count(anchor)!=1: raise SystemExit('Unexpected rules root')
matches=list(re.finditer(r'\ballow\s+([a-z,\s]+?)\s*:\s*if\s+(.*?);',masked,re.S))
if len(matches)!=len(re.findall(r'\ballow\s+[a-z]',masked)): raise SystemExit('Unparsed allow rule')
writes={'write','create','update','delete'}
reads={'read','get','list'}
count=0
for m in reversed(matches):
    kinds=[k.strip() for k in m.group(1).split(',')]
    if not set(kinds)<=writes|reads: raise SystemExit('Unknown permission type')
    w=[k for k in kinds if k in writes]
    if not w:continue
    r=[k for k in kinds if k in reads]
    expr=s[m.start(2):m.end(2)].strip()
    # Existing unconditional false denials stay false.
    if expr=='false':continue
    indent=' '* (m.start()-s.rfind('\n',0,m.start())-1)
    new=('allow '+', '.join(r)+': if '+expr+';\n'+indent if r else '')+'allow '+', '.join(w)+': if tossPermanentWriteGate() && ('+expr+');'
    s=s[:m.start()]+new+s[m.end():]
    count+=1
if count==0:raise SystemExit('No write rules found')
# No broad allow to the control collection: exact request.path deny is still
# included in every guarded rule. Absence of control state preserves legacy
# behavior. Once enabled, all writes require an unlocked state and the current
# project-local epoch in a server-issued auth token. Old clients fail closed.
insert=r'''
    // TOSS permanent deletion: school-wide write gate, server-only control.
    function tossPermanentStatePath() {
      return /databases/$(database)/documents/advancePermanentDeleteControl/state;
    }
    function tossPermanentWriteGate() {
      return request.path != tossPermanentStatePath() &&
        (!exists(tossPermanentStatePath()) ||
          (request.auth != null &&
           get(tossPermanentStatePath()).data.locked == false &&
           get(tossPermanentStatePath()).data.epoch is int &&
           request.auth.token.tossDataEpoch == get(tossPermanentStatePath()).data.epoch));
    }
    match /advancePermanentDeleteControl/{doc=**} { allow read, write: if false; }
    match /advancePermanentDeleteSerials/{doc=**} { allow read, write: if false; }
    match /advancePermanentDeleteOperations/{doc=**} { allow read, write: if false; }
'''
s=s.replace(anchor,anchor+insert,1)
dst.write_text(s)
print(f'Staged {count} client-write guards; existing reads retained; no deployment.')
