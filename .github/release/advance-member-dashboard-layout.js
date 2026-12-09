// Presentation only: these views consume the existing account-bound projections.
function memberDashboardPortrait(person,showVersion=false){
 const holder=E('div');holder.className='member-dashboard-portrait';
 const photo=person?.photo||'';
 if(/^data:image\/(jpeg|png|webp);base64,/.test(photo)){
  const img=E('img');img.src=photo;img.alt=person.name||'Profile photo';img.loading='lazy';holder.append(img);
 }else{const placeholder=E('span',String(person?.name||'?').trim().slice(0,1).toUpperCase()||'?');placeholder.className='member-dashboard-placeholder';placeholder.setAttribute('aria-label','Photo not set');holder.append(placeholder)}
 if(showVersion)holder.append(window.AdvanceVersionBadge());
 return holder;
}
function memberFamilyChildTile(c,onClick,selected=false){
 const b=B('',onClick);b.className='member-family-child-tile';b.setAttribute('aria-pressed',String(selected));b.append(memberDashboardPortrait(c,true),E('strong',c.name||c.id),E('small',c.className||'Unassigned'),E('small','Roll '+(c.roll||'—')+' · '+c.id));return b;
}
function memberFamilyOverview(out,d){
 out.replaceChildren(E('h3','Family dashboard'));
 if(!d){out.append(E('p','Waiting for school synchronization.'));return}
 const children=d.children||[],day=teacherSchoolDay().date,fees=d.fees||[];
 const today=children.map(c=>c.attendance?.[day]),present=today.filter(v=>v==='P').length,absent=today.filter(v=>v==='A').length;
 const feeMonth=fees.find(r=>r.month===day.slice(0,7));const money=key=>teacherPayMoney(feeMonth?.[key]);
 out.append(teacherMetricGrid([['Children',children.length],['Present today',present,'present'],['Absent today',absent,'absent'],['Not marked',today.filter(v=>!v).length],['This month · fee due',money('due')],['This month · fee paid',money('paid')],['This month · fee balance',money('balance')]]));
 for(const c of children){
  const status={P:'Present',A:'Absent',L:'Leave',H:'Holiday',S:'Sunday'}[c.attendance?.[day]]||'Not marked';
  const row=E('article');row.className='member-family-overview-row';row.append(memberDashboardPortrait(c),E('strong',c.name+' · '+(c.className||'Unassigned')),E('small','Roll '+(c.roll||'—')+' · Today: '+status));out.append(row);
 }
}
function teacherSelfPanel(box,x,p,nav,sub,panel){
 const summary=E('section'),result=E('section');summary.className='panel teacher-personal-dashboard';result.className='panel teacher-private-tab';result.hidden=true;
 box.insertBefore(summary,panel);box.append(result);
 const bottom=E('nav');bottom.className='teacher-bottom-nav';bottom.setAttribute('aria-label','Teacher navigation');
 const main=E('div'),personal=E('div');main.className='member-teacher-nav member-main-tabs';personal.className='member-teacher-nav';personal.hidden=true;
 let record=null,active='home',busy=false,revision=0;
 const home=B('Dashboard',()=>{setView('home');void box.teacherRefreshClasses?.();void refresh()});
 const teacher=B('Teacher',()=>{setView('teacher');void refresh()});
 main.append(home,teacher);
 const personalButtons=[];
 for(const [key,label] of [['profile','My profile'],['attendance','My attendance'],['pay','My pay']]){
  const b=B(label,()=>{setView(key);void refresh()});personalButtons.push([key,b]);personal.append(b);
 }
 bottom.append(main,nav,sub,personal);box.append(bottom);
 function setView(key){
  active=key;revision++;
  const own=['teacher','profile','attendance','pay'].includes(key);
  summary.hidden=key!=='home';panel.hidden=own;result.hidden=!own;personal.hidden=!own;sub.hidden=own||key==='home';
  home.setAttribute('aria-pressed',String(key==='home'));teacher.setAttribute('aria-pressed',String(own));
  for(const [k,b] of personalButtons)b.setAttribute('aria-pressed',String(key===k));
  for(const b of nav.querySelectorAll('button'))if(key==='home'||own)b.setAttribute('aria-pressed','false');
  if(own)renderDetail();
 }
 box.teacherClassView=()=>setView('class');
 box.teacherHomeView=()=>setView('home');
 box.teacherView=()=>active;
 function paySummary(host){
  const month=teacherSchoolDay().date.slice(0,7),r=record?.payroll?.find(v=>v.month===month),own=Object.entries(record?.ownAttendance||{}).filter(([date])=>date.startsWith(month));
  host.append(teacherMetricGrid([['Present days',record?own.filter(([,v])=>!!v.checkIn&&v.status!=='absent').length:'—'],['Absent days',record?own.filter(([,v])=>v.status==='absent').length:'—'],['Basic pay',teacherPayMoney(r?.basic)],['Net pay',teacherPayMoney(r?.net)],['Paid',teacherPayMoney(r?.paid)],['Balance',teacherPayMoney(r?.balance)]]));
 }
 function renderDetail(){
  result.replaceChildren();if(!record){result.append(E('p','Personal record not synchronized yet.'));return}
  if(active==='attendance'){scopeOwnAttendance(result,record);void teacherPunchCard(result,x,p,record,refresh);return}
  if(active==='profile'){void teacherBasicEditor(result,x,p,record).catch(e=>result.append(E('p',e.message||e.code)));return}
  if(active==='pay'){teacherPayDetail(result,record);return}
  result.append(E('h3','Teacher · '+p.name),E('p','Personal attendance and pay for the current month'));paySummary(result);
  if(record.ownAttendanceDates)void teacherPunchCard(result,x,p,record,refresh);
 }
 async function refresh(){
  if(busy||!box.isConnected)return;busy=true;const requested=revision;
  try{const next=await panelRecord(x,p);if(!box.isConnected)return;const first=!record;record=next;
   summary.replaceChildren(E('h3','My personal overview'));paySummary(summary);
   if(!record)summary.append(E('p','Personal record not synchronized yet.'));
   if(active==='home'&&record?.ownAttendanceDates)void teacherPunchCard(summary,x,p,record,refresh);
   if((requested===revision&&['teacher','attendance'].includes(active))||(first&&['teacher','attendance','profile','pay'].includes(active)))renderDetail();
  }catch(e){summary.replaceChildren(E('p','Personal record unavailable: '+(e.code||e.message)),B('Retry',refresh));if(!record&&requested===revision&&!result.hidden)result.replaceChildren(E('p','Personal record unavailable: '+(e.code||e.message)),B('Retry',refresh))}finally{busy=false}
 }
 setView('home');queueMicrotask(()=>void refresh());const timer=setInterval(()=>{if(!box.isConnected||!x.auth.currentUser){clearInterval(timer);return}if(!document.hidden&&['home','teacher','attendance'].includes(active))void refresh()},30000);
}
