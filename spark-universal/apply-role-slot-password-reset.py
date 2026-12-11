"""Integrate the Owner-managed password reset flow into staged EMP/AC profiles."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('reset',type=Path);p.add_argument('service',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
assert not a.output.exists()
s=a.source.read_text()
def once(o,n):
 global s
 assert s.count(o)==1,(o[:100],s.count(o));s=s.replace(o,n,1)
def strip(path):return '\n'.join(l for l in path.read_text().splitlines() if l!="'use strict';" and not l.startswith('module.exports='))
helpers="const tossRoleReset=(()=>{\n"+strip(a.reset)+"\n"+strip(a.service)+"\nreturn {requestSlotReset,rotateSlotPassword,roleSlotPasswordReset};\n})();\n"
ui="""async function roleRecoveryResetPanel(box,id){
 const {f}=await context();if(!owner()||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner only');
 const db=f.db.getFirestore(f.authentication.app),service=tossRoleReset.roleSlotPasswordReset(f.db,db,f.authentication,f.ownerUid,f.config.projectId);
 const app=f.app.getApps().find(a=>a.name==='advance-role-reset-owner')||f.app.initializeApp(f.config,'advance-role-reset-owner'),resetAuth=f.auth.getAuth(app);
 await f.auth.setPersistence(resetAuth,f.auth.inMemoryPersistence);
 if(resetAuth.currentUser)await f.auth.signOut(resetAuth);
 if(!confirm('Block this existing login, invalidate its old password, and send a reset link to the school recovery inbox? No profile is deleted.'))return;
 const scope=await service.begin(id,crypto.randomUUID());await tossRoleReset.requestSlotReset(f.auth,resetAuth,scope);
 const section=E('section');section.className='panel';section.append(E('h3','Same UID password reset'),E('p','Old school access is blocked. Open the first reset email in the Owner recovery inbox; paste its link below. Never send this first link to the employee or family.'));
 const entry=E('input');entry.type='text';entry.autocomplete='off';entry.placeholder='Firebase password reset link';section.append(entry);
 section.append(B('Invalidate old password and issue fresh reset link',async()=>{
  const url=new URL(entry.value.trim());if(url.protocol!=='https:'||url.searchParams.get('mode')!=='resetPassword')throw Error('Paste the genuine Firebase password reset link.');
  const code=url.searchParams.get('oobCode');entry.value='';
  const rotated=await tossRoleReset.rotateSlotPassword(f.auth,resetAuth,scope,code);
  // The hidden password is never disclosed. Send a separate one-use reset link
  // only after old credentials were invalidated, before lifting the fence.
  await tossRoleReset.requestSlotReset(f.auth,resetAuth,scope);
  await service.complete(id,scope,rotated,crypto.randomUUID());
  section.replaceChildren(E('p','Same UID retained. Old password blocked. Share only the SECOND, latest reset link from the Owner recovery Gmail with the current employee/family. They set their own new password. No records were changed.'));
 }));
 box.append(section);
}
"""
once("async function ownerCall(payload){",helpers+ui+"\nasync function ownerCall(payload){")
once("permissions:snap.exists()?snap.data().profile?.permissions:null","permissions:snap.exists()?snap.data().profile?.permissions:null,recoverable:snap.exists()&&roleRecoveryAlias(snap.data().alias)")
once("let s,existing;try{const info=await ownerCall({action:'status',id:r.id});s=info.status;existing=info.loginId", "let s,existing,recoverable;try{const info=await ownerCall({action:'status',id:r.id});s=info.status;existing=info.loginId;recoverable=info.recoverable")
once("if(owner()&&s==='active'&&employeeLoginId(r.id)","if(recoverable){if(owner()&&s==='active')box.append(B('Reset password · keep same UID',()=>roleRecoveryResetPanel(box,r.id)));else box.append(E('p','Recovery login needs Owner review.'));return}\nif(owner()&&s==='active'&&employeeLoginId(r.id)")
once("if(info.status==='deleted'){status.textContent='Account disabled permanently. Contact the Owner.';return}","if(info.status==='deleted'){status.textContent='Account disabled permanently. Contact the Owner.';return}\n  if(info.recoverable){if(owner()&&info.status==='active')card.append(B('Reset Family Password · keep same UID',()=>roleRecoveryResetPanel(card,r.id)));else card.append(E('p','Recovery login needs Owner review.'));return}")
a.output.write_text(s)
