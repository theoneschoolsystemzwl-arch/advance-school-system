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

# Exact previously deployed baseline, for the production rules migration guard.
Path('/tmp/pre-class-edit.rules').write_text(s)
old='''      allow delete, list: if false;
      match /classes/{scope} {'''
new='''      allow list: if owner();
      allow delete: if false;
      match /edits/{editId} {
        function classDoc(d) { return get(/databases/$(database)/documents/advanceClassGrants/$(id)/classes/$(d.scope)).data; }
        function numeric(v,max) { return (v is int || v is float) && v >= 0 && v <= max; }
        function validEdit(d) {
          let c = classDoc(d);
          let a = c.acl;
          return d.keys().hasOnly(['revision','sessionId','scope','classId','module','student','term','date','subject','value','expected','status','createdAt']) &&
            d.keys().hasAll(['revision','sessionId','scope','classId','module','student','term','date','subject','value','expected','status','createdAt']) &&
            editId.matches('[a-f0-9]{32}') && d.status == 'pending' && d.createdAt == request.time &&
            grant().duty == 'Teacher' && d.revision == grant().revision && d.sessionId == grant().sessionId &&
            d.scope in grant().scopes && c.revision == d.revision && c.sessionId == d.sessionId &&
            d.classId == a.classId && d.student is string && d.student in a.students && d.module in grant().modules &&
            (
              (d.module == 'exams' && d.term is int && d.term in a.terms && d.date == '' &&
                d.subject is string && d.subject in a.subjects && numeric(d.value,a.subjects[d.subject]) &&
                (d.expected == null || numeric(d.expected,a.subjects[d.subject]))) ||
              (d.module == 'friday' && d.term == -1 && d.subject == '' && d.date in a.fridayDates &&
                numeric(d.value,100) && (d.expected == null || numeric(d.expected,100))) ||
              (d.module == 'studentAttendance' && d.term == -1 && d.subject == '' && d.date in a.attendanceDates &&
                d.value in ['','P','A','L'] && d.expected in ['','P','A','L'])
            );
        }
        allow create: if scopeReader() && request.resource.data.scope is string &&
          request.resource.data.scope.matches('c[0-9]{1,3}') && validEdit(request.resource.data);
        allow get, list: if owner() || (scopeReader() && resource.data.revision == grant().revision);
        allow update: if owner() && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','reason','processedAt']) &&
          request.resource.data.status in ['applied','rejected'] && request.resource.data.reason is string &&
          request.resource.data.reason.size() <= 300 && request.resource.data.processedAt == request.time &&
          (resource.data.status == 'pending' || request.resource.data.status == resource.data.status);
        allow delete: if false;
      }
      match /classes/{scope} {'''
assert s.count(old)==1
s=s.replace(old,new,1)
old="request.resource.data.keys().hasOnly(['revision','sessionId','payload']) &&"
new="""request.resource.data.keys().hasOnly(['revision','sessionId','payload','acl']) &&
          (!('acl' in request.resource.data) ||
           (request.resource.data.acl is map &&
            request.resource.data.acl.keys().hasOnly(['classId','students','subjects','terms','fridayDates','attendanceDates']) &&
            request.resource.data.acl.classId is string && request.resource.data.acl.classId.size() <= 160 &&
            request.resource.data.acl.students is list && request.resource.data.acl.students.size() <= 2500 &&
            request.resource.data.acl.subjects is map && request.resource.data.acl.subjects.size() <= 200 &&
            request.resource.data.acl.terms is list && request.resource.data.acl.terms.size() <= 10 &&
            request.resource.data.acl.fridayDates is list && request.resource.data.acl.fridayDates.size() <= 400 &&
            request.resource.data.acl.attendanceDates is list && request.resource.data.acl.attendanceDates.size() <= 1100)) &&"""
assert s.count(old)==1
s=s.replace(old,new,1)
p.write_text(s)

# Student Diary: preserve the exact existing class editing rules as a migration baseline.
Path('/tmp/pre-student-diary.rules').write_text(s)
old="['classId','students','subjects','terms','fridayDates','attendanceDates']"
assert s.count(old)==1
s=s.replace(old,"['classId','students','subjects','terms','fridayDates','attendanceDates','diaryDates']",1)
old="request.resource.data.acl.attendanceDates.size() <= 1100"
assert s.count(old)==1
s=s.replace(old,old+" && (!('diaryDates' in request.resource.data.acl) || (request.resource.data.acl.diaryDates is list && request.resource.data.acl.diaryDates.size() <= 1100))",1)
marker="    match /advanceTeacherBindings/{uid} {"
assert s.count(marker)==1
s=s.replace(marker,Path(__file__).with_name('advance-student-diary-rules.txt').read_text()+"\n"+marker,1)
p.write_text(s)

