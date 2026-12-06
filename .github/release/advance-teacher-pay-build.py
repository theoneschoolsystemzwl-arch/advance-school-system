from pathlib import Path
import sys
root=Path(sys.argv[1] if len(sys.argv)>1 else 'hosting-public')
source=Path(__file__).resolve().parent
def patch(s,a,b):
 assert s.count(a)==1,(a[:100],s.count(a))
 return s.replace(a,b,1)
p=root/'app.js';s=p.read_text()
s=patch(s,"function allowed(n,mode='view'){","function allowed(n,mode='view'){if(n===28||n===29)return owner()||advanceFullAdmin();")
s=patch(s,"</button>':'');return head()", "</button>':'')+(group===3&&(owner()||advanceFullAdmin())?[28,29].map(n=>'<button type=\"button\" class=\"advance-compact-subtab '+(tab===n?'active':'')+'\" data-action=\"tab\" data-i=\"'+n+'\" aria-current=\"'+(tab===n?'page':'false')+'\">'+(n===28?'Teacher Pay Generate':'Teacher Pay Record')+'</button>').join(''):'');return head()")
s=patch(s,"function page(n){","function page(n){if(n===28||n===29)return window.AdvanceTeacherPayPage?window.AdvanceTeacherPayPage(n):'';")
s=s.replace('group<=3&&tab!==27?','group<=3&&![27,28,29].includes(tab)?')
p.write_text(s)
p=root/'academic.js';s=p.read_text()
s=patch(s,'const prevPage=page;', (source/'advance-teacher-pay-calc.js').read_text()+'\n'+(source/'advance-teacher-pay-ui.js').read_text()+'\nconst prevPage=page;')
s=patch(s,"+(target?parents.map(a=>transferFamilyCard(src,target,a)).join('')", "+(target?teacherTransferPanel(src,target)+parents.map(a=>transferFamilyCard(src,target,a)).join('')")
start="const teachers=Object.entries(S.employeeDirectory?.records||{}).filter(([id,r])=>r.role==='Teacher'&&!['deleted','disabled','inactive','leave'].includes(String(r.status||'').toLowerCase())).map(([id,r])=>({...r,id,code:r.id||id}));"
s=patch(s,start,"const teachers=teacherRoster(x);")
s=patch(s,"(!t.joiningDate||d>=t.joiningDate);out+=", "(!t.joiningDate||d>=t.joiningDate)&&(!t.leavingDate||d<=t.leavingDate);out+=")
s=patch(s,"(c.teacher.joiningDate&&d<c.teacher.joiningDate))throw Error('Invalid date')","(c.teacher.joiningDate&&d<c.teacher.joiningDate)||(c.teacher.leavingDate&&d>c.teacher.leavingDate))throw Error('Invalid date')")
s=patch(s,"linked.wizardSettings=wizardSettingsCopy(next);linked.wizardSettingsMigration=WIZARD_SESSION_MIGRATION;A.sessions=[...sessions,linked];","linked.wizardSettings=wizardSettingsCopy(next);linked.wizardSettingsMigration=WIZARD_SESSION_MIGRATION;linked.teacherMembershipInitialized=sessions.some(q=>q.end<linked.start);A.sessions=[...sessions,linked];")
s=patch(s,"if(!match)next.status=A.sessions.some(x=>x.status==='Active')?'Upcoming':'Active';","if(!match){next.status=A.sessions.some(x=>x.status==='Active')?'Upcoming':'Active';next.teacherMembershipInitialized=A.sessions.some(q=>q.end<next.start);}")
s=patch(s,"x.id===s.id?{...x,status:'Active'}:x.status==='Active'?{...x,status:'Closed'}","x.id===s.id?{...x,status:'Active',teacherMembershipInitialized:x.teacherMembershipInitialized||prior.some(q=>q.end<x.start)}:x.status==='Active'?{...x,status:'Closed'}")
p.write_text(s)
p=root/'bootstrap.js';s=p.read_text()
s=patch(s,'window.__advanceBoot={mode,initial,adminProfile,persist,flush,', (source/'advance-teacher-pay-cloud.js').read_text()+'\nwindow.__advanceBoot={mode,initial,adminProfile,persist,flush,teacherPayRead,teacherPayWrite,teacherAgreementPrivateRead,teacherAgreementPrivateWrite,')
p.write_text(s)
p=root/'compact.css';s=p.read_text();p.write_text(s+'''
.teacher-pay-panel .teacher-pay-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:8px 0}
.teacher-pay-panel .teacher-pay-grid>div{border:1px solid var(--edge,#bca25b);border-radius:9px;padding:8px;min-width:0;overflow-wrap:anywhere}
.teacher-pay-panel .teacher-pay-grid small,.teacher-pay-panel .teacher-pay-grid strong{display:block}
.teacher-pay-panel form{display:grid;gap:9px}.teacher-pay-panel fieldset{border:0;padding:0;margin:0;min-width:0}
.teacher-pay-panel .actions{flex-wrap:wrap;gap:5px}
@media(max-width:680px){.teacher-pay-panel .teacher-pay-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
''')
# Master-only navigation/search correction after the payroll stage.
import subprocess
subprocess.run([sys.executable,str(source/'advance-master-search-build.py'),str(root)],check=True)

subprocess.run([sys.executable,str(source/'advance-teacher-agreement-build.py'),str(root)],check=True)
subprocess.run([sys.executable,str(source/'advance-upload-build.py'),str(root)],check=True)

# Apply session range changes after payroll has established Teacher membership.
subprocess.run([sys.executable,str(source/'advance-flexible-session.py'),str(root/'academic.js')],check=True)
for test in ['test-flexible-session.cjs','test-owner-session-delete.cjs']:
    subprocess.run(['node',str(source/test),str(root/'academic.js')],check=True)
