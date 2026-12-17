// Derived from the saved session. Nothing is published to a public or family portal.
const studentMonthPercent=(amount,max)=>max>0?Math.max(0,Math.min(100,100*amount/max)):null;
const studentMonthNum=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
const studentMonthScore=v=>typeof v==='number'&&v>=0&&v<=100?v:null;
const studentMonthFormat=v=>v===null?'—':new Intl.NumberFormat('en-PK',{maximumFractionDigits:2}).format(v)+'%';
const studentMonthLabels=['January','February','March','April','May','June','July','August','September','October','November','December'];
function studentMonthWindow(key){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(key))throw Error('Choose a valid month');
 const [year,month]=key.split('-').map(Number);
 return {start:key+'-01',end:key+'-'+new Date(Date.UTC(year,month,0)).getUTCDate()};
}
function studentMonthModel(x,key,cls,todayKey){
 const {start,end}=studentMonthWindow(key),to=[end,x.end,todayKey].sort()[0],from=[start,x.start].sort().at(-1);
 const closed=todayKey>=end,calendar=advanceCalendarEvents(x);
 const confirmed=calendar.filter(e=>['holiday','vacation'].includes(e.kind)&&!String(e.name).includes('Estimated'));
 const holidays=d=>!!taAuto(x,d)||confirmed.some(e=>e.start<=d&&d<=e.end);
 const dayList=from<=to?days(from,to).filter(d=>!holidays(d)):[];
 const scheduled=new Set(afrTerms(x).flatMap(t=>afrDates(x,t)));
 const classes=Object.entries(x.familyEnrollments||{}).filter(([id,e])=>e?.classId===cls&&!['deleted','disabled'].includes(String(e.status||'').toLowerCase()));
 const fees=new Map();
 function fee(account){
  if(!account)return null;
  if(!fees.has(account)){
   const q=advanceLedgerPreview(x,account),r=q?.months.find(v=>v.monthKey===key);
   const heads=ledgerHeads.filter(([k])=>k!=='previousDue');
   const payable=r?heads.reduce((a,[k])=>a+studentMonthNum(r[k]),0):0;
   const paid=r?heads.reduce((a,[,p])=>a+studentMonthNum(r[p]),0):0;
   fees.set(account,payable>0?studentMonthPercent(paid,payable):null);
  }
  return fees.get(account);
 }
 const rows=classes.flatMap(([id,e])=>{
  const profile=registry.students[id]||registry.students[e.ad]||{},joined=e.admissionDate||profile.admissionDate||x.start,left=e.leavingDate;
  if(!left&&['leave','inactive'].includes(String(e.status||'').toLowerCase()))return [];
  const work=dayList.filter(d=>d>=joined&&(!left||d<left||e.reactivationDate&&d>=e.reactivationDate));
  if(!work.length)return [];
  const tests=work.filter(d=>scheduled.has(d));
  let earned=0,max=0,taken=0,absent=0,unmarked=0;
  for(const d of tests){
   const saved=x.fridayExamResults?.[d]?.[id],modern=saved?.find(m=>m.subject==='__friday_total__');
   const actual=Array.isArray(saved)&&saved.length&&!modern?saved:null;
   const dateMax=studentMonthNum(modern?.maximum)||(actual?.reduce((v,m)=>v+studentMonthNum(m.maximum),0)||100);
   max+=dateMax;
   const score=afrSaved(x,id,d);
   if(!score){unmarked++;continue}
   if(score.absent){absent++;continue}
   taken++;
   earned+=actual?actual.reduce((v,m)=>v+Math.min(studentMonthNum(m.obtained),studentMonthNum(m.maximum)),0):Math.min(dateMax,studentMonthNum(score.value));
  }
  const marks=work.map(d=>taStatus(x,id,d)).filter(v=>v!=='H'&&v!=='S');
  const present=marks.filter(v=>v==='P').length,unrecorded=marks.filter(v=>!['P','A','L'].includes(v)).length;
  const values=[studentMonthPercent(earned,max),marks.length?studentMonthPercent(present,marks.length):null,fee(e.account),studentMonthScore(x.studentMonthlyAssessments?.[key]?.[id])];
  // Unknown or inapplicable components don't silently become zero, nor do
  // they change the four-part weights or make class positions incomparable.
  const ready=values.every(v=>v!==null)&&!unmarked&&!unrecorded;
  const overall=ready?Math.round(values.reduce((a,v)=>a+v,0)*25)/100:null;
  return [{id,name:e.profile?.name||profile.name||id,roll:e.roll,earned,max,taken,absent,unmarked,tests:tests.length,present,days:marks.length,unrecorded,values,overall,rank:null}];
 });
 for(const r of rows)if(closed&&r.overall!==null)r.rank=1+rows.filter(v=>v.overall!==null&&v.overall>r.overall).length;
 return {start,end,closed,rows};
}
let studentMonthView='list',studentMonthSession='',studentMonthClass='',studentMonthId='',studentMonthKey='',studentMonthSaving=false;
function studentMonthDirectoryAccess(){return WORKSPACE==='owner'&&!!BOOT.cloud&&allowed(8)&&(owner()||advanceFullAdmin());}
function studentMonthAllowed(){return studentMonthDirectoryAccess()&&allowed(12)&&allowed(26);}
function studentMonthToolbar(){
 if(tab!==8||!studentMonthDirectoryAccess())return '';
 return '<nav class="student-month-nav" aria-label="Student tools">'+[['list','Students'],['diary','Student Diary'],...(studentMonthAllowed()?[['report','Student Report']]:[])].map(([key,label])=>'<button type="button" data-student-month-view="'+key+'" aria-pressed="'+(key===studentMonthView)+'">'+label+'</button>').join('')+'</nav>';
}
function studentMonthPage(x){
 if(!studentMonthAllowed())return '';
 if(x.id!==studentMonthSession){studentMonthSession=x.id;studentMonthClass='';studentMonthId='';studentMonthKey='';}
 const now=taToday(),year=String(x.start).slice(0,4);
 const years=Array.from({length:Math.min(12,Math.max(1,Number(String(x.end).slice(0,4))-Number(year)+1))},(_,i)=>String(Number(year)+i));
 const keys=years.flatMap(y=>studentMonthLabels.map((_,i)=>y+'-'+String(i+1).padStart(2,'0')));
 if(!keys.includes(studentMonthKey))studentMonthKey=keys.includes(now.slice(0,7))?now.slice(0,7):x.start.slice(0,7);
 const classes=x.classes||[];
 if(!classes.some(c=>c.id===studentMonthClass))studentMonthClass=classes[0]?.id||'';
 const model=studentMonthModel(x,studentMonthKey,studentMonthClass,now);
 const rows=[...model.rows].sort((a,b)=>String(a.roll??'').localeCompare(String(b.roll??''),undefined,{numeric:true})||a.name.localeCompare(b.name));
 if(!rows.some(r=>r.id===studentMonthId))studentMonthId=rows[0]?.id||'';
 const r=rows.find(q=>q.id===studentMonthId),labels=['Friday Tests','Attendance','Monthly Fee (Family Ledger)','Teacher Progress'];
 const notes=r?[r.taken+' taken of '+r.tests+' · '+r.absent+' absent · '+r.unmarked+' not entered · '+r.earned+' / '+r.max,r.present+' present of '+r.days+' working days · '+r.unrecorded+' not marked','Recorded payments for this month only, excluding previous balance. Shared by siblings on the same ledger.','Monthly assessment entered for this student.']:[];
 return picker(x)+'<section class="panel student-month-page">'+studentMonthToolbar()+'<h2>Monthly Student Report</h2><div class="student-month-grid"><label>Class<select aria-label="Class" data-student-month-field="class">'+classes.map(c=>opt(c.id,c.name,studentMonthClass)).join('')+'</select></label><label>Month<select aria-label="Month" data-student-month-field="month">'+keys.map(k=>opt(k,studentMonthLabels[Number(k.slice(5))-1]+' '+k.slice(0,4),studentMonthKey)).join('')+'</select></label><label>Student<select aria-label="Student" data-student-month-field="student">'+rows.map(s=>opt(s.id,[s.roll,s.name].filter(Boolean).join(' · '),studentMonthId)).join('')+'</select></label></div>'+
 '<p class="muted">'+(model.closed?'Month ended · '+model.end:'In progress · report closes '+model.end+' (Pakistan time)')+'</p>'+
 (!r?'<p>No eligible student or working day in this month.</p>':'<div class="student-month-grid">'+labels.map((label,i)=>'<article><small>'+label+'</small><strong>'+studentMonthFormat(r.values[i])+'</strong><p>'+esc(notes[i])+'</p></article>').join('')+'</div>'+
 '<div class="student-month-grid student-month-total"><article><small>Overall · four equal parts</small><strong>'+studentMonthFormat(r.overall)+'</strong></article><article><small>Class Position · '+rows.filter(q=>q.overall!==null).length+' / '+rows.length+' complete</small><strong>'+(r.rank??'—')+'</strong></article></div>'+
 (r.overall===null?'<p class="muted">Overall and position require all four results. Mark a missed test Absent in the Friday Test register; an unentered result is not an absence.</p>':'')+
 (owner()&&writable(8,x)?'<form data-student-month-assessment><label>Teacher Progress (%)<input name="score" type="number" min="0" max="100" step="0.01" value="'+(r.values[3]??'')+'" required></label><button class="primary" '+(studentMonthSaving?'disabled':'')+'>Save Teacher Progress</button><output role="status"></output></form>':''))+'</section>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-student-month-view]');if(!b||tab!==8||!studentMonthDirectoryAccess())return;
 const next=b.dataset.studentMonthView;
 if(next==='diary'){window.AdvanceOpenStudentDiary?.().catch(err=>toast(err.message||'Unable to open diary'));return;}
 if(next==='list'||next==='report'&&studentMonthAllowed()){studentMonthView=next;render();}
});
document.addEventListener('change',e=>{
 if(tab!==8||!studentMonthAllowed()||studentMonthView!=='report')return;
 const {studentMonthField:f}=e.target.dataset||{};
 if(f==='class'){studentMonthClass=e.target.value;studentMonthId='';}
 else if(f==='month')studentMonthKey=e.target.value;
 else if(f==='student')studentMonthId=e.target.value;
 else return;
 render();
});
document.addEventListener('submit',async e=>{
 const form=e.target;if(!form.matches?.('[data-student-month-assessment]'))return;
 e.preventDefault();
 const x=current(),key=studentMonthKey,id=studentMonthId,raw=new FormData(form).get('score');
 if(studentMonthSaving||tab!==8||studentMonthView!=='report'||!studentMonthAllowed()||!owner()||!x||!writable(8,x)||!x.familyEnrollments?.[id]||!raw||!/^\d{4}-(0[1-9]|1[0-2])$/.test(key))return;
 const value=studentMonthScore(Number(raw));if(value===null)return;
 const prior=x.studentMonthlyAssessments,next={...prior,[key]:{...prior?.[key],[id]:value}};
 const out=form.querySelector('output'),b=form.querySelector('button');
 studentMonthSaving=true;b.disabled=true;out.textContent='Saving…';
 try{x.studentMonthlyAssessments=next;if(!save())throw Error('Could not queue save');await BOOT.flush();studentMonthSaving=false;toast('Teacher progress saved.');if(out.isConnected)render();}
 catch(err){if(x.studentMonthlyAssessments===next){if(prior===undefined)delete x.studentMonthlyAssessments;else x.studentMonthlyAssessments=prior;}if(out.isConnected)out.textContent='Save not confirmed. '+(err.message||'Please retry.');}
 finally{studentMonthSaving=false;if(b.isConnected)b.disabled=false;}
});
