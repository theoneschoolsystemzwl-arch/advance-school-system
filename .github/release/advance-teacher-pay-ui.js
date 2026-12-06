/* Session-specific membership: identity is copied, payroll is never copied. */
function teacherRoster(x){
 const records=S.employeeDirectory?.records||{},manual=x.teacherMembership||{},earlier=A.sessions.some(s=>s.id!==x.id&&s.end<x.start),rows=[];
 const ids=new Set([...Object.keys(records),...Object.keys(manual),...Object.keys(x.tossAttendance?.teacher||{})]);
 for(const id of ids){
  if(!/^T[1-9][0-9]{0,8}$/.test(id))continue;
  const m=manual[id],r=records[id],att=x.tossAttendance?.teacher?.[id];
  if(m){if(m.status!=='Not transferred')rows.push({...m.profile,id,code:id,joiningDate:m.start,leavingDate:m.leave||'',sessionStatus:m.status,transferred:!!m.source});continue}
  if(r?.role!=='Teacher'&&!att)continue;
  const joined=r?.joiningDate||'',left=r?.leavingDate||'',status=String(r?.status||'').toLowerCase();
  if(joined>x.end||left&&left<x.start)continue;
  if(earlier&&(!joined||joined<x.start)&&!att&&x.status!=='Active')continue;
  if(x.teacherMembershipInitialized&&(!joined||joined<x.start)&&!att)continue;
  if(['deleted','disabled','inactive','leave'].includes(status)&&!att&&!left)continue;
  rows.push({...r,id,code:id,name:r?.name||id,joiningDate:joined,leavingDate:left,sessionStatus:left?'Leave':'Active'});
 }
 return rows.sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
}
function teacherIdentity(r){return Object.fromEntries(['name','fatherName','phone','email','photo','dob','address','qualification','experience','designation','subject','cnic'].filter(k=>typeof r[k]==='string').map(k=>[k,r[k]]))}
function teacherTransferPanel(src,target){
 if(!target)return '';
 const rows=teacherRoster(src);
 return '<section class="panel teacher-pay-panel"><h3>Teacher Transfer / Leave</h3><p>Identity only. New agreement, salary, attendance and payroll remain separate.</p>'+ (rows.length?rows.map(r=>{
  const done=target.teacherMembership?.[r.id];
  return '<article class="panel"><div class="row"><strong>'+esc(r.id+' · '+r.name)+'</strong>'+(done?transferMark(done.status==='Not transferred'?'Leave recorded':'Transferred'):'')+'</div>'+(!done&&!['Closed','Historical'].includes(target.status)?'<form data-teacher-transfer data-source="'+esc(src.id)+'" data-target="'+esc(target.id)+'" data-id="'+esc(r.id)+'"><label>Action<select name="action"><option value="transfer">Transfer to '+esc(target.name)+'</option><option value="leave">Leave · do not transfer</option></select></label><label>Transfer effective date<input type="date" name="start" min="'+esc(target.start)+'" max="'+esc(target.end)+'" value="'+esc(target.start)+'"></label><label>Leave date (source session)<input type="date" name="leave" min="'+esc(src.start)+'" max="'+esc(src.end)+'" value="'+esc(r.leavingDate||src.end)+'"></label><div class="error" role="alert"></div><button class="primary">Confirm Teacher Transfer / Leave</button></form>':'')+'</article>'
 }).join(''):'<p>No eligible teachers.</p>')+'</section>';
}
function teacherTransferBuild(src,t,r,action,start,leave){
 if(!src||!t||!r||src.end>=t.start||['Closed','Historical'].includes(t.status)||t.teacherMembership?.[r.id]||!['transfer','leave'].includes(action))throw Error('Select an unprocessed teacher and editable later session.');
 if(action==='transfer'&&(!validISO(start)||start<t.start||start>t.end))throw Error('Transfer date must be within the target session.');
 if(action==='leave'&&(!validISO(leave)||leave<src.start||leave>src.end))throw Error('Leave date must be within the source session.');
 const a=clone(src),b=clone(t),profile=teacherIdentity(r);
 a.teacherMembership??={};b.teacherMembership??={};
 // Preserve the original agreement and all existing attendance/pay data in source session.
 const previous=a.teacherMembership[r.id]||{profile:{...profile,salary:r.salary||'',teacherPaySystem:r.teacherPaySystem||'day',bonusPayRule:r.bonusPayRule||'basic',overtimeRateMode:r.overtimeRateMode||'same'},start:r.joiningDate||a.start,status:'Active'};
 a.teacherMembership[r.id]={...previous,status:action==='leave'?'Leave':previous.status,...(action==='leave'?{leave}: {})};
 b.teacherMembershipInitialized=true;
 b.teacherMembership[r.id]=action==='leave'?{profile,status:'Not transferred',source:src.id,leave}:{profile,status:'Active',source:src.id,start};
 return {source:a,target:b};
}
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.matches?.('[data-teacher-transfer]'))return;e.preventDefault();e.stopImmediatePropagation();
 const status=f.querySelector('.error');if(!transferAuthorized()||transferBusy)return;
 const fd=new FormData(f);transferBusy=true;if(e.submitter)e.submitter.disabled=true;
 try{await BOOT.flush();const src=A.sessions.find(s=>s.id===f.dataset.source),t=A.sessions.find(s=>s.id===f.dataset.target),r=src&&teacherRoster(src).find(r=>r.id===f.dataset.id);
  const next=teacherTransferBuild(src,t,r,fd.get('action'),fd.get('start'),fd.get('leave'));
  await transferSaveSessions(A.sessions.map(s=>s.id===src.id?next.source:s.id===t.id?next.target:s));render();toast('Teacher transfer saved.');
 }catch(err){status.textContent=err.message;if(e.submitter)e.submitter.disabled=false}finally{transferBusy=false}
},true);
let paySelection={session:'',teacher:'',month:''},payRows={},payLoading={},payError={},payBusy=false;
const payAccess=()=>WORKSPACE==='owner'&&BOOT.cloud&&(owner()||advanceFullAdmin());
const payEditable=x=>payAccess()&&!['Closed','Historical'].includes(x.status);
const payMoney=v=>'PKR '+Number(v||0).toLocaleString('en-PK');
const payAdjustFields=[['paid','Paid'],['advance','Advance'],['cut','Cut'],['tax','Tax'],['fine','Fine'],['bonus','Manual bonus'],['previous','Previous due'],['bonusPaid','Bonus paid']];
function payFetch(x,force=false){
 if(!payAccess()||!x||payLoading[x.id]||(!force&&(payRows[x.id]||payError[x.id])))return;
 payLoading[x.id]=true;delete payError[x.id];
 BOOT.teacherPayRead(x.id).then(rows=>{payRows[x.id]=rows;}).catch(e=>{payError[x.id]=e.message||'Payroll read failed';}).finally(()=>{delete payLoading[x.id];if([28,29].includes(tab)&&paySelection.session===x.id)render()});
}
function paySession(){
 return A.sessions.find(x=>x.id===paySelection.session)||active()||current();
}
function payState(x){
 const teachers=teacherRoster(x);for(const r of payRows[x.id]||[])if(!teachers.some(t=>t.id===r.teacherId))teachers.push({id:r.teacherId,name:r.teacherName,sessionStatus:'Historical payroll'});const months=[...new Set(days(x.start,x.end).map(d=>d.slice(0,7)))];
 if(paySelection.session!==x.id)paySelection={session:x.id,teacher:'',month:''};
 if(!teachers.some(r=>r.id===paySelection.teacher))paySelection.teacher=teachers[0]?.id||'';
 if(!months.includes(paySelection.month))paySelection.month=months.includes(today().slice(0,7))?today().slice(0,7):months[0];
 return {teachers,months,teacher:teachers.find(r=>r.id===paySelection.teacher),rows:payRows[x.id]||[],month:paySelection.month};
}
function payFields(r){
 return [['Basic pay',payMoney(r.basic)],['Pay rule',r.system==='time'?'Gold · hourly':'Silver · daily'],['Per day',payMoney(r.perDay)],['Per hour',payMoney(r.perHour)],['Study days',r.workingDays],['Present',r.presentDays],['Absent',r.absentDays],['Basic hours',taHM(r.scheduledMinutes)],['Regular hours',taHM(r.regularPaidMinutes)],['Leave hours',taHM(r.leaveMinutes)],['Overtime hours',taHM(r.overtimeMinutes)],['Overtime pay',payMoney(r.overtimePay)],['Sunday pay',payMoney(r.sundayBonus)],['Holiday pay',payMoney(r.holidayPay)],['Attendance deduction',payMoney(r.attendanceDeduction)],['Bonus total',payMoney(r.bonusTotal)],['Bonus paid',payMoney(r.bonusPaid)],['Bonus balance',payMoney(r.bonusBalance)],['Advance',payMoney(r.advance)],['Cut',payMoney(r.cut)],['Tax',payMoney(r.tax)],['Fine',payMoney(r.fine)],['Gross',payMoney(r.gross)],['Net pay',payMoney(r.net)],['Paid',payMoney(r.paid)],['Balance',payMoney(r.balance)],['Status',r.status+(r.frozen?' · Frozen':'')]];
}
function payGrid(r){return '<div class="teacher-pay-grid">'+payFields(r).map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>'}
function payButton(key,value,label,on){return '<button type="button" data-pay-pick="'+key+'" data-pay-value="'+esc(value)+'" class="'+(on?'primary':'')+'">'+esc(label)+'</button>'}
function payContext(x,c,form){
 const t=c.teacher,month=c.month,old=c.rows.find(r=>r.teacherId===t.id&&r.month===month);
 const fd=form?new FormData(form):null,v=(k,fallback)=>fd?fd.get(k):fallback;
 const earlier=c.rows.filter(r=>r.teacherId===t.id&&r.month<month).sort((a,b)=>b.month.localeCompare(a.month))[0];
 const profileDefault=t.transferred?'':t.salary||t.agreementPay||'';
 const basic=v('basic',old?.basic??earlier?.basic??profileDefault),system=v('system',old?.system||earlier?.system||t.teacherPaySystem||'day'),bonusRule=v('bonusRule',old?.bonusRule||earlier?.bonusRule||'basic'),overtimeMode=v('overtimeMode',old?.overtimeMode||earlier?.overtimeMode||'same');
 const adjust=Object.fromEntries(payAdjustFields.map(([k])=>[k,v(k,old?.[k]||0)]));
 const dates=days(x.start,x.end).filter(d=>d.startsWith(month)),attendance=clone(x.tossAttendance?.teacher?.[t.id]||{}),special={};
 for(const d of dates){const h=taAuto(x,d);if(!h)continue;const prefix=h==='S'?'sunday':'holiday',prior=old?.special?.[d]||{},type=v('special_'+d,prior.type||'none'),amount=v('fixed_'+d,prior.amount||0);special[d]={type,amount:Number(amount)||0};attendance[d]={...attendance[d],[prefix+'BonusEnabled']:type!=='none',[prefix+'BonusType']:type,[prefix+'BonusFixedAmount']:Number(amount)||0}}
 const calc=teacherPayCalculate({dates,attendance,timing:d=>taTiming(x,d),holiday:d=>taAuto(x,d),basic,system,bonusRule,overtimeMode,adjust,openingBonus:earlier?.bonusBalance||0,join:t.joiningDate,leave:t.leavingDate});
 return {old,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc};
}
function paySelect(k,label,opts,v){return '<label>'+esc(label)+'<select name="'+k+'">'+opts.map(([k,l])=>opt(k,l,v)).join('')+'</select></label>'}
function payGenerate(x,c){
 if(!c.teacher||c.teacher.sessionStatus==='Historical payroll')return '<p>No teacher in this session. Add or transfer a teacher first.</p>';
 const t=c.teacher,q=payContext(x,c),r=q.old,locked=!!r?.frozen,can=payEditable(x),number=(key,label,value)=>'<label>'+esc(label)+'<input type="number" name="'+key+'" min="0" max="100000000" step="1" value="'+esc(value)+'" required></label>';
 return '<article class="panel teacher-pay-panel"><h3>'+esc(t.id+' · '+t.name)+'</h3><p>'+esc(x.name+' · '+c.month)+' · '+(locked?'Frozen':r?'Saved':'Not generated')+'</p><form data-teacher-pay-form data-session="'+esc(x.id)+'" data-id="'+esc(t.id)+'" data-month="'+esc(c.month)+'"><fieldset '+(!can||locked?'disabled':'')+'><div class="teacher-pay-grid">'+number('basic','Monthly agreement pay',q.basic)+paySelect('system','Pay system',[['day','Silver · attendance days'],['time','Gold · actual hours']],q.system)+paySelect('bonusRule','Bonus rule',[['basic','Basic'],['bonus','Morning / evening bonus']],q.bonusRule)+paySelect('overtimeMode','Overtime rate',[['same','Same'],['double','Double']],q.overtimeMode)+payAdjustFields.map(([k,l])=>number(k,l,q.adjust[k])).join('')+'</div><details><summary>Sunday and holiday bonuses</summary><div class="teacher-pay-grid">'+Object.entries(q.special).map(([d,o])=>'<div>'+paySelect('special_'+d,d,[['none','No bonus'],['full','Full day'],['half','Half day'],['hourly','Actual overtime hours'],['fixed','Fixed amount']],o.type)+number('fixed_'+d,'Fixed amount',o.amount)+'</div>').join('')+'</div></details></fieldset><div data-pay-preview>'+payGrid(locked?r:q.calc)+'</div><div class="error" role="alert"></div>'+(can?(locked?'<button type="button" data-pay-unfreeze>Owner/Admin Unfreeze</button>':'<div class="actions"><button class="primary" type="submit" value="save">Live Update Pay</button><button class="gold" type="submit" value="freeze">Save & Freeze Pay</button></div>'):'<p>Read only — closed session</p>')+'</form></article>';
}
function payHistory(x,c){
 const rows=c.rows.filter(r=>!paySelection.teacher||r.teacherId===paySelection.teacher).sort((a,b)=>b.month.localeCompare(a.month));
 const total=rows.reduce((a,r)=>({net:a.net+r.net,paid:a.paid+r.paid,balance:a.balance+r.balance}),{net:0,paid:0,balance:0});
 return '<section class="panel teacher-pay-panel"><h3>Teacher Pay Record · '+esc(x.name)+'</h3><div class="teacher-pay-grid">'+[['Total',total.net],['Paid',total.paid],['Balance',total.balance]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+payMoney(v)+'</strong></div>').join('')+'</div>'+ (rows.length?rows.map(r=>'<article class="panel"><h4>'+esc(r.teacherId+' · '+r.teacherName+' · '+r.month)+'</h4><p>'+esc(r.payDate||'')+'</p>'+payGrid(r)+'</article>').join(''):'<p>No payroll records saved for this session.</p>')+'</section>';
}
window.AdvanceTeacherPayPage=function(n){
 if(!payAccess())return '<section class="panel">Owner/Admin payroll access required.</section>';
 const x=paySession();if(!x)return nothing();const c=payState(x);payFetch(x);
 return '<section class="panel teacher-pay-panel"><h2>'+ (n===28?'Teacher Pay Generate':'Teacher Pay Record')+'</h2><div class="actions">'+A.sessions.map(s=>payButton('session',s.id,s.name,s.id===x.id)).join('')+'</div><div class="actions">'+c.teachers.map(t=>payButton('teacher',t.id,t.id+' · '+t.name,t.id===paySelection.teacher)).join('')+'</div>'+(n===28?'<div class="actions">'+c.months.map(m=>payButton('month',m,m,m===c.month)).join('')+'</div>':'')+(payLoading[x.id]?'<p>Loading private payroll records…</p>':payError[x.id]?'<p class="error">'+esc(payError[x.id])+'</p><button data-pay-reload>Retry</button>':(n===28?payGenerate(x,c):payHistory(x,c))+'<button type="button" data-pay-reload>Refresh records</button>')+'</section>';
};
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-pay-pick],[data-pay-reload],[data-pay-unfreeze]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(!payAccess()||payBusy)return;
 if(b.hasAttribute('data-pay-reload')){payFetch(paySession(),true);render();return}
 if(b.hasAttribute('data-pay-unfreeze')){if(confirm('Unfreeze this payroll record for editing?'))paySave(b.closest('form'),'unfreeze');return}
 const k=b.dataset.payPick;if(k==='session')paySelection={session:b.dataset.payValue,teacher:'',month:''};else if(['teacher','month'].includes(k))paySelection[k]=b.dataset.payValue;render();
},true);
document.addEventListener('input',e=>{const f=e.target.closest?.('[data-teacher-pay-form]');if(!f||!payAccess())return;const x=paySession(),c=payState(x),q=payContext(x,c,f);if(!q.old?.frozen)f.querySelector('[data-pay-preview]').innerHTML=payGrid(q.calc)});
async function paySave(f,action){
 const err=f.querySelector('.error');if(payBusy||!payAccess())return;payBusy=true;
 try{const x=paySession(),c=payState(x);if(!payEditable(x)||x.id!==f.dataset.session||c.teacher?.id!==f.dataset.id||c.month!==f.dataset.month)throw Error('Session or teacher selection changed.');
 const q=payContext(x,c,f),old=q.old,id=c.teacher.id+'_'+c.month;
 if(action==='unfreeze'){if(!old?.frozen)throw Error('Record is not frozen.');await BOOT.teacherPayWrite(x.id,id,old.revision,{...old,frozen:false});}
 else{
  if(old?.frozen||!f.reportValidity())throw Error('Unlock or complete the form first.');
  const fd=new FormData(f);for(const k of ['basic',...payAdjustFields.map(([k])=>k),...Object.keys(q.special).map(d=>'fixed_'+d)])if(!/^\d+$/.test(String(fd.get(k)))||Number(fd.get(k))>100000000)throw Error('Enter valid nonnegative whole PKR amounts.');
  if(!['day','time'].includes(q.system)||!['basic','bonus'].includes(q.bonusRule)||!['same','double'].includes(q.overtimeMode))throw Error('Invalid pay rule.');
  if(q.system==='time'&&q.dates.some(d=>!taAuto(x,d)&&!taTiming(x,d)))throw Error('Complete session school timings before generating Gold pay.');
  await BOOT.flush();await BOOT.teacherPayWrite(x.id,id,old?.revision||0,{...q.calc,teacherId:c.teacher.id,teacherName:c.teacher.name,sessionId:x.id,sessionName:x.name,month:c.month,payDate:today(),special:q.special,frozen:action==='freeze'||q.calc.status==='Paid',paymentUnlocked:false});
 }
 payRows[x.id]=await BOOT.teacherPayRead(x.id);render();toast('Payroll saved.');
 }catch(e){err.textContent=e.message||'Save failed.';}finally{payBusy=false}
}
document.addEventListener('submit',e=>{const f=e.target;if(!f.matches?.('[data-teacher-pay-form]'))return;e.preventDefault();e.stopImmediatePropagation();paySave(f,e.submitter?.value==='freeze'?'freeze':'save')},true);
