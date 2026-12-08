from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
Path('/tmp/pre-family-dashboard.rules').write_text(s)
anchor='    match /advanceRolePanels/{id} {'
assert s.count(anchor)==1
rules="""
    function canonicalFamily(id) { return id.matches('AC[1-9][0-9]{0,8}'); }
    function familyManager() { return owner() || (request.auth != null && exists(adminBinding()) && fullOwnerAuthority()); }
    function familyMember(id) { return canonicalFamily(id) && activeMember(id) && get(roleDoc(id)).data.role == 'Parent'; }
    function familyAccount(id) { return canonicalFamily(id) && get(roleDoc(id)).data.role == 'Parent' && get(roleDoc(id)).data.status in ['active','pending']; }
    match /advanceFamilyDashboards/{id} {
      allow get: if familyManager() || familyMember(id);
      allow list, delete: if familyManager();
      allow create, update: if familyManager() && familyAccount(id) &&
        request.resource.data.keys().hasOnly(['payload']) && request.resource.data.payload is string && request.resource.data.payload.size() <= 850000;
    }
    match /advanceFamilyMessages/{id}/messages/{messageId} {
      allow get, list: if canonicalFamily(id) && (familyManager() || familyMember(id));
      allow create: if familyAccount(id) &&
        request.resource.data.keys().hasOnly(['uid','senderId','role','tag','body','createdAt']) &&
        request.resource.data.uid == request.auth.uid && request.resource.data.createdAt == request.time &&
        request.resource.data.body is string && request.resource.data.body.size() > 0 && request.resource.data.body.size() <= 2000 &&
        ((familyMember(id) && request.resource.data.senderId == id && request.resource.data.role == 'Parent' && request.resource.data.tag in ['Owner','Admin','School']) ||
         (familyManager() && request.resource.data.tag == id && ((owner() && request.resource.data.role == 'Owner' && request.resource.data.senderId == 'O1') ||
         (!owner() && request.resource.data.role == 'Admin' && request.resource.data.senderId == get(adminBinding()).data.id))));
      allow update, delete: if false;
    }
    function familyEditFields(d) {
      return d is map && d.keys().hasAll(['father_name','father_phone','father_residence','father_qualification','father_occupation','mother_name','mother_phone','mother_residence','mother_qualification','mother_occupation']) &&
        d.keys().hasOnly(['father_name','father_phone','father_residence','father_qualification','father_occupation','mother_name','mother_phone','mother_residence','mother_qualification','mother_occupation']) &&
"""
keys=[person+'_'+k for person in ['father','mother'] for k in ['name','phone','residence','qualification','occupation']]
rules+=' &&\n        '.join(f'd.{k} is string && d.{k}.size() <= 250' for k in keys)+""";
    }
    match /advanceFamilyProfileEdits/{id} {
      allow get: if familyManager() || familyMember(id);
      allow list: if familyManager();
      allow create, update: if familyMember(id) &&
        (!exists(/databases/$(database)/documents/advanceFamilyProfileEdits/$(id)) || resource.data.status != 'pending') &&
        request.resource.data.keys().hasOnly(['uid','revision','expected','fields','status','createdAt']) &&
        request.resource.data.uid == request.auth.uid && request.resource.data.revision is string && request.resource.data.revision.size() == 32 &&
        request.resource.data.status == 'pending' && request.resource.data.createdAt == request.time &&
        familyEditFields(request.resource.data.expected) && familyEditFields(request.resource.data.fields);
      allow update: if familyManager() && resource.data.status == 'pending' &&
        request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status','reason','processedAt']) &&
        request.resource.data.status in ['applied','rejected'] && request.resource.data.reason is string && request.resource.data.reason.size() <= 250 &&
        request.resource.data.processedAt == request.time;
      allow delete: if false;
    }
"""
s=s.replace(anchor,rules+anchor,1)
old="allow create, update: if owner() && id.matches('ST[1-9][0-9]{0,8}|AC[1-9][0-9]{0,8}(-[FM])?')"
assert s.count(old)==1
s=s.replace(old,"allow create, update: if (owner() || (canonicalFamily(id) && familyManager())) && id.matches('ST[1-9][0-9]{0,8}|AC[1-9][0-9]{0,8}(-[FM])?')",1)
p.write_text(s)
