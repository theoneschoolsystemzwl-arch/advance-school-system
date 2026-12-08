from pathlib import Path
import subprocess
HERE=Path(__file__).parent
def apply(root):
    root=Path(root)
    def replace(file,a,b):
        p=root/file;s=p.read_text();assert s.count(a)==1,(file,a,s.count(a));p.write_text(s.replace(a,b,1))
    replace('academic.js','function advanceSyllabusModel(x){',(HERE/'advance-class-scope-academic.js').read_text()+'\n'+(HERE/'advance-student-diary-source.js').read_text()+"""
window.AdvanceClassScopeSource=function(){if(!owner())throw Error('Owner required');const x=active();if(!x)throw Error('No active academic session');return x;};
function advanceSyllabusModel(x){""")
    replace('role-accounts.js','async function openWorkspace(box,x,p,epoch){',(HERE/'advance-class-scope-portal.js').read_text().replace('window.AdvanceClassScopeOwner=',(HERE/'advance-class-scope-edit.js').read_text()+'\n'+(HERE/'advance-student-diary.js').read_text()+'\nwindow.AdvanceClassScopeOwner=')+"""
async function openWorkspace(box,x,p,epoch){if(p.role==='Teacher'){x.classScope=await scopeGet(x,p.id);if(x.classScope){mountMemberPage(x,p,epoch);return}}""")
    replace('role-accounts.js',"const dash=B('Dashboard',home);dash.className='primary';box.append(dash,nav,sub,panel);","const dash=B('Dashboard',home);dash.className='primary';box.append(dash,nav,sub,panel);if(x.classScope){dash.hidden=true;nav.className='member-teacher-nav member-class-nav';sub.className='member-teacher-nav member-class-subnav';scopePortal(x,p,box,nav,sub,panel,epoch);return}")
    replace('role-accounts.js',"if(advanceCanOpenShared(m.profile)){await window.AdvanceFirebase.enterAdmin(x.auth,m.profile.id);return}","x.classScope=await scopeGet(x,m.profile.id);if(x.classScope){teacherDashboard(box,x,m.profile,epoch);return}if(advanceCanOpenShared(m.profile)){await window.AdvanceFirebase.enterAdmin(x.auth,m.profile.id);return}")
    replace('role-accounts.js',"const modules=E('section');modules.className='panel';modules.append(E('h3','Authorized tabs'));","if(['Parent','Student'].includes(p.role)){const diary=E('section');diary.className='panel';const output=E('div');diary.append(B('Student Diary',()=>diaryFamily(output,x,p)),output);box.append(diary)}const modules=E('section');modules.className='panel';modules.append(E('h3','Authorized tabs'));")
    with (root/'compact.css').open('a') as css:
        css.write((HERE/'advance-student-diary.css').read_text())
    replace('employee.js','const box=panel(unifiedStaffLabel(r));','const box=panel(unifiedStaffLabel(r));if(r.role===\'Teacher\'&&owner())window.AdvanceClassScopeOwner?.(r,box);')
    replace('employee.js','Class and module permissions are saved as a proposal. Restricted class access requires server-side authorization; existing role permissions are not expanded.','After saving, Owner must publish the class assignment from the staff profile. Existing access is not changed until published or revoked.')
    replace('employee.js',"const priorSchool=role==='Owner'?{...S.school}:null;d.records[id]=entry;", "const priorSchool=role==='Owner'?{...S.school}:null;if(window.AdvanceClassScopeRevokeOnEdit)await window.AdvanceClassScopeRevokeOnEdit(entry,oldRecord);d.records[id]=entry;")
    # Mobile app hides .navgroups (Owner bottom navigation). Scoped Teacher pages have no bottom navigation.
    with (root/'compact.css').open('a') as css:
        css.write('\n#advance-member-page .member-class-nav,#advance-member-page .member-class-subnav{display:flex;flex-wrap:wrap;gap:6px;min-width:0}\n#advance-member-page .member-class-nav:empty,#advance-member-page .member-class-subnav:empty{display:none}\n#advance-member-page .member-class-nav button,#advance-member-page .member-class-subnav button{flex:1 1 100px;min-height:42px;white-space:normal}\n#advance-member-page .member-class-register{display:grid;gap:8px}#advance-member-page .member-class-edit-card{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:9px}#advance-member-page .member-class-edit-card strong,#advance-member-page .member-class-edit-card>button{grid-column:1/-1}#advance-member-page .member-class-edit-card label{min-width:0;font-size:13px}#advance-member-page .member-class-edit-card input,#advance-member-page .member-class-edit-card select{width:100%;min-width:0}\n')
    for f in ['academic.js','role-accounts.js','employee.js']:subprocess.run(['node','--check',str(root/f)],check=True)
