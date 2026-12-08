// Dashboard renders only UID-bound class projections; unknown marks are never treated as absent.
function teacherSchoolDay(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));return {date:`${v.year}-${v.month}-${v.day}`,key:`${+v.year}-${+v.month}-${+v.day}`};
}
function teacherClassMetrics(data,date){
 const rows=data.students||[],canAttendance=data.modules?.includes('studentAttendance');
 const out={total:rows.length,boys:0,girls:0,unknown:0,present:0,absent:0,leave:0,unmarked:0,holiday:0};
 for(const r of rows){if(r.gender==='Male')out.boys++;else if(r.gender==='Female')out.girls++;else out.unknown++;
  if(!canAttendance)continue;const status=data.autoAttendance?.[date]||data.attendance?.[r.id]?.[date];
  if(status==='P')out.present++;else if(status==='A')out.absent++;else if(status==='L')out.leave++;else if(['H','S'].includes(status))out.holiday++;else out.unmarked++;
 }return {...out,canAttendance};
}
function teacherMetricGrid(items){const grid=E('div');grid.className='teacher-metric-grid';for(const [label,value,tone] of items){const card=E('div');card.className='teacher-metric-card';if(tone)card.dataset.tone=tone;card.append(E('small',label),E('strong',String(value??'—')));grid.append(card)}return grid}
function teacherRosterDashboard(panel,data){
 const day=teacherSchoolDay().date,m=teacherClassMetrics(data,day);const card=E('section');card.className='panel teacher-class-dashboard';
 card.append(E('h3',data.name+' · '+data.session),E('small','Today · '+day),teacherMetricGrid([['Students',m.total],['Boys',m.boys],['Girls',m.girls],...(m.unknown?[['Unspecified gender',m.unknown]]:[]),...(m.canAttendance?[['Present',m.present,'present'],['Absent',m.absent,'absent'],['Leave',m.leave],['Not marked',m.unmarked],...(m.holiday?[['Holiday',m.holiday]]:[])]:[])]));
 card.append(E('h4','Class roster'));const labels={P:'Present',A:'Absent',L:'Leave',S:'Sunday',H:'Holiday'};
 scopeTable(card,['Roll','Student','Section','Gender',...(m.canAttendance?['Today']:[])],(data.students||[]).map(r=>[r.roll,r.name,r.section,r.gender||'—',...(m.canAttendance?[labels[data.autoAttendance?.[day]||data.attendance?.[r.id]?.[day]]||'Not marked']:[])]));
 if(!data.students?.length)card.append(E('p','No enrolled students.'));panel.append(card);
}
function teacherPunchRef(x,p,day){return x.f.db.doc(x.f.db.getFirestore(x.app),'advanceTeacherPunches',p.id,'days',day.key)}
function teacherPunchTime(v){return v?.toDate?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(v.toDate()):'—'}
async function teacherAttendancePunch(x,p,kind){
 await call(x.app,{action:'me'});const uid=x.auth.currentUser?.uid;if(!uid)throw Error('Login required');
 const day=teacherSchoolDay(),f=x.f.db,db=f.getFirestore(x.app),ref=teacherPunchRef(x,p,day);
 await f.runTransaction(db,async tx=>{const snap=await tx.get(ref);if(kind==='in'){if(snap.exists())throw Error('Check-in already recorded today.');tx.set(ref,{uid,inAt:f.serverTimestamp(),outAt:null})}else{if(!snap.exists()||snap.data().uid!==uid||snap.data().outAt)throw Error('Check in first or check-out already recorded.');tx.update(ref,{outAt:f.serverTimestamp()})}});
}
async function teacherPunchCard(host,x,p,d,onRefresh){
 const day=teacherSchoolDay(),r=d?.ownAttendance?.[day.date]||{},wrap=E('section');wrap.className='panel teacher-clock-card';wrap.append(E('h4','My attendance · '+day.date));host.append(wrap);
 const note=E('p','Loading today’s attendance…');note.setAttribute('role','status');wrap.append(note);
 try{const snap=await x.f.db.getDocFromServer(teacherPunchRef(x,p,day));if(!wrap.isConnected)return;const v=snap.exists()?snap.data():{};
  const checkIn=r.checkIn||teacherPunchTime(v.inAt),checkOut=r.checkOut||teacherPunchTime(v.outAt);note.textContent='Check-in: '+checkIn+' · Check-out: '+checkOut+(v.inAt&&!r.checkIn?' · Saved, awaiting school sync':'');
  const valid=d?.ownAttendanceDates?.includes(day.date)&&!d.ownAttendanceCalendar?.[day.date];
  if(!valid){wrap.append(E('small','Attendance is unavailable outside published working days.'));return}
  const action=(kind,label)=>B(label,async()=>{for(const b of wrap.querySelectorAll('button'))b.disabled=true;try{await teacherAttendancePunch(x,p,kind);if(wrap.isConnected)onRefresh()}catch(e){note.textContent='Attendance not saved: '+(e.code||e.message);for(const b of wrap.querySelectorAll('button'))b.disabled=false}});
  if(!v.inAt&&!r.checkIn)wrap.append(action('in','Check in now'));else if(v.inAt&&!v.outAt&&!r.checkOut)wrap.append(action('out','Check out now'));else if(r.checkIn&&!v.inAt&&!r.checkOut)wrap.append(E('small','School already recorded check-in. Ask school administration to complete that entry.'));
 }catch(e){note.textContent='Attendance unavailable: '+(e.code||e.message);wrap.append(B('Retry',onRefresh))}
}
// Import authenticated server timestamps, without replacing a school-entered time or pay status.
let teacherPunchSyncAt=0;
async function teacherSyncPunches(f,db,source){
 if(!advanceSchoolOwnerAuthority()||source.status!=='Active'||Date.now()-teacherPunchSyncAt<60000)return;
 teacherPunchSyncAt=Date.now();
 const rows=[];for(const r of Object.values(S.employeeDirectory?.records||{})){if(r.role!=='Teacher'||r.employmentStatus==='Leave'||/leave|blocked|deleted/i.test(r.status||''))continue;
  const docs=await f.db.getDocsFromServer(f.db.query(f.db.collection(db,'advanceTeacherPunches',r.id,'days'),f.db.where('inAt','>=',new Date(source.start+'T00:00:00+05:00')),f.db.where('inAt','<',new Date(new Date(source.end+'T00:00:00+05:00').getTime()+86400000))));
  for(const snap of docs.docs)rows.push({teacher:r.id,...snap.data()});
 }if(rows.length)await window.AdvanceApplyTeacherPunches(source,rows);
}
