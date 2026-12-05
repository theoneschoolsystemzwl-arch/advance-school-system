"""Independent school slide selections, safe public projections and theme-aware polish."""
from pathlib import Path
import json,sys
root=Path(sys.argv[1] if len(sys.argv)>1 else 'hosting-public')
def rep(s,a,b):
    assert s.count(a)==1,(a[:130],s.count(a))
    return s.replace(a,b,1)
groups={
 'Session & calendar':{'session':'SESSION STATUS','calendar':'CALENDAR DATES','upcoming':'UPCOMING EXAM','activities':'SCHOOL ACTIVITIES','alerts':'LIVE ALERTS','recent':'RECENT ACTIVITY'},
 'Admission & students':{'parents':'PARENT ACCOUNTS','admissions':'ADMISSION UPDATE','leavers':'LEFT FAMILIES / STUDENTS','students':'STUDENT COUNTS','classstrength':'CLASS STRENGTH','attendance':'STUDENT ATTENDANCE','achievement':'ATTENDANCE ACHIEVEMENT','late':'STUDENT LATE ARRIVAL','birthday':'BIRTHDAY EVENT'},
 'Fees & services':{'fees':'FEE SUMMARY','paid':'TODAY FEE COLLECTION','pending':'MONTHLY PENDING FEES','overdue':'OVERDUE ACCOUNTS','services':'SCHOOL SERVICES'},
 'Exams & tests':{'exam':'EXAM RESULT','friday':'FRIDAY TEST','talent':'TALENT TEST','tests':'SCHOOL TEST','termperformance':'TERM PERFORMANCE','subjects':'SUBJECT PERFORMANCE','grades':'GRADE DISTRIBUTION','analysis':'RESULT ANALYSIS'},
 'Staff & visitors':{'staffsummary':'STAFF OVERVIEW','teachersummary':'TEACHER TOTALS','teacher':'TEACHER ATTENDANCE','teacherlate':'LATE TEACHERS','teachertop':'TOP ATTENDANCE TEACHERS','staff':'OTHER STAFF ATTENDANCE','visitors':'VISITOR RECORD'}}
mapping={k:v for group in groups.values() for k,v in group.items()}
p=root/'academic.js';s=p.read_text()
s=rep(s,"upcoming:'Upcoming exams',classstrength:","upcoming:'Upcoming exams',calendar:'Calendar dates & events',classstrength:")
s=rep(s,"['session','parents','admissions','leavers']","['session','calendar','parents','admissions','leavers']")
s=rep(s,"const laneConfig=()=>laneDefaults.map", "const categoryGroups="+json.dumps({k:list(v) for k,v in groups.items()})+";\nconst publicCategoryKeys="+json.dumps(mapping)+";\nwindow.AdvanceRoyalDashboardCategories=()=>Object.values(publicCategoryKeys);\nconst legacyBirthday=()=>S.birthdayDashboardEnabled!==false;\nconst laneConfig=()=>laneDefaults.map")
# Existing global off is migrated to unchecked until the owner explicitly saves the new settings.
s=rep(s,"v.categories.filter(k=>Object.hasOwn(laneOptions,k)))]:categories","v.categories.filter(k=>Object.hasOwn(laneOptions,k)&&(k!=='birthday'||legacyBirthday())))]:categories.filter(k=>k!=='birthday'||legacyBirthday())")
s=rep(s,"S.dashboardLaneConfig[0].details.filter(k=>Object.hasOwn(laneOptions,k)))]:Object.keys(laneOptions)","S.dashboardLaneConfig[0].details.filter(k=>Object.hasOwn(laneOptions,k)&&(k!=='birthday'||legacyBirthday())))]:Object.keys(laneOptions).filter(k=>k!=='birthday'||legacyBirthday())")
s=rep(s,"const panelSettings=()=>",'''function categoryCheckboxes(name,selected){return Object.entries(categoryGroups).map(([title,keys])=>'<div class="toss-category-group"><h4>'+E(title)+'</h4>'+keys.map(k=>'<label class="five-check"><input type="checkbox" name="'+name+'" value="'+k+'" '+(selected.includes(k)?'checked':'')+'> '+E(laneOptions[k])+'</label>').join('')+'</div>').join('')}
const panelSettings=()=>''')
a="Object.entries(laneOptions).map(([k,label])=>'<label class=\"five-check\"><input type=\"checkbox\" name=\"detail\" value=\"'+k+'\" '+(detailConfig().includes(k)?'checked':'')+'> '+E(label)+'</label>').join('')"
s=rep(s,a,"categoryCheckboxes('detail',detailConfig())")
a="Object.entries(laneOptions).map(([k,label])=>'<label class=\"five-check\"><input type=\"checkbox\" name=\"lane'+i+'\" value=\"'+k+'\" '+(v.categories.includes(k)?'checked':'')+'> '+E(label)+'</label>').join('')"
s=rep(s,a,"categoryCheckboxes('lane'+i,v.categories)")
s=rep(s,'<label class="five-check"><input type="checkbox" name="birthday" \'+(S.birthdayDashboardEnabled!==false?\'checked\':\'\')+\'> Show birthday events in dashboard</label>', '')
s=rep(s,"S.birthdayDashboardEnabled=d.has('birthday');if(!save())","delete S.birthdayDashboardEnabled;if(!save())")
s=rep(s,"if(S.birthdayDashboardEnabled!==false&&advanceBirthdayAccess()){","if(advanceBirthdayAccess()){")
s=rep(s,"birthday:S.birthdayDashboardEnabled!==false&&advanceBirthdayAccess()","birthday:advanceBirthdayAccess(),calendar:canCalendar")
s=rep(s," if(canParents&&x){const accounts=",''' if(canCalendar&&x){
  const dates=advanceCalendarEvents(x).filter(e=>e.end>=d).sort((a,b)=>a.start.localeCompare(b.start));
  for(const e of dates)addCategory('calendar','CALENDAR DATES',e.name,e.start,e.kind.toUpperCase(),e.end!==e.start?'Until '+e.end:'',e.start===d?'TODAY':'UPCOMING','gold');
 }
 if(canParents&&x){const accounts=''')
