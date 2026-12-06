import pathlib,sys,subprocess
root=pathlib.Path(sys.argv[1])
source=pathlib.Path(__file__).resolve().parent
def patch(s,a,b):
    assert s.count(a)==1, f'Master search anchor {a[:120]!r}: {s.count(a)}'
    return s.replace(a,b,1)
p=root/'app.js';s=p.read_text()
s=patch(s,"owner()&&group>=2&&group<=3&&![27,28,29].includes(tab)?advanceModuleSearchForm(group):owner()&&globalFamilySearch&&allowed(7)?globalFamilySearch():''","globalFamilySearch?globalFamilySearch():''")
s=patch(s,"+'</div>'+'<div class=\"subnav numbered-tabs\">'+tabs","+'</div>'+'<div class=\"master-search-results\" data-master-search-results hidden aria-live=\"polite\"></div>'+'<div class=\"subnav numbered-tabs\">'+tabs")
s=patch(s,"if(group===0)window.AdvanceResetSessionLanding?.();ownerSettingsOpen=false;render()","if(group===0)window.AdvanceResetSessionLanding?.();if(group===4)window.AdvanceResetAttendanceLanding?.();ownerSettingsOpen=false;render()")
p.write_text(s)
p=root/'academic.js';s=p.read_text()
old=next(l for l in s.splitlines() if l.startswith('globalFamilySearch=()=>'))
s=patch(s,old,(source/'advance-master-search.js').read_text().rstrip())
old=next(l for l in s.splitlines() if l.startswith('function adSearch(){'))
s=patch(s,old,"function adSearch(){return ''}")
s=patch(s,"let taMode='student',","let taMode='',")
old=next(l for l in s.splitlines() if l.startswith('window.AdvanceAttendancePage=function()'))
s=patch(s,old,"""window.AdvanceResetAttendanceLanding=()=>{taMode=''};
window.AdvanceAttendancePage=function(){if(!advanceDashboardAccess()||!allowed(21))return '<section class="panel">Owner attendance access required.</section>';const shell='<section class="panel ta-page advance-exam master-attendance-page"><div class="advance-exam-modes master-attendance-modes">'+taBtn('mode','teacher','Teacher Attendance',taMode==='teacher')+taBtn('mode','student','Student Attendance',taMode==='student')+'</div>';if(!taMode)return shell+'</section>';const x=current();if(!x)return shell+'<p class="empty">Create a Session in Tab 01 first.</p></section>';const c=taContext(x);return shell+'<p>Academic Session: '+esc(x.name)+' · Academic Calendar Holidays Linked</p>'+(taMode==='teacher'?taTeacherPage(x,c):taStudentPage(x,c))+'</section>'};""")
s=patch(s,"if(k==='mode')taMode=v;","if(k==='mode'){if(!['teacher','student'].includes(v))return;taMode=taMode===v?'':v;}")
s=patch(s,"if(n===21&&['student','teacher'].includes(mode))taMode=mode;","if(n===21)taMode=['student','teacher'].includes(mode)?mode:'';")
s=patch(s,"'friday-paper':35,'exam-paper':36})[value]","'friday-paper':35,'exam-paper':36,syllabus:37})[value]")
old=next(l for l in s.splitlines() if l.startswith('function taBtn('))
s=patch(s,old,old.replace("+'\">'+(k==='mode'?", "+'\" aria-pressed=\"'+String(!!on)+'\">'+(k==='mode'?"))
p.write_text(s)
p=root/'compact.css';s=p.read_text();p.write_text(s+"""
.master-search-results[hidden]{display:none!important}
.master-search-results{display:grid;gap:4px;max-height:240px;overflow:auto;padding:5px;border:1px solid var(--edge,#9ebfab);border-radius:9px;background:var(--appearance-surface,var(--panel,#f6faf8));color:var(--appearance-ink,var(--ink,#18332a));margin:4px 0}
.master-search-results .master-search-result{text-align:start;display:grid;gap:2px;min-width:0;min-height:42px;height:auto;white-space:normal;overflow-wrap:anywhere;padding:6px 10px}
.master-search-result strong,.master-search-result small{display:block}
.master-search-results>p,.master-search-results>small{padding:5px;margin:0}
html body #root>.bottom button[data-i="4"] b:not(:has(svg)){font-size:0!important}
html body #root>.bottom button[data-i="4"] b:not(:has(svg))::before{content:"☑";font-size:15px;line-height:1}
""")
for name in ('app.js','academic.js'):subprocess.run(['node','--check',str(root/name)],check=True)
subprocess.run(['node',str(source/'test-master-search.cjs'),str(root)],check=True)
