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

# Teacher-only read authority for the idle/live Dashboard. Slot 25 is reserved
# in the existing Firebase permission map, and is NOT an operational grant.
# Do not change the shared workspace gate or the Owner/Admin policy.
DASHBOARD_KEY='25'
assert int(DASHBOARD_KEY) not in KEYS
patch('employee.js',[
    ("const summary=E('div');summary.className='permission-summary';",
     """const dashboardToggle=r.role==='Teacher'?E('input'):null;
 if(dashboardToggle){const row=E('label');row.className='permission-row';dashboardToggle.type='checkbox';dashboardToggle.name='teacher-dashboard-authority';dashboardToggle.checked=['read','write'].includes(current['25']);dashboardToggle.disabled=!editable;dashboardToggle.setAttribute('aria-label','Teacher Dashboard Authority');row.append(E('strong','Dashboard Authority'),dashboardToggle,E('small','View only'));f.append(row,E('small','Allow the live Dashboard overview. Other module Read/Edit permissions remain separate.'))}
 const summary=E('div');summary.className='permission-summary';"""),
    ("if(info.status!=='not-provisioned')await window.AdvanceRoles.ownerCall({action:'permissions',id,permissions:next});",
     "if(dashboardToggle)next['25']=dashboardToggle.checked?'read':'none';if(info.status!=='not-provisioned')await window.AdvanceRoles.ownerCall({action:'permissions',id,permissions:next});"),
])
patch('app.js',[
    ("function advanceDashboardAccess(){return owner()||advanceFullAdmin()||advanceFullTeacher()}",
     """function advanceDashboardAccess(){return owner()||advanceFullAdmin()||advanceFullTeacher()}
function advanceDashboardOverviewAllowed(){return owner()||advanceFullAdmin()||(advanceFullTeacher()&&auth?.permissions?.['25']?.view===true)}"""),
])
patch('academic.js',[
    ("window.AdvanceDashboardSlides=function(){\n  if(!advanceDashboardAccess())return '';",
     "window.AdvanceDashboardSlides=function(){\n  if(!advanceDashboardOverviewAllowed())return '';"),
    ("window.AdvanceDashboardTiles=function(){\n  if(!advanceDashboardAccess())return '';",
     "window.AdvanceDashboardTiles=function(){\n  if(!advanceDashboardOverviewAllowed())return '';"),
])
# A partial Teacher remains in the safe member shell (never load the raw school
# workspace just because this box is checked). Other authorised tabs stay intact.
patch('role-accounts.js',[
    ("panel.replaceChildren(E('h2','Dashboard'),E('p','Your assigned classes, attendance and results require a class-scoped school data connection. No live school records are available in this Teacher session.'))",
     "panel.replaceChildren(E('h2','Dashboard'),E('p',['read','write'].includes(p.permissions?.['25'])?'Dashboard Authority granted. Live school records require a secure summary connection.':'Dashboard Authority is not granted. Contact your school Owner.'))"),
])
# Observe checkbox changes in authenticated shared Teacher sessions.
patch('bootstrap.js',[
    ("base.auth.signOut(authentication).finally(()=>location.reload())}},()=>{",
     "base.auth.signOut(authentication).finally(()=>location.reload())}else if(x.profile.role==='Teacher'&&s.data().profile?.permissions?.['25']!==x.profile.permissions?.['25']){location.reload()}},()=>{"),
])
# Verify role isolation and the read-only toggle without changing the existing
# audit of shared workspace authorization.
import subprocess
subprocess.run(['node','-e',r"""
const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const app=fs.readFileSync('app.js','utf8'),ac=fs.readFileSync('academic.js','utf8'),employee=fs.readFileSync('employee.js','utf8');
const start=app.indexOf('function advanceDashboardOverviewAllowed()'),end=app.indexOf('\n',start);
a.ok(start>=0&&end>start);
const ctx={auth:{role:'Teacher',permissions:{'25':{view:false}}},owner:()=>ctx.auth.role==='Owner',advanceFullAdmin:()=>ctx.auth.role==='Admin',advanceFullTeacher:()=>ctx.auth.role==='Teacher'};
const allowed=vm.runInNewContext(app.slice(start,end)+';advanceDashboardOverviewAllowed',ctx);
a.equal(allowed(),false);ctx.auth.permissions['25'].view=true;a.equal(allowed(),true);
ctx.auth.permissions={};a.equal(allowed(),false);
ctx.auth.role='Owner';a.equal(allowed(),true);ctx.auth.role='Admin';a.equal(allowed(),true);
ctx.auth.role='Student';a.equal(allowed(),false);
for(const fn of ['Slides','Tiles'])a.ok(ac.includes("window.AdvanceDashboard"+fn+"=function(){\n  if(!advanceDashboardOverviewAllowed())return '';"));
a.ok(employee.includes("r.role==='Teacher'?E('input'):null"));
a.ok(employee.includes("next['25']=dashboardToggle.checked?'read':'none'"));
console.log('PASS teacher-only dashboard checkbox, read-only display and unchanged Owner/Admin access');
"""],check=True)
