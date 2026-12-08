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
