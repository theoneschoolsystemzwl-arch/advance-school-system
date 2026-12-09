"""Stage a reviewed visitor registration source; not a deployment."""
from pathlib import Path
import sys
if len(sys.argv)!=2:raise SystemExit('Usage: stage-visitor-allocation.py copied-self-applicant.js')
p=Path(sys.argv[1]);s=p.read_text()
old="await f.db.runTransaction(db,async tx=>{const counter=avCounter(f,db,kind==='Teacher'?'Teacher':'Parent'),previous=await tx.get(counter),next=(previous.exists()?previous.data().next:0)+1;id=(kind==='Teacher'?'tv':'pv')+next;const route=avRoute(f,db,id),old=await tx.get(route);if(old.exists())throw Error('Visitor numbering needs school assistance.');tx.set(counter,{next,issuedId:id});tx.set(route,{alias});tx.set(avProfile(f,db,id),profile);tx.set(avUid(f,db,user.uid),{id});});"
new="""await f.db.runTransaction(db,async tx=>{
  const active=Number.isSafeInteger(f.db.tossPinnedEpoch),prefix=kind==='Teacher'?'TV':'PV';
  const counter=active?f.db.doc(db,'advancePermanentDeleteSerials',prefix):avCounter(f,db,kind==='Teacher'?'Teacher':'Parent');
  const previous=await tx.get(counter);let next,assignment;
  if(active){
   const p=previous.data();if(!previous.exists()||p.projectId!==f.config.projectId||!Number.isSafeInteger(p.next)||p.next<1||!Array.isArray(p.released)||new Set(p.released).size!==p.released.length||p.released.some(n=>!Number.isSafeInteger(n)||n<1||n>=p.next))throw Error('Visitor serial pool needs school review.');
   const n=p.released.length?Math.min(...p.released):p.next;
   if(n>999999999)throw Error('Visitor serial limit reached.');
   next=n;assignment={projectId:p.projectId,next:p.released.length?p.next:p.next+1,released:p.released.filter(v=>v!==n),epoch:f.db.tossPinnedEpoch,lastIssued:n,lastIssuedAt:avServer(f)};
  }else{next=(previous.exists()?previous.data().next:0)+1;}
  id=prefix.toLowerCase()+next;
  const route=avRoute(f,db,id),old=await tx.get(route);
  if(old.exists())throw Error('Visitor numbering needs school assistance.');
  tx.set(counter,active?assignment:{next,issuedId:id});
  tx.set(route,{alias});tx.set(avProfile(f,db,id),profile);tx.set(avUid(f,db,user.uid),{id});
 });"""
if s.count(old)==1:
 s=s.replace(old,new)
else:
 # School 17 V17.4 has the original name-based applicant registration.
 # Preserve the exact old branch while inactive; use fresh numbered alias
 # and pool for the active branch. Existing legacy visitor logins stay readable.
 import re
 oldtx="await f.db.runTransaction(db,async tx=>{const route=avRoute(f,db,id),old=await tx.get(route);if(old.exists())throw Error('This username was taken. Please submit again.');tx.set(route,{alias});tx.set(avProfile(f,db,id),profile);tx.set(avUid(f,db,user.uid),{id});});"
 pattern=r"const base=avKey\(n\);id=base;for\(let tries=0;tries<15;tries\+\+\)\{[^\n]+?Unable to allocate a unique ID\. Retry\.'\);?\}"
 matches=list(re.finditer(pattern,s))
 if len(matches)!=1 or s.count(oldtx)!=1:raise SystemExit('Unreviewed registration source; no patch')
 m=matches[0];s=s[:m.start()]+"const active=Number.isSafeInteger(f.db.tossPinnedEpoch);if(!active){"+m.group(0)+"}"+s[m.end():]
 alias="alias=avAlias(f,id);user=(await f.auth.createUserWithEmailAndPassword(auth,alias,pw)).user;"
 if s.count(alias)!=1:raise SystemExit('Unreviewed legacy alias source')
 s=s.replace(alias,"alias=avAlias(f,active?'account':id);user=(await f.auth.createUserWithEmailAndPassword(auth,alias,pw)).user;")
 s=s.replace(oldtx,"if(active){"+new+"}else{"+oldtx+"}")
 oldcatch="const check=await x.f.db.getDocFromServer(avRoute(x.f,x.db,id)).catch(()=>null);if(check&&(!check.exists()||check.data().alias!==alias))await x.f.auth.deleteUser(user).catch(()=>{});"
 if s.count(oldcatch)!=1:raise SystemExit('Unreviewed legacy cleanup path')
 s=s.replace(oldcatch,"const check=id?await x.f.db.getDocFromServer(avRoute(x.f,x.db,id)).catch(()=>null):null;if(!id||check&&(!check.exists()||check.data().alias!==alias))await x.f.auth.deleteUser(user).catch(()=>{});")
 oldpreview="name.oninput=()=>preview.textContent='Your Login ID: '+avKey(name.value)+' (unique suffix if already used)';"
 if s.count(oldpreview)!=1:raise SystemExit('Unreviewed legacy ID preview')
 s=s.replace(oldpreview,"name.oninput=()=>preview.textContent='Your Login ID: assigned when saved';")
p.write_text(s)
print('Staged exact separated Visitor TV/PV allocator; new UID tied to profile in transaction.')
