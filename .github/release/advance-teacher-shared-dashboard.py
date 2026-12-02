from pathlib import Path
import json

# Only currently exposed operational keys. Reserved slots are never implicitly granted.
KEYS=[1,6,7,8,10,11,12,16,17,18,19,20,21,26]
keys=json.dumps(list(map(str,KEYS)),separators=(',',':'))
def patch(path,changes):
    p=Path(path);s=p.read_text()
    for a,b in changes:
        assert s.count(a)==1,(path,a[:100],s.count(a))
        s=s.replace(a,b,1)
    p.write_text(s)

patch('bootstrap.js',[
    ("function fullAdmin(a,u){return !!u&&a?.role==='Admin'&&",f"const TEACHER_SHARED_KEYS={keys};\nfunction fullAdmin(a,u){{return !!u&&['Admin','Teacher'].includes(a?.role)&&"),
    ("Array.from({length:25},(_,i)=>String(i+1)).every(k=>a.profile?.permissions?.[k]==='write')","(a.role==='Teacher'?TEACHER_SHARED_KEYS:Array.from({length:25},(_,i)=>String(i+1))).every(k=>a.profile?.permissions?.[k]==='write')&&a.profile?.role===a.role&&a.profile?.id===a.id"),
    ("if(!/^A[1-9][0-9]{0,8}$/.test(id)","if(!/^[AT][1-9][0-9]{0,8}$/.test(id)"),
    ("'All 25 Read & Edit permissions required for the shared workspace.'","'All current operational Read & Edit permissions required for the shared workspace.'"),
    ("f.db.doc(db,'advanceAdminBindings',authentication.currentUser.uid)","f.db.doc(db,snap.data().role==='Teacher'?'advanceTeacherBindings':'advanceAdminBindings',authentication.currentUser.uid)"),
])
patch('app.js',[
    ("role:'Admin',id:BOOT.adminProfile.id","role:BOOT.adminProfile.role,id:BOOT.adminProfile.id"),
    ("function advanceDashboardAccess(){return owner()||advanceFullAdmin()}","function advanceFullTeacher(){return WORKSPACE==='owner'&&BOOT.cloud&&auth?.role==='Teacher'&&/^T[1-9][0-9]{0,8}$/.test(auth.id||'')}\nfunction advanceDashboardAccess(){return owner()||advanceFullAdmin()||advanceFullTeacher()}"),
    ("designation:r.designation||'Administrator'","designation:r.designation||(auth.role==='Teacher'?'Teacher':'Administrator')"),
    ("alt=\"Admin photo\"","alt=\"Staff photo\""),
    ("<small class=\"advance-owner-id\">Admin · '+esc(auth.id)","<small class=\"advance-owner-id\">'+esc(auth.role)+' · '+esc(auth.id)"),
    ("+button('owner',ownerSettingsOpen?'Close Admin Settings':'Admin Settings','primary')+","+(auth.role==='Teacher'?button('logout','Logout','primary'):button('owner',ownerSettingsOpen?'Close Admin Settings':'Admin Settings','primary'))+"),
    ("if(small&&advanceFullAdmin())return advanceAdminBanner();","if(small&&(advanceFullAdmin()||advanceFullTeacher()))return advanceAdminBanner();"),
    ("(auth.role==='Teacher'||auth.role==='Visitor'?", "(auth.role==='Visitor'?"),
    ("case 'dashboard-shortcut':{\n  if(!owner())break;","case 'dashboard-shortcut':{\n  if(!advanceDashboardAccess())break;"),
])
# Share navigation and operational controls, not Owner/account authority.
patch('academic.js',[
    ("(owner()||auth.role==='Admin')&&allowed(12)","advanceDashboardAccess()&&allowed(12)"),
    ("function taCanEdit(x){return (owner()||advanceFullAdmin())","function taCanEdit(x){return advanceDashboardAccess()"),
    ("if(!(owner()||advanceFullAdmin())||!allowed(21))","if(!advanceDashboardAccess()||!allowed(21))"),
    ("if(!(owner()||advanceFullAdmin())||!allowed(21)||taBusy||b.disabled)","if(!advanceDashboardAccess()||!allowed(21)||taBusy||b.disabled)"),
    ("BOOT.cloud&&advanceFullAdmin()&&editor(1)","BOOT.cloud&&(advanceFullAdmin()||advanceFullTeacher())&&editor(1)"),
    ("window.AdvanceDashboardMode=function(n,mode){\n  if(!owner())return;","window.AdvanceDashboardMode=function(n,mode){\n  if(!advanceDashboardAccess()||!allowed(n))return;"),
    ("window.AdvanceDashboardTiles=function(){\n  if(!owner())return '';","window.AdvanceDashboardTiles=function(){\n  if(!advanceDashboardAccess())return '';"),
])
patch('role-accounts.js',[
    ("async function openWorkspace(box,x,p,epoch){if(p.role==='Admin'&&Array.from({length:25},(_,i)=>String(i+1)).every(k=>p.permissions?.[k]==='write'))",f"function advanceCanOpenShared(p){{return (p.role==='Admin'&&/^A[1-9][0-9]{{0,8}}$/.test(p.id)||p.role==='Teacher'&&/^T[1-9][0-9]{{0,8}}$/.test(p.id))&&(p.role==='Teacher'?{keys}:Array.from({{length:25}},(_,i)=>String(i+1))).every(k=>p.permissions?.[k]==='write')}}\nasync function openWorkspace(box,x,p,epoch){{if(advanceCanOpenShared(p))"),
    ("if(JSON.stringify(m.profile)!==JSON.stringify(p))teacherDashboard(box,x,m.profile,epoch)","if(advanceCanOpenShared(m.profile)){await window.AdvanceFirebase.enterAdmin(x.auth,m.profile.id);return}if(JSON.stringify(m.profile)!==JSON.stringify(p))teacherDashboard(box,x,m.profile,epoch)"),
])
# Staff directory data can be viewed by an explicitly fully-authorized Teacher.
# Separate Firebase account administration still requires an actual Admin/Owner.
patch('employee.js',[
    ("auth?.role==='Admin'&&(editor(16)||editor(17))","(auth?.role==='Admin'||advanceFullTeacher())&&(editor(16)||editor(17))"),
])
# Ensure labels and checkbox gate stay synchronized. Fail release on drift.
patch('role-accounts.js',[
    ("function advanceCanOpenShared(p){",f"function advanceCanOpenShared(p){{if(p.role==='Teacher'&&advancePermissionRows(false).map(([k])=>k).sort().join(',')!=={keys}.sort().join(','))return false;"),
])
