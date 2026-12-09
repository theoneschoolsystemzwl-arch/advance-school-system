// Canonical shared AC dashboard. Never project classmates or other families.
const familyEditKeys=['name','phone','residence','qualification','occupation'];
const familyEditFields=q=>Object.fromEntries(['father','mother'].flatMap(k=>familyEditKeys.map(f=>[k+'_'+f,String(q?.[k]?.[f]??'')])));
// Preserve the canonical active-session fee row; fill only missing months from this same account in earlier sessions.
function familyLedgerRows(x,id){const l=advanceLedgerPreview(x,id);return (l?.months||[]).map(m=>({month:String(m.monthKey||''),due:Number(m.totalDue??m.total??0),paid:Number(m.totalPaid??m.paid??0),balance:Number(m.balance||0),discount:Number(m.discount||0),advance:Number(m.advance||0),items:ledgerHeads.map(([due,paid,label])=>[label,Number(m[due]||0),Number(m[paid]||0)])}))}
function familyLedgerHistory(x,id,fees,now){
 const month=now.slice(0,7),[year,m]=month.split('-').map(Number),min=new Date(Date.UTC(year,m-13,1)).toISOString().slice(0,7),known=new Map();
 const add=rs=>{for(const r of rs)if(r.month>=min&&r.month<=month&&!known.has(r.month))known.set(r.month,r)};
 add(fees);
 const sessions=(typeof A!=='undefined'?A.sessions||[]:[]).filter(s=>s.id!==x.id&&s.familyAccounts?.[id]&&s.start?.slice(0,7)<=month&&s.end?.slice(0,7)>=min&&s.status!=='Upcoming').sort((a,b)=>String(b.start).localeCompare(String(a.start)));
 for(const s of sessions)add(familyLedgerRows(s,id));
 return [...known.values()].sort((a,b)=>b.month.localeCompare(a.month));
}
window.AdvanceFamilyDashboardRecords=function(x){
 if(!advanceSchoolOwnerAuthority())throw Error('Full Owner Authority required');
 const old=window.AdvanceRoleFamilyRecords(x),out={},projections=new Map();
 const schoolCalendar=typeof advanceCalendarEvents==='function'?advanceCalendarEvents(x).map(e=>({name:String(e.name||''),start:String(e.start||''),end:String(e.end||e.start||''),kind:String(e.kind||''),color:String(e.color||''),detail:String(e.detail||'')})):null;
 for(const [id,a] of Object.entries(x.familyAccounts||{})){
  if(!/^AC[1-9][0-9]{0,8}$/.test(id)||/leave|inactive|deleted|blocked/i.test(a.status||''))continue;
  const q=a.profile||registry.parents[id]||{},people=admissionPeople(x,id),base=old[id]||{};
  const parents=['father','mother'].map(k=>{const person=people.find(v=>v.kind===k);return {kind:k,name:String(q[k]?.name||person?.name||k),photo:q[k]?.photo||person?.photo||'',rows:person?.rows||profileRows(parentFields.map(([n,l])=>[l,q[k]?.[n]]))}});
  const children=[];
  for(const [sid,e] of Object.entries(x.familyEnrollments||{})){
   const s=registry.students[sid],v=e.profile||s||{};
   if(!/^ST[1-9][0-9]{0,8}$/.test(sid)||e.account!==id||(s?.account&&s.account!==id)||/leave|inactive|deleted|blocked/i.test(e.status||''))continue;
   const c=(x.classes||[]).find(k=>k.id===e.classId&&k.active!==false),person=people.find(k=>k.id===sid),{feeReferences:unusedFeeReferences,...prior}=base.children?.find(k=>k.id===sid)||{};
   if(c&&!projections.has(c.id))projections.set(c.id,window.AdvanceClassScopeProjection(x,c,['books','syllabus'],''));
   const d=projections.get(c?.id)||{};
   children.push({...prior,exams:(prior.exams||[]).map((marks,i)=>marks.map(m=>{const max=Number((x.yearResults?.[sid]?.[i]||[]).find(r=>String(r.subject)===m.subject)?.maximum);return Number.isFinite(max)&&max>0?{...m,maximum:max}:m})),id:sid,name:String(v.name||sid),photo:v.photo||s?.photo||'',classId:c?.id||'',className:c?.name||'Unassigned',roll:String(e.roll||''),section:String(e.sectionId||''),rows:(person?.rows||profileRows([['Student ID',sid],['Name',v.name],['Date of birth',v.dob],['Gender',v.gender],['Class',c?.name]])).filter(([label])=>!(typeof feeFields!=='undefined'?feeFields.map(([,l])=>l):['Monthly Fee','Transport','Exam / Test Fund','Friday Test Fund','Security','Books','Uniform']).includes(label)),books:d.books||[],syllabus:d.syllabus||[]});
  }
  children.sort((a,b)=>Number(a.id.slice(2))-Number(b.id.slice(2)));
  const fees=familyLedgerRows(x,id),now=typeof taToday==='function'?taToday():new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),feeHistory=familyLedgerHistory(x,id,fees,now);
  out[id]={sessionId:String(x.id),sessionName:String(x.name||x.year||x.id),start:x.start,end:x.end,school:String(S.school?.name||'The One School System'),parents,children,fees,feeHistory,calendar:schoolCalendar||base.calendar||[],news:base.news||[],editable:familyEditFields(q)};
 }
 return out;
};
window.AdvanceFamilyApplyProfile=async function(x,id,expected,fields){
 if(!advanceSchoolOwnerAuthority())throw Error('Full Owner Authority required');
 const a=x.familyAccounts?.[id],r=registry.parents[id];
 if(!a||!r||/leave|inactive|deleted|blocked/i.test(a.status||''))throw Error('Family is not active.');
 const q=a.profile||r,now=familyEditFields(q),changes=[];
 for(const key of Object.keys(now)){if(fields[key]===expected[key]||fields[key]===now[key])continue;if(now[key]!==expected[key])throw Error('School changed '+key+'; reopen profile.');const [person,k]=key.split('_');changes.push([person,k,String(fields[key])]);}
 if(!changes.length)return;
 const before=JSON.stringify({profile:a.profile||null,registry:r});
 a.profile??=JSON.parse(JSON.stringify(r));
 for(const [person,k,v] of changes){a.profile[person]??={};r[person]??={};a.profile[person][k]=v;r[person][k]=v;if(person==='father'&&k==='name')r.name=v}
 if(!sync()){const old=JSON.parse(before);a.profile=old.profile;Object.keys(r).forEach(k=>delete r[k]);Object.assign(r,old.registry);throw Error('Family profile save could not queue.')}
 await BOOT.flush();
};
