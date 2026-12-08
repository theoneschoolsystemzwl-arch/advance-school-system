from pathlib import Path
HERE=Path(__file__).parent

def apply(root):
    root=Path(root)
    p=root/'role-accounts.js';s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:120],s.count(a))
        s=s.replace(a,b,1)
    once('async function scopePortal(x,p,box,nav,sub,panel,epoch){',(HERE/'advance-teacher-dynamic-dashboard.js').read_text()+'\nasync function scopePortal(x,p,box,nav,sub,panel,epoch){')
    once('let request=0,lastRevision;','let request=0,lastRevision,view=\'home\';')
    once('const refresh=async()=>{const n=++request;',"const refresh=async()=>{view='home';const n=++request;")
    once("lastRevision=g.revision;panel.replaceChildren(E('h3','Teacher Panel · My Classes'),E('p','Select an assigned class.'));", "lastRevision=g.revision;panel.replaceChildren(E('h3','My assigned classes'),E('p','Live class summary · '+teacherSchoolDay().date));")
    once("const data=JSON.parse(raw.payload);nav.append(B(data.name,()=>{sub.replaceChildren();panel.replaceChildren(E('h3',data.name),E('p',data.session));scopeTable(panel,['Roll','Student','Section'],data.students.map(r=>[r.roll,r.name,r.section]));", "const data=JSON.parse(raw.payload);teacherRosterDashboard(panel,data);nav.append(B(data.name,()=>{view='class';sub.replaceChildren();panel.replaceChildren();teacherRosterDashboard(panel,data);")
    once("const openModule=async()=>{\n     const waiting", "const openModule=async()=>{\n     view='module';const waiting")
    once("nav.append(B('Refresh',refresh));if(!list.length)","nav.prepend(B('Dashboard',refresh));nav.append(B('Refresh',refresh));if(!list.length)")
    once("if(g?.revision!==lastRevision){lastRevision=g?.revision;await refresh()}","if(g?.revision!==lastRevision||(view==='home'&&g?.enabled)){lastRevision=g?.revision;await refresh()}")
    start=s.index('function teacherSelfPanel(');end=s.index('async function familyRolePanel(',start)
    # Helpers are declarations and remain available when mounted.
    s=s[:start]+'''function teacherSelfPanel(box,x,p){
 const card=E('section');card.className='teacher-personal-dashboard';const summary=E('div'),result=E('section');result.className='panel';result.hidden=true;card.append(summary,result);
 const nav=box.querySelector('.member-class-nav')||box.querySelector('#nav'),sub=box.querySelector('.member-class-subnav')||box.querySelector('#sub'),panel=box.querySelector(':scope > .panel')||box.querySelector('#panel');
 box.append(card);
 const bottom=E('nav');bottom.className='teacher-bottom-nav';bottom.setAttribute('aria-label','Teacher navigation');const personal=E('div');personal.className='member-teacher-nav';personal.append(B('My profile',()=>show('profile')),B('My attendance',()=>show('attendance')),B('My pay',()=>show('pay')));if(nav)bottom.append(nav);if(sub)bottom.append(sub);bottom.append(personal);box.append(bottom);
 let record=null,active='',busy=false;
 async function refresh(){if(busy||!card.isConnected)return;busy=true;try{record=await panelRecord(x,p);if(!card.isConnected)return;summary.replaceChildren(E('h3','My personal dashboard'));const month=teacherSchoolDay().date.slice(0,7),r=record?.payroll?.find(v=>v.month===month),own=Object.entries(record?.ownAttendance||{}).filter(([date])=>date.startsWith(month));
  summary.append(teacherMetricGrid([['Present days',record?own.filter(([,v])=>!!v.checkIn&&v.status!=='absent').length:'—'],['Absent days',record?own.filter(([,v])=>v.status==='absent').length:'—'],['Basic pay',teacherPayMoney(r?.basic)],['Net pay',teacherPayMoney(r?.net)],['Paid',teacherPayMoney(r?.paid)],['Balance',teacherPayMoney(r?.balance)]]));
  // Keep clock actions visible even before the user opens attendance history.
  if(record?.ownAttendanceDates)await teacherPunchCard(summary,x,p,record,refresh);
  if(!record)summary.append(E('p','Personal record not synchronized yet.'));
  if(active==='attendance')renderDetail();
 }catch(e){summary.replaceChildren(E('p','Personal record unavailable: '+(e.code||e.message)),B('Retry',refresh))}finally{busy=false}}
 function renderDetail(){result.hidden=false;result.replaceChildren();if(!record){result.append(E('p','School has not synchronized your personal record yet.'));return}if(active==='attendance'){scopeOwnAttendance(result,record);return}if(active==='profile'){void teacherBasicEditor(result,x,p,record).catch(e=>result.append(E('p',e.message||e.code)));return}teacherPayDetail(result,record)}
 async function show(key){active=key;await refresh();renderDetail();result.scrollIntoView?.({block:'nearest'})}
 queueMicrotask(()=>void refresh());const timer=setInterval(()=>{if(!card.isConnected||epochChanged()){clearInterval(timer);return}void refresh()},30000);function epochChanged(){return x.auth.currentUser==null}
}
''' + s[end:]
    once('profile.append(photo,info);school.append(title,profile);box.append(school);',"""const settings=E('div');settings.className='teacher-profile-settings';settings.hidden=true;for(const b of info.querySelectorAll('button'))settings.append(b);settings.style.display='none';const settingsButton=B('Profile Settings',()=>{settings.hidden=!settings.hidden;settings.style.display=settings.hidden?'none':'flex';settingsButton.setAttribute('aria-expanded',String(!settings.hidden))});settingsButton.setAttribute('aria-expanded','false');info.append(settingsButton,settings);
 profile.append(photo,info);school.append(title,profile);box.append(school);""")
    # Reconcile punch records independently of class assignment (including teachers with no classes).
    once('await BOOT.flush();\n  let retired=false;', 'await BOOT.flush();\n  await teacherSyncPunches(f,db,source).catch(e=>console.warn(\'Self attendance school sync pending\',e.code||e.message));\n  await teacherSyncBasicProfiles(f,db).catch(e=>console.warn(\'Teacher profile sync pending\',e.code||e.message));\n  let retired=false;')
    p.write_text(s)
    p=root/'academic.js';s=p.read_text()
    once("name:plain(e.profile?.name||registry.students[id]?.name),section:plain(e.sectionId||'A',40)","name:plain(e.profile?.name||registry.students[id]?.name),section:plain(e.sectionId||'A',40),gender:(()=>{const g=String(e.profile?.gender||registry.students[id]?.gender||e.gender||'').trim().toLowerCase();return ['male','boy','m'].includes(g)?'Male':['female','girl','f'].includes(g)?'Female':''})()")
    once('window.AdvanceRoleTeacherSelf=function(x,id,payroll){', '''window.AdvanceApplyTeacherPunches=async function(x,rows){
 if(!advanceSchoolOwnerAuthority()||x.status!=='Active')return;
 const backup=JSON.stringify({attendance:x.tossAttendance||{},receipts:x.advanceTeacherPunchReceipts||{}});let changed=false;
 for(const r of rows){const staff=S.employeeDirectory?.records?.[r.teacher];if(staff?.role!=='Teacher'||staff.employmentStatus==='Leave'||/leave|blocked|deleted/i.test(staff.status||'')||!r.inAt?.toDate)continue;
  const dt=r.inAt.toDate(),parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(dt),v=Object.fromEntries(parts.map(p=>[p.type,p.value])),date=v.year+'-'+v.month+'-'+v.day;
  if(date<x.start||date>x.end||taAuto(x,date)||(staff.joiningDate&&date<staff.joiningDate)||(staff.leavingDate&&date>staff.leavingDate))continue;
  const stamp=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t.toDate());
  x.tossAttendance??={};x.tossAttendance.teacher??={};x.tossAttendance.teacher[r.teacher]??={};const row=x.tossAttendance.teacher[r.teacher][date]??={};x.advanceTeacherPunchReceipts??={};const receipt=x.advanceTeacherPunchReceipts[r.teacher+'|'+date]??={};
  if(!receipt.in){if(!row.checkIn&&!['approved','absent'].includes(row.payDayStatus))row.checkIn=stamp(r.inAt);receipt.in=true;changed=true}
  if(r.outAt?.toDate&&!receipt.out){if(!row.checkOut&&row.checkIn===stamp(r.inAt)&&!['approved','absent'].includes(row.payDayStatus))row.checkOut=stamp(r.outAt);receipt.out=true;changed=true}
 }
 if(changed){if(!save()){const prior=JSON.parse(backup);x.tossAttendance=prior.attendance;x.advanceTeacherPunchReceipts=prior.receipts;throw Error('Attendance merge could not queue')}await BOOT.flush()}
};
window.AdvanceRoleTeacherSelf=function(x,id,payroll){''')
    p.write_text(s)
    with (root/'compact.css').open('a') as css:css.write('\n'+(HERE/'advance-teacher-dynamic-dashboard.css').read_text())

