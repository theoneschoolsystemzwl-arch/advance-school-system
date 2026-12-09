from pathlib import Path
HERE=Path(__file__).parent

def apply(root):
    root=Path(root)
    p=root/'role-accounts.js';s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:120],s.count(a))
        s=s.replace(a,b,1)
    start=s.index('function teacherSelfPanel(');end=s.index('async function familyRolePanel(',start)
    s=s[:start]+(HERE/'advance-member-dashboard-layout.js').read_text()+'\n'+s[end:]
    once('scopePortal(x,p,box,nav,sub,panel,epoch);teacherSelfPanel(box,x,p);return}', 'teacherSelfPanel(box,x,p,nav,sub,panel);scopePortal(x,p,box,nav,sub,panel,epoch);return}')
    once('function teacherRosterDashboard(panel,data){','function teacherRosterDashboard(panel,data,showRoster=true){')
    once(" card.append(E('h4','Class roster'));"," if(!showRoster){panel.append(card);return}\n card.append(E('h4','Class roster'));")
    once("const refresh=async()=>{view='home';const n=++request;","const refresh=async()=>{view='home';const n=++request;")
    once("teacherRosterDashboard(panel,data);nav.append(B(data.name,()=>{view='class';sub.replaceChildren();panel.replaceChildren();teacherRosterDashboard(panel,data);","teacherRosterDashboard(panel,data,false);const classButton=B(data.name,()=>{view='class';box.teacherClassView?.();for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===classButton));sub.replaceChildren();sub.hidden=false;panel.replaceChildren();teacherRosterDashboard(panel,data);")
    once("   }}))}\n  nav.prepend(B('Dashboard',refresh));nav.append(B('Refresh',refresh));","   }});classButton.setAttribute('aria-pressed','false');nav.append(classButton)}\n  nav.append(B('Refresh classes',()=>{box.teacherHomeView?.();return refresh()}));")
    once(" await refresh();clearInterval(portalTimer);"," box.teacherRefreshClasses=refresh;await refresh();clearInterval(portalTimer);")
    once("if(g?.revision!==lastRevision||(view==='home'&&g?.enabled))","if(g?.revision!==lastRevision||(view==='home'&&g?.enabled&&box.teacherView?.()==='home'))")
    start=s.index('function familyDashboard(');end=s.index('window.AdvanceFamilyStaffChat=',start)
    s=s[:start]+(HERE/'advance-family-calendar.js').read_text()+'\n'+(HERE/'advance-family-compact-dashboard.js').read_text()+'\n'+s[end:]
    p.write_text(s)
    p=root/'compact.css';p.write_text(p.read_text()+'\n'+(HERE/'advance-member-dashboard-layout.css').read_text())
