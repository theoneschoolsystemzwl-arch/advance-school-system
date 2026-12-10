"""Add an owner-only delete button and freeze rules. Deployment of the privileged endpoint is a separate gate."""
from pathlib import Path
import argparse
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('source',type=Path);p.add_argument('rules',type=Path);p.add_argument('output',type=Path)
a=p.parse_args();a.output.mkdir(parents=True,exist_ok=False);s=a.source.read_text();r=a.rules.read_text()
anchor="function avManagerAccess(){"
assert s.count(anchor)==1
s=s.replace(anchor,"""async function avPermanentDelete(f,id,p){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner only.');
 if(!confirm('Permanently delete '+avDisplay(id)+', its Firebase login and the related application, CV and messages?'))return;
 const token=await f.authentication.currentUser.getIdToken();
 const response=await fetch('/visitor-admin/delete',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({id,uid:p.uid,identityKey:p.identityKey||null})});
 if(!response.ok)throw Error('Permanent deletion was not confirmed. Refresh and retry only after checking the status.');
 const result=await response.json();
 if(result.deleted!==true||result.id!==id||result.uid!==p.uid)throw Error('Deletion not verified.');
 await visitorList();toast('Visitor and Firebase login permanently deleted.');
}
"""+anchor)
old="detail.append(state,block,B('Reset password',()=>avReset(detail,f,db,id,p)),"
assert s.count(old)==1
s=s.replace(old,"if(owner()&&f.authentication.currentUser?.uid===f.ownerUid)detail.append(B('Permanent Delete '+avDisplay(id),()=>avPermanentDelete(f,id,p)));\n "+old)
# Freeze all writes under the specific profile when Admin SDK has created the marker.
a1=r.index('    function avAccount(id) {');a2=r.index('    // END TOSS SELF APPLICANT PORTAL',a1)
pre=r[:a1];section=r[a1:a2];tail=r[a2:]
section="""    function avDeleting(id) { return exists(/databases/$(database)/documents/advanceVisitorDeletionJobs/$(id)); }
    match /advanceVisitorDeletionJobs/{id} { allow read, write: if false; }
"""+section
section=section.replace("return avPasswordAuth() && exists(avP(id))","return !avDeleting(id) && avPasswordAuth() && exists(avP(id))",1)
section=section.replace("allow update: if applicantManager() && avKey(id)","allow update: if !avDeleting(id) && applicantManager() && avKey(id)",1)
section=section.replace("allow create: if avPasswordAuth() && avProfileValid","allow create: if !avDeleting(id) && avPasswordAuth() && avProfileValid",1)
section=section.replace("allow update: if avProfileValid","allow update: if !avDeleting(id) && avProfileValid",1)
section=section.replace("allow update: if validApplication()","allow update: if !avDeleting(id) && validApplication()",1)
section=section.replace("allow create: if request.resource.data.keys().hasAll(['sender','text','createdAt'])","allow create: if !avDeleting(id) && request.resource.data.keys().hasAll(['sender','text','createdAt'])",1)
r=pre+section+tail
(a.output/'employee.js').write_text(s);(a.output/'firestore.rules').write_text(r)
