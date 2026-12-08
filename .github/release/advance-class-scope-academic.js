// Syllabus rows are actual saved study slots, not a copy of the whole school plan.
const scopeSyllabusFields=['chapterName','pageFrom','pageTo','classwork','homework','notes'];
function scopeSyllabusPlan(x,c){return (Array.isArray(x.syllabusPlans)?x.syllabusPlans:[]).find(q=>q.recordType==='syllabusPlanner'&&(String(q.classId)===String(c.id)||(!q.classId&&q.className===c.name)))}
function scopeSyllabusRows(x,c){
 const plan=scopeSyllabusPlan(x,c),rows=[];if(!plan)return rows;
 for(const [pageKey,subjects] of Object.entries(plan.monthlyPlans||{})){const page=(plan.monthDefinitions||[]).find(v=>v.key===pageKey);
  for(const [subject,slots] of Object.entries(subjects||{})){if(!Array.isArray(slots))continue;
   for(const [i,entry] of slots.entries()){if(!entry||typeof entry!=='object')continue;const key=JSON.stringify([pageKey,subject,i]);if(key.length>300)continue;rows.push({key,subject,label:(page?.shortLabel||page?.label||pageKey)+' · '+subject+' · Box '+(i+1),fields:Object.fromEntries(scopeSyllabusFields.map(f=>[f,String(entry[f]??'')]))})}
  }
 }
 return rows;
}
// Deliberate allowlist projection: never serialize enrollment, parent, salary or workspace objects.
window.AdvanceClassScopeProjection=function(x,c,modules,teacherId){
 const has=k=>modules.includes(k), str=v=>String(v??''), plain=(v,max=160)=>str(v).slice(0,max), date=v=>/^\d{4}-\d{2}-\d{2}$/.test(str(v))?str(v):'';
 const subjects=(c.subjects||[]).filter(s=>s.name&&Number(s.marks)>0).map(s=>({id:str(s.id||s.name),name:plain(s.name),maximum:Number(s.marks)}));
 const roster=Object.entries(x.familyEnrollments||{}).filter(([id,e])=>e.classId===c.id&&!['leave','inactive','deleted'].includes(str(e.status).toLowerCase()));
 const rows=roster.map(([id,e])=>({id,roll:plain(e.roll,20),name:plain(e.profile?.name||registry.students[id]?.name),section:plain(e.sectionId||'A',40)}));
 const data={classId:str(c.id),name:plain(c.name),session:plain(x.name||x.year),students:rows,modules,subjects,start:date(x.start),end:date(x.end)};
 const results=rs=>(Array.isArray(rs)?rs:[]).filter(r=>subjects.some(s=>s.id===str(r.subject))&&r.obtained!=null&&r.obtained!==''&&Number.isFinite(Number(r.obtained))).map(r=>({subject:str(r.subject),obtained:Number(r.obtained)}));
 const allDates=data.start&&data.end?days(data.start,data.end):[];
 if(has('diary')){data.diarySubjects=(c.subjects||[]).filter(s=>s.name).map(s=>({id:str(s.id||s.name),name:plain(s.name)}));data.school=typeof S!=='undefined'?plain(S.school?.name||'The One School System'):'The One School System';}
 const today=typeof taToday==='function'?taToday():new Date().toISOString().slice(0,10);
 if(has('exams')){data.terms=(x.terms||[]).map((t,i)=>({id:i,label:plain(t.label||('Term '+(i+1))),start:date(t.start),end:date(t.end)}));data.exams=Object.fromEntries(rows.map(r=>[r.id,data.terms.map(t=>results(x.yearResults?.[r.id]?.[t.id]))]));}
 if(has('friday')){
  data.fridayDates=[...new Set((x.terms||[]).flatMap(t=>afrDates(x,t)))].sort();
  data.friday=Object.fromEntries(data.fridayDates.map(d=>[d,Object.fromEntries(rows.map(r=>[r.id,afrSaved(x,r.id,d)?.value??null]))]));
 }
 if(has('studentAttendance')){
  data.attendanceDates=allDates;
  data.attendance=Object.fromEntries(rows.map(r=>[r.id,Object.fromEntries(Object.entries({...x.advanceAttendance?.student?.[r.id],...x.tossAttendance?.student?.[r.id]}).filter(([d,v])=>date(d)&&['P','A','L','H','S',''].includes(v)))]));
  data.autoAttendance=Object.fromEntries(allDates.map(d=>[d,taAuto(x,d)]).filter(([,v])=>v));
 }
 if(has('selfAttendance')){
  data.ownAttendanceDates=allDates;
  data.ownAttendance=Object.fromEntries(Object.entries(x.tossAttendance?.teacher?.[teacherId]||{}).filter(([d])=>date(d)).map(([d,v])=>[d,{checkIn:plain(v.checkIn,10),checkOut:plain(v.checkOut,10),leaveOut:plain(v.leaveOut,10),leaveIn:plain(v.leaveIn,10),overtimeIn:plain(v.overtimeIn,10),overtimeOut:plain(v.overtimeOut,10),status:plain(v.payDayStatus||v.status,30)}]));
  data.ownAttendanceCalendar=Object.fromEntries(allDates.map(d=>[d,taAuto(x,d)]).filter(([,v])=>v));
 }
 if(has('books'))data.books=(x.books?.[c.id]||[]).map(b=>({name:plain(b.name||b.book||b.subject),publisher:plain(b.company||b.publisher),edition:plain(b.series||b.edition)}));
 if(has('syllabus'))data.syllabus=scopeSyllabusRows(x,c);
 if(has('calendar')){data.classCalendar=Object.fromEntries(Object.entries(x.advanceClassCalendar?.[c.id]||{}).filter(([d,v])=>date(d)&&typeof v==='string'));data.calendarDates=allDates;}
 if(has('calendar')||has('syllabus'))data.calendar=advanceCalendarEvents(x).filter(e=>['term','sheet','exam','result','holiday','vacation'].includes(e.kind)).map(e=>({name:plain(e.name),start:date(e.start),end:date(e.end),kind:plain(e.kind,30)}));
 if(has('feesRead')){const month=ledgerPakistanMonth();data.feeMonth=month;data.fees=Object.fromEntries(roster.map(([id,e])=>{const account=e.account||registry.students[id]?.account;const l=advanceLedgerPreview(x,account);const eligible=(l?.months||[]).filter(r=>r.monthKey<=month);const current=eligible.find(r=>r.monthKey===month);return [id,{status:current?(current.balance>0?'Pending':'Clear'):'Not recorded',pendingMonths:eligible.filter(r=>r.balance>0).length}]}));}
 data.editAcl={classId:data.classId,syllabusSlots:(data.syllabus||[]).map(r=>r.key),calendarDates:data.calendarDates||[],diaryDates:has('diary')?allDates:[],students:rows.map(r=>r.id),subjects:Object.fromEntries(subjects.map(s=>[s.id,s.maximum])),terms:(data.terms||[]).map(t=>t.id),fridayDates:(data.fridayDates||[]).filter(d=>d<=today),attendanceDates:(data.attendanceDates||[]).filter(d=>d<=today&&!data.autoAttendance?.[d])};
 return data;
};
// An Owner merges authenticated, class-scoped changes using the existing workspace
// revision/flush path. Receipt IDs are persisted before acknowledging any write.
window.AdvanceClassScopeApplyChanges=async function(edits){
 if(!owner()||!BOOT.cloud)throw Error('Owner required');
 await BOOT.flush();
 const outcomes=[],touched=new Map(),backup=new Map();
 for(const {id,teacher,record:r} of edits){
  const x=A.sessions.find(s=>s.id===r.sessionId);
  if(!x||x.status==='Closed'){outcomes.push({id,teacher,status:'rejected',reason:'Session no longer editable'});continue}
  const previous=x.advanceTeacherEditReceipts?.[id];
  if(previous){outcomes.push({id,teacher,...previous});continue}
  if(!backup.has(x.id))backup.set(x.id,{x,before:JSON.parse(JSON.stringify(x))});
  const staff=S.employeeDirectory?.records?.[teacher],c=x.classes?.find(v=>v.id===r.classId&&v.active!==false);
  const student=x.familyEnrollments?.[r.student];
  let status='applied',reason='';
  if(c&&staff?.role==='Teacher'&&['syllabus','calendar'].includes(r.module)){
   let before,apply=()=>{},valid=false;
   if(r.module==='calendar'&&r.date>=x.start&&r.date<=x.end&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&typeof r.value==='string'&&r.value.length<=350){
    before=x.advanceClassCalendar?.[c.id]?.[r.date]||'';valid=true;apply=()=>{x.advanceClassCalendar??={};x.advanceClassCalendar[c.id]??={};if(r.value)x.advanceClassCalendar[c.id][r.date]=r.value;else delete x.advanceClassCalendar[c.id][r.date]};
   }else if(r.module==='syllabus'&&scopeSyllabusFields.includes(r.subject)&&typeof r.value==='string'&&r.value.length<=350){
    const row=scopeSyllabusRows(x,c).find(v=>v.key===r.date);
    if(row){const [page,subject,index]=JSON.parse(row.key),entry=scopeSyllabusPlan(x,c).monthlyPlans[page][subject][index];before=String(entry[r.subject]??'');valid=true;apply=()=>{entry[r.subject]=r.value}}
   }
   if(!valid){status='rejected';reason='Class activity no longer exists'}else if(before!==r.value&&before!==r.expected){status='rejected';reason='Class activity changed elsewhere; refresh and retry'}else if(before!==r.value)apply();
  }else if(!c||!student||student.classId!==c.id||['leave','inactive','deleted'].includes(String(student.status||'').toLowerCase())||staff?.role!=='Teacher'){
   status='rejected';reason='Student or class no longer applicable';
  }else{
   let before,valid=false,apply=()=>{};
   if(r.module==='exams'){
    const sub=(c.subjects||[]).find(s=>String(s.id||s.name)===r.subject&&Number(s.marks)>0);
    if(sub&&Number.isInteger(r.term)&&x.terms?.[r.term]&&Number.isFinite(r.value)&&r.value>=0&&r.value<=Number(sub.marks)){
     const old=x.yearResults?.[r.student]?.[r.term]||[];
     before=old.find(q=>String(q.subject)===r.subject)?.obtained??null;if(before!==null)before=Number(before);
     valid=true;apply=()=>{const a={subject:r.subject,name:sub.name,maximum:Number(sub.marks),obtained:r.value};x.yearResults??={};x.yearResults[r.student]??={};x.yearResults[r.student][r.term]=[...old.filter(q=>String(q.subject)!==r.subject),a]};
    }
   }else if(r.module==='friday'){
    if((x.terms||[]).some(t=>afrDates(x,t).includes(r.date))&&r.date<=taToday()&&Number.isFinite(r.value)&&r.value>=0&&r.value<=100){
     before=afrSaved(x,r.student,r.date)?.value??null;valid=true;apply=()=>{x.fridayExamResults??={};x.fridayExamResults[r.date]??={};x.fridayExamResults[r.date][r.student]=[{subject:afrKey,name:'Friday Test',maximum:100,obtained:r.value,absent:false}]};
    }
   }else if(r.module==='studentAttendance'){
    if(r.date>=x.start&&r.date<=x.end&&r.date<=taToday()&&!taAuto(x,r.date)&&(!student.admissionDate||r.date>=student.admissionDate)&&['P','A','L',''].includes(r.value)){
     before=taStatus(x,r.student,r.date)||'';valid=true;apply=()=>{x.tossAttendance??={};x.tossAttendance.student??={};x.tossAttendance.student[r.student]??={};x.tossAttendance.student[r.student][r.date]=r.value};
    }
   }
   if(!valid){status='rejected';reason='Record no longer valid for this session'}
   else if(before!==r.value&&before!==r.expected){status='rejected';reason='Record changed elsewhere; refresh and retry'}
   else if(before!==r.value)apply();
  }
  const receipt={status,reason};x.advanceTeacherEditReceipts??={};x.advanceTeacherEditReceipts[id]=receipt;touched.set(x.id,x);outcomes.push({id,teacher,...receipt});
 }
 if(touched.size){if(!save()){for(const {x,before} of backup.values()){for(const k of Object.keys(x))if(!Object.hasOwn(before,k))delete x[k];Object.assign(x,before)}throw Error('School update could not queue')}await BOOT.flush();}
 return outcomes;
};

window.AdvanceClassScopeRefreshOwner=function(){if(owner()&&typeof render==='function'&&!document.querySelector('#dialog[open],#root [data-dirty],#root [data-session-step-dirty]')&&!document.activeElement?.matches?.('#root input:not([type=button]):not([type=submit]),#root textarea,#root select,[contenteditable=true]'))render()};
