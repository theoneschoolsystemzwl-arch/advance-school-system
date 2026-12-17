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
.student-month-nav,.student-month-grid{display:flex;flex-wrap:wrap;gap:.6rem;margin:.65rem 0}
.student-month-nav button{flex:1 1 8rem;min-height:42px}
.student-month-nav button[aria-pressed=true]{border:2px solid #ab8124}
.student-month-grid>*{flex:1 1 9rem;min-width:0}
.student-month-grid article{padding:.65rem;border:1px solid currentColor;border-radius:12px}
.student-month-grid article strong{display:block;font-size:1.55rem}
.student-month-grid article p{margin:.35rem 0 0}
.student-month-page select{width:100%}
.student-month-page form{display:flex;align-items:end;gap:.5rem;flex-wrap:wrap}
.student-month-page form label{flex:1 1 10rem}
""")
