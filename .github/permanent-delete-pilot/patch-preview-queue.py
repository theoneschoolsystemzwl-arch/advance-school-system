"""Stage Owner-only preview queue rules; never enable real deletion or deploy."""
import sys,re
from pathlib import Path
if len(sys.argv)!=4:raise SystemExit('Usage: patch-preview-queue.py original.rules output.rules project-id')
src,dst=map(Path,sys.argv[1:3]);project=sys.argv[3]
valid={'advance-school-system-zwl-2026'}|{'toss-school-'+w for w in 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen'.split()}
if src.resolve()==dst.resolve() or project not in valid:raise SystemExit('Invalid project or output path')
s=src.read_text()
anchor='match /databases/{database}/documents {'
if s.count(anchor)!=1 or 'advancePermanentDeleteRequests/' in s or not re.search(r'function\s+owner\s*\(',s):raise SystemExit('Unreviewed rules layout')
r="""
    // Owner-only preview request queue; no client mutation of server results.
    match /advancePermanentDeleteQueue/{doc=**} { allow read, write: if false; }
    match /advancePermanentDeleteRequests/{requestId} {
      function validQueueRequest(d) {
        let c = get(/databases/$(database)/documents/advancePermanentDeleteQueue/state).data;
        return owner() && c.previewEnabled == true && c.projectId == '__PROJECT__' &&
          c.ownerUid == request.auth.uid && requestId.matches('[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}') &&
          d.keys().hasAll(['ownerUid','projectId','role','id','cascadeChildren','status','createdAt']) &&
          d.keys().hasOnly(['ownerUid','projectId','role','id','cascadeChildren','status','createdAt']) &&
          d.ownerUid == request.auth.uid && d.projectId == '__PROJECT__' &&
          d.status == 'preview-requested' && d.createdAt == request.time &&
          d.cascadeChildren is bool && (d.role == 'Parent' || d.cascadeChildren == false) &&
          ((d.role == 'Admin' && d.id.matches('A[1-9][0-9]{0,8}')) ||
           (d.role == 'Teacher' && d.id.matches('T[1-9][0-9]{0,8}')) ||
           (d.role == 'Employee' && d.id.matches('EMP[1-9][0-9]{0,8}') && d.id != 'EMP1') ||
           (d.role == 'Worker' && d.id.matches('E[1-9][0-9]{0,8}')) ||
           (d.role == 'Parent' && d.id.matches('AC[1-9][0-9]{0,8}')) ||
           (d.role == 'Student' && d.id.matches('ST[1-9][0-9]{0,8}')) ||
           (d.role == 'Visitor' && d.id.matches('(V|TV|PV|AV)[1-9][0-9]{0,8}')) ||
           (d.role == 'Visitor Parent' && d.id.matches('(PV|AV)[1-9][0-9]{0,8}')) ||
           (d.role == 'Visitor Teacher' && d.id.matches('TV[1-9][0-9]{0,8}')));
      }
      allow create: if validQueueRequest(request.resource.data);
      allow get: if owner() && resource.data.ownerUid == request.auth.uid && resource.data.projectId == '__PROJECT__';
      allow list, update, delete: if false;
    }
"""
dst.write_text(s.replace(anchor,anchor+r.replace('__PROJECT__',project),1))
print('Staged preview-only queue, exact Owner, no execution or deployment.')
