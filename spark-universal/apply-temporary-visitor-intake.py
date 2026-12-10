"""Stage a write-only visitor intake, not a cross-device login. No production writes."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('source',type=Path);p.add_argument('rules',type=Path);p.add_argument('output',type=Path)
a=p.parse_args();a.output.mkdir(parents=True,exist_ok=False)
s=a.source.read_text();r=a.rules.read_text()
def replace_range(start,end,new):
    global s
    assert s.count(start)==1 and s.count(end)==1
    i=s.index(start);j=s.index(end,i)
    s=s[:i]+new+'\n'+s[j:]
replace_range("async function applicantIssue(row,f,db,requestId,r){","async function oldApplicantList(query=''){",
"""async function applicantIssue(){throw Error('New Firebase visitor identities are disabled. Review the application without issuing a login.');}""")
replace_range("function avRegister(type=''){","async function avLoginWithCredentials(value,password,box=null){",
"""function avRegister(type=''){
 const box=panel('Apply Now · Temporary Visitor',false);
 const choice=E('div');choice.className='applicant-nav av-registration-choices';
 for(const [k,label] of [['Teacher','Apply for Job'],['Admission','Apply for Admission']])choice.append(B(label,()=>avRegister(k)));
 box.append(choice,B('Previously issued ID · Login',()=>avLogin()));
 if(!avTypes[type])return;
 box.append(E('h3',type==='Teacher'?'Teacher Visitor Application':'Parent Visitor Application'),
 E('p','Submit a temporary application. No Firebase login is created. The school owner can review it. Cross-device visitor login is not available in this intake.'));
 const form=E('form');form.className='form';box.append(form);
 const name=input(form,'Full name','name','text',true);name.maxLength=100;
 const phone=input(form,'Mobile number','phone','tel',true);phone.maxLength=16;
 const details=area(form,type==='Teacher'?'Qualification / experience':'Requested class / admission inquiry','details');details.maxLength=1000;details.required=true;
 const bytes=crypto.getRandomValues(new Uint8Array(16));
 const id='RG'+Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
 submit(form,'Submit Application',async(fd,m)=>{try{
 const n=String(fd.get('name')||'').trim(),p=avPhone(fd.get('phone')),d=String(fd.get('details')||'').trim();
 if(!n||n.length>100||!/^03[0-9]{9}$/.test(p)||!d||d.length>1000)throw Error('Complete your name, mobile number and application.');
 const {f,db}=await applicantPublic();
 await f.db.setDoc(f.db.doc(db,'advanceTemporaryVisitorIntake',id),{kind:type,name:n,phone:p,details:d,createdAt:avServer(f)});
 form.replaceChildren(E('h3','Application submitted'),E('p','Reference: '+id),E('p','Keep this reference. The school will contact you if selected.'));
 }catch(e){m.textContent=avErr(e)}});
}
async function avTemporaryIntake(host,f,db,type,query=''){
 if(!owner())return;
 const collection=f.db.collection(db,'advanceTemporaryVisitorIntake');
 const snap=await f.db.getDocsFromServer(collection);
 const section=E('section');section.className='panel';section.append(E('h3','Temporary applications · no Firebase login'));
 for(const doc of snap.docs){const d=doc.data();if(d.kind!==type||query&&![doc.id,d.name,d.phone].some(v=>String(v).toLowerCase().includes(query.toLowerCase())))continue;
 const row=E('section');row.className='panel';row.append(E('strong',d.name),E('p',doc.id+' · '+d.phone),E('p',d.details),
 B('Delete temporary application',async()=>{if(!confirm('Permanently delete this temporary application?'))return;await f.db.deleteDoc(doc.ref);row.remove()}));section.append(row);}
 host.append(section);
}""")
replace_range("async function avReset(row,f,db,id,p){","function avManagerAccess(){",
"""async function avReset(){throw Error('Visitor Firebase password re-issuance is disabled.');}""")
old="draw(await f.db.getDocsFromServer(collection));stopList=avWatch(live,()=>f.db.onSnapshot(collection,draw,e=>live.append(E('p',avErr(e)))))};await show('Teacher');"
assert s.count(old)==1
s=s.replace(old,"draw(await f.db.getDocsFromServer(collection));stopList=avWatch(live,()=>f.db.onSnapshot(collection,draw,e=>live.append(E('p',avErr(e)))));await avTemporaryIntake(body,f,db,type,query)};await show('Teacher');")
# Rules: narrow old account issuance and replacement; leave established private reads intact.
for old,new in [
 ("allow create: if applicantManager() && validIssue();","allow create: if false;"),
 ("allow create: if counterValid() && request.resource.data.next == 1;","allow create: if false;"),
 ("allow update: if counterValid() && request.resource.data.next == resource.data.next + 1;","allow update: if false;"),
 ("allow update: if avProfileValid(request.resource.data,id) && (selfUpdate() || managerReset() || managerFlags());","allow update: if avProfileValid(request.resource.data,id) && (selfUpdate() || managerFlags());"),
]:
    assert r.count(old)==1,old
    r=r.replace(old,new)
i=r.index("      allow create: if avPasswordAuth() && avProfileValid(request.resource.data,id)")
j=r.index(';',i)+1
r=r[:i]+"      allow create: if false;"+r[j:]
anchor="    match /advanceApplicantIntake/{id} {"
assert r.count(anchor)==1
r=r.replace(anchor,"""    // No visitor auth account or credential. Public create only; owner controls review and removal.
    match /advanceTemporaryVisitorIntake/{id} {
      allow create: if request.auth == null && id.matches('RG[A-F0-9]{32}') &&
        request.resource.data.keys().hasAll(['kind','name','phone','details','createdAt']) &&
        request.resource.data.keys().hasOnly(['kind','name','phone','details','createdAt']) &&
        request.resource.data.kind in ['Teacher','Admission'] &&
        applicantText(request.resource.data.name,100) &&
        request.resource.data.phone is string && request.resource.data.phone.matches('03[0-9]{9}') &&
        applicantText(request.resource.data.details,1000) && request.resource.data.createdAt == request.time;
      allow get, list, delete: if owner();
      allow update: if false;
    }
"""+anchor)
assert 'createUserWithEmailAndPassword' not in s, 'Unexpected visitor Auth creation path remains'
(a.output/'employee.js').write_text(s);(a.output/'firestore.rules').write_text(r)
