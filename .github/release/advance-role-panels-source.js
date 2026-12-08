// Owner projections contain only the selected account's own data.
window.AdvanceRoleFamilyRecords=function(x){
 const out={},classes=(x.classes||[]).filter(c=>c.active!==false);
 const calendar=advanceCalendarEvents(x).map(e=>({name:String(e.name||''),start:e.start,end:e.end}));
 const projections=new Map(),feeCache=new Map(),news=(S.publicPageConfig?.slides||[]).filter(s=>s.active).map(s=>({title:String(s.title||s.category||''),text:String(s.text||'')}));
 for(const [id,e] of Object.entries(x.familyEnrollments||{})){
  const st=registry.students[id],account=e.account||st?.account,c=classes.find(c=>c.id===e.classId);
  if(!c||!st||!/^ST[1-9][0-9]*$/.test(id)||['leave','inactive','deleted'].includes(String(e.status||'').toLowerCase()))continue;
  if(!projections.has(c.id))projections.set(c.id,window.AdvanceClassScopeProjection(x,c,['studentAttendance','exams','friday','syllabus','calendar'],''));
  const d=projections.get(c.id),photo=e.profile?.photo||st.photo||'';
  const child={id,name:String(e.profile?.name||st.name||id),photo:/^data:image\/(jpeg|png|webp);base64,/.test(photo)?photo:'',classId:String(c.id),className:String(c.name),roll:String(e.roll||''),section:String(e.sectionId||'A'),subjects:d.subjects,terms:d.terms,exams:d.exams?.[id]||[],friday:Object.entries(d.friday||{}).map(([date,v])=>({date,value:v[id]??null})),attendance:d.attendance?.[id]||{},classCalendar:Object.entries(x.advanceClassCalendar?.[c.id]||{}).filter(([date,value])=>typeof value==='string').map(([date,value])=>({name:value,start:date,end:date})),feeReferences:Object.entries(e.feeReferences||{}).filter(([k,v])=>typeof v==='number').map(([k,v])=>[k,v])};
  const base=()=>({sessionId:String(x.id),sessionName:String(x.name||x.year),start:x.start,end:x.end,school:String(S.school?.name||'The One School System'),children:[],calendar,news,fees:[]});
  out[id]=base();out[id].children.push(child);
  if(!account||!/^AC[1-9][0-9]*$/.test(account))continue;
  if(!feeCache.has(account)){const l=advanceLedgerPreview(x,account);feeCache.set(account,(l?.months||[]).map(m=>({month:String(m.monthKey||''),due:Number(m.totalDue??m.total??0),paid:Number(m.totalPaid??m.paid??0),balance:Number(m.balance||0),discount:Number(m.discount||0),advance:Number(m.advance||0),items:ledgerHeads.map(([due,paid,label])=>[label,Number(m[due]||0),Number(m[paid]||0)])})))}
  for(const suffix of ['','-F','-M']){const key=account+suffix;out[key]??=base();out[key].children.push(child);out[key].fees=feeCache.get(account)}
 }
 return out;
};
window.AdvanceRoleTeacherPaySessions=function(source){return [source,...A.sessions.filter(s=>s.id!==source.id)].map(s=>({id:String(s.id),name:String(s.name||s.year||s.id)}))};
window.AdvanceRoleTeacherSelf=function(x,id,payroll){
 const projection=window.AdvanceClassScopeProjection(x,{id:'__self__',name:'My record',subjects:[]},['selfAttendance'],id);
 const r=S.employeeDirectory?.records?.[id]||{};const profile=Object.fromEntries(['name','phone','email','dob','address'].map(k=>[k,String(r[k]??'')]));
 return {profile,ownAttendanceDates:projection.ownAttendanceDates,ownAttendance:projection.ownAttendance,ownAttendanceCalendar:projection.ownAttendanceCalendar,payroll:payroll.filter(r=>r.teacherId===id).map(r=>({month:String(r.month),sessionId:String(r.sessionId||x.id),sessionName:String(r.sessionName||x.name||x.year||''),basic:Number(r.basic||0),net:Number(r.net||0),paid:Number(r.paid||0),balance:Number(r.balance||0),status:String(r.status||'')}))};
};

