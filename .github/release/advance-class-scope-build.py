from pathlib import Path
import subprocess
HERE=Path(__file__).parent
def apply(root):
    root=Path(root)
    def replace(file,a,b):
        p=root/file;s=p.read_text();assert s.count(a)==1,(file,a,s.count(a));p.write_text(s.replace(a,b,1))
    replace('academic.js','function advanceSyllabusModel(x){',(HERE/'advance-class-scope-academic.js').read_text()+'\n'+(HERE/'advance-student-diary-source.js').read_text()+'\n'+(HERE/'advance-role-panels-source.js').read_text()+"""
window.AdvanceClassScopeSource=function(){if(!owner())throw Error('Owner required');const x=active();if(!x)throw Error('No active academic session');return x;};
function advanceSyllabusModel(x){""")
    replace('role-accounts.js','async function openWorkspace(box,x,p,epoch){',((HERE/'advance-role-panels.js').read_text()+'\n'+(HERE/'advance-class-scope-portal.js').read_text()).replace('window.AdvanceClassScopeOwner=',(HERE/'advance-class-scope-edit.js').read_text()+'\n'+(HERE/'advance-student-diary.js').read_text()+'\nwindow.AdvanceClassScopeOwner=')+"""
async function openWorkspace(box,x,p,epoch){if(p.role==='Teacher'){mountMemberPage(x,p,epoch);return}""")
    replace('role-accounts.js',"const dash=B('Dashboard',home);dash.className='primary';box.append(dash,nav,sub,panel);","const dash=B('Dashboard',home);dash.className='primary';box.append(dash,nav,sub,panel);if(p.role==='Teacher'){dash.hidden=true;nav.className='member-teacher-nav member-class-nav';sub.className='member-teacher-nav member-class-subnav';scopePortal(x,p,box,nav,sub,panel,epoch);return}")
    replace('role-accounts.js',"if(advanceCanOpenShared(m.profile)){await window.AdvanceFirebase.enterAdmin(x.auth,m.profile.id);return}","if(m.profile.role==='Teacher'){teacherDashboard(box,x,m.profile,epoch);return}if(advanceCanOpenShared(m.profile)){await window.AdvanceFirebase.enterAdmin(x.auth,m.profile.id);return}")
    replace('role-accounts.js',"const modules=E('section');modules.className='panel';modules.append(E('h3','Authorized tabs'));","if(['Parent','Student'].includes(p.role)){familyRolePanel(box,x,p);return}const modules=E('section');modules.className='panel';modules.append(E('h3','Authorized tabs'));")
    with (root/'compact.css').open('a') as css:
        css.write((HERE/'advance-student-diary.css').read_text())
    replace('employee.js','const box=panel(unifiedStaffLabel(r));','const box=panel(unifiedStaffLabel(r));if(r.role===\'Teacher\'&&owner())window.AdvanceClassScopeOwner?.(r,box);')
    replace('employee.js','Class and module permissions are saved as a proposal. Restricted class access requires server-side authorization; existing role permissions are not expanded.','After saving, Owner must publish the class assignment from the staff profile. Existing access is not changed until published or revoked.')
    replace('employee.js',"const priorSchool=role==='Owner'?{...S.school}:null;d.records[id]=entry;", "const priorSchool=role==='Owner'?{...S.school}:null;if(window.AdvanceClassScopeRevokeOnEdit)await window.AdvanceClassScopeRevokeOnEdit(entry,oldRecord);d.records[id]=entry;")
    # Mobile app hides .navgroups (Owner bottom navigation). Scoped Teacher pages have no bottom navigation.
    with (root/'compact.css').open('a') as css:
        css.write('\n#advance-member-page .member-class-nav,#advance-member-page .member-class-subnav{display:flex;flex-wrap:wrap;gap:6px;min-width:0}\n#advance-member-page .member-class-nav:empty,#advance-member-page .member-class-subnav:empty{display:none}\n#advance-member-page .member-class-nav button,#advance-member-page .member-class-subnav button{flex:1 1 100px;min-height:42px;white-space:normal}\n#advance-member-page .member-class-register{display:grid;gap:8px}#advance-member-page .member-class-edit-card{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:9px}#advance-member-page .member-class-edit-card strong,#advance-member-page .member-class-edit-card>button{grid-column:1/-1}#advance-member-page .member-class-edit-card label{min-width:0;font-size:13px}#advance-member-page .member-class-edit-card input,#advance-member-page .member-class-edit-card select{width:100%;min-width:0}\n')
    # Teacher accounts can never enter Admin or legacy school-wide permissions.
    p=root/'role-accounts.js';s=p.read_text();start=s.index('function advanceCanOpenShared(p){');end=s.index('\n',start)
    s=s[:start]+"function advanceCanOpenShared(p){return p.role==='Admin'&&/^A[1-9][0-9]{0,8}$/.test(p.id)&&Array.from({length:25},(_,i)=>String(i+1)).every(k=>p.permissions?.[k]==='write')}"+s[end:]
    s=s.replace("permissions:r.role==='Admin'?advanceAdminGatePermissions():r.permissions||{}","permissions:r.role==='Admin'?advanceAdminGatePermissions():r.role==='Teacher'?{}:r.permissions||{}")
    s=s.replace("scopePortal(x,p,box,nav,sub,panel,epoch);return}","scopePortal(x,p,box,nav,sub,panel,epoch);teacherSelfPanel(box,x,p);return}")
    p.write_text(s)
    p=root/'employee.js';s=p.read_text();s=s.replace("const box=panel(id+' · Permissions');const loading", "const box=panel(id+' · Permissions');if(r.role==='Teacher'){window.AdvanceClassScopeOwner?.(r,box);return}const loading")
    start=s.index(" else if(role==='Teacher'){section.append(E('p','Teacher permissions");end=s.index(" else if(role==='Owner')",start)
    s=s[:start]+" else if(role==='Teacher'){section.append(E('p','Class-wise permissions only. Save the agreement first.'));if(r)section.append(B('Class permissions',()=>permissions(r.id)));}\n"+s[end:]
    # Visitor authenticated with the existing anonymous visitor session; no access to another visitor.
    start=s.index('function visitorEntry(){');end=s.index('\n',start)
    s=s[:start]+(HERE/'advance-visitor-panel.js').read_text()+s[end:]
    s=s.replace('await f.auth.setPersistence(auth,f.auth.browserSessionPersistence);await auth.authStateReady();if(!auth.currentUser)await f.auth.signInAnonymously(auth)','await f.auth.setPersistence(auth,f.auth.browserLocalPersistence);await auth.authStateReady();if(!auth.currentUser)await f.auth.signInAnonymously(auth)')
    s=s.replace("if(r.cv)row.append(B('Download CV'","row.append(B('Chat with visitor',()=>{const chat=E('section');row.append(chat);visitorChat(chat,f,db,doc.id,true)}));if(r.cv)row.append(B('Download CV'")
    p.write_text(s)
    p=root/'bootstrap.js';s=p.read_text();s=s.replace("['Admin','Teacher'].includes(a?.role)","a?.role==='Admin'");p.write_text(s)
    for f in ['academic.js','role-accounts.js','employee.js','bootstrap.js']:subprocess.run(['node','--check',str(root/f)],check=True)
