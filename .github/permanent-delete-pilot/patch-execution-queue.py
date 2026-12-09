"""Add exact Owner confirmation and non-identifying receipt rules; no deploy.
Only the previously tested atomic write-fence foundation is accepted.
"""
from pathlib import Path
import sys
if len(sys.argv)!=4:raise SystemExit('Usage: patch-execution-queue.py foundation.rules output.rules project-id')
a,b=map(Path,sys.argv[1:3]);project=sys.argv[3]
if a.resolve()==b.resolve() or project!='toss-school-seventeen':raise SystemExit('Exact separate School 17 pilot required')
s=a.read_text();anchor='match /databases/{database}/documents {'
if s.count(anchor)!=1 or 'function tossPermanentWriteGate()' not in s or 'advancePermanentDeleteRequests/{requestId}' not in s or 'advancePermanentDeleteConfirmations/' in s:raise SystemExit('Unreviewed foundation rule shape')
rules=r"""
    // Exact authenticated Owner confirmation. Never a client-provided path.
    match /advancePermanentDeleteConfirmations/{requestId} {
      function validConfirmation(d) {
        let cfg=get(/databases/$(database)/documents/advancePermanentDeleteQueue/state).data;
        let p=get(/databases/$(database)/documents/advancePermanentDeleteRequests/$(requestId)).data;
        return owner() && tossPermanentWriteGate() && cfg.projectId == '__PROJECT__' &&
          cfg.ownerUid == request.auth.uid && cfg.previewEnabled == true && cfg.executionEnabled == true &&
          exists(tossPermanentStatePath()) && get(tossPermanentStatePath()).data.migrationReady == true &&
          requestId.matches('[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}') &&
          d.keys().hasOnly(['projectId','ownerUid','previewId','id','role','cascadeChildren','fingerprint','confirmation','status','createdAt']) &&
          d.keys().hasAll(['projectId','ownerUid','previewId','id','role','cascadeChildren','fingerprint','confirmation','status','createdAt']) &&
          d.projectId == '__PROJECT__' && d.ownerUid == request.auth.uid &&
          d.previewId == requestId && d.status == 'execute-requested' && d.createdAt == request.time &&
          p.projectId == d.projectId && p.ownerUid == d.ownerUid && p.status == 'preview-ready' &&
          p.id == d.id && p.role == d.role && p.cascadeChildren == d.cascadeChildren &&
          p.result.projectId == d.projectId && p.result.id == d.id && p.result.role == d.role &&
          p.result.executionEnabled == true && p.result.blockers.size() == 0 &&
          d.fingerprint is string && d.fingerprint.matches('[a-f0-9]{64}') && p.result.fingerprint == d.fingerprint &&
          d.confirmation == 'DELETE ' + d.id && p.finishedAt is timestamp &&
          p.finishedAt <= request.time && request.time - p.finishedAt <= duration.value(45,'m') &&
          !exists(/databases/$(database)/documents/advancePermanentDeleteReceipts/$(requestId));
      }
      allow create: if validConfirmation(request.resource.data);
      allow read, update, delete: if false;
    }
    match /advancePermanentDeleteReceipts/{requestId} {
      allow get: if owner() && (resource == null || (resource.data.projectId == '__PROJECT__' && resource.data.ownerUid == request.auth.uid));
      allow list, create, update, delete: if false;
    }
"""
b.write_text(s.replace(anchor,anchor+rules.replace('__PROJECT__',project),1))
print('Staged exact Owner confirmation and server-only receipt; execution disabled until explicit activation certificate.')
