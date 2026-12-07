from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
anchor="        fullTeacherPermissions(a.profile.permissions);"
assert s.count(anchor)==1
s=s.replace(anchor,"        fullTeacherPermissions(a.profile.permissions) && !exists(/databases/$(database)/documents/advanceClassGrants/$(id));")
marker="    match /advanceTeacherBindings/{uid} {"
assert s.count(marker)==1
s=s.replace(marker,"""    // Explicit appointments use a separate least-privilege workspace. Even a
    // revoked appointment may never fall through to the legacy shared workspace.
    match /advanceClassGrants/{id} {
      function accountTeacher() { return id.matches('T[1-9][0-9]{0,8}') && activeMember(id) && get(roleDoc(id)).data.role == 'Teacher'; }
      function grant() { return get(/databases/$(database)/documents/advanceClassGrants/$(id)).data; }
      function scopeReader() { return accountTeacher() && grant().enabled == true && grant().uid == request.auth.uid; }
      function validGrant(d) {
        return d.keys().hasOnly(['uid','enabled','sessionId','duty','scopes','modules','revision']) &&
          id.matches('T[1-9][0-9]{0,8}') && d.uid is string && d.uid.size() <= 128 &&
          d.enabled is bool && d.sessionId is string && d.sessionId.size() <= 160 &&
          d.duty in ['Teacher','Coordinator'] && d.scopes is list && d.scopes.size() <= 100 &&
          d.modules is list && d.modules.hasOnly(['diary','exams','friday','studentAttendance','selfAttendance','syllabus','books','calendar','feesRead']) &&
          d.revision is string && d.revision.matches('[a-f0-9]{32}') &&
          (!d.enabled || (get(roleDoc(id)).data.role == 'Teacher' && get(roleDoc(id)).data.status == 'active' && d.uid == get(roleDoc(id)).data.uid));
      }
      allow get: if owner() || accountTeacher() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());
      allow create, update: if validGrant(request.resource.data) && (owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin() && request.resource.data.enabled == false));
      allow delete, list: if false;
      match /classes/{scope} {
        allow get: if owner() || (scopeReader() && scope in grant().scopes && resource.data.revision == grant().revision && resource.data.sessionId == grant().sessionId);
        allow create, update: if owner() && scope.matches('c[0-9]{1,3}') &&
          request.resource.data.keys().hasOnly(['revision','sessionId','payload']) &&
          request.resource.data.revision is string && request.resource.data.revision.matches('[a-f0-9]{32}') &&
          request.resource.data.sessionId is string && request.resource.data.sessionId.size() <= 160 &&
          request.resource.data.payload is string && request.resource.data.payload.size() <= 650000;
        allow list, delete: if false;
      }
    }
"""+marker)
p.write_text(s)
