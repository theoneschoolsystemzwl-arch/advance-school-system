"""Stage an epoch-aware Firestore write fence without altering existing reads.
Input MUST be a reviewed rules file; output is a separate local candidate.
No live IAM or rules deployment.
"""
from pathlib import Path
import re,sys
if len(sys.argv) not in (3,4) or (len(sys.argv)==4 and sys.argv[3]!='--atomic-stamp'): raise SystemExit('Usage: patch-write-fence.py original.rules candidate.rules [--atomic-stamp]')
atomic=len(sys.argv)==4
src,dst=map(Path,sys.argv[1:3])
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
    gate='tossPermanentWriteGate()'
    # Only the exact legacy unauthenticated preliminary application is special.
    # It cannot mutate existing records; the client must explicitly pin epoch
    # in its create document. Unknown anonymous writers remain fail-closed.
    if atomic and w==['create']:
        # Determine the exact reviewed collection rather than relying on
        # whitespace or the name of the project's helper predicate.
        pre=masked[:m.start()]
        matches_path=list(re.finditer(r'\bmatch\s+/advanceApplicantIntake/\{[A-Za-z_][A-Za-z0-9_]*\}\s*\{',pre))
        latest=list(re.finditer(r'\bmatch\s+[^\n]+',pre))
        if w==['create'] and matches_path and latest and latest[-1].start()==matches_path[-1].start():
            allowed={'type','name','email','phone','details','status','createdAt'}
            shapes=list(re.finditer(r"hasOnly\s*\(\s*\[([^\]]+)\]\s*\)",expr))
            reviewed=[x for x in shapes if set(re.findall(r"['\"]([A-Za-z]+)['\"]",x.group(1)))==allowed]
            if len(reviewed)!=1:raise SystemExit('Unreviewed public applicant schema')
            x=reviewed[0]
            expr=expr[:x.start()]+"hasOnly(['type','name','email','phone','details','status','createdAt','tossEpoch'])"+expr[x.end():]
            gate='(request.auth == null ? tossPermanentPublicIntakeGate() : tossPermanentWriteGate())'
            print('Recognized exact public applicant intake create; old schema checks retained.')
    new=('allow '+', '.join(r)+': if '+expr+';\n'+indent if r else '')+'allow '+', '.join(w)+': if '+gate+' && ('+expr+');'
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
    match /advancePermanentDeleteReservations/{doc=**} { allow read, write: if false; }
    match /advancePermanentDeleteOperations/{doc=**} { allow read, write: if false; }
'''
if atomic:
    # A refreshed Firebase token is not evidence a pre-deletion browser reloaded.
    # Require a fresh, same-commit write marker with the immutable boot epoch.
    insert=r"""
    function tossPermanentStatePath() {
      return /databases/$(database)/documents/advancePermanentDeleteControl/state;
    }
    function tossPermanentPublicIntakeGate() {
      return (!exists(tossPermanentStatePath()) && !('tossEpoch' in request.resource.data)) ||
        (exists(tossPermanentStatePath()) && get(tossPermanentStatePath()).data.locked == false &&
          request.resource.data.tossEpoch is int &&
          request.resource.data.tossEpoch == get(tossPermanentStatePath()).data.epoch);
    }
    function tossPermanentMarkerPath() {
      return /databases/$(database)/documents/advancePermanentDeleteWriteStamps/$(request.auth.uid);
    }
    function tossPermanentWriteGate() {
      return request.path != tossPermanentStatePath() &&
        (!exists(tossPermanentStatePath()) ||
          (request.auth != null &&
           get(tossPermanentStatePath()).data.locked == false &&
           get(tossPermanentStatePath()).data.epoch is int &&
           getAfter(tossPermanentMarkerPath()).data.epoch == get(tossPermanentStatePath()).data.epoch &&
           getAfter(tossPermanentMarkerPath()).data.at == request.time &&
           (!exists(tossPermanentMarkerPath()) ||
            get(tossPermanentMarkerPath()).data.nonce != getAfter(tossPermanentMarkerPath()).data.nonce)));
    }
    match /advancePermanentDeleteControl/{doc=**} { allow read, write: if false; }
    match /advancePermanentDeleteSerials/{doc=**} { allow read, write: if false; }
    match /advancePermanentDeleteReservations/{doc=**} { allow read, write: if false; }
    match /advancePermanentDeleteOperations/{doc=**} { allow read, write: if false; }
    match /advancePermanentDeleteEpoch/state {
      allow get: if true;
      allow list, write: if false;
    }
    match /advancePermanentDeleteWriteStamps/{uid} {
      allow read, delete: if false;
      allow create, update: if request.auth != null && request.auth.uid == uid &&
        exists(tossPermanentStatePath()) &&
        get(tossPermanentStatePath()).data.locked == false &&
        request.resource.data.keys().hasOnly(['epoch','nonce','at']) &&
        request.resource.data.keys().hasAll(['epoch','nonce','at']) &&
        request.resource.data.epoch == get(tossPermanentStatePath()).data.epoch &&
        request.resource.data.nonce is string &&
        request.resource.data.nonce.matches('[a-f0-9-]{36}') &&
        request.resource.data.at == request.time &&
        (resource == null || resource.data.nonce != request.resource.data.nonce);
    }
"""
s=s.replace(anchor,anchor+insert,1)
dst.write_text(s)
print(f'Staged {count} client-write guards; existing reads retained; no deployment.')
