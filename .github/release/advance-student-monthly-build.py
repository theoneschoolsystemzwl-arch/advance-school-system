from pathlib import Path
import sys
root=Path(sys.argv[1]); here=Path(__file__).parent
def replace(source,a,b):
    assert source.count(a)==1, (a,source.count(a))
    return source.replace(a,b,1)
academic=root/'academic.js'; s=academic.read_text()
s=replace(s,'n===8?studentList(x):n===9', "n===8?(studentMonthView==='report'&&studentMonthAllowed()?studentMonthPage(x):studentList(x)):n===9")
s=replace(s,"(leaveOnly?'Leave Students':classesOnly?'Class Directory':'Students')+'</h2>'+adSearch()", "(leaveOnly?'Leave Students':classesOnly?'Class Directory':'Students')+'</h2>'+(!classesOnly&&!leaveOnly?studentMonthToolbar():'')+adSearch()")
diary=root/'role-accounts.js'; d=diary.read_text()
a=d.index('function diaryOwnerShortcut(){')
b=d.index(" if(advanceSchoolOwnerAuthority()){const sync=()=>diarySyncFamilies()",a)
start=d.index("  const source=window.AdvanceDiaryContext",a)
end=d.index(" });b.dataset.diaryOwner=",start)
d=d[:a]+"""window.AdvanceOpenStudentDiary=async function(){
 if(!BOOT.cloud||!(owner()||auth?.role==='Admin'&&advanceFullAdmin())||tab!==8||!allowed(8))return;
"""+d[start:end]+"""
};
if(typeof owner==='function'&&BOOT.cloud&&(owner()||auth?.role==='Admin')){
"""+d[b:]
# The Academy bootstrap runs script in order; the final route executes after all declarations load.
anchor='const prevPage=page;page=function(n){'
academic.write_text(replace(s,anchor,(here/'advance-student-monthly.js').read_text()+'\n'+anchor))
diary.write_text(d)
with (root/'compact.css').open('a') as f:
    f.write("""
.student-month-nav{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin:4px 0 9px}
html body #root .student-month-nav button{margin:0;min-width:0;min-height:34px!important;padding:4px 2px!important;font-size:clamp(10px,3vw,13px)!important;line-height:1.15;white-space:normal;overflow-wrap:anywhere}
.student-month-nav button[aria-pressed=true],.sm-choices button[aria-pressed=true],.sm-months button[aria-pressed=true]{outline:2px solid #a37822;outline-offset:-2px}
.student-month-page h2,.student-month-page h3{margin:.45rem 0}
.sm-heading,.sm-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:5px;margin:6px 0}
.sm-choices{display:flex;flex-wrap:wrap;gap:5px;max-height:13rem;overflow:auto}
html body #root .sm-choices button{min-height:35px;padding:4px 8px;font-size:13px;flex:1 1 5rem;overflow-wrap:anywhere;white-space:normal;min-width:0}
.sm-months{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin:6px 0}
html body #root .sm-months button,html body #root .sm-controls button{min-height:34px;padding:3px 4px;margin:0;font-size:13px;min-width:0}
.sm-controls{justify-content:center;flex-wrap:nowrap}
.sm-controls button{flex:1;min-width:38px}
.sm-controls output{width:3.4em;text-align:center}
.sm-frame{width:100%;max-width:660px;margin:4px auto;overflow:auto;overscroll-behavior:contain;max-height:75svh;background:#e8eeef}
html body #root .sm-frame .sm-image{max-width:none!important;max-height:none!important;width:var(--sm-zoom,100%)!important;height:auto!important;display:block;margin:0 auto;aspect-ratio:1240/1754;border-radius:0}
.sm-status{font-size:.82rem;margin:.3rem 0}
.student-month-page form{display:flex;align-items:end;gap:.5rem;flex-wrap:wrap}
.student-month-page form label{flex:1 1 10rem}
""")
