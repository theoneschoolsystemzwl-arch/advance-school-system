from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
marker='    match /advanceRolePanels/{id} {'
assert s.count(marker)==1
Path('/tmp/pre-teacher-punch.rules').write_text(s)
s=s.replace(marker,'''    // Server-time attendance punches are private, immutable and independent of class permissions.
    match /advanceTeacherPunches/{id}/days/{day} {
      function ownTeacher() {
        return id.matches('T[1-9][0-9]{0,8}') && activeMember(id) && get(roleDoc(id)).data.role == 'Teacher';
      }
      function attendanceManager() { return owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority()); }
      function currentDay() {
        let t = request.time + duration.value(5, 'h');
        return day == string(t.year()) + '-' + string(t.month()) + '-' + string(t.day());
      }
      allow get: if ownTeacher() || attendanceManager();
      allow list: if attendanceManager();
      allow create: if ownTeacher() && currentDay() &&
        request.resource.data.keys().hasOnly(['uid','inAt','outAt']) &&
        request.resource.data.uid == request.auth.uid && request.resource.data.inAt == request.time &&
        request.resource.data.outAt == null;
      allow update: if ownTeacher() && currentDay() && resource.data.uid == request.auth.uid &&
        resource.data.outAt == null && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['outAt']) &&
        request.resource.data.outAt == request.time && request.time >= resource.data.inAt;
      allow delete: if false;
    }
'''+marker)
p.write_text(s)


# Retain the exact previously deployed punch-only baseline for migration.
Path('/tmp/pre-teacher-basic-profile.rules').write_text(s)
s=s.replace(marker,'''    // Teacher self-service profile changes are revisioned; the school applies
    // only an allowlisted basic field merge. This never edits the login account.
    match /advanceTeacherBasicProfiles/{id} {
      function ownTeacher() { return id.matches('T[1-9][0-9]{0,8}') && activeMember(id) && get(roleDoc(id)).data.role == 'Teacher'; }
      function manager() { return owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority()); }
      function basic(v, requiredName) {
        return v is map && v.keys().hasOnly(['name','phone','email','dob','address']) &&
          v.name is string && v.name.size() <= 160 && (!requiredName || v.name.size() > 0) &&
          v.phone is string && v.phone.size() <= 160 && v.email is string && v.email.size() <= 160 &&
          v.dob is string && ((v.dob == '') || v.dob.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}')) &&
          v.address is string && v.address.size() <= 250;
      }
      function submission(d) {
        return d.keys().hasOnly(['uid','revision','expected','fields','status','createdAt']) && d.uid == request.auth.uid &&
          d.revision is string && d.revision.matches('[a-f0-9]{32}') && d.status == 'pending' && d.createdAt == request.time &&
          basic(d.expected,false) && basic(d.fields,true);
      }
      allow get: if manager() || (ownTeacher() && (!exists(/databases/$(database)/documents/advanceTeacherBasicProfiles/$(id)) || resource.data.uid == request.auth.uid));
      allow list: if manager();
      allow create: if ownTeacher() && submission(request.resource.data);
      allow update: if (ownTeacher() && resource.data.status in ['applied','rejected'] && submission(request.resource.data) && request.resource.data.revision != resource.data.revision) ||
        (manager() && resource.data.status == 'pending' && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','reason','processedAt']) &&
          request.resource.data.status in ['applied','rejected'] && request.resource.data.reason is string && request.resource.data.reason.size() <= 250 && request.resource.data.processedAt == request.time);
      allow delete: if false;
    }
'''+marker,1)
p.write_text(s)
