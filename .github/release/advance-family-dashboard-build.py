from pathlib import Path
HERE=Path(__file__).parent
def apply(root):
    root=Path(root)
    p=root/'academic.js';s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:120],s.count(a))
        s=s.replace(a,b,1)
    once('window.AdvanceRoleTeacherPaySessions=',(HERE/'advance-family-dashboard-academic.js').read_text()+'\nwindow.AdvanceRoleTeacherPaySessions=')
    once("if(k==='ad-login-ids')","if(k==='ad-family-chat'){if(!advanceSchoolOwnerAuthority())throw Error('Full Owner Authority required');void window.AdvanceFamilyStaffChat(b.dataset.id).catch(e=>toast(e.message||e.code));return true}if(k==='ad-login-ids')")
    once("return ac('ad-login-ids','Family ID / Password'", "return ac('ad-family-chat','Family Messages','data-id=\"'+esc(account)+'\"')+ac('ad-login-ids','Family ID / Password'")
    p.write_text(s)
    p=root/'role-accounts.js';s=p.read_text()
    once('async function openWorkspace(', (HERE/'advance-family-dashboard-portal.js').read_text()+'\nasync function openWorkspace(')
    once("if(p.role==='Teacher')return teacherDashboard(box,x,p,epoch);box.replaceChildren();","if(p.role==='Teacher')return teacherDashboard(box,x,p,epoch);if(p.role==='Parent'&&familyId(p.id))return familyDashboard(box,x,p,epoch);box.replaceChildren();")
    once("credential(box,result);status.textContent='Login status: pending activation';","credential(box,result);void familyPublish(r.id).catch(console.warn);status.textContent='Login status: pending activation';")
    p.write_text(s)
    p=root/'compact.css';p.write_text(p.read_text()+'\n'+(HERE/'advance-family-dashboard.css').read_text())