# Dedicated role panels; preserve old deployed rules for migration.
Path('/tmp/pre-role-panels.rules').write_text(s)
s=s.replace("fullTeacherPermissions(a.profile.permissions) && !exists(/databases/$(database)/documents/advanceClassGrants/$(id));","false;")
s=s.replace("d.module in grant().modules &&","d.module in grant().modules && (!('modules' in a) || d.module in a.modules) &&")
s=s.replace("'attendanceDates','diaryDates']","'attendanceDates','diaryDates','modules']")
s=s.replace("request.resource.data.acl.attendanceDates.size() <= 1100","request.resource.data.acl.attendanceDates.size() <= 1100 && (!('modules' in request.resource.data.acl) || (request.resource.data.acl.modules is list && request.resource.data.acl.modules.hasOnly(['studentAttendance','friday','exams','diary','syllabus','calendar'])))")
s=s.replace("cls.acl.classId == classId &&","cls.acl.classId == classId && (!('modules' in cls.acl) || 'diary' in cls.acl.modules) &&")
s=s.replace(marker,'''    match /advanceRolePanels/{id} {
      allow get: if owner() || (activeMember(id) && (!exists(/databases/$(database)/documents/advanceRolePanels/$(id)) || (resource.data.uid == request.auth.uid && resource.data.role == get(roleDoc(id)).data.role)));
      allow list, delete: if owner();
      allow create, update: if owner() && request.resource.data.keys().hasOnly(['uid','role','payload']) &&
        request.resource.data.role in ['Teacher','Parent','Student'] && request.resource.data.role == get(roleDoc(id)).data.role &&
        request.resource.data.uid == get(roleDoc(id)).data.uid && request.resource.data.payload is string && request.resource.data.payload.size() <= 850000;
    }
    match /advanceVisitorRequests/{id} {
      function myVisitor() { return request.auth != null && request.auth.token.firebase.sign_in_provider == 'anonymous' && (id == request.auth.uid + '-Teacher' || id == request.auth.uid + '-Admission'); }
      function schoolVisitor() { return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin()); }
      allow get: if myVisitor() || schoolVisitor();
      allow list: if schoolVisitor();
      match /messages/{messageId} {
        allow get, list: if myVisitor() || schoolVisitor();
        allow create: if exists(/databases/$(database)/documents/advanceVisitorRequests/$(id)) &&
          request.resource.data.keys().hasOnly(['sender','text','createdAt']) && request.resource.data.text is string &&
          request.resource.data.text.size() > 0 && request.resource.data.text.size() <= 2000 && request.resource.data.createdAt == request.time &&
          ((myVisitor() && request.resource.data.sender == 'visitor') || (schoolVisitor() && request.resource.data.sender == 'school'));
        allow update, delete: if false;
      }
    }
'''+marker,1)
p.write_text(s)

# Class syllabus and class-level calendar updates use the same immutable queue.
Path('/tmp/pre-role-activities.rules').write_text(s)
s=s.replace("'diaryDates','modules']","'diaryDates','modules','syllabusSlots','calendarDates']")
s=s.replace("request.resource.data.acl.attendanceDates.size() <= 1100","request.resource.data.acl.attendanceDates.size() <= 1100 && (!('syllabusSlots' in request.resource.data.acl) || (request.resource.data.acl.syllabusSlots is list && request.resource.data.acl.syllabusSlots.size() <= 2500)) && (!('calendarDates' in request.resource.data.acl) || (request.resource.data.acl.calendarDates is list && request.resource.data.acl.calendarDates.size() <= 1100))")
s=s.replace("d.student is string && d.student in a.students && d.module","d.student is string && ((d.module in ['syllabus','calendar'] && d.student == '') || d.student in a.students) && d.module")
old="d.value in ['','P','A','L'] && d.expected in ['','P','A','L'])"
assert s.count(old)==1
s=s.replace(old,old+""" ||
              (d.module == 'syllabus' && d.student == '' && d.term == -1 && 'syllabusSlots' in a && d.date in a.syllabusSlots &&
                d.subject in ['chapterName','pageFrom','pageTo','classwork','homework','notes'] &&
                d.value is string && d.value.size() <= 350 && d.expected is string && d.expected.size() <= 1200) ||
              (d.module == 'calendar' && d.student == '' && d.term == -1 && d.subject == '' && 'calendarDates' in a &&
                d.date in a.calendarDates && d.value is string && d.value.size() <= 350 && d.expected is string && d.expected.size() <= 350)""")
p.write_text(s)
