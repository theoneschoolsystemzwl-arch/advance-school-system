"""Patch exact School 17 staged bootstrap/admission sources, never live.
Old behavior remains unchanged before a separately certified activation.
Visitor self-registration is not yet integrated; activation remains prohibited.
"""
from pathlib import Path
import sys
if len(sys.argv)!=2:raise SystemExit('Usage: stage-client-allocation.py copied-hosting-root')
root=Path(sys.argv[1]);b=root/'bootstrap.js';a=root/'academic.js';s=b.read_text();t=a.read_text()
def once(source,old,new):
 if source.count(old)!=1:raise SystemExit('Unreviewed allocation source shape: '+old[:70])
 return source.replace(old,new,1)
if 'pinClientEpoch' not in s or 'toss-school-seventeen' not in s:raise SystemExit('Exact staged S17 epoch build required')
s=once(s,'async function advanceStaffIdentity(existing,used,role=null,id=null){',"""async function advanceReservePermanentSerials(prefixes){
 const f=cloud;
 if(!f||!Number.isSafeInteger(f.db.tossPinnedEpoch))throw Error('School serial allocator not active.');
 const {reserveClientSerials}=await import('/owner-permanent-delete-client-allocator.mjs?v=1');
 return reserveClientSerials({sdk:f.db,db:database(f),projectId:config.projectId,prefixes});
}
function advancePermanentAllocatorActive(){return Number.isSafeInteger(cloud?.db?.tossPinnedEpoch);}
async function advanceStaffIdentity(existing,used,role=null,id=null){""")
s=once(s,"  const result=advanceStaffIdentityState(prior,existing,used,role,id);", """  let result;
  if(advancePermanentAllocatorActive()){
   if(!prior?.ids||prior.ids.O1!=='EMP1'||existing.some(r=>!prior.ids[r.id]))throw Error('Staff registry migration incomplete.');
   if(id&&!prior.ids[id])throw Error('Unregistered staff identity. Reload and verify.');
   if(role&&role!=='Owner'&&!id){
    const prefix={Admin:'A',Teacher:'T',Employee:'E'}[role];
    if(!prefix)throw Error('Invalid designation.');
    // Allocate role + EMP pair in the very same transaction as registry.
    const {takeClientSerials}=await import('/owner-permanent-delete-client-allocator.mjs?v=1');
    const refs=[prefix,'EMP'].map(p=>f.db.doc(database(f),'advancePermanentDeleteSerials',p));
    const [p,e]=await Promise.all(refs.map(r=>tx.get(r)));
    const epoch=f.db.tossPinnedEpoch,roleNext=takeClientSerials(p.data(),prefix,1,config.projectId,epoch),empNext=takeClientSerials(e.data(),'EMP',1,config.projectId,epoch);
    const roleId=roleNext.ids[0],employeeId=empNext.ids[0];
    if(prior.ids[roleId]||Object.values(prior.ids).includes(employeeId)||used.includes(roleId))throw Error('Staff serial contradicts the verified pool; reload and contact Owner.');
    const next={ids:{...prior.ids,[roleId]:employeeId},nextRole:{...prior.nextRole,[prefix]:Math.max(prior.nextRole[prefix],roleNext.pool.next)},nextEmp:Math.max(prior.nextEmp,empNext.pool.next)};
    tx.set(refs[0],roleNext.pool);tx.set(refs[1],empNext.pool);
    result={next,id:roleId,employeeId};
   }else result=advanceStaffIdentityState(prior,existing,used,role,id);
  }else result=advanceStaffIdentityState(prior,existing,used,role,id);""")
s=once(s,'window.__advanceBoot={advanceAgreementDraftScope:', 'window.__advanceBoot={advanceReservePermanentSerials,advancePermanentAllocatorActive,advanceAgreementDraftScope:')
# Keep validation before reservation; photos and all input checks run first.
# Never substitute serials on existing children / parent or an ordinary edit.
t=once(t,'let v=readAdForm(form);if(v.account!==z.account||v.children.some((q,i)=>q.p.ad!==z.children[i].p.ad))throw Error(\'Admission numbers changed. Review and retry.\');',"""let v=readAdForm(form);if(v.account!==z.account||v.children.some((q,i)=>q.p.ad!==z.children[i].p.ad))throw Error('Admission numbers changed. Review and retry.');
if(BOOT.advancePermanentAllocatorActive?.()){
 const ids=await BOOT.advanceReservePermanentSerials(['AC',...z.children.map(()=> 'ST')]);
 if(current()?.id!==z.x.id||!writable(6,z.x))throw Error('Session changed after allocation. Reopen admission.');
 // Keep the actual validated form IDs in sync with the certified reservation.
 form.elements.account.value=ids[0];
 for(let i=0;i<z.children.length;i++)form.elements['st_'+z.children[i].i].value=ids[i+1];
 const photos=z.children.map(c=>c.p.photo),people=z.people;
 z=readAdForm(form);z.people=people;z.children.forEach((c,i)=>c.p.photo=photos[i]);v=readAdForm(form);
}""")
t=once(t,"for(let c of z.children)photos[c.p.ad]=await photoValue(z.d.get('photo_'+c.i));","for(let c of z.children)photos[c.i]=await photoValue(z.d.get('photo_'+c.i));")
t=once(t,"z=readAdForm(form);if(snapshot()!==baseline||z.children.map(c=>c.p.ad).join('|')!==childIds)throw Error('Admission changed; reopen it and retry.');", """z=readAdForm(form);if(snapshot()!==baseline||z.children.map(c=>c.p.ad).join('|')!==childIds)throw Error('Admission changed; reopen it and retry.');
 if(BOOT.advancePermanentAllocatorActive?.()){
  const added=z.children.filter((c,i)=>!z.edit.children[i]);
  if(added.length){
   const ids=await BOOT.advanceReservePermanentSerials(added.map(()=> 'ST'));
   if(current()?.id!==x.id||snapshot()!==baseline||!writable(6,x))throw Error('Admission changed after allocation. Reopen admission.');
   added.forEach((c,i)=>form.elements['st_'+c.i].value=ids[i]);z=readAdForm(form);
  }
 }""")
t=once(t,"photo:photos[id]||prior.photo||''","photo:photos[child.i]||prior.photo||''")
b.write_text(s);a.write_text(t)
(root/'owner-permanent-delete-client-allocator.mjs').write_text(Path(__file__).with_name('client-allocator.mjs').read_text())
print('Staged staff pair and family allocation, including added children. Visitor and activation remain blocked.')
