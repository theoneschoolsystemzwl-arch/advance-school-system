from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
anchor="        fullTeacherPermissions(a.profile.permissions);"
assert s.count(anchor)==1
s=s.replace(anchor,"        false; // Teachers must never have legacy shared workspace access.")
marker="    match /advanceTeacherBindings/{uid} {"
assert s.count(marker)==1
s=s.replace(marker,"""    // Explicit appointments use a separate least-privilege workspace. Even a
    // revoked appointment may never fall through to the legacy shared workspace.
    match /advanceClassGrants/{id} {
      function accountTeacher() { return id.matches('T[1-9][0-9]{0,8}') && activeMember(id) && get(roleDoc(id)).data.role == 'Teacher'; }
      function grant() { return get(/databases/$(database)/documents/advanceClassGrants/$(id)).data; }
      function scopeReader() { return accountTeacher() && grant().enabled == true && grant().uid == request.auth.uid; }
      function validGrant(d) {
        return d.keys().hasOnly(['uid','enabled','sessionId','duty','scopes','modules','revision','classKeys','paySessions']) &&
          (!('classKeys' in d) || (d.classKeys is map && d.classKeys.size() <= 100)) &&
          (!('paySessions' in d) || (d.paySessions is list && d.paySessions.size() <= 100)) &&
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
      // Teacher settings are stored independently of agreement and role authority.
      match /personal/{key} {
        allow get: if (owner() || accountTeacher()) && key == 'profile';
        allow create, update: if accountTeacher() && key == 'profile' &&
          request.resource.data.keys().hasOnly(['name','phone','email','address']) &&
          request.resource.data.name is string && request.resource.data.name.size() <= 160 &&
          request.resource.data.phone is string && request.resource.data.phone.size() <= 160 &&
          request.resource.data.email is string && request.resource.data.email.size() <= 160 &&
          request.resource.data.address is string && request.resource.data.address.size() <= 160;
        allow list, delete: if false;
      }
      match /selfAttendance/{date} {
        function sameDay() { let local = request.time + duration.value(5,'h'); let parts = date.split('-'); return date.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}') && int(parts[0]) == local.year() && int(parts[1]) == local.month() && int(parts[2]) == local.day(); }
        allow get: if owner() || accountTeacher();
        allow create: if accountTeacher() && sameDay() &&
          request.resource.data.keys().hasOnly(['checkIn']) && request.resource.data.checkIn == request.time;
        allow update: if accountTeacher() && sameDay() && !('checkOut' in resource.data) &&
          request.resource.data.diff(resource.data).affectedKeys().hasOnly(['checkOut']) &&
          request.resource.data.checkOut == request.time && request.time >= resource.data.checkIn;
        allow list, delete: if false;
      }
      match /records/{sessionId}/classes/{classId}/entries/{entry} {
        function current() { return scopeReader() && grant().sessionId == sessionId &&
          grant().get('classKeys',{}).keys().hasAny([classId]); }
        function slot() { return grant().classKeys[classId]; }
        function roster() { let scope = slot(); return get(/databases/$(database)/documents/advanceClassGrants/$(id)/classes/$(scope)).data; }
        function allowedModule(m) { return m in grant().modules && m in ['studentAttendance','friday','exams','diary']; }
        function valid(d) { return d.keys().hasOnly(['scope','sessionId','classId','module','key','values','version']) &&
          d.scope == slot() && d.sessionId == sessionId && d.classId == classId &&
          roster().revision == grant().revision && roster().classId == classId &&
          allowedModule(d.module) && d.key is string && entry == d.module+'_'+d.key &&
          (d.module == 'exams' ? d.key.matches('[0-9]{1,2}') : d.key.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}')) &&
          d.version is int && d.values is map &&
          (d.module == 'diary' ? (d.values.keys().hasOnly(['diary']) && d.values.diary is string && d.values.diary.size() <= 4000) : d.values.keys().hasOnly(roster().students)); }
        allow get: if owner() || (current() && (('studentAttendance' in grant().modules && entry.matches('studentAttendance_.*')) || ('friday' in grant().modules && entry.matches('friday_.*')) || ('exams' in grant().modules && entry.matches('exams_.*')) || ('diary' in grant().modules && entry.matches('diary_.*'))));
        allow create: if current() && valid(request.resource.data) && request.resource.data.version == 1;
        allow update: if current() && valid(request.resource.data) && request.resource.data.version == resource.data.version + 1;
        allow list, delete: if false;
      }
      match /classes/{scope} {
        allow get: if owner() || (scopeReader() && scope in grant().scopes && resource.data.revision == grant().revision && resource.data.sessionId == grant().sessionId);
        allow create, update: if owner() && scope.matches('c[0-9]{1,3}') &&
          request.resource.data.keys().hasOnly(['revision','sessionId','payload','classId','students','subjects']) &&
          (!('classId' in request.resource.data) || request.resource.data.classId is string) &&
          (!('students' in request.resource.data) || request.resource.data.students is list) &&
          (!('subjects' in request.resource.data) || request.resource.data.subjects is list) &&
          request.resource.data.revision is string && request.resource.data.revision.matches('[a-f0-9]{32}') &&
          request.resource.data.sessionId is string && request.resource.data.sessionId.size() <= 160 &&
          request.resource.data.payload is string && request.resource.data.payload.size() <= 650000;
        allow list, delete: if false;
      }
    }
"""+"""    match /advanceTeacherPayroll/{sessionId}/months/{payId} {
      function payTeacher() {
        let id = get(teacherBinding()).data.id;
        return id.matches('T[1-9][0-9]{0,8}') && activeMember(id) && get(roleDoc(id)).data.role == 'Teacher' && payId.matches(id + '_[0-9]{4}-(0[1-9]|1[0-2])');
      }
      allow get: if request.auth != null && exists(teacherBinding()) && payTeacher();
    }
"""+marker)
s=s.replace("          fullTeacherPermissions(get(roleDoc(id)).data.profile.permissions);", "          true;")
p.write_text(s)

