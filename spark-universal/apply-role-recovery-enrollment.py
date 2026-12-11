"""Stage recovery-capable first enrollment for EMP/AC (Firebase Spark).
No production writes. Legacy reset and designation flows are stopped for
these identities until the same-UID, cleanup-gated role lifecycle is reviewed.
"""
from pathlib import Path
import argparse
p=argparse.ArgumentParser()
p.add_argument('roles',type=Path);p.add_argument('rules',type=Path);p.add_argument('out',type=Path)
a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
s=a.roles.read_text();r=a.rules.read_text()
def once(s,o,n):
 assert s.count(o)==1,(o[:100],s.count(o));return s.replace(o,n,1)
s=once(s,"function readCode(value){const c=String(value||'').trim().replace(/[\\s-]/g,'');",
"""function readCode(value){const c=String(value||'').trim().replace(/[\\s-]/g,'');
 if(/^R[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{18}$/i.test(c))return {code:c.slice(1).toUpperCase(),legacy:false,recoverable:true};
""")
anchor='let ctxPromise,portalAuth'
helpers="""// Owner recovery config is school-local and immutable after creation.
const roleRecoveryAlias=address=>typeof address==='string'&&/^[a-z0-9.]+[+]toss-role-[a-f0-9]{32}@gmail[.]com$/.test(address);
const roleRecoveryRef=(f,db)=>f.db.doc(db,'advanceVisitorRecovery','settings');
async function makeRoleRecoveryAlias(f,id,code,mailbox){
 if(!(familyId(id)||universalEmployeeId(id))||!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{18}$/.test(code)||! /^[a-z0-9.]+@gmail[.]com$/.test(mailbox||'')||! /^[a-z0-9-]+$/.test(f.config.projectId||''))throw Error('Invalid recovery enrollment');
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('toss-role-v1:'+f.config.projectId+':'+id+':'+code));
 const base=mailbox.split('@')[0],local=base+'+toss-role-'+Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('').slice(0,32);
 if(local.length>64)throw Error('Recovery mailbox local part too long');
 return local+'@gmail.com';
}
async function roleClaimAlias(x,id,parsed){
 if(!parsed.recoverable)return alias(id,parsed.code);
 const conf=(await x.f.db.getDocFromServer(roleRecoveryRef(x.f,x.f.db.getFirestore(x.app)))).data();
 if(!conf?.mailbox)throw Error('Owner recovery mailbox not configured');
 return makeRoleRecoveryAlias(x.f,id,parsed.code,conf.mailbox);
}
"""
s=once(s,anchor,helpers+anchor)
# Legacy staged transfer creates a new account; prevent that for new reusable slots.
s=once(s,"if(previous.retiredAliases!==undefined&&!Array.isArray(previous.retiredAliases))",
"if(roleRecoveryAlias(previous.alias))throw Error('Same-UID designation change awaits reviewed role-slot lifecycle');\n  if(previous.retiredAliases!==undefined&&!Array.isArray(previous.retiredAliases))")
s=once(s,"if(prev.status==='deleted')throw Error('Deleted ID cannot be reused');",
"""if(roleRecoveryAlias(prev.alias))throw Error('Use reviewed same-UID reset; legacy reset would create another UID');
const recovery=(action==='create'&&owner()&&(emp||familyId(id)))?(await tx.get(roleRecoveryRef(f,db))).data():null;
if(prev.status==='deleted')throw Error('Deleted ID cannot be reused');""")
# Before any writes, select a marked first-time enrollment code. Keep the legacy
# path untouched for schools with no recovery mailbox.
s=once(s,"let email='';for(let tries=0;tries<64;tries++){const next=token(emp?18:6),candidate=await alias(emp||id,next),named=await alias(issuedLogin,next),oldNamed=prev.profile?.loginId?await alias(prev.profile.loginId,next):candidate;",
"""let email='';for(let tries=0;tries<64;tries++){const next=token(recovery?18:(emp||familyId(id)?18:6)),candidate=recovery?await makeRoleRecoveryAlias(f,emp||id,next,recovery.mailbox):await alias(emp||id,next),named=recovery?candidate:await alias(issuedLogin,next),oldNamed=recovery?candidate:(prev.profile?.loginId?await alias(prev.profile.loginId,next):candidate);""") if "token(emp?18:6)" in s else once(s,"let email='';for(let tries=0;tries<64;tries++){const next=token(emp||familyId(id)?18:6),candidate=await alias(emp||id,next),named=await alias(issuedLogin,next),oldNamed=prev.profile?.loginId?await alias(prev.profile.loginId,next):candidate;",
"""let email='';for(let tries=0;tries<64;tries++){const next=token(recovery?18:(emp||familyId(id)?18:6)),candidate=recovery?await makeRoleRecoveryAlias(f,emp||id,next,recovery.mailbox):await alias(emp||id,next),named=recovery?candidate:await alias(issuedLogin,next),oldNamed=recovery?candidate:(prev.profile?.loginId?await alias(prev.profile.loginId,next):candidate);""")
# email is transaction-local; retain only the boolean outside it.
s=once(s,"let code='',issuedLogin='';await f.db.runTransaction","let code='',issuedLogin='',recoverable=false;await f.db.runTransaction")
s=once(s,"if(!email)throw Error('Could not generate a new unique code. Try again.');","if(!email)throw Error('Could not generate a new unique code. Try again.');recoverable=roleRecoveryAlias(email);")
s=once(s,"return {id,loginId:issuedLogin,password:formattedCode(code),status:'pending'}","return {id,loginId:issuedLogin,password:(recoverable?'R-':'')+formattedCode(code),status:'pending'}")
s=once(s,"const address=await alias(i,c);let created=false;","const address=await roleClaimAlias(x,i,parsed);let created=false;")
s=once(s,"const candidates=parsed.legacy?[i]:[i,...(entered.loginId!==i?[entered.loginId]:[])];","const candidates=parsed.recoverable?[i]:parsed.legacy?[i]:[i,...(entered.loginId!==i?[entered.loginId]:[])];")
s=once(s,"const address=await alias(candidate,c);","const address=await roleClaimAlias(x,candidate,parsed);")
# Disallow choosing the marked activation token itself as the new password.
s=once(s,"p.replace(/[\\s-]/g,'').toUpperCase()!==c.toUpperCase()","![c.toUpperCase(),'R'+c.toUpperCase()].includes(p.replace(/[\\s-]/g,'').toUpperCase())")
# Preserve the recovery marker in owner-issued reset URLs, if this earlier
# activation-link patch is present in the combined source.
if "const parsed=readCode(secret);" in s:
 s=once(s,"code:parsed.code}).toString()","code:(parsed.recoverable?'R':'')+parsed.code}).toString()")
 s=once(s,"!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{18}$/.test(code||'')","!/^(?:R)?[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{18}$/.test(code||'')") if "!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{18}$/.test(code||'')" in s else once(s,"! /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{18}$/.test(code||'')","! /^(?:R)?[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{18}$/.test(code||'')")
# Verify aliases are bound to the configured school-local mailbox.
r=once(r,"function tossEmployeeValid(emp, b, r, a, registry) {","""function tossRoleRecoveryAlias(address) {
  let config=/databases/$(database)/documents/advanceVisitorRecovery/settings;
  return exists(config) && address is string &&
    address.matches('[a-z0-9.]+[+]toss-role-[a-f0-9]{32}@gmail[.]com') &&
    address.split('[+]')[0] == get(config).data.mailbox.split('@')[0];
}
function tossEmployeeValid(emp, b, r, a, registry) {""")
r=once(r,"b.alias is string && b.alias.matches('school-[a-f0-9]{48}@[a-z0-9-]+[.]firebaseapp[.]com') &&",
"b.alias is string && (b.alias.matches('school-[a-f0-9]{48}@[a-z0-9-]+[.]firebaseapp[.]com') || tossRoleRecoveryAlias(b.alias)) &&")
(a.out/'role-accounts.js').write_text(s);(a.out/'firestore.rules').write_text(r)
