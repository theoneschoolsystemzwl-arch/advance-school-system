"""Correct an unactivated EMP designation without weakening active-account guards.
All changes use existing Owner-only Firebase rules; no policy or data writes here.
"""
from pathlib import Path
import sys
root=Path(sys.argv[1])
def edit(path,changes):
 s=path.read_text()
 for old,new in changes:
  assert s.count(old)==1,(path,old[:100],s.count(old))
  s=s.replace(old,new,1)
 path.write_text(s)
edit(root/'employee.js',[
 ("if(!['not-provisioned','pending'].includes(current?.status)||r.authStatus!=='Not provisioned'||r.identityRetired||r.status!=='Agreement saved')throw Error('This Worker already has an active or historical identity. A reviewed transfer is required.');",
  """if(r.identityRetired||r.status!=='Agreement saved')throw Error('This Worker has a historical or incomplete agreement. A reviewed transfer is required.');
 if(!['not-provisioned','pending'].includes(current?.status))throw Error('This Worker already has an active or historical identity. A reviewed transfer is required.');
 if(current.status==='pending'&&current.loginId!==r.employeeId)throw Error('Pending login does not match this EMP; review account mapping.');"""),
 ("selectedFolder=result.role;selectedProfile=result.id;ensureDirectory();profileView(result.id);\n  };",
  "selectedFolder=result.role;selectedProfile=result.id;ensureDirectory();profileView(result.id,false,result);\n  };"),
 ("function profileView(id,issue=false){","function profileView(id,issue=false,transition=null){"),
 ("const operation=issue?window.AdvanceRoles.afterAgreement(r,true,credentialBox):window.AdvanceRoles.profileControls(r,credentialBox);",
  "if(transition?.password)window.AdvanceRoles.employeeCredentials(credentialBox,transition);const operation=issue?window.AdvanceRoles.afterAgreement(r,true,credentialBox):window.AdvanceRoles.profileControls(r,credentialBox);")
])
edit(root/'role-accounts.js',[
 ("if(roleRecoveryAlias(previous.alias))throw Error('Same-UID designation change awaits reviewed role-slot lifecycle');",
  """const recovering=roleRecoveryAlias(previous.alias);
  if(recovering&&(previous.status!=='pending'||previous.uid!==''||previous.role!=='Employee'))throw Error('Same-UID designation change awaits reviewed role-slot lifecycle');
  const recovery=recovering?(await tx.get(roleRecoveryRef(f,db))).data():null;
  if(recovering&&(!recovery?.mailbox||previous.alias.split('+')[0]!==recovery.mailbox.split('@')[0]))throw Error('Recovery mailbox mismatch');
  const workspaceKey=S.employeeDirectory?.records?.[id]?.identityKey;
  if(workspaceKey!==undefined&&(!employeeIncarnation(workspaceKey)||workspaceKey!==previous.profile.identityKey))throw Error('Employee identity changed; review account mapping');"""),
 ("code=token(18);email=await alias(emp,code);","code=token(18);email=recovering?await makeRoleRecoveryAlias(f,emp,code,recovery.mailbox):await alias(emp,code);"),
 ("password:formattedCode(code),status:'pending',role:target,revision","password:(recovering?'R-':'')+formattedCode(code),status:'pending',role:target,revision"),
 ("if(roleRecoveryAlias(prev.alias))throw Error('Use reviewed same-UID reset; legacy reset would create another UID');\nconst recovery=(action==='create'&&owner()&&(emp||familyId(id)))?",
  """const pendingEmpReset=action==='reset'&&owner()&&!!emp&&prev.status==='pending'&&prev.uid===''&&roleRecoveryAlias(prev.alias);
if(roleRecoveryAlias(prev.alias)&&!pendingEmpReset)throw Error('Use reviewed same-UID reset; legacy reset would create another UID');
const recovery=((action==='create'&&owner()&&(emp||familyId(id)))||pendingEmpReset)?"""),
 ("if(prev.status==='deleted')throw Error('Deleted ID cannot be reused');","if(pendingEmpReset&&(!recovery?.mailbox||prev.alias.split('+')[0]!==recovery.mailbox.split('@')[0]))throw Error('Recovery mailbox mismatch');if(prev.status==='deleted')throw Error('Deleted ID cannot be reused');"),
 ("if(recoverable){if(owner()&&s==='active')box.append(B('Reset password · keep same UID',()=>roleRecoveryResetPanel(box,r.id)));else box.append(E('p','Recovery login needs Owner review.'));return}",
  """if(recoverable){if(owner()&&s==='active')box.append(B('Reset password · keep same UID',()=>roleRecoveryResetPanel(box,r.id)));else if(owner()&&s==='pending'&&employeeLoginId(r.id))box.append(B('Generate new activation code',async()=>{if(!confirm('Expire the previous code and issue a new one?'))return;const result=await ownerCall({action:'reset',id:r.id,loginId:employeeLoginId(r.id)});credential(box,result);status.textContent='Login status: pending activation'}));else box.append(E('p','Recovery login needs Owner review.'));return}""")
])