# Preserve calendar result dates even if no calendar test was manually created.
s=rep(s," return rows.sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name));",''' for(const date of Object.keys(s.fridayExamResults||{}))if(!rows.some(e=>e.kind==='test'&&/friday/i.test(e.name)&&e.start<=date&&e.end>=date))add('test','Friday Test',date);
 return rows.sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name));''')
# Complete public aggregates using numbers/dates only, never individual card objects.
s=rep(s," const schedule=calendar.slice(0,180).map",''' Object.assign(summary,{
 'SESSION STATUS':String(x.start||'—')+' to '+String(x.end||'—'),
 'CALENDAR DATES':calendar.filter(e=>e.end>=d).slice(0,5).map(e=>e.start+(e.end!==e.start?' – '+e.end:'')+' · '+({term:'Term',exam:'Exam',sheet:'Date sheet',result:'Result',holiday:'Holiday',vacation:'Vacation',test:/friday/i.test(e.name)?'Friday test':'Test',event:'Activity'})[e.kind]).join(' | ')||'No upcoming calendar dates',
 'PARENT ACCOUNTS':Object.values(x.familyAccounts||{}).filter(valid).length+' active families',
 'LEFT FAMILIES / STUDENTS':Object.values(x.familyAccounts||{}).filter(p=>String(p?.status).toLowerCase()==='leave').length+' families · '+Object.values(x.familyEnrollments||{}).filter(p=>String(p?.status).toLowerCase()==='leave').length+' students left',
 'STUDENT COUNTS':people.length+' students · '+groups[0].length+' boys · '+groups[1].length+' girls',
 'CLASS STRENGTH':classes.map(c=>String(c.name||'Class').slice(0,24)+': '+people.filter(p=>p.c.id===c.id).length).join(' · '),
 'FEE SUMMARY':feeOk?money(fee.today)+' today · '+money(fee.due)+' outstanding':'Fee records unavailable',
 'SCHOOL SERVICES':people.filter(p=>num(p.r.feeReferences?.transport)>0).length+' transport users',
 'STAFF OVERVIEW':staffCount('Admin')+' admins · '+staffCount('Teacher')+' teachers · '+staffCount('Employee')+' employees',
 'TEACHER TOTALS':teachers.length+' teachers',
 'LATE TEACHERS':cnt('teacherlate')+' late arrivals recorded today',
 'TOP ATTENDANCE TEACHERS':cnt('teachertop')+' ranked teachers',
 'OTHER STAFF ATTENDANCE':countAttendance(staff.filter(p=>p.r.role!=='Teacher'&&p.r.role!=='Visitor')),
 'TERM PERFORMANCE':examStats.length+' complete results · '+avg(examStats)+' average',
 'SUBJECT PERFORMANCE':cnt('subjects')+' subjects with complete recorded results',
 'GRADE DISTRIBUTION':['A+','A','B','C','D','E','F'].map(g=>g+': '+examStats.filter(r=>advanceExamGrade(r.obtained/r.total*100)===g).length).join(' · '),
 'RESULT ANALYSIS':examStats.length?'Average '+avg(examStats)+' · '+pct(examStats.filter(r=>advanceExamGrade(r.obtained/r.total*100)!=='F').length,examStats.length)+' pass':'No completed results',
 'RECENT ACTIVITY':recent.length+' recent school records',
 'LIVE ALERTS':cnt('alerts')+' school alerts',
 });
 const schedule=calendar.slice(0,180).map''')
