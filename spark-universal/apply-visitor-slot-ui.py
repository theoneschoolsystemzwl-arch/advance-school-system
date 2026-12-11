"""Wire owner-controlled Gmail recovery and the reused visitor claim form in the staged client."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('employee',type=Path);p.add_argument('rules',type=Path);p.add_argument('reset',type=Path);p.add_argument('lifecycle',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
a.output.mkdir(parents=True,exist_ok=False);s=a.employee.read_text();r=a.rules.read_text()
def once(src,old,new):
 assert src.count(old)==1,(old[:100],src.count(old));return src.replace(old,new,1)
def strip(src):return '\n'.join(line for line in src.read_text().splitlines() if line!="'use strict';" and not line.startswith('module.exports='))
# Keep helpers in local closure so symbols cannot conflict with the existing app.
helpers="const tossVisitorReuse=(()=>{\n"+strip(a.reset)+"\n"+strip(a.lifecycle)+"\nreturn {requestSlotReset,rotateSlotPassword,visitorSlotLifecycle};\n})();\n"
anchor="function avManagerAccess(){"
ui="""const avRecoveryRef=(f,db)=>f.db.doc(db,'advanceVisitorRecovery','settings');
function avRecoveryEmail(mailbox,project,token){
 if(!/^[a-z0-9.]+@gmail[.]com$/.test(mailbox||'')||! /^(?:[a-z0-9-]+)$/.test(project)||! /^[a-f0-9]{16}$/.test(token))throw Error('Invalid school recovery mailbox');
 return mailbox.split('@')[0]+'+toss-'+project+'-visitor-'+token+'@gmail.com';
}
async function avNewVisitorAlias(f,db,kind){
 const v=await f.db.getDocFromServer(f.db.doc(db,'advanceVisitorVacancy',kind==='Teacher'?'Teacher':'Parent'));
 if((v.data()?.count||0)>0)throw Error('A temporary visitor number is available. Ask Owner for its one-time password instead of creating another Firebase account.');
 const snap=await f.db.getDocFromServer(avRecoveryRef(f,db));
 if(!snap.exists())return avAlias(f,'account'); // established legacy registrations continue until Owner configures recovery.
 return avRecoveryEmail(snap.data().mailbox,f.config.projectId,avRand(8));
}
async function avRecoverySettings(f,db){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner only');
 const box=panel('Visitor recovery mailbox'),old=await f.db.getDocFromServer(avRecoveryRef(f,db)),form=E('form');form.className='form';
 box.append(E('p','Use a school-controlled Gmail mailbox that you can personally open. Future visitors use unique plus-addresses in this mailbox for password recovery. The mailbox address is visible to applicants through their login route.'),form);
 const mail=input(form,'Owner recovery Gmail','mailbox','email',true,old.data()?.mailbox||f.authentication.currentUser.email||'');
 submit(form,'Enable same-UID recovery for future visitors',async fd=>{
  const address=String(fd.get('mailbox')||'').trim().toLowerCase();
  avRecoveryEmail(address,f.config.projectId,'0000000000000000');
  if(old.exists()&&old.data().mailbox!==address)throw Error('Recovery address cannot be changed without a reviewed mailbox migration.');
  if(!confirm('I can access this Gmail inbox and permit its use for school visitor password reset emails.'))return;
  await f.db.setDoc(avRecoveryRef(f,db),{mailbox:address,updatedAt:avServer(f)});toast('Recovery mailbox saved for future registrations');
 });
}
async function avReuseSlotControls(box,f,db,id,p){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)return;
 const section=E('section');section.className='panel';section.append(E('h3','Same UID · Owner management'));box.append(section);
 const config=(await f.db.getDocFromServer(avRecoveryRef(f,db))).data();
 const recoverable=!!config&&p.alias.startsWith(config.mailbox.split('@')[0]+'+toss-'+f.config.projectId+'-visitor-')&&p.alias.endsWith('@gmail.com');
 if(!recoverable){section.append(E('p','Legacy Firebase alias has no verified recovery mailbox. Same-UID reset is unavailable; do not release this number.'));return}
 const service=tossVisitorReuse.visitorSlotLifecycle(f.db,db,f.authentication,f.ownerUid);
 const marker=await f.db.getDocFromServer(f.db.doc(db,'advanceReusableVisitorSlots',id));const state=marker.data()?.state;
 const doReset=async phase=>{
  const x=await applicantAuth('advance-visitor-slot-reset'),scope=service.resetScope(id,p,phase);
  if(phase==='vacate'&&state!=='cleaning'){
   if(!confirm('Permanently remove this verified visitor profile and all application documents while preserving its UID?'))return;
   await service.begin(id,p);
  }
  await tossVisitorReuse.requestSlotReset(f.auth,x.auth,scope);
  const stage=E('section');stage.append(E('p','Open the reset email in the school recovery inbox. Copy its link here; do not share the link with the former visitor.'));
  const form=E('form');form.className='form';stage.append(form);const entry=input(form,'Firebase reset link','link','text',true);entry.autocomplete='off';section.append(stage);
  submit(form,phase==='vacate'?'Reset old password and clear data':'Generate temporary password',async fd=>{
   const link=String(fd.get('link')||'').trim();const url=new URL(link),code=url.searchParams.get('oobCode');
   if(!code||url.searchParams.get('mode')!=='resetPassword')throw Error('Paste the genuine Firebase password reset link.');
   const fresh=await tossVisitorReuse.rotateSlotPassword(f.auth,x.auth,scope,code);entry.value='';
   if(phase==='vacate'){await service.finishVacant(id,p,fresh);await visitorList();toast('Visitor cleared; UID reserved for reuse.');return}
   const issued=await service.issue(id,p,fresh,crypto.randomUUID());
   stage.replaceChildren(E('p','New visitor ID: '+avDisplay(id)),E('p','Temporary password: '+issued.temporaryPassword),E('p','Share privately with the new applicant. It is not saved in the database. Wait a few seconds before the first login.'));
  });
 };
 if(state==='vacant')section.append(B('Issue next visitor temporary password',()=>doReset('assign')));
 else section.append(B(state==='cleaning'?'Continue pending reset / cleanup':'Vacate visitor and reset password',()=>doReset('vacate')));
}
async function avIssueFirstVacant(f,db,type){
 if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner only');
 const prefix=type==='Teacher'?'tv':'pv',rows=(await f.db.getDocsFromServer(f.db.collection(db,'advanceReusableVisitorSlots'))).docs.filter(d=>d.id.startsWith(prefix)&&d.data().state==='vacant').sort((a,b)=>Number(a.id.slice(2))-Number(b.id.slice(2)));
 if(!rows.length)throw Error('No verified vacant number is available.');
 const id=rows[0].id,p=(await f.db.getDocFromServer(avProfile(f,db,id))).data(),box=panel('First vacant ID · '+avDisplay(id));await avReuseSlotControls(box,f,db,id,p);
}
function avClaimReused(box,x,id,p){
 const {f,db,auth}=x;box.replaceChildren(E('h3','Activate '+avDisplay(id)+' · new visitor'));
 const form=E('form');form.className='form';box.append(form);
 const name=input(form,'Full name','name','text',true),phone=input(form,'Mobile number','phone','tel',true),a=input(form,'New password','pw','password',true),b=input(form,'Confirm password','again','password',true);name.maxLength=100;phone.maxLength=16;a.minLength=b.minLength=8;a.maxLength=b.maxLength=128;
 submit(form,'Activate and save profile',async fd=>{
  const n=String(fd.get('name')||'').trim(),mobile=avPhone(fd.get('phone')),secret=String(fd.get('pw')||'');
  if(!n||n==='Reserved visitor slot'||n.length>100||!/^03[0-9]{9}$/.test(mobile)||secret.length<8||secret!==fd.get('again'))throw Error('Check details and matching passwords.');
  await f.auth.updatePassword(auth.currentUser,secret);await f.db.updateDoc(avProfile(f,db,id),{name:n,phone:mobile,resetRequired:false,updatedAt:avServer(f)});
  a.value=b.value='';await avDashboard(box,x,id);
 });
}
"""
s=once(s,anchor,helpers+ui+'\n'+anchor)
s=once(s,"alias=avAlias(f,'account');user=(await f.auth.createUserWithEmailAndPassword(auth,alias,pw)).user;","alias=await avNewVisitorAlias(f,db,kind);user=(await f.auth.createUserWithEmailAndPassword(auth,alias,pw)).user;")
s=once(s,"if(p.resetRequired){change();return}","if(p.resetRequired&&p.name==='Reserved visitor slot'){avClaimReused(box,x,id,p);return}\n if(p.resetRequired){change();return}")
s=once(s,"nav.append(job,parent,B('Older applications',()=>oldApplicantList(query)));","nav.append(job,parent,B('Older applications',()=>oldApplicantList(query)));if(owner()&&f.authentication.currentUser?.uid===f.ownerUid)nav.append(B('Visitor recovery Gmail',()=>avRecoverySettings(f,db)),B('Next vacant TV',()=>avIssueFirstVacant(f,db,'Teacher')),B('Next vacant PV',()=>avIssueFirstVacant(f,db,'Admission')));")
s=once(s,"detail.append(state,block,B('Reset password',()=>avReset(detail,f,db,id,p)),avButton(type==='Teacher'?'Come for Interview':'Come to School',()=>avInvite(detail,f,db,id,type)));","await avReuseSlotControls(detail,f,db,id,p);if(p.name==='Reserved visitor slot')return;detail.append(state,block,avButton(type==='Teacher'?'Come for Interview':'Come to School',()=>avInvite(detail,f,db,id,type)));")
s=once(s,"if(v.reviewed!==true)counts[avPrimaryKind(d.id,v)]++","if(v.reviewed!==true&&v.name!=='Reserved visitor slot')counts[avPrimaryKind(d.id,v)]++")
s=once(s,"p.blocked?'Blocked':p.reviewed?'Active':'NEW · Registered'","p.name==='Reserved visitor slot'?(p.blocked?'Vacant · UID reserved':'Invitation issued'):p.blocked?'Blocked':p.reviewed?'Active':'NEW · Registered'")
# Existing registration alias is valid; new mailbox aliases are valid only under the explicitly configured school mailbox.
anchor="    function avAliasValid(alias,id) {"
r=once(r,anchor,"""    match /advanceVisitorRecovery/settings {
      allow get: if true;
      allow list, delete: if false;
      function validRecovery() {
        let d=request.resource.data;
        return owner() && d.keys().hasOnly(['mailbox','updatedAt']) &&
          d.mailbox is string && d.mailbox.matches('[a-z0-9.]+@gmail[.]com') && d.mailbox.size() <= 100 &&
          d.updatedAt == request.time;
      }
      allow create: if validRecovery();
      allow update: if validRecovery() && request.resource.data.mailbox == resource.data.mailbox;
    }
    function avRecoveryAlias(alias) {
      let config=/databases/$(database)/documents/advanceVisitorRecovery/settings;
      return exists(config) && alias is string &&
        alias.matches('[a-z0-9.]+[+]toss-[a-z0-9-]+-visitor-[a-f0-9]{16}@gmail[.]com') &&
        alias.split('[+]')[0] == get(config).data.mailbox.split('@')[0];
    }
"""+anchor)
r=once(r,"return alias is string && (alias.matches('visitor-'+id+","return alias is string && (avRecoveryAlias(alias) || alias.matches('visitor-'+id+")
r=once(r,"(!exists(avReuseMarker(id)) && managerReset())","(!exists(avReuseMarker(id)) && !avRecoveryAlias(resource.data.alias) && managerReset())")
(a.output/'employee.js').write_text(s);(a.output/'firestore.rules').write_text(r)
