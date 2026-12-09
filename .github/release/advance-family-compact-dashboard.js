// Compact family-only member workspace. All views remain account-scoped.
function familyMonthKeys(day,previous=12){
 const [year,month]=day.slice(0,7).split('-').map(Number);
 return Array.from({length:previous+1},(_,i)=>{const d=new Date(Date.UTC(year,month-1-i,1));return d.toISOString().slice(0,7)});
}
function familyFeeRows(d,day){
 const rows=new Map((d?.feeHistory||d?.fees||[]).map(r=>[r.month,r]));
 return familyMonthKeys(day).map(month=>({month,record:rows.get(month)||null}));
}
function familyFeeStatus(r){
 if(!r)return 'No record';
 if(r.balance<0)return 'Credit';
 if(r.balance===0)return r.due>0?'Paid / clear':'Clear';
 return (Number(r.paid||0)+Number(r.advance||0)>0)?'Part paid':'Pending';
}
function familyMoney(n){return n==null?'—':teacherPayMoney(n)}
function familyFeeSummary(host,r,day){
 host.replaceChildren();host.append(E('small','Family fees · '+day.slice(0,7)));
 const grid=E('div');grid.className='family-fee-mini-grid';
 for(const [label,value] of [['Due',r?.due],['Paid',r?Number(r.paid||0)+Number(r.advance||0):null],['Balance',r?.balance]]){
  const cell=E('div');cell.append(E('small',label),E('strong',familyMoney(value)));grid.append(cell);
 }
 host.append(grid,E('small',familyFeeStatus(r)));
}
function familyFeeDashboard(host,d,day){
 host.replaceChildren(E('h3','Family fee account'));
 const rows=familyFeeRows(d,day),summary=E('div');summary.className='family-fee-summary';familyFeeSummary(summary,rows[0].record,day);host.append(summary,E('h4','Previous 12 months'),E('small','Paid and balance by month. Balances carry forward; do not add them together.'));
 const report=E('div');report.className='family-report-scroll';scopeTable(report,['Month','Due','Paid','Balance','Status'],rows.map(({month,record:r})=>[month,familyMoney(r?.due),familyMoney(r?Number(r.paid||0)+Number(r.advance||0):null),familyMoney(r?.balance),familyFeeStatus(r)]));host.append(report);
 const available=rows.filter(r=>r.record);
 if(available.length){const detail=E('div'),select=scopeSelect(host,'Fee details',available.map(r=>[r.month,r.month]),show);host.append(detail);function show(month){const r=available.find(v=>v.month===month)?.record;detail.replaceChildren();if(!r)return;scopeTable(detail,['Fee item','Due','Paid'],(r.items||[]).map(([k,a,b])=>[k,familyMoney(a),familyMoney(b)]));detail.append(E('small','Discount: '+familyMoney(r.discount)+' · Advance: '+familyMoney(r.advance)))}show(select.value||available[0].month)}
}
function familyFridayValue(r){const raw=typeof r?.value==='number'?r.value:r?.value?.find?.(m=>m.subject==='__friday_total__')?.obtained;return raw!=null&&raw!==''&&Number.isFinite(Number(raw))?Number(raw):null}
function familyFridayRows(c,day){return (c.friday||[]).filter(r=>r.date<=day).sort((a,b)=>b.date.localeCompare(a.date)).map(r=>({date:r.date,score:familyFridayValue(r)}))}
function familyTermResult(c,i){
 const subjects=c.subjects||[],saved=c.exams?.[i]||[],marks=subjects.map(s=>{const r=saved.find(m=>m.subject===s.id),max=Number(r?.maximum||s.maximum);const value=r?.obtained;return {name:s.name,max,score:value!=null&&value!==''&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=max?Number(value):null}});
 const complete=marks.length>0&&marks.every(r=>r.score!==null&&Number.isFinite(r.max)&&r.max>0),total=marks.reduce((n,r)=>n+(Number.isFinite(r.max)?r.max:0),0),score=marks.reduce((n,r)=>n+(r.score??0),0);
 return {marks,total,score,complete,recorded:marks.some(r=>r.score!==null),percent:complete&&total?100*score/total:null};
}
function familyResultCard(host,c){
 host.replaceChildren(E('h3','Result card · '+c.name));const terms=c.terms||[];let all=0,total=0,complete=true;
 if(!terms.length){host.append(E('p','No examination terms available.'));return}
 for(const [i,t] of terms.entries()){
  const r=familyTermResult(c,i);all+=r.score;total+=r.total;complete=complete&&r.complete;
  const card=E('section');card.className='family-report-card';card.append(E('h4',t.label),E('strong',r.complete?r.score+' / '+r.total+' · '+r.percent.toFixed(1)+'%':r.recorded?'Partial result · '+r.score+' recorded':'Result not published'));
  scopeTable(card,['Subject','Total','Marks'],r.marks.map(m=>[m.name,m.max,m.score??'—']));
  card.append(E('small','Cumulative T1–T'+(i+1)+': '+(complete&&total?all+' / '+total+' · '+(100*all/total).toFixed(1)+'%':'Pending complete results')));host.append(card);
 }
}
function familyFridayReport(host,c,day){
 const rows=familyFridayRows(c,day),recorded=rows.filter(r=>r.score!==null);
 host.append(E('h3','Friday test report'),E('p','Recorded: '+recorded.length+' · Pending: '+(rows.length-recorded.length)+' · Average: '+(recorded.length?(recorded.reduce((n,r)=>n+r.score,0)/recorded.length).toFixed(1)+' / 100':'—')));
 if(rows.length)scopeTable(host,['Date','Marks / 100','Status'],rows.map(r=>[r.date,r.score??'—',r.score===null?'Not recorded':'Recorded']));else host.append(E('p','No Friday test dates published.'));
}
function familyAttendanceReport(host,c,day){
 const rows=Object.entries(c.attendance||{}).filter(([date])=>date<=day).sort((a,b)=>b[0].localeCompare(a[0])),labels={P:'Present',A:'Absent',L:'Leave',H:'Holiday',S:'Sunday'};
 host.append(E('h3','Attendance report'));
 const months=[...new Set([day.slice(0,7),...rows.map(([date])=>date.slice(0,7))])].sort().reverse(),out=E('div');
 const selector=scopeSelect(host,'Month',months.map(m=>[m,m]),show);host.append(out);
 function show(month){out.replaceChildren();const list=rows.filter(([date])=>date.startsWith(month));const count=k=>list.filter(([,v])=>v===k).length;out.append(E('p','Present: '+count('P')+' · Absent: '+count('A')+' · Leave: '+count('L')+' · Holiday / Sunday: '+(count('H')+count('S'))));scopeTable(out,['Date','Status'],list.map(([date,v])=>[date,labels[v]||'Not marked']));if(!list.length)out.append(E('p','No attendance recorded.'))}show(selector.value||months[0]);
}
function familyDashboard(box,x,p,epoch){
 box.replaceChildren();const top=E('section'),profiles=E('div'),nav=E('nav'),fee=E('div'),childCard=E('section'),children=E('nav'),detail=E('div'),chat=E('section'),calendar=E('section'),status=E('small'),heading=E('div');
 top.className='panel member-family-card family-compact-card';profiles.className='family-profile-grid';nav.className='family-toolbar family-compact-toolbar';fee.className='family-fee-summary';childCard.className='panel family-folder-panel';children.className='member-family-child-tabs family-folder-tabs';chat.className='panel family-conversation';chat.hidden=true;calendar.className='panel family-shared-calendar';heading.className='family-compact-heading';
 heading.append(E('h2','Family Dashboard · '+p.id),status);top.append(heading,profiles,nav,fee);childCard.append(children,detail);box.append(top,childCard,chat,calendar);
 let d=null,selected='',tab='Today',section='home',editing=false,busy=false,last='';const calendarState={};let calendarSignature='';
 function change(sectionName){editing=sectionName==='edit';section=sectionName;showChildren()}
 nav.append(B('Calendar',()=>{change('calendar');calendar.scrollIntoView?.({block:'start',behavior:'smooth'})}),B('Profile / File',()=>change('file')),B('Edit Profile',async()=>{change('edit');await familyEditProfile(detail,x,p,d)}),B('Change Password',()=>{const uid=x.auth.currentUser?.uid;window.AdvancePasswordDialog?.(async(old,next)=>{await call(x.app,{action:'me'});const u=x.auth.currentUser;if(!uid||u?.uid!==uid||!u.email)throw Error('Session changed');await x.f.auth.reauthenticateWithCredential(u,x.f.auth.EmailAuthProvider.credential(u.email,old));await call(x.app,{action:'me'});if(x.auth.currentUser?.uid!==uid)throw Error('Session changed');await x.f.auth.updatePassword(u,next)})}),B('Refresh',()=>load(true)),B('Logout',logout));
 function selectChild(c){editing=false;selected=c.id;section='child';tab='Today';showChildren()}
 function showParents(){
  profiles.replaceChildren();if(!d?.parents?.length){profiles.append(E('p','Waiting for school profile synchronization.'));return}
  for(const kind of ['father','mother']){
   const person=d.parents.find(v=>v.kind===kind)||{kind,name:kind},card=E('article'),info=E('div');card.className='member-family-parent family-compact-parent';info.className='family-parent-info';
   info.append(E('small',kind==='father'?'Father':'Mother'),E('strong',person.name||'—'));
   if(kind==='father'){const contact=B('Contact School',()=>change('messages'));contact.className='family-contact';info.append(contact)}
   card.append(memberDashboardPortrait(person,true),info);profiles.append(card)
  }
  const childRow=E('div');childRow.className='member-family-portraits';
  for(const c of d.children||[])childRow.append(memberFamilyChildTile(c,()=>selectChild(c),section==='child'&&selected===c.id));
  profiles.append(childRow);
 }
 function showChildren(){
  children.replaceChildren();const rows=d?.children||[],day=teacherSchoolDay().date;
  if(!rows.some(c=>c.id===selected)&&section==='child'){selected='';section='home'}
  showParents();familyFeeSummary(fee,familyFeeRows(d,day)[0].record,day);
  const overview=B('Dashboard',()=>change('home'));overview.setAttribute('aria-pressed',String(section==='home'));children.append(overview);
  for(const c of rows){const b=B('',()=>selectChild(c));b.className='family-folder-tile';b.setAttribute('aria-pressed',String(section==='child'&&selected===c.id));b.append(E('strong','▰ '+c.name),E('small',c.className||'Unassigned'));children.append(b)}
  chat.hidden=section!=='messages';detail.hidden=section==='messages'||section==='calendar';calendar.hidden=!['home','calendar'].includes(section);
  if(!calendar.hidden){const sig=JSON.stringify([d?.sessionId,d?.start,d?.end,d?.calendar,day]);if(sig!==calendarSignature){calendarSignature=sig;familyCalendarRender(calendar,d,day,calendarState)}}
  if(section==='messages'||section==='edit'||section==='calendar')return;
  if(section==='file'){detail.replaceChildren(E('h3','Parents profile / file'));for(const person of d?.parents||[])familyPerson(detail,person);return}
  if(section==='home'){familyFeeDashboard(detail,d,day);return}
  showChild(rows.find(c=>c.id===selected));
 }
 function showChild(c){
  if(!c)return;const header=E('div'),identity=E('div');header.className='family-selected-student';identity.append(E('small','Student '+((d?.children||[]).findIndex(v=>v.id===c.id)+1)),E('h3',c.name+' · '+c.id+' · '+c.className),E('small','Roll '+(c.roll||'—')+' · Section '+(c.section||'—')));header.append(memberDashboardPortrait(c,true),identity);detail.replaceChildren(header);
  const menu=E('nav'),out=E('div');menu.className='family-toolbar family-report-tabs';detail.append(menu,out);
  for(const t of ['Today','Diary','Friday tests','Term exams','Result card','Attendance','Syllabus','Books','Profile','News']){const b=B(t,()=>{tab=t;showChild(c)});b.setAttribute('aria-pressed',String(t===tab));menu.append(b)}
  const day=teacherSchoolDay().date;
  function diary(host,todayOnly){if(!c.classId){host.append(E('p','Class not assigned.'));return}if(todayOnly&&((d.start&&day<d.start)||(d.end&&day>d.end))){host.append(E('p','No diary for today outside this session.'));return}void diaryIdentity(x,p).then(()=>{if(host.isConnected)diaryEditor(host,x,{id:d.sessionId,name:d.sessionName,start:d.start,end:d.end},{id:c.classId,name:c.className},p,false,d.school)}).catch(e=>{if(host.isConnected)host.append(E('p',e.code||e.message))})}
  if(tab==='Today'){
   out.append(E('h4','Today’s diary · '+day));const diaryHost=E('section');diaryHost.className='family-report-card';out.append(diaryHost);diary(diaryHost,true);
   const friday=familyFridayRows(c,day).find(r=>r.score!==null),last=(c.terms||[]).map((t,i)=>({t,result:familyTermResult(c,i)})).filter(v=>v.result.recorded).at(-1),state={P:'Present',A:'Absent',L:'Leave',H:'Holiday',S:'Sunday'}[c.attendance?.[day]]||'Not marked';
   const summary=E('div');summary.className='family-child-quick-grid';for(const [label,value,t] of [['Latest Friday test',friday?friday.score+' / 100 · '+friday.date:'Not recorded','Friday tests'],['Latest term exam',last?(last.result.complete?last.result.score+' / '+last.result.total+' · '+last.t.label:'Partial · '+last.t.label):'Not published','Term exams'],['Attendance today',state,'Attendance'],['Result card','View full report','Result card']]){const b=B('',()=>{tab=t;showChild(c)});b.append(E('small',label),E('strong',value));summary.append(b)}out.append(summary);
  }else if(tab==='Diary')diary(out,false);
  else if(tab==='Friday tests')familyFridayReport(out,c,day);
  else if(tab==='Attendance')familyAttendanceReport(out,c,day);
  else if(tab==='Result card')familyResultCard(out,c);
  else if(tab==='Term exams'){out.append(E('h3','Term examination marks'));const terms=c.terms||[];scopeTable(out,['Term',...(c.subjects||[]).map(s=>s.name),'Total'],terms.map((t,i)=>{const r=familyTermResult(c,i);return [t.label,...r.marks.map(m=>m.score===null?'—':m.score+' / '+m.max),r.complete?r.score+' / '+r.total:'Pending']}));if(!terms.length)out.append(E('p','No term exams published.'))}
  else if(tab==='Profile')familyPerson(out,{...c,rows:(c.rows||[]).filter(([label])=>!['Monthly Fee','Transport','Exam / Test Fund','Friday Test Fund','Security','Books','Uniform'].includes(label))});
  else if(tab==='Books')scopeTable(out,['Book','Publisher','Edition'],(c.books||[]).map(b=>[b.name,b.publisher,b.edition]));
  else if(tab==='Syllabus')scopeTable(out,['Study slot','Chapter / topic','Page from','Page to','Classwork','Homework','Notes'],(c.syllabus||[]).map(r=>[r.label,...['chapterName','pageFrom','pageTo','classwork','homework','notes'].map(k=>r.fields?.[k])]));
  else {for(const n of d.news||[])out.append(E('h4',n.title),E('p',n.text));if(!d.news?.length)out.append(E('p','No news published.'))}
 }
 async function load(force=false){if(busy||!box.isConnected)return;busy=true;if(force)status.textContent='Refreshing…';try{const snap=await x.f.db.getDocFromServer(familyRef(x,familyDashboardCollection,p.id));const raw=snap.data()?.payload||'';if(raw!==last||force||!d){last=raw;d=raw?JSON.parse(raw):await panelRecord(x,p);showChildren()}status.textContent=d?'Session · '+d.sessionName:'Waiting for school synchronization.'}catch(e){status.textContent='Refresh failed: '+(e.code||e.message)}finally{busy=false}}
 familyChat(chat,x,p.id,null);queueMicrotask(()=>load(true));clearInterval(portalTimer);portalTimer=setInterval(async()=>{if(epoch!==portalEpoch||!box.isConnected){clearInterval(portalTimer);return}try{const m=await call(x.app,{action:'me'});if(m.mustChange)throw Error('Password reset required');if(!document.hidden)await load()}catch(e){await logout();toast('Account access ended. Login again.')}},15000);
}
