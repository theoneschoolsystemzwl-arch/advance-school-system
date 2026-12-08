"""Replace pictorial card treatments and synchronize explicit agreement classes."""
from pathlib import Path
HERE=Path(__file__).parent

def apply(root):
    root=Path(root)
    p=root/'role-accounts.js'; s=p.read_text()
    def replace(old,new):
        nonlocal s
        assert s.count(old)==1, old[:120]
        s=s.replace(old,new,1)
    replace("async function publishPanelGrant(f,db,r,source,selection){", """function agreementClasses(r,source){
 const ids=new Set((r.assignedClasses||[]).map(String));
 return (!r.classAssignmentSessionId||r.classAssignmentSessionId===source.id)&&r.role==='Teacher'&&r.appointmentDuty!=='Coordinator'&&r.employmentStatus!=='Leave'&&!/leave|blocked|deleted/i.test(r.status||'')?(source.classes||[]).filter(c=>c.active!==false&&ids.has(String(c.id))):[];
}
async function agreementSelection(f,db,r,source,g){
 const prior=Object.create(null);
 if(g?.enabled&&g.sessionId===source.id){for(const k of g.scopes){const d=(await f.db.getDocFromServer(f.db.doc(db,'advanceClassGrants',r.id,'classes',k))).data();if(d?.revision===g.revision){const v=JSON.parse(d.payload);prior[String(v.classId)]=d.acl?.modules||v.modules||[]}}}
 const saved=r.classPanelSessionId===source.id?r.classPanelSelection||{}:{};
 return Object.fromEntries(agreementClasses(r,source).map(c=>[String(c.id),panelClassModules.filter(k=>(Object.hasOwn(saved,String(c.id))?saved[String(c.id)]:Object.hasOwn(prior,String(c.id))?prior[String(c.id)]:panelClassModules).includes(k))]));
}
function agreementCanPublish(r,g){
 return !g||(!g.enabled&&!!r.classAssignmentRevision&&r.classAssignmentRevision===g.revision);
}
async function publishPanelGrant(f,db,r,source,selection,expectedRevision){""")
    replace("const rev=crypto.randomUUID().replaceAll('-',''),scopes=[],modules=new Set(),batch=f.db.writeBatch(db);let bytes=0;","const rev=crypto.randomUUID().replaceAll('-',''),scopes=[],modules=new Set(),writes=[];let bytes=0;")
    replace("for(const c of (source.classes||[]).filter(c=>c.active!==false)){\n  const allowed=panelClassModules", "for(const c of agreementClasses(r,source)){\n  const allowed=panelClassModules")
    replace("batch.set(f.db.doc(db,'advanceClassGrants',r.id,'classes',k),{revision:rev,sessionId:source.id,payload,acl:{...data.editAcl,modules:allowed}});","writes.push([f.db.doc(db,'advanceClassGrants',r.id,'classes',k),{revision:rev,sessionId:source.id,payload,acl:{...data.editAcl,modules:allowed}}]);")
    replace("""batch.set(f.db.doc(db,'advanceClassGrants',r.id),{uid:a.uid,enabled:scopes.length>0,sessionId:source.id,duty:'Teacher',scopes,modules:[...modules],revision:rev});
 await batch.commit();""","""const ref=f.db.doc(db,'advanceClassGrants',r.id);
 await f.db.runTransaction(db,async tx=>{
  const latest=await tx.get(ref);
  if((latest.exists()?latest.data().revision:null)!==expectedRevision)throw Error('Class assignment changed. Refresh first.');
  for(const [key,value] of writes)tx.set(key,value);
  tx.set(ref,{uid:a.uid,enabled:scopes.length>0,sessionId:source.id,duty:'Teacher',scopes,modules:[...modules],revision:rev});
 });""")
    replace("staff.assignedClasses.length&&!staff.assignedClasses.some","!staff.assignedClasses.some")
    replace("""for(const r of Object.values(S.employeeDirectory?.records||{})){if(r.role!=='Teacher'||grants.some(g=>g.id===r.id)||!r.assignedClasses?.length)continue;try{await publishPanelGrant(f,db,r,source,Object.fromEntries(r.assignedClasses.map(id=>[id,panelClassModules])))}catch(e){console.warn('Class panel assignment',r.id,e.code||e.message)}}""","""for(const r of Object.values(S.employeeDirectory?.records||{})){
   const g=grants.find(v=>v.id===r.id)?.data();
   if(!agreementClasses(r,source).length||!agreementCanPublish(r,g))continue;
   try{await publishPanelGrant(f,db,r,source,await agreementSelection(f,db,r,source,g),g?.revision??null)}catch(e){console.warn('Class panel assignment',r.id,e.code||e.message)}
  }""")
    a=s.index(" const g=(await f.db.getDocFromServer(f.db.doc(db,'advanceClassGrants',r.id))).data(),selected={};",s.index('window.AdvanceClassScopeOwner=function'))
    b=s.index("const section=E('section');",a)
    s=s[:a]+""" const g=(await f.db.getDocFromServer(f.db.doc(db,'advanceClassGrants',r.id))).data(),selected=await agreementSelection(f,db,r,source,g);
 const values={};
 for(const c of agreementClasses(r,source)){"""+s[b:]
    replace("Select only the activities this teacher may access and edit in each class. Own attendance and pay are separate.","Only classes assigned in the Teacher Agreement appear here. Select permitted activities. Own attendance and pay are separate.")
    replace("status.textContent='Class permissions only · no school-wide access.';","status.textContent=Object.keys(values).length?'Agreement classes only · no school-wide access.':'No active classes assigned in the Teacher Agreement.';")
    replace("""await publishPanelGrant(f,db,r,source,selection);await ownerCall({id:r.id,action:'permissions',permissions:{}});
 r.assignedClasses=Object.keys(selection).filter(id=>selection[id].length);r.permissions={};if(!save())throw Error('Agreement update could not queue. Class permissions were saved.');""","""await publishPanelGrant(f,db,r,source,selection,g?.revision??null);await ownerCall({id:r.id,action:'permissions',permissions:{}});
 r.classPanelSelection=selection;r.classPanelSessionId=source.id;r.permissions={};if(!save())throw Error('Class permission preferences could not queue.');""")
    replace("""const snap=await tx.get(ref);if(!snap.exists()||!snap.data().enabled)return;const g=snap.data();tx.set(ref,{...g,enabled:false,scopes:[],modules:[],revision:crypto.randomUUID().replaceAll('-','')});""","""const snap=await tx.get(ref);if(!snap.exists())return;const g=snap.data();
 const revision=crypto.randomUUID().replaceAll('-','');tx.set(ref,{...g,enabled:false,scopes:[],modules:[],revision});next.classAssignmentRevision=revision;""")
    # Preserve individual class module preferences on agreement edits, never restore a
    # disabled grant without proof that its revision came from a saved agreement.
    replace("if(next?.role!=='Teacher'||!prior||!BOOT.cloud)return;","if(next?.role!=='Teacher'||!prior||!BOOT.cloud)return;\n next.classPanelSelection=Object.fromEntries(Object.entries(prior.classPanelSelection||{}).filter(([id])=>(next.assignedClasses||[]).map(String).includes(id)));next.classPanelSessionId=prior.classPanelSessionId||'';next.classAssignmentRevision=prior.classAssignmentRevision||'';")
    replace("if(next.appointmentDuty===prior.appointmentDuty", "if(next.classAssignmentSessionId===(prior.classAssignmentSessionId||next.classAssignmentSessionId)&&next.appointmentDuty===prior.appointmentDuty")
    replace("const revision=crypto.randomUUID().replaceAll('-','');tx.set(ref", """// Capture overlapping permissions before revocation. Admins cannot read private class projections.
 if(g.enabled&&g.sessionId===next.classAssignmentSessionId&&owner()){
  const old=Object.create(null);
  for(const k of g.scopes){const doc=await tx.get(f.db.doc(db,'advanceClassGrants',next.id,'classes',k));if(doc.exists()&&doc.data().revision===g.revision){const d=doc.data(),v=JSON.parse(d.payload);old[String(v.classId)]=d.acl?.modules||v.modules||[]}}
  next.classPanelSelection=Object.fromEntries(Object.entries(old).filter(([id])=>(next.assignedClasses||[]).map(String).includes(id)));next.classPanelSessionId=g.sessionId;
 }else if(g.enabled&&g.sessionId===next.classAssignmentSessionId&&!owner()){
  if(next.classPanelSessionId!==g.sessionId)next.classPanelSelection={};
  for(const id of (prior.assignedClasses||[]).map(String).filter(id=>(next.assignedClasses||[]).map(String).includes(id)))if(!Object.hasOwn(next.classPanelSelection,id))next.classPanelSelection[id]=[];
  next.classPanelSessionId=g.sessionId;
 }
 const revision=crypto.randomUUID().replaceAll('-','');tx.set(ref""")
    p.write_text(s)
    p=root/'employee.js'; e=p.read_text()
    old='After saving, Owner must publish the class assignment from the staff profile. Existing access is not changed until published or revoked.'
    assert e.count(old)==1
    e=e.replace(old,'Only the assigned classes appear in Teacher Role. Changes revoke the old assignment and synchronize the new assignment when the Owner is online and the Teacher account is active.')
    old="const priorSchool=role==='Owner'?{...S.school}:null;if(window.AdvanceClassScopeRevokeOnEdit)"
    assert e.count(old)==1
    e=e.replace(old,"if(role==='Teacher')entry.classAssignmentSessionId=teacherSession.id;"+old,1)
    p.write_text(e)
    p=root/'compact.css';p.write_text(p.read_text()+'\n'+(HERE/'advance-crystal-cards.css').read_text())
