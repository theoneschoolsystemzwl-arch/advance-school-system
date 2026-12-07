// Deliberate allowlist projection: never serialize enrollment, parent, salary or workspace objects.
window.AdvanceClassScopeProjection=function(x,c,modules,teacherId){
 const has=k=>modules.includes(k), str=v=>String(v??''), plain=(v,max=160)=>str(v).slice(0,max), date=v=>/^\d{4}-\d{2}-\d{2}$/.test(str(v))?str(v):'';
 const subjects=(c.subjects||[]).filter(s=>s.name&&Number(s.marks)>0).map(s=>({id:str(s.id||s.name),name:plain(s.name),maximum:Number(s.marks)}));
 const roster=Object.entries(x.familyEnrollments||{}).filter(([id,e])=>e.classId===c.id&&!['leave','inactive','deleted'].includes(str(e.status).toLowerCase()));
 const rows=roster.map(([id,e])=>({id,roll:plain(e.roll,20),name:plain(e.profile?.name||registry.students[id]?.name),section:plain(e.sectionId||'A',40)}));
 const data={classId:str(c.id),name:plain(c.name),session:plain(x.name||x.year),students:rows,modules,subjects};
 const results=rs=>(Array.isArray(rs)?rs:[]).filter(r=>subjects.some(s=>s.id===str(r.subject))&&Number.isFinite(Number(r.obtained))).map(r=>({subject:str(r.subject),obtained:Number(r.obtained)}));
 if(has('exams')){data.terms=(x.terms||[]).map((t,i)=>({id:i,label:plain(t.label||('Term '+(i+1))),start:date(t.start),end:date(t.end)}));data.exams=Object.fromEntries(rows.map(r=>[r.id,data.terms.map(t=>results(x.yearResults?.[r.id]?.[t.id]))]));}
 if(has('friday'))data.friday=Object.fromEntries(Object.entries(x.fridayExamResults||{}).filter(([d])=>date(d)).map(([d,all])=>[d,Object.fromEntries(rows.map(r=>[r.id,results(all?.[r.id])]))]));
 if(has('studentAttendance'))data.attendance=Object.fromEntries(rows.map(r=>[r.id,Object.fromEntries(Object.entries({...x.advanceAttendance?.student?.[r.id],...x.tossAttendance?.student?.[r.id]}).filter(([d,v])=>date(d)&&['P','A','L','H','S',''].includes(v)))]));
 if(has('selfAttendance'))data.ownAttendance=Object.fromEntries(Object.entries(x.tossAttendance?.teacher?.[teacherId]||{}).filter(([d])=>date(d)).map(([d,v])=>[d,{checkIn:plain(v.checkIn,10),checkOut:plain(v.checkOut,10)}]));
 if(has('books'))data.books=(x.books?.[c.id]||[]).map(b=>({name:plain(b.name||b.book||b.subject),publisher:plain(b.company||b.publisher),edition:plain(b.series||b.edition)}));
 if(has('calendar')||has('syllabus'))data.calendar=advanceCalendarEvents(x).filter(e=>['term','sheet','exam','result','holiday','vacation'].includes(e.kind)).map(e=>({name:plain(e.name),start:date(e.start),end:date(e.end),kind:plain(e.kind,30)}));
 if(has('feesRead')){const month=ledgerPakistanMonth();data.feeMonth=month;data.fees=Object.fromEntries(roster.map(([id,e])=>{const account=e.account||registry.students[id]?.account;const l=advanceLedgerPreview(x,account);const eligible=(l?.months||[]).filter(r=>r.monthKey<=month);const current=eligible.find(r=>r.monthKey===month);return [id,{status:current?(current.balance>0?'Pending':'Clear'):'Not recorded',pendingMonths:eligible.filter(r=>r.balance>0).length}]}));}
 return data;
};
