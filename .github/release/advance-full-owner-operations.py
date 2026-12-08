"""Connect full-owner Admin UI to explicit role grants and live verified appearance."""
from pathlib import Path

def apply(root):
    root=Path(root)
    def edit(file,changes):
        p=root/file;s=p.read_text()
        for a,b in changes:
            assert s.count(a)==1,(file,a[:120],s.count(a))
            s=s.replace(a,b,1)
        p.write_text(s)
    edit('role-accounts.js',[
      ("if(!owner()||r.role!=='Teacher'||!BOOT.cloud)return;\n const card=E('section');card.className='panel';card.append(E('h3','Add Role",
       "if(r.role!=='Teacher'||!BOOT.cloud)return;\n if(!advanceSchoolOwnerAuthority()){box.append(E('p','Full Owner Authority is required to edit Teacher class permissions. Ask the school Owner to enable it.'));return;}\n const card=E('section');card.className='panel';card.append(E('h3','Add Role"),
      ("if(!owner())throw Error('Owner required');\n const grantRef", "if(!advanceSchoolOwnerAuthority())throw Error('Full Owner Authority required');\n const grantRef"),
      ("if(scopeOwnerBusy||!owner()||!BOOT.cloud", "if(scopeOwnerBusy||!advanceSchoolOwnerAuthority()||!BOOT.cloud"),
      ("if(typeof owner==='function'&&owner()&&BOOT.cloud){setTimeout(scopeOwnerSync", "if(typeof advanceSchoolOwnerAuthority==='function'&&advanceSchoolOwnerAuthority()&&BOOT.cloud){setTimeout(scopeOwnerSync"),
      ("// No automatic grants from agreement fields: an Owner must explicitly save Add Role.", "// No automatic grants from agreement fields: an Owner or full-owner Admin must explicitly save Add Role."),
      ("async function publishPanelGrant(f,db,r,source,selection,expectedRevision){", "async function publishPanelGrant(f,db,r,source,selection,expectedRevision){\n if(!advanceSchoolOwnerAuthority())throw Error('Full Owner Authority required to grant Teacher class permissions.');"),
      ("await publishPanelGrant(f,db,r,source,selection,g?.revision??null);await ownerCall({id:r.id,action:'permissions',permissions:{}});\n r.permissions={};if(!save())throw Error('Class permissions were saved, but legacy permissions could not queue.');await BOOT.flush();status.textContent='Saved. Teacher can refresh their own panel.';",
       "await publishPanelGrant(f,db,r,source,selection,g?.revision??null);status.textContent='Saved · Class permissions confirmed. Teacher can refresh their own panel.';"),
      ("return {enabled:!!valid&&(grant.canEditRoles===true||fullOwnerAuthority),roleAuthority:!!valid&&grant.canEditRoles===true,fullOwnerAuthority}", "return {active:a?.status==='active'&&a.role==='Admin'&&!!a.uid,enabled:!!valid&&(grant.canEditRoles===true||fullOwnerAuthority),roleAuthority:!!valid&&grant.canEditRoles===true,fullOwnerAuthority}"),
    ])
    edit('academic.js',[
      ("window.AdvanceClassScopeSource=function(){if(!owner())throw Error('Owner required');", "window.AdvanceClassScopeSource=function(){if(!advanceSchoolOwnerAuthority())throw Error('Full Owner Authority required');"),
      ("window.AdvanceClassScopeApplyChanges=async function(edits){\n if(!owner()||!BOOT.cloud)throw Error('Owner required');", "window.AdvanceClassScopeApplyChanges=async function(edits){\n if(!advanceSchoolOwnerAuthority()||!BOOT.cloud)throw Error('Full Owner Authority required');"),
    ])
    edit('employee.js',[
      ("if(r.role==='Teacher'&&owner())window.AdvanceClassScopeOwner?.(r,box);", "if(r.role==='Teacher'&&advanceSchoolOwnerAuthority())window.AdvanceClassScopeOwner?.(r,box);"),
      ("Administrator (pay classification)", "Administrator (pay classification only — not login authority)"),
      ("const save=B('Save Full Owner Authority',async()=>{if(check.disabled)return;save.disabled=true;try{await window.AdvanceRoles.ownerCall({action:'fullOwnerAuthority',id,enabled:check.checked});msg.textContent=check.checked?'Saved · Full Owner Authority enabled':'Saved · Full Owner Authority revoked';toast(msg.textContent)}finally{save.disabled=false}});save.disabled=check.disabled;full.append(save)",
       "const save=B('Save Full Owner Authority',()=>commitFullOwnerAuthority(check,msg,id,save));save.disabled=check.disabled;check.addEventListener('change',()=>void commitFullOwnerAuthority(check,msg,id,save));full.append(save)"),
      ("const saveFull=B('Save Full Owner Authority',async()=>{saveFull.disabled=true;try{await window.AdvanceRoles.ownerCall({action:'fullOwnerAuthority',id:r.id,enabled:full.checked});note.textContent=full.checked?'Saved · Enabled':'Saved · Revoked';toast(note.textContent)}finally{saveFull.disabled=false}});row.append(label2",
       "const saveFull=B('Save Full Owner Authority',()=>commitFullOwnerAuthority(full,note,r.id,saveFull));full.disabled=saveFull.disabled=!info.active;full.addEventListener('change',()=>void commitFullOwnerAuthority(full,note,r.id,saveFull));if(!info.active)note.textContent='Activate the Admin login first.';row.append(label2"),
      ("async function authoritySettings(onlyId='',host=null)", """async function commitFullOwnerAuthority(check,note,id,button){
 if(!owner()||check.disabled)return;const requested=check.checked;
 check.disabled=true;button.disabled=true;note.textContent='Saving and verifying Owner authority…';
 try{
  await window.AdvanceRoles.ownerCall({action:'fullOwnerAuthority',id,enabled:requested});
  const confirmed=await window.AdvanceRoles.ownerCall({action:'authorityStatus',id});
  if(confirmed.fullOwnerAuthority!==requested)throw Error('Server did not confirm the requested authority.');
  check.checked=confirmed.fullOwnerAuthority;note.textContent=requested?'Verified · Full Owner Authority enabled':'Verified · Full Owner Authority revoked';toast(note.textContent);
 }catch(e){
  try{const confirmed=await window.AdvanceRoles.ownerCall({action:'authorityStatus',id});check.checked=confirmed.fullOwnerAuthority===true}catch(_){check.checked=!requested}
  note.textContent='Authority not confirmed: '+(e.code||e.message);toast(note.textContent);
 }finally{check.disabled=false;button.disabled=false}
}
async function authoritySettings(onlyId='',host=null)"""),
    ])
    edit('bootstrap.js',[
      ("let authorityWatch=null;", """// Recheck the authenticated account and grant on demand; never trust workspace fields.
window.AdvanceRefreshOwnerAuthority=async()=>{
 if(mode==='owner')return schoolOwnerAuthority();
 const u=cloud?.authentication.currentUser;
 if(mode!=='admin'||!u||adminProfile?.role!=='Admin')return false;
 try{
  const db=database(cloud),account=await cloud.db.getDocFromServer(cloud.db.doc(db,'advanceSparkAccounts',adminProfile.id));
  if(!account.exists()||!fullAdmin(account.data(),u))throw Error('Admin session is no longer active.');
  const grant=await cloud.db.getDocFromServer(cloud.db.doc(db,'advanceRoleAuthority',adminProfile.id));
  adminProfile.fullOwnerAuthority=verifiedFullOwnerGrant(grant.data(),u.uid);
  return adminProfile.fullOwnerAuthority;
 }catch(e){adminProfile.fullOwnerAuthority=false;throw e}
};
let authorityWatch=null;""")
    ])
    edit('app.js',[
      ("button('owner',ownerSettingsOpen?'Close Admin Settings':'Admin Settings','primary'))", "button('owner',ownerSettingsOpen?'Close Admin Settings':'Admin Settings','primary')+button('admin-appearance',advanceSchoolOwnerAuthority()?'Appearance / Themes':'Check Owner Authority','gold'))"),
      ("case 'owner':ownerPanel();break;", """case 'owner':ownerPanel();break;
case 'admin-appearance':{
 if(auth?.role!=='Admin')break;
 void (async()=>{try{const enabled=await window.AdvanceRefreshOwnerAuthority();
  if(!enabled){render();toast('Full Owner Authority is not enabled for this active Admin account. The school Owner can enable it in Admin Profile → Add Role.');return;}
  ownerSettingsOpen=true;group=-1;tab=0;academicContentOpen=false;advanceSettingsPane='appearance';render();
 }catch(e){render();toast('Could not verify Owner authority: '+(e.code||e.message));}})();
 break;
}"""),
    ])
