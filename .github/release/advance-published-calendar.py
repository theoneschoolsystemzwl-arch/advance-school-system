"""Connect the existing public calendar projection to every requested dashboard."""
from pathlib import Path
import subprocess
HERE=Path(__file__).parent

def apply(root):
    root=Path(root)
    def replace(file,old,new):
        p=root/file;s=p.read_text();assert s.count(old)==1,(file,old[:100],s.count(old));p.write_text(s.replace(old,new,1))
    # The public page must not call the retired academic.js calendar placeholder.
    replace('app.js','function publicPage(){',(HERE/'advance-published-calendar.js').read_text()+'\nfunction publicPage(){')
    replace('app.js','+calendar(false)+','+advancePublishedSchoolCalendarMarkup()+')
    # Read the existing public header independently of slide documents; no private reads.
    replace('bootstrap.js','async function advanceReadPublicPage(){',r"""window.AdvanceReadPublishedSchoolCalendar=async()=>{
 const url='https://firestore.googleapis.com/v1/projects/'+config.projectId+'/databases/(default)/documents/advancePublicSchool/page?key='+encodeURIComponent(config.apiKey);
 const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
 if(response.status===404)return '[]';
 if(!response.ok)throw Error('Calendar read unavailable');
 return (await response.json()).fields?.calendar?.stringValue||'[]';
};
async function advanceReadPublicPage(){""")
    # Generate the same whitelisted dates directly from the active saved academic session,
    # rather than depending on successful rendering of unrelated dashboard aggregates.
    replace('academic.js','function advanceCalendarEvents(s){',r"""window.AdvancePublicCalendarProjection=function(){
 if(!owner()||WORKSPACE!=='owner')throw Error('Owner required');
 const s=active();
 if(!s||s.demoSample===true)return null;
 const names={term:'Academic term',exam:'Term exam',sheet:'Date sheet',result:'Exam result',holiday:'Public holiday',vacation:'School vacation',event:'School activity'};
 return advanceCalendarEvents(s).filter(e=>Object.hasOwn(names,e.kind)||e.kind==='test').slice(0,180).map(e=>({start:e.start,end:e.end,kind:e.kind,name:/^(?:Term [1-4](?: Date Sheet| Exam| Result)?|Winter Vacation|Summer Vacation)$/i.test(e.name)?e.name:e.kind==='test'?(/friday/i.test(e.name)?'Friday test':/talent/i.test(e.name)?'Talent test':'School test'):names[e.kind]}));
};
function advanceCalendarEvents(s){""")
    p=root/'app.js';s=p.read_text()
    old='JSON.stringify((snapshot.schedule||[]).slice(0,180))'
    assert s.count(old)==1,(old,s.count(old))
    s=s.replace(old,"advancePublicCalendarJSON(snapshot)",1)
    marker='function advancePublicPublishable(c){'
    assert s.count(marker)==1
    s=s.replace(marker,r"""function advancePublicCalendarJSON(snapshot){
 const prior=BOOT.publicPage?.calendar;
 try{const rows=window.AdvancePublicCalendarProjection?.();if(Array.isArray(rows)&&rows.length)return JSON.stringify(rows);
 if(!window.AdvancePublicCalendarProjection&&Array.isArray(snapshot.schedule)&&snapshot.schedule.length)return JSON.stringify(snapshot.schedule);
 }catch(e){console.warn('Calendar projection requires retry',e)}
 // Never replace an existing published calendar with an empty array on temporary projection failure.
 if(typeof prior==='string'&&prior!=='[]')return prior;
 return '[]';
}
function advancePublicPublishable(c){""",1)
    # Explicit Master 2026 repair: re-enable once if the old one-time setup had already
    # completed with the calendar off. Do not touch numbered schools or future sessions.
    old="if(!BOOT.cloud||!owner()||!advanceIsMaster()||S.publicCalendarSetupV1===true)return;"
    new="""if(!BOOT.cloud||!owner()||!advanceIsMaster())return;
 const active2026=S.academic?.sessions?.find(s=>s.status==='Active'&&String(s.start||'').startsWith('2026-')&&!s.demoSample);
 if(S.publicCalendarSetupV1===true&&(!active2026||S.publicCalendarRepair2026V1===true||S.publicPageConfig?.calendarOn===true))return;
 const priorRepair=S.publicCalendarRepair2026V1;
 if(active2026)S.publicCalendarRepair2026V1=true;"""
    assert s.count(old)==1
    s=s.replace(old,new,1)
    old="delete S.publicCalendarSetupV1;return;}"
    assert s.count(old)==1
    s=s.replace(old,"delete S.publicCalendarSetupV1;if(priorRepair===undefined)delete S.publicCalendarRepair2026V1;else S.publicCalendarRepair2026V1=priorRepair;return;}",1)
    p.write_text(s)
    # Parent's existing calendar, student in a family account and direct Student role share one public source.
    replace('role-accounts.js','familyCalendarRender(calendar,d,day,calendarState)','familyCalendarRender(calendar,window.AdvanceSchoolPublishedCalendarModel?.()||d,day,calendarState)')
    replace('role-accounts.js',"['Today','Diary','Friday tests','Term exams','Result card','Attendance','Syllabus','Books','Profile','News']","['Today','Diary','Friday tests','Term exams','Result card','Attendance','Syllabus','Books','School Calendar','Profile','News']")
    replace('role-accounts.js',"else if(tab==='Books')scopeTable(out,","else if(tab==='School Calendar')window.AdvanceSchoolPublishedCalendarRender(out);\n  else if(tab==='Books')scopeTable(out,")
    replace('role-accounts.js',"tab('Calendar',()=>scopeTable(out,['Event','Start','End'],[...d.calendar,...(c.classCalendar||[])].map(r=>[r.name,r.start,r.end])));","tab('Calendar',()=>scopeTable(out,['Event','Start','End'],[...d.calendar,...(c.classCalendar||[])].map(r=>[r.name,r.start,r.end])));tab('School Calendar',()=>window.AdvanceSchoolPublishedCalendarRender(out));")
    # Teacher tab does not depend on class-specific edit permission or private payroll synchronization.
    replace('role-accounts.js','main.append(home,teacher);',"const publishedCalendar=B('School Calendar',()=>setView('calendar'));main.append(home,teacher,publishedCalendar);")
    replace('role-accounts.js',"const own=['teacher','profile','attendance','pay'].includes(key);","const own=['teacher','profile','attendance','pay','calendar'].includes(key);")
    replace('role-accounts.js',"home.setAttribute('aria-pressed',String(key==='home'));teacher.setAttribute('aria-pressed',String(own));","home.setAttribute('aria-pressed',String(key==='home'));teacher.setAttribute('aria-pressed',String(own&&key!=='calendar'));publishedCalendar.setAttribute('aria-pressed',String(key==='calendar'));")
    replace('role-accounts.js',"result.replaceChildren();if(!record){result.append(E('p','Personal record not synchronized yet.'));return}","result.replaceChildren();if(active==='calendar'){window.AdvanceSchoolPublishedCalendarRender(result);return}if(!record){result.append(E('p','Personal record not synchronized yet.'));return}")
    p=root/'compact.css';p.write_text(p.read_text()+"""
/* Shared public calendar; dense dates remain readable on mobile. */
[data-published-school-calendar] .calhead{display:flex;gap:8px;align-items:center;justify-content:space-between}
[data-published-school-calendar] .calhead select{flex:1;min-width:0}
[data-published-school-calendar] .published-school-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}
[data-published-school-calendar] .day{min-width:0;min-height:45px;overflow-wrap:anywhere;padding:3px!important;box-sizing:border-box}
[data-published-school-calendar] .day small{display:block;font-size:10px;line-height:1.2;color:#173a33!important}
[data-published-school-calendar] .row{flex-wrap:wrap;gap:4px}
""")
    for name in ('app.js','academic.js','bootstrap.js','role-accounts.js'):
        subprocess.run(['node','--check',str(root/name)],check=True)
    subprocess.run(['node',str(HERE/'test-published-calendar.cjs'),str(root)],check=True)
