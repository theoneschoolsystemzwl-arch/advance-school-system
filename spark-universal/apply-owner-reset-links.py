"""Add short-lived EMP/AC activation links, reusing verified Firebase claim rules."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('source',type=Path);p.add_argument('output',type=Path)
a=p.parse_args()
assert not a.output.exists(),'Output must be new'
s=a.source.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,('Anchor changed',old[:90],s.count(old))
 s=s.replace(old,new,1)
helpers="""// Activation secrets never enter the query string or persistent browser storage.
function canonicalResetIdentity(id){return typeof id==='string'&&(familyId(id)||universalEmployeeId(id))}
function safeResetOrigin(origin){const u=new URL(origin);return u.origin===origin&&(u.protocol==='https:'||(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))}
function resetLink(id,secret,origin){
 if(!canonicalResetIdentity(id)||!safeResetOrigin(origin))throw Error('Invalid school reset link');
 const parsed=readCode(secret);
 if(parsed.legacy||parsed.code.length!==18)throw Error('Generate a new activation code first');
 const u=new URL('/',origin);u.hash=new URLSearchParams({'toss-reset':id,code:parsed.code}).toString();return u.href;
}
function parseResetFragment(hash){
 if(typeof hash!=='string'||!hash.startsWith('#toss-reset='))return null;
 const fields=new URLSearchParams(hash.slice(1));
 if([...fields.keys()].length!==2||fields.getAll('toss-reset').length!==1||fields.getAll('code').length!==1)return null;
 const id=fields.get('toss-reset'),code=fields.get('code');
 if(!canonicalResetIdentity(id)||! /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{18}$/.test(code||''))return null;
 return {id,code};
}
function takeResetFragment(){
 if(typeof location==='undefined'||typeof history==='undefined'||!location.hash.startsWith('#toss-reset='))return null;
 const parsed=parseResetFragment(location.hash);
 history.replaceState(history.state,'',location.pathname+location.search);
 return parsed;
}
let pendingResetLink=takeResetFragment();
"""
once("function formattedCode(code){",helpers+"\nfunction formattedCode(code){")
# New AC codes get exactly the same high-entropy token policy as EMP. Existing
# legacy codes remain accepted in the existing manual activation flow.
once("token(emp?18:6)","token(emp||familyId(id)?18:6)")
once("box.append(p)}\nfunction data(r)","if(owner()&&canonicalResetIdentity(r.loginId||r.id)){p.append(B('Copy secure password reset link',async()=>{await navigator.clipboard.writeText(resetLink(r.loginId||r.id,r.password,location.origin));toast('Private activation link copied')}))}box.append(p)}\nfunction data(r)")
# No login automatically follows a link. It only opens the verified activation
# form on the next Login action, then forgets the fragment and ephemeral copy.
once("clearInterval(portalTimer);const intro=E('div');","clearInterval(portalTimer);if(pendingResetLink){const request=pendingResetLink;pendingResetLink=null;return activate(box,request.id,request.code,epoch)}const intro=E('div');")
a.output.write_text(s)
