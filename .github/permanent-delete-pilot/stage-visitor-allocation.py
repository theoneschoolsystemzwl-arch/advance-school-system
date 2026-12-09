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
if s.count(old)!=1:raise SystemExit('Unreviewed registration source; no patch')
p.write_text(s.replace(old,new))
print('Staged exact separated Visitor TV/PV allocator; new UID tied to profile in transaction.')
