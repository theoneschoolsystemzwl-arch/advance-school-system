from pathlib import Path
import sys,runpy
revised=runpy.run_path(str(Path(__file__).with_name('advance-teacher-permission-rules.py')))['revised']
p=Path(sys.argv[1])
s=revised(p.read_text())
def once(a,b):
    global s
    assert s.count(a)==1,(a,s.count(a))
    s=s.replace(a,b,1)
once("    function workspaceAccess() {\n      return owner() || (request.auth != null && exists(adminBinding()) && delegatedAdmin());\n    }", """    function teacherBinding() {
      return /databases/$(database)/documents/advanceTeacherBindings/$(request.auth.uid);
    }
    function fullTeacherPermissions(p) {
      return p is map && p.get('1','none') == 'write' && p.get('6','none') == 'write' &&
        p.get('7','none') == 'write' && p.get('8','none') == 'write' && p.get('10','none') == 'write' &&
        p.get('11','none') == 'write' && p.get('12','none') == 'write' && p.get('16','none') == 'write' &&
        p.get('17','none') == 'write' && p.get('18','none') == 'write' && p.get('19','none') == 'write' &&
        p.get('20','none') == 'write' && p.get('21','none') == 'write' && p.get('26','none') == 'write';
    }
    function delegatedTeacher() {
      let id = get(teacherBinding()).data.id;
      let a = get(roleDoc(id)).data;
      return id.matches('T[1-9][0-9]{0,8}') && a.role == 'Teacher' &&
        a.profile.id == id && a.profile.role == 'Teacher' && a.status == 'active' &&
        a.uid == request.auth.uid && a.alias == request.auth.token.email &&
        fullTeacherPermissions(a.profile.permissions);
    }
    function workspaceAccess() {
      return owner() || (request.auth != null &&
        ((exists(adminBinding()) && delegatedAdmin()) ||
         (exists(teacherBinding()) && delegatedTeacher())));
    }
    match /advanceTeacherBindings/{uid} {
      function validTeacherBinding() {
        let id = request.resource.data.id;
        return request.auth != null && uid == request.auth.uid &&
          request.resource.data.keys().hasOnly(['id']) &&
          id is string && id.matches('T[1-9][0-9]{0,8}') &&
          activeMember(id) && get(roleDoc(id)).data.role == 'Teacher' &&
          fullTeacherPermissions(get(roleDoc(id)).data.profile.permissions);
      }
      allow get: if owner() || (request.auth != null && uid == request.auth.uid);
      allow create, update: if validTeacherBinding();
      allow list, delete: if false;
    }""")
p.write_text(s)