# Keep recognizable term numbers and Friday test labels, avoiding private titles.
s=rep(s,"name:({term:'Academic term',exam:'Term exam',sheet:'Date sheet',result:'Exam result',holiday:'Public holiday',vacation:'School vacation',test:/friday/i.test(e.name)?'Friday test':/talent/i.test(e.name)?'Talent test':'School test',event:'School activity'})[e.kind]||'School event'","name:(/^(?:Term [1-4](?: Date Sheet| Exam| Result)?|Winter Vacation|Summer Vacation)$/i.test(e.name)?e.name:({term:'Academic term',exam:'Term exam',sheet:'Date sheet',result:'Exam result',holiday:'Public holiday',vacation:'School vacation',test:/friday/i.test(e.name)?'Friday test':/talent/i.test(e.name)?'Talent test':'School test',event:'School activity'})[e.kind]||'School event')")
# Meaningful fallback icons without changing card dimensions.
s=rep(s,"const card=(s,style,i)=>","const slideIcon=k=>({calendar:'▦',session:'◷',fees:'₨',paid:'₨',pending:'₨',overdue:'₨',exam:'★',friday:'✎',talent:'✦',tests:'✎',subjects:'✎',termperformance:'▥',grades:'▥',analysis:'▥',birthday:'🎂',staffsummary:'♟',teachersummary:'♟',teacher:'♟',students:'♟',classstrength:'▥',services:'▣',attendance:'✓',upcoming:'▦'}[k]||'✦');\nconst card=(s,style,i)=>")
s=rep(s,"portrait(s.photo,s.name||s.cat)","(photo(s.photo)?portrait(s.photo,s.name||s.cat):'<span aria-hidden=\"true\" class=\"toss-category-icon\">'+slideIcon(category(s))+'</span>')")
# Make checked count update in place.
s=rep(s,"document.addEventListener('click',jump);","document.addEventListener('change',e=>{const input=e.target;if(!input?.matches?.('[data-five-settings] input[name^=lane]'))return;const details=input.closest('details');if(details)details.querySelector('summary').textContent='Categories · '+details.querySelectorAll('input:checked').length+' selected'});\ndocument.addEventListener('click',jump);")
p.write_text(s)
p=root/'app.js';s=p.read_text()
s=rep(s,"function advancePublicCategories(){","const advancePublicCategoryGroups="+json.dumps({k:list(v.values()) for k,v in groups.items()})+";\nfunction advancePublicCategories(){")
s=rep(s,"...advancePublicCategoriesFallback,...(Array.isArray(shared)","...advancePublicCategoriesFallback,...Object.values(advancePublicCategoryGroups).flat(),...(Array.isArray(shared)")
s=rep(s,"function advancePublicDraft(){return S.publicPageConfig||advancePublicDefaults(true);}","""function advancePublicDraft(){return S.publicPageConfig||advancePublicDefaults(true);}
function advancePublicSelected(b){return Array.isArray(b.categories)?[...new Set(b.categories.filter(k=>advancePublicCategories().includes(k)||k===b.category))]:[b.category].filter(Boolean)}
function advancePublicCategoryChecks(b,i){const selected=advancePublicSelected(b),groups=Object.entries(advancePublicCategoryGroups),extras=advancePublicCategories().filter(k=>!groups.some(([,keys])=>keys.includes(k)));if(b.category&&!advancePublicCategories().includes(b.category))extras.push(b.category);if(extras.length)groups.push(['Other school updates',extras]);return '<details><summary>Categories · '+selected.length+' selected</summary>'+groups.map(([title,keys])=>'<div class="toss-category-group"><h4>'+esc(title)+'</h4>'+keys.map(k=>'<label class="five-check"><input type="checkbox" name="category'+i+'" value="'+esc(k)+'"'+(selected.includes(k)?' checked':'')+'> '+esc(k)+'</label>').join('')+'</div>').join('')+'</details>'}
document.addEventListener('change',e=>{const input=e.target;if(!input?.matches?.('[data-public-page-form] input[name^=category]'))return;const details=input.closest('details');if(details)details.querySelector('summary').textContent='Categories · '+details.querySelectorAll('input:checked').length+' selected'});
""")
a=s.index("<label>Category<select name=\"category'+i",s.index('function advancePublicPageSettings()'))
b=s.index('<label>Playback',a)
s=s[:a]+"'+advancePublicCategoryChecks(b,i)+'"+s[b:]
s=rep(s,"Choose the same dashboard categories for up to ten public slides.","Choose categories and motion independently for each of the ten slides. Changes apply to this school only.")
s=rep(s,"const category=v('category'+i,100);if(!advancePublicCategories().includes(category)&&category!==old.slides[i].category)throw Error('Invalid slide category');","const categories=[...new Set(d.getAll('category'+i).filter(k=>advancePublicCategories().includes(k)||k===old.slides[i].category))];const category=categories[0]||'SCHOOL NOTICE';")
s=rep(s,"motion:advancePublicMotion(d.get('motion'+i)),category,title:","motion:advancePublicMotion(d.get('motion'+i)),category,categories,title:")
# Send only the same whitelisted public data fields as before; multiple owner selections remain private.
s=rep(s,"const {live,...safe}=s;return {...safe,motion:advancePublicMotion(s.motion),summary:live===true?String(snapshot.summary?.[s.category]||'No recorded school data').slice(0,500):''}","""const {live,categories,...safe}=s;const selected=advancePublicSelected(s),category=selected.length>1?(selected.join(' · ').length<=100?selected.join(' · '):'SCHOOL UPDATES'):(selected[0]||'SCHOOL NOTICE');
 const summary=live===true?selected.map(k=>(selected.length>1?k+': ':'')+String(snapshot.summary?.[k]||'No recorded school data')).join(' | ').slice(0,500):'';
 return {...safe,category,motion:advancePublicMotion(s.motion),summary}""")
