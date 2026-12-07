"""Group existing staff tools under their own role, preserving IDs and permission slots."""
from pathlib import Path
import re,subprocess
HERE=Path(__file__).resolve().parent
def apply(root):
 def patch(s,a,b):
  assert s.count(a)==1,(a[:120],s.count(a))
  return s.replace(a,b,1)
 p=root/'app.js';s=p.read_text()
 nav="""
function advanceStaffParent(n){return [28,29,42].includes(n)?18:[38,39].includes(n)?17:[40,41].includes(n)?19:n}
function advanceStaffSubnav(){
 if(group!==3||!academicContentOpen)return '';
 const parent=advanceStaffParent(tab),role=({17:'Admin',18:'Teacher',19:'Employee'})[parent];if(!role)return '';
 const entries=parent===18?[[42,'Teacher Attendance'],[28,'Teacher Pay Generate'],[29,'Teacher Pay Record']]:parent===17?[[38,'Admin Pay Generate'],[39,'Admin Pay Record']]:[[40,'Employee Pay Generate'],[41,'Employee Pay Record']];
 const item=(n,label)=>'<button type="button" data-action="tab" data-i="'+n+'" class="'+(tab===n?'active':'')+'" aria-current="'+(tab===n?'page':'false')+'">'+esc(label)+'</button>';
 return '<div class="toss-staff-subnav" aria-label="'+role+' tools">'+item(parent,role+' Directory')+(editor(parent)?'<button type="button" data-staff-agreement="'+role+'">+ '+role+' Agreement</button>':'')+entries.filter(([n])=>allowed(n)).map(([n,l])=>item(n,l)).join('')+'</div>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-staff-agreement]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 const role=b.dataset.staffAgreement,parent=({Admin:17,Teacher:18,Employee:19})[role];
 if(group!==3||advanceStaffParent(tab)!==parent||!editor(parent))return;
 try{window.AdvanceEmployee?.agreement(role)}catch(err){toast(err.message)}
},true);
"""
 s=patch(s,'function advanceNumberedTab(n){',nav+"\nfunction advanceNumberedTab(n){if(n===16)return '';")
 old=next(l for l in s.splitlines() if l.startswith('function advanceNumberedTab(n){'))
 s=patch(s,old,old.replace('n===tab','n===advanceStaffParent(tab)'))
 # Remove only the old globally visible payroll buttons. Keep the same routes.
 s,num=re.subn(r"\+\(group===3&&\(owner\(\)\|\|advanceFullAdmin\(\)\)\?\[28,29\]\.map\(n=>.*?\.join\(''\):''\)",'',s,count=1)
 assert num==1
 s=patch(s,"+tabs+'</div>'"," +tabs+'</div>'+advanceStaffSubnav()")
 s=patch(s,"function allowed(n,mode='view'){","function allowed(n,mode='view'){if([38,39,40,41].includes(n))return owner()||advanceFullAdmin();if(n===42)return allowed(18,mode)&&allowed(21,mode);")
 s=patch(s,"function page(n){","function page(n){if([38,39,40,41].includes(n))return window.AdvanceStaffPayPage?.(n)||'';if(n===42)return window.AdvanceTeacherStaffAttendancePage?.()||'';")
 p.write_text(s)
 p=root/'employee.js';s=p.read_text()
 s=patch(s,"function folder(){guard();agreement('Employee')}","function folder(){guard();directory('Employee')}")
 s=patch(s,"let r=existing?d.records[existing]:null;const box=panel(role==='Teacher'?'Teacher Agreement':'Employee Agreement');","let r=existing?d.records[existing]:null;if(existing&&(!r||r.role!==role))throw Error('Staff category mismatch');const target=17+staffTabs.indexOf(role);if(!editor(target))throw Error('Staff agreement edit access required');selectedFolder=role;selectedProfile=existing||'';ensureDirectory();const box=panel(role+' Agreement');")
 s=patch(s,"for(const kind of ['Admin','Teacher','Employee']){","for(const kind of [role]){")
 s=patch(s,"f.append(choices,preview,E('p',r?'Existing account category is locked to preserve its ID.':'Select one category. Employee includes guard, canteen and cleaning staff.'));","choices.hidden=true;f.append(choices,preview);")
 s=patch(s,"const selected=r?.role||String(fd.get('employeeRole')||'');","const selected=r?.role||role;if(!editor(17+staffTabs.indexOf(selected)))throw Error('Staff agreement edit access required');")
 p.write_text(s)
 p=root/'academic.js';s=p.read_text()
 # Existing attendance calculation and save still use original attendance permission.
 s=patch(s,"const prevPage=page;",(HERE/'advance-staff-pay.js').read_text()+"""
window.AdvanceTeacherStaffAttendancePage=function(){
 if(!allowed(42))return '';
 const x=current();if(!x)return nothing();taMode='teacher';const c=taContext(x);
 return '<section class="panel ta-page"><p>Academic Session: '+esc(x.name)+' · Academic Calendar Holidays Linked</p>'+taTeacherPage(x,c)+'</section>';
};
const prevPage=page;""")
 s=patch(s,"group=4;tab=21;academicContentOpen=true;ownerSettingsOpen=false;taMode='teacher';","group=3;tab=42;academicContentOpen=true;ownerSettingsOpen=false;taMode='teacher';")
 s=patch(s,'if(tab===21)taRefresh()','if(tab===21||tab===42)taRefresh()')
 s=patch(s,"else if(tab===21&&taMode==='teacher'","else if([21,42].includes(tab)&&taMode==='teacher'")
 p.write_text(s)
 p=root/'bootstrap.js';s=p.read_text();s=patch(s,'window.__advanceBoot={mode,initial,adminProfile,persist,flush,teacherPayRead,teacherPayWrite,',(HERE/'advance-staff-pay-cloud.js').read_text()+'\nwindow.__advanceBoot={mode,initial,adminProfile,persist,flush,staffPayRead,staffPayWrite,teacherPayRead,teacherPayWrite,');p.write_text(s)
 p=root/'language.js';s=p.read_text();s=patch(s,'const originals=new WeakMap()',"""Object.assign(dict,{'Admin Directory':'ایڈمن ریکارڈ','Teacher Directory':'اساتذہ ریکارڈ','Employee Directory':'ملازم ریکارڈ','+ Admin Agreement':'ایڈمن معاہدہ','+ Teacher Agreement':'استاد معاہدہ','+ Employee Agreement':'ملازم معاہدہ','Admin Agreement':'ایڈمن معاہدہ','Teacher Agreement':'استاد معاہدہ','Teacher Pay Generate':'استاد تنخواہ بنائیں','Teacher Pay Record':'استاد تنخواہ ریکارڈ','Teacher Attendance':'استاد حاضری','Admin Pay Generate':'ایڈمن تنخواہ بنائیں','Admin Pay Record':'ایڈمن تنخواہ ریکارڈ','Employee Pay Generate':'ملازم تنخواہ بنائیں','Employee Pay Record':'ملازم تنخواہ ریکارڈ','Save Pay':'تنخواہ محفوظ کریں'});const originals=new WeakMap()""");p.write_text(s)
 p=root/'compact.css';p.write_text(p.read_text()+"""
.toss-staff-subnav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:6px 0;padding:6px;border:1px solid var(--appearance-edge,#b6acd7);border-radius:9px;background:var(--appearance-surface,var(--panel,#fff))}
.toss-staff-subnav button{min-width:0;min-height:36px;height:auto;white-space:normal;overflow-wrap:anywhere;padding:5px}
.toss-staff-subnav button.active{background:var(--appearance-accent,#342b80);color:white}
form fieldset.toss-compact-role-choice[hidden][hidden]{display:none!important}
""")
 for name in ('app.js','academic.js','employee.js','bootstrap.js','language.js'):subprocess.run(['node','--check',str(root/name)],check=True)
 subprocess.run(['node',str(HERE/'test-staff-tabs.cjs'),str(root)],check=True)
