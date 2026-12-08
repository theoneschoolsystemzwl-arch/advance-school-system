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


// Only basic contact fields may be changed by a Teacher, not role, agreement or pay.
const teacherBasicKeys=['name','phone','email','dob','address'];
const teacherBasicLabel={name:'Name',phone:'Phone',email:'Contact email',dob:'Date of birth',address:'Address'};
function teacherBasicFields(record){return Object.fromEntries(teacherBasicKeys.map(k=>[k,(k==='dob'&&!/^\d{4}-\d{2}-\d{2}$/.test(String(record?.[k]??''))?'':String(record?.[k]??''))]))}
function teacherBasicMerge(current,expected,fields){const now=teacherBasicFields(current),next=teacherBasicFields(fields),base=teacherBasicFields(expected),changed={};for(const k of teacherBasicKeys){if(next[k]===base[k]||next[k]===now[k])continue;if(now[k]!==base[k])throw Error('School changed '+teacherBasicLabel[k]+'; reopen your profile.');changed[k]=next[k]}return changed}
function teacherBasicRef(x,p){return x.f.db.doc(x.f.db.getFirestore(x.app),'advanceTeacherBasicProfiles',p.id)}
async function teacherBasicEditor(host,x,p,record){
 const heading=E('h3','My basic profile');host.replaceChildren(heading,E('p','These details update your staff profile only. Agreement, login ID, class permissions and payroll are not editable.'));
 if(!record?.profile){host.append(E('p','Your profile has not synchronized from the school yet.'));return}
 const base=teacherBasicFields(record.profile),ref=teacherBasicRef(x,p),f=x.f.db,db=f.getFirestore(x.app),snap=await f.getDocFromServer(ref),previous=snap.data();if(!host.isConnected||!host.contains(heading))return;
 const status=E('p',previous?.status==='pending'?'Previous change saved · waiting for school synchronization.':previous?.status==='rejected'?'Previous change needs review: '+(previous.reason||'Refresh and try again.'):previous?.status==='applied'?'Profile synchronized.':'');status.setAttribute('role','status');host.append(status);
 const items=[];for(const k of teacherBasicKeys){const l=E('label',teacherBasicLabel[k]),i=E('input');i.type=k==='dob'?'date':k==='email'?'email':k==='phone'?'tel':'text';i.maxLength=k==='address'?250:160;i.value=previous?.status==='pending'?(previous.fields[k]||''):base[k];i.disabled=previous?.status==='pending';l.append(i);host.append(l);items.push([k,i])}
 const b=B('Save basic profile',async()=>{b.disabled=true;try{const fields=Object.fromEntries(items.map(([k,i])=>{if(!i.checkValidity())throw Error('Check '+teacherBasicLabel[k]);return [k,i.value.trim()]}));if(!fields.name)throw Error('Name is required');if(!Object.keys(teacherBasicMerge(base,base,fields)).length){status.textContent='No changes.';b.disabled=false;return}await f.runTransaction(db,async tx=>{const old=await tx.get(ref);if(old.data()?.status==='pending')throw Error('A profile change is already awaiting school sync.');tx.set(ref,{uid:x.auth.currentUser.uid,revision:crypto.randomUUID().replaceAll('-',''),expected:base,fields,status:'pending',createdAt:f.serverTimestamp()})});status.textContent='Saved · awaiting school synchronization.';for(const [,i] of items)i.disabled=true}catch(e){status.textContent='Save failed: '+(e.message||e.code);b.disabled=false}});b.disabled=previous?.status==='pending';host.append(b);
}
let teacherBasicSyncAt=0;
async function teacherSyncBasicProfiles(f,db){
 if(!advanceSchoolOwnerAuthority()||Date.now()-teacherBasicSyncAt<45000)return;teacherBasicSyncAt=Date.now();
 const d=await f.db.getDocsFromServer(f.db.query(f.db.collection(db,'advanceTeacherBasicProfiles'),f.db.where('status','==','pending'))),outcomes=[];
 for(const snap of d.docs){const v=snap.data(),r=S.employeeDirectory?.records?.[snap.id];let reason='',changed={};
  const a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',snap.id))).data();
  try{if(r?.role!=='Teacher'||r.employmentStatus==='Leave'||/leave|blocked|deleted/i.test(r.status||''))throw Error('Teacher agreement is inactive.');if(a?.uid!==v.uid||a?.status!=='active'||a?.role!=='Teacher')throw Error('Account is no longer active.');changed=teacherBasicMerge(r,v.expected,v.fields)}catch(e){reason=String(e.message||e.code).slice(0,250)}
  if(!reason&&Object.keys(changed).length){const backup=Object.fromEntries(Object.keys(changed).map(k=>[k,r[k]]));Object.assign(r,changed);if(!save()){Object.assign(r,backup);throw Error('School save could not queue.')}await BOOT.flush()}
  outcomes.push([snap,v,reason]);
 }
 for(const [snap,v,reason] of outcomes)await f.db.runTransaction(db,async tx=>{const current=await tx.get(snap.ref);if(current.data()?.revision!==v.revision||current.data()?.status!=='pending')return;tx.update(snap.ref,{status:reason?'rejected':'applied',reason,processedAt:f.db.serverTimestamp()})});
}
function teacherPayMoney(v){return typeof v==='number'&&Number.isFinite(v)?'PKR '+(v/100).toLocaleString('en-PK',{maximumFractionDigits:2}):'—'}
function teacherPaySelection(rows,year,month){return (rows||[]).filter(r=>String(r.month).slice(0,4)===year&&(!month||String(r.month).slice(5,7)===month)).sort((a,b)=>b.month.localeCompare(a.month)||String(a.sessionName||'').localeCompare(String(b.sessionName||'')))}
function teacherPayDetail(host,record){
 host.append(E('h3','My pay record'),E('small','Generated school payroll only. Pending months are not shown as zero or paid.'));
 const current=teacherSchoolDay().date,rows=(record.payroll||[]).filter(r=>/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month));const years=[...new Set([current.slice(0,4),...rows.map(r=>r.month.slice(0,4))])].sort().reverse();let year=current.slice(0,4),month=current.slice(5,7);const output=E('div');
 scopeSelect(host,'Year',years.map(v=>[v,v]),v=>{year=v;show()});const months=Array.from({length:12},(_,i)=>[String(i+1).padStart(2,'0'),new Intl.DateTimeFormat('en-GB',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2026,i,1)))]);const select=scopeSelect(host,'Month',[['','Full year'],...months],v=>{month=v;show()});select.value=month;host.append(output);show();
 function show(){output.replaceChildren();const selected=teacherPaySelection(rows,year,month);if(!selected.length){output.append(E('p','No generated payroll for this period.'));return}scopeTable(output,['Month','Session','Basic pay','Net pay','Paid','Balance','Status'],selected.map(r=>[r.month,r.sessionName||'—',teacherPayMoney(r.basic),teacherPayMoney(r.net),teacherPayMoney(r.paid),teacherPayMoney(r.balance),r.status||'—']))}
}