# Keep a valid complete JSON array, never truncate a JSON string halfway.
s=rep(s,"JSON.stringify(snapshot.schedule||[]).slice(0,30000)","JSON.stringify((snapshot.schedule||[]).slice(0,180))")
# Public details always show the current month first, and share the navigation month base.
s=rep(s,"function calendar(internal){let m=month||S.session.start?.slice(0,7)||today().slice(0,7);","function calendar(internal){let m=month||(internal?S.session.start?.slice(0,7):null)||today().slice(0,7);")
s=rep(s,"(month||S.session.start?.slice(0,7)||today().slice(0,7)).split","(month||(auth?S.session.start?.slice(0,7):null)||today().slice(0,7)).split")
s=rep(s,"Published academic schedule — session, exams and holidays","Live published academic schedule — session, Friday tests, exams, holidays and activities")
# Remove the obsolete birthday modal route and submit handler entirely (new categories control it).
a=s.index('function advanceBirthdaySettings(){');b=s.index('function ',a+len('function advanceBirthdaySettings(){'))
# next function starts after handler; verify no unrelated code is removed.
assert 'data-birthday-settings' in s[a:b] and s[a:b].count('document.addEventListener')==1
s=s[:a]+s[b:]
s=rep(s,"case 'birthday-dashboard-settings':if(owner())advanceBirthdaySettings();break;\n","")
# Request master calendar publication once, only by that project's authenticated owner; never change other schools.
# Existing drafts/slides are preserved, and a later manual calendar opt-out is honored.
s=rep(s,"advancePublicMount();if(auth&&owner()&&S.publicPageConfig&&","advancePublicMount();if(auth&&owner())advanceEnsureMasterCalendar();if(auth&&owner()&&S.publicPageConfig&&")
s += """
function advanceEnsureMasterCalendar(){
 if(!BOOT.cloud||!owner()||!advanceIsMaster()||S.publicCalendarSetupV1===true)return;
 const old=S.publicPageConfig,base=old||(BOOT.publicPage&&typeof BOOT.publicPage==='object'?{...BOOT.publicPage,slides:BOOT.publicPage.slides.map(s=>({...s,live:!!s.summary}))}:advancePublicDefaults(false));
 S.publicPageConfig={...base,calendarOn:true};S.publicCalendarSetupV1=true;
 if(!save()){if(old===undefined)delete S.publicPageConfig;else S.publicPageConfig=old;delete S.publicCalendarSetupV1;return;}
 // The existing school-local save/flush path handles authenticated publication.
}
"""
# A public image is optional; show a category icon otherwise.
s=rep(s,"function advancePublicCard(s){","const advancePublicIcons={'BIRTHDAY EVENT':'🎂','STUDENT BIRTHDAY':'🎂','CALENDAR DATES':'▦','FRIDAY TEST':'✎','TALENT TEST':'✦','SCHOOL TEST':'✎','EXAM RESULT':'★','FEE SUMMARY':'₨','TODAY FEE COLLECTION':'₨','MONTHLY PENDING FEES':'₨','OVERDUE ACCOUNTS':'₨','SESSION STATUS':'◷','UPCOMING EXAM':'▦','STUDENT ATTENDANCE':'✓'};\nfunction advancePublicCard(s){")
s=rep(s,"'<span>✦</span>'","'<span aria-hidden=\"true\" class=\"toss-category-icon\">'+(advancePublicIcons[s.category]||'✦')+'</span>'")
p.write_text(s)
p=root/'compact.css'
p.write_text(p.read_text()+"""
/* Theme-linked premium slide finish — intentionally no width, height or spacing changes. */
html body #root#root#root :is(.five-royal-card,.advance-public-card){
 background:radial-gradient(ellipse at 12% 5%,color-mix(in srgb,var(--dashboard-accent) 12%,transparent),transparent 59%),linear-gradient(145deg,var(--dashboard-raised),var(--dashboard-surface) 54%,var(--dashboard-raised))!important;
 box-shadow:var(--dashboard-shadow)!important;
}
html body #root#root :is(.five-royal-card,.advance-public-card) .royal-ribbon{
 background:linear-gradient(108deg,var(--dashboard-surface),color-mix(in srgb,var(--dashboard-raised) 89%,var(--dashboard-accent)),var(--dashboard-surface))!important;
 letter-spacing:.9px;text-shadow:0 0 7px color-mix(in srgb,var(--dashboard-accent) 21%,transparent);
}
html body #root#root :is(.five-royal-card,.advance-public-card) .royal-portrait{
 background:radial-gradient(ellipse at 30% 20%,color-mix(in srgb,var(--dashboard-accent) 19%,var(--dashboard-raised)),var(--dashboard-surface) 75%)!important;
 box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--dashboard-accent) 19%,transparent),0 3px 0 color-mix(in srgb,var(--dashboard-edge) 75%,var(--dashboard-ink))!important;
}
html body #root#root :is(.five-royal-card,.advance-public-card) .toss-category-icon{color:var(--dashboard-accent)!important;font-size:clamp(32px,8vw,56px);line-height:1;text-shadow:0 2px 2px color-mix(in srgb,var(--dashboard-surface) 85%,transparent)}
html body #root#root :is(.five-royal-card,.advance-public-card) .royal-result{background:linear-gradient(90deg,var(--dashboard-surface),var(--dashboard-raised))!important}
html body #dialog .toss-category-group{border-top:1px solid var(--dashboard-edge,var(--line));padding:4px 0}
html body #dialog .toss-category-group h4{color:var(--dashboard-accent,var(--deep));font-size:13px;margin:7px 0 3px;font-weight:800}
html body #dialog .toss-category-group .five-check{display:flex!important;gap:8px;align-items:center}
html body #dialog .toss-category-group .five-check input{width:18px!important;height:18px!important;flex:0 0 18px}
""")
