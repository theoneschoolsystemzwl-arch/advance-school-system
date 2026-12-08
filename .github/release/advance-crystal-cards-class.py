"""Theme the independent member portals and keep all class grants in Add Role."""
from pathlib import Path
HERE=Path(__file__).parent

def apply(root):
    root=Path(root)
    p=root/'role-accounts.js';s=p.read_text()
    def replace(old,new):
        nonlocal s
        assert s.count(old)==1,old[:160]
        s=s.replace(old,new,1)
    # Keep grants (including their module selections) as the only authority.
    replace("""    // The existing owner-issued grant is authoritative for legacy records; when
    // a newer explicit agreement exists it must also contain this class.
    if(g.duty==='Teacher'&&Array.isArray(staff.assignedClasses)&&staff.assignedClasses.length&&!staff.assignedClasses.some(v=>String(v)===String(c.id)))return 'Agreement no longer assigns this class';""",
    """    // The owner-issued Add Role grant is the sole authority for classes.""")
    replace("""for(const r of Object.values(S.employeeDirectory?.records||{})){if(r.role!=='Teacher'||grants.some(g=>g.id===r.id)||!r.assignedClasses?.length)continue;try{await publishPanelGrant(f,db,r,source,Object.fromEntries(r.assignedClasses.map(id=>[id,panelClassModules])))}catch(e){console.warn('Class panel assignment',r.id,e.code||e.message)}}""",
    """// No automatic grants from agreement fields: an Owner must explicitly save Add Role.""")
    replace(" else if(!g)for(const id of r.assignedClasses||[])selected[id]=panelClassModules;"," // When no active grant exists, all role checkboxes start unchecked.")
    replace("Teacher Panel · Class permissions","Add Role · Teacher class permissions")
    replace("Select only the activities this teacher may access and edit in each class. Own attendance and pay are separate.","Choose the active classes and activities here. This is the only place to assign class permissions. Own attendance and pay remain separate.")
    replace("r.assignedClasses=Object.keys(selection).filter(id=>selection[id].length);r.permissions={};if(!save())throw Error('Agreement update could not queue. Class permissions were saved.');","r.permissions={};if(!save())throw Error('Class permissions were saved, but legacy permissions could not queue.');")
    replace("&&sorted(next.assignedClasses)===sorted(prior.assignedClasses)","")
    # Prevent an old Add Role dialog from overwriting a changed/revoked grant.
    replace("async function publishPanelGrant(f,db,r,source,selection){","async function publishPanelGrant(f,db,r,source,selection,expectedRevision){")
    replace("const rev=crypto.randomUUID().replaceAll('-',''),scopes=[],modules=new Set(),batch=f.db.writeBatch(db);let bytes=0;","const rev=crypto.randomUUID().replaceAll('-',''),scopes=[],modules=new Set(),writes=[];let bytes=0;")
    replace("batch.set(f.db.doc(db,'advanceClassGrants',r.id,'classes',k),{revision:rev,sessionId:source.id,payload,acl:{...data.editAcl,modules:allowed}});","writes.push([f.db.doc(db,'advanceClassGrants',r.id,'classes',k),{revision:rev,sessionId:source.id,payload,acl:{...data.editAcl,modules:allowed}}]);")
    replace("""batch.set(f.db.doc(db,'advanceClassGrants',r.id),{uid:a.uid,enabled:scopes.length>0,sessionId:source.id,duty:'Teacher',scopes,modules:[...modules],revision:rev});
 await batch.commit();""","""const ref=f.db.doc(db,'advanceClassGrants',r.id);
 await f.db.runTransaction(db,async tx=>{
  const latest=await tx.get(ref);
  if((latest.exists()?latest.data().revision:null)!==expectedRevision)throw Error('Class permissions changed. Reopen Add Role.');
  for(const [key,value] of writes)tx.set(key,value);
  tx.set(ref,{uid:a.uid,enabled:scopes.length>0,sessionId:source.id,duty:'Teacher',scopes,modules:[...modules],revision:rev});
 });""")
    replace("await publishPanelGrant(f,db,r,source,selection);","await publishPanelGrant(f,db,r,source,selection,g?.revision??null);")
    p.write_text(s)
    p=root/'employee.js';e=p.read_text()
    a=e.index(" const classList=E('div');classList.className='advance-agreement-row';",e.index('function advanceAppointmentControls'))
    b=e.index(" if(role==='Teacher'){",a)
    e=e[:a]+e[b:]
    old="grants.hidden=type.value!=='Coordinator';const original=type.onchange;type.onchange=()=>{original();grants.hidden=type.value!=='Coordinator'};"
    assert e.count(old)==1;e=e.replace(old,"grants.hidden=type.value!=='Coordinator';type.onchange=()=>{grants.hidden=type.value!=='Coordinator'};")
    old="After saving, Owner must publish the class assignment from the staff profile. Existing access is not changed until published or revoked."
    assert e.count(old)==1;e=e.replace(old,"Class permissions are managed only in Add Role on the Teacher profile. Agreement saves do not change assigned classes.")
    old="assignedClasses:role==='Teacher'&&type.value==='Teacher'?fd.getAll('assignedClass'):[],"
    assert e.count(old)==1;e=e.replace(old,'')
    # Remove the old free-text teaching class and printed agreement class row.
    old="for(const [k,l,t] of teacherExtraFields)field"
    assert e.count(old)==1;e=e.replace(old,"for(const [k,l,t] of teacherExtraFields.filter(([key])=>key!=='gradeClass'))field")
    old="const result=Object.fromEntries(teacherExtraFields.map(([k])=>[k,String(fd.get(k)||'')]));"
    assert e.count(old)==1;e=e.replace(old,"const result=Object.fromEntries(teacherExtraFields.filter(([key])=>key!=='gradeClass').map(([k])=>[k,String(fd.get(k)||'')]));")
    old='[v.appointmentDuty===\'Coordinator\'?\'Granted modules\':\'Assigned classes\',v.appointmentDuty===\'Coordinator\'?(v.requestedModuleAccess||[]).join(\', \'):classes]'
    assert e.count(old)==1;e=e.replace(old,"...(v.appointmentDuty==='Coordinator'?[['Granted modules',(v.requestedModuleAccess||[]).join(', ')]]:[])")
    p.write_text(e)
    # Retain previous card update, finally add portal and session palette overrides.
    p=root/'compact.css';css=p.read_text();css=css.replace(':is(#root#root,#dialog#dialog,#toast#toast)',':is(#root#root,#dialog#dialog,#toast#toast,#advance-member-page#advance-member-page)')
    p.write_text(css+'\n'+(HERE/'advance-crystal-cards.css').read_text()+'\n'+(HERE/'advance-role-theme.css').read_text())
