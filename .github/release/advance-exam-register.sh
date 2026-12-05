#!/usr/bin/env bash
set -euo pipefail
python3 - <<'PY'
from pathlib import Path
p=Path('app.js')
s=p.read_text()
old='tab=group===0&&allowed(1)?1:0;academicContentOpen=tab===1;'
assert s.count(old)==1, 'Exam navigation anchor missing'
s=s.replace(old,'tab=group===0&&allowed(1)?1:group===5&&allowed(26)?26:0;academicContentOpen=tab===1||tab===26;',1)
old='function page(n){'
assert s.count(old)==1
s=s.replace(old,old+"if(n===26)return window.AdvanceExamPage?window.AdvanceExamPage():'<section class=\"panel\">Examination loading.</section>';",1)
p.write_text(s)
p=Path('academic.js')
s=p.read_text()
anchor='const prevPage=page;'
assert s.count(anchor)==1, 'Academic route anchor missing'
js=r'''
let advanceExamMode='term',advanceExamClass='',advanceExamTerm=0,advanceExamDate='',advanceExamSession='',advanceExamBusy=false,advanceExamStage=0,advanceExamEntryPending=false;
const advanceExamLabels=['First Term','Second Term','Third Term','Fourth Term','Fifth Term','Sixth Term','Seventh Term','Eighth Term'];
function advanceExamStats(values,maximums){
 const complete=values.length>0&&values.every((v,i)=>v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=maximums[i]);
 const total=maximums.reduce((a,b)=>a+b,0),obtained=values.reduce((a,b)=>a+(b===''?0:Number(b)||0),0);
 return {complete,total,obtained,percent:complete&&total?obtained/total*100:null};
}
function advanceExamRanks(stats){return stats.map(s=>s.complete&&s.total?1+stats.filter(t=>t.complete&&t.total&&t.obtained*s.total>s.obtained*t.total).length:null)}
function advanceExamContext(x){
 if(advanceExamSession!==x.id){const changed=!!advanceExamSession;advanceExamSession=x.id;advanceExamClass='';advanceExamTerm=0;advanceExamDate='';advanceExamStudent='';if(changed&&!advanceExamEntryPending)advanceExamStage=0;}
 const classes=(x.classes||[]).filter(c=>c.active!==false),chosen=classes.find(c=>c.id===advanceExamClass),c=chosen||classes[0];if(advanceExamStage===3&&!chosen)advanceExamStage=2;advanceExamClass=c?.id||'';
 const terms=['friday','friday-class-result'].includes(advanceExamMode)?afrTerms(x):(x.terms||[]);if(advanceExamTerm>=terms.length){advanceExamTerm=0;if(advanceExamStage>=2)advanceExamStage=1;}
 const t=terms[advanceExamTerm],dates=t?days(t.start,t.end).filter(d=>new Date(d+'T12:00:00Z').getUTCDay()===5&&!(x.holidays||[]).some(h=>h.start<=d&&d<=h.end)):[];
 if(!dates.includes(advanceExamDate))advanceExamDate=dates[0]||'';
 const subjects=(c?.subjects||[]).filter(s=>s.name&&Number.isFinite(Number(s.marks))&&Number(s.marks)>0).map(s=>({id:String(s.id||s.name),name:s.name,maximum:Number(s.marks)}));
 const students=Object.entries(x.familyEnrollments||{}).filter(([id,e])=>e.classId===c?.id&&String(e.status||'').toLowerCase()!=='leave'&&String(e.status||'').toLowerCase()!=='deleted').map(([id,e])=>({id,roll:e.roll,name:e.profile?.name||registry.students[id]?.name||''})).sort((a,b)=>String(a.roll??'').localeCompare(String(b.roll??''),undefined,{numeric:true})||a.name.localeCompare(b.name));
 return {classes,c,terms,dates,subjects,students};
}
function advanceExamStored(x,id){return advanceExamMode==='term'?(x.yearResults?.[id]?.[advanceExamTerm]||[]):(x.fridayExamResults?.[advanceExamDate]?.[id]||[])}
function advanceExamButton(kind,value,label,on){return '<button type="button" class="'+(on?'primary':'')+'" data-exam-pick="'+kind+'" data-exam-value="'+esc(value)+'" aria-pressed="'+String(!!on)+'">'+esc(label)+'</button>'}
let advanceExamStudent='';
function advanceExamCardTone(roll,index){
 const raw=String(roll??'').trim(),parsed=Number(raw);
 const n=raw&&Number.isSafeInteger(parsed)&&parsed>0?parsed:index+1;
 return ['blue','pink','green','pink'][(n-1)%4];
}
function advanceExamMark(student,subject,value,canEdit){
 return '<input type="number" inputmode="decimal" min="0" max="'+subject.maximum+'" step="0.01" aria-label="'+esc(student.name+' '+subject.name+' Obtained Marks')+'" data-exam-mark data-max="'+subject.maximum+'" value="'+esc(value)+'" '+(canEdit?'':'disabled')+'>';
}
function advanceExamIdentity(x,c,st){
 const record=registry.students?.[st.id]||{},entry=x.familyEnrollments?.[st.id]||{};
 const profile=entry.profile||record,account=profile.account||entry.account||record.account;
 const parent=x.familyAccounts?.[account]?.profile||registry.parents?.[account]||{};
 const photo=profile.photo||record.photo;
 const portrait=photo?'<img src="'+esc(photo)+'" alt="">':esc(st.name.slice(0,1));
 const fields=[['Father',parent.father?.name||parent.name],['Account',account],['Phone',parent.father?.phone||parent.mother?.phone],['Roll',st.roll],['Class',c.name]];
 return '<header class="exam-identity"><div class="exam-portrait">'+portrait+'</div><div class="exam-details"><strong>'+esc(st.name)+'</strong>'+fields.filter(([label])=>label!=='Roll').map(([label,value])=>'<small>'+label+' <b>'+esc(value??'—')+'</b></small>').join('')+'</div><div class="advance-exam-roll-badge">Roll <strong>'+esc(st.roll??'—')+'</strong></div></header>';
}
function advanceExamGrade(percentage) {
  const value = Number(percentage || 0);
  if (value >= 90) return 'A+';
  if (value >= 80) return 'A';
  if (value >= 70) return 'B';
  if (value >= 60) return 'C';
  if (value >= 50) return 'D';
  if (value >= 40) return 'E';
  return 'F';
}
function advanceExamReport(x,ctx,active){
 const max=ctx.subjects.map(sub=>sub.maximum);
 const byStudent=ctx.students.map((st,j)=>ctx.terms.map((term,i)=>{
  if(i===advanceExamTerm)return active[j];
  const stored=x.yearResults?.[st.id]?.[i];
  if(!Array.isArray(stored)||!stored.length)return advanceExamStats(max.map(()=>''),max);
  return advanceExamStats(stored.map(r=>r.obtained??''),stored.map(r=>Number(r.maximum)));
 }));
 const cumulative=byStudent.map(terms=>{
  let obtained=0,total=0,complete=true;
  return terms.map(q=>{
   obtained+=q.obtained;total+=q.total;complete=complete&&q.complete;
   return {total,obtained,complete,percent:complete&&total?100*obtained/total:null};
  });
 });
 const ranks=ctx.terms.map((_,i)=>advanceExamRanks(cumulative.map(row=>row[i])));
 const termRanks=ctx.terms.map((_,i)=>advanceExamRanks(byStudent.map(row=>row[i])));
 return {byStudent,cumulative,ranks,termRanks};
}
function examFields(q){
 return q.percent===null?['—','—']:[q.percent.toFixed(2)+'%',advanceExamGrade(q.percent)];
}
function examResultLine(label,q,rank,kind){
 const [percent,grade]=examFields(q);
 const values=[label,q.total,q.obtained,percent,grade,rank??'—'];
 return '<div class="exam-summary-row" role="row" data-exam-summary-type="'+kind+'">'+values.map((v,i)=>'<span role="'+(i===0?'rowheader':'cell')+'"'+(i>=1?' dir="ltr"':'')+'>'+esc(v)+'</span>').join('')+'</div>';
}
function examCumulativeCards(report,j){
 const terms=report.byStudent[j],cumulative=report.cumulative[j];
 if(!terms.length)return '';
 const labels=['1st Term','2nd Term','3rd Term','4th Term','5th Term','6th Term','7th Term','8th Term'];
 const heading='<div class="exam-summary-row exam-summary-head" role="row">'+['Term','TM','OM','%','Grade','Pos.'].map(v=>'<span role="columnheader">'+v+'</span>').join('')+'</div>';
 const cards=terms.map((q,i)=>{
  const single=examResultLine(labels[i]||'Term '+(i+1),q,report.termRanks[i][j],'term');
  // Keep intermediate accumulated marks in the same term box, not an extra card.
  const subtotal=i>0&&i<terms.length-1?examResultLine('T1–T'+(i+1),cumulative[i],report.ranks[i][j],'subtotal'):'';
  return '<section class="exam-term-tile" role="rowgroup">'+single+subtotal+'</section>';
 }).join('');
 const last=terms.length-1;
 return heading+cards+'<section class="exam-overall-tile" role="rowgroup">'+examResultLine('Overall',cumulative[last],report.ranks[last][j],'overall')+'</section>';
}
function examSubjectBoxes(x,ctx,st,values,canEdit){
 const saved=ctx.terms.map((_,i)=>new Map((x.yearResults?.[st.id]?.[i]||[]).map(r=>[String(r.subject),r])));
 const cards=ctx.subjects.map((sub,k)=>{
  const rows=saved.map((bySubject,i)=>{
   const active=i===advanceExamTerm;
   const value=active?values[k]:bySubject.get(sub.id)?.obtained??'';
   const mark=active?advanceExamMark(st,sub,value,canEdit):'<output>'+esc(value===''?'—':value)+'</output>';
   return '<div class="exam-term-mark"><span title="Term '+(i+1)+'">T'+(i+1)+'</span>'+mark+'</div>';
  }).join('');
  return '<section class="exam-subject-box"><strong>'+esc(sub.name)+'</strong><small>Total: '+sub.maximum+'</small>'+rows+'</section>';
 }).join('');
 return '<div class="exam-subject-boxes">'+cards+'</div>';
}
function examStudentTiles(x,ctx,index){
 return '<div class="exam-student-tiles" aria-label="Students">'+ctx.students.map((st,j)=>{
 const r=registry.students?.[st.id]||{},e=x.familyEnrollments?.[st.id]||{},photo=e.profile?.photo||r.photo;
 return '<button type="button" data-exam-student-tile="'+j+'" aria-pressed="'+(j===index)+'"><span class="exam-tile-photo">'+(photo?'<img src="'+esc(photo)+'" alt="">':esc(st.name.slice(0,1)))+'</span><strong>'+esc(st.name)+'</strong><small>Roll '+esc(st.roll??'—')+'</small></button>';
 }).join('')+'</div>';
}
function examReportModel(x,ctx,j){
 const st=ctx.students[j],e=x.familyEnrollments?.[st.id]||{},r=registry.students?.[st.id]||{},account=e.account||e.profile?.account||r.account;
 const parent=x.familyAccounts?.[account]?.profile||registry.parents?.[account]||{};
 const includedTerms=ctx.terms.slice(0,advanceExamTerm+1);
 const marks=ctx.students.map(k=>includedTerms.map((_,t)=>{
  const data=new Map((x.yearResults?.[k.id]?.[t]||[]).map(v=>[String(v.subject),v]));
  return advanceExamStats(ctx.subjects.map(s=>data.get(s.id)?.obtained??''),ctx.subjects.map(s=>Number(data.get(s.id)?.maximum||s.maximum)));
 }));
 const cumulative=marks.map(ts=>ts.reduce((a,b)=>({total:a.total+b.total,obtained:a.obtained+b.obtained,complete:a.complete&&b.complete}),{total:0,obtained:0,complete:true}));
 const row=(name,s,rank)=>[name,s.total,s.complete?s.obtained:'—',s.complete&&s.total?(100*s.obtained/s.total).toFixed(2)+'%':'—',s.complete&&s.total?advanceExamGrade(100*s.obtained/s.total):'—',rank??'—'];
 const terms=includedTerms.map((_,t)=>row(advanceExamLabels[t],marks[j][t],advanceExamRanks(marks.map(m=>m[t]))[j]));
 terms.push(row('Overall Result',cumulative[j],advanceExamRanks(cumulative)[j]));
 const subjectRows=ctx.subjects.map(s=>{
  const entries=includedTerms.map((_,t)=>(x.yearResults?.[st.id]?.[t]||[]).find(r=>String(r.subject)===s.id));
  const max=entries.map(v=>Number(v?.maximum||s.maximum));
  const q=advanceExamStats(entries.map(v=>v?.obtained??''),max);
  return [s.name,...entries.map((v,i)=>v?.obtained!==undefined&&v.obtained!==null&&v.obtained!==''?v.obtained+' / '+max[i]:'— / '+max[i]),(q.complete?q.obtained:'—')+' / '+q.total];
 });
 subjectRows.push(['Total',...marks[j].map(q=>(q.complete?q.obtained:'—')+' / '+q.total),(cumulative[j].complete?cumulative[j].obtained:'—')+' / '+cumulative[j].total]);
 const sections=[{title:'Examination Results',head:['Term','Total','Obtained','%','Grade','Position'],rows:terms},{title:'Subject-wise Marks',head:['Subject',...includedTerms.map((_,t)=>'T'+(t+1)),'Total'],rows:subjectRows}];
 const t=ctx.terms[advanceExamTerm],fridays=Object.entries(x.fridayExamResults||{}).filter(([date,m])=>date>=t.start&&date<=t.end&&Array.isArray(m[st.id])).sort(([a],[b])=>a.localeCompare(b));
 sections.push({title:'Friday Test · '+advanceExamLabels[advanceExamTerm],head:['Date','Total','Obtained','%','Grade'],rows:fridays.length?fridays.map(([d,m])=>{const saved=afrSaved(x,st.id,d);return saved?[d,100,saved.value,saved.value.toFixed(2)+'%',afrGrade(saved.value)]:[d,100,'—','—','—']}):[['No saved test records','—','—','—','—']]});
 if(typeof owner==='function'&&owner()&&typeof taStatus==='function'){
  const dates=days(t.start,t.end).filter(d=>d<=(typeof taToday==='function'?taToday():today())&&(!e.admissionDate||d>=e.admissionDate));
  const values=dates.map(d=>taStatus(x,st.id,d)).filter(v=>['P','A','L'].includes(v)),q=taStats(values);
  sections.push({title:'Attendance · '+advanceExamLabels[advanceExamTerm],head:['Present','Absent','Leave','Recorded','Attendance %'],rows:[[q.p,q.a,q.l,values.length,q.pct===null?'—':q.pct+'%']]});
 }
 if(typeof ledgerCanView==='function'&&ledgerCanView()&&account){
  const q=advanceLedgerPreview(x,account),month=t.end<today()?t.end.slice(0,7):today().slice(0,7),r=q?.months?.filter(r=>r.monthKey<=month).at(-1);
  const fmt=n=>'PKR '+ledgerMoney(n);
  const f=e.feeReferences||{};
  sections.push({title:'Student Fee Rates',head:['Fee Head','Amount'],rows:feeFields.filter(([k])=>Object.hasOwn(f,k)).map(([k,label])=>[label,fmt(f[k])])});
  sections.push({title:'Shared Family Ledger · '+account,head:['Month','Previous Due','Total','Paid','Balance'],rows:r?[[r.monthLabel||r.monthKey,fmt(r.previousDue),fmt(r.total),fmt(Number(r.totalPaid||0)+Number(r.advance||0)),fmt(r.balance)]]:[['No saved ledger','—','—','—','—']]});
 }
 return {school:typeof S!=='undefined'?S.school?.name||'The One School System':'The One School System',session:x.name||x.start?.slice(0,4)||'',term:advanceExamLabels[advanceExamTerm],className:ctx.c.name,name:st.name,roll:st.roll??'—',photo:e.profile?.photo||r.photo||'',father:parent.father?.name||parent.name||'',sections};
}
const examPaperCSS='.exam-paper{background:#fffdf8;color:#202020;border:2px solid #c8a35a;border-radius:7px;padding:10px;font:12px Arial,sans-serif;box-sizing:border-box}.exam-paper *{box-sizing:border-box}.exam-letterhead{background:#15202b;color:#ffe0a0;border-bottom:3px solid #c8a35a;padding:12px;text-align:center}.exam-letterhead strong{display:block;font: bold 18px Georgia,serif}.exam-letterhead small{color:#ffe0a0}.exam-paper h2{text-align:center;color:#6e521e;font-size:15px;margin:9px 0}.exam-paper-profile{display:flex;align-items:center;gap:9px;border:1px solid #d7bd8b;padding:7px;background:#faf2e2}.exam-paper-profile img{width:1in;height:1.5in;object-fit:cover;border:1px solid #a78342;border-radius:4px}.exam-paper h3{color:#77561e;font-size:12px;margin:12px 0 4px;border-bottom:1px solid #bca064;padding-bottom:3px}.exam-paper table{width:100%;border-collapse:collapse;table-layout:fixed;text-align:center;font-size:10px}.exam-paper th{background:#29333b;color:#fff;padding:5px 2px}.exam-paper td{padding:5px 2px;border-bottom:1px solid #e2d8c3;overflow-wrap:anywhere;color:#202020}.exam-paper tr:nth-child(even) td{background:#f6f0e5}.exam-paper th:first-child,.exam-paper td:first-child{text-align:left;width:27%}.exam-paper footer{border-top:1px solid #c8a35a;margin-top:18px;padding-top:8px;display:flex;justify-content:space-between;color:#6e521e}';
function examPaper(m){return '<article class="exam-paper"><div class="exam-letterhead"><strong>'+esc(m.school)+'</strong><small>ACADEMIC SESSION '+esc(m.session)+'</small></div><h2>STUDENT RESULT CARD</h2><div class="exam-paper-profile">'+(m.photo?'<img src="'+esc(m.photo)+'" alt="">':'')+'<div><b>'+esc(m.name)+'</b><br>Roll '+esc(m.roll)+' · '+esc(m.className)+'<br>Father Name: '+esc(m.father||'—')+' · '+esc(m.term)+'</div></div>'+m.sections.map((s,i)=>'<h3>'+String(i+1).padStart(2,'0')+' · '+esc(s.title)+'</h3><table><thead><tr>'+s.head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+s.rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>').join('')+'<footer><span>Class Teacher __________________</span><span>Principal __________________</span></footer></article>'}
// The picture view, print and PDF use the same A4 page renderer.
let examPictureSequence=0;
function examPictureView(m){
 const id=++examPictureSequence;
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(async()=>{
  const host=document.querySelector('[data-exam-picture-id="'+id+'"]');if(!host)return;
  try{
   const pages=await examRenderPages(m);
   if(!host.isConnected||id!==examPictureSequence)return;
   host.innerHTML=examPictureImages(pages,m);
  }catch(error){
   if(host.isConnected&&id===examPictureSequence)host.innerHTML=examPaper(m);
  }
 });
 return '<div class="exam-picture-toolbar"><button type="button" data-exam-picture-zoom aria-pressed="false">Zoom +</button><small>A4 · 1 × 1.5 in photo</small></div><div class="exam-picture-view" data-exam-picture-id="'+id+'" aria-label="A4 Result Card picture view"><div class="exam-picture-loading">Preparing A4 Result Card…</div></div>';
}
function examPictureImages(pages,m){
 return pages.map((c,i)=>'<img class="exam-a4-picture" width="'+c.width+'" height="'+c.height+'" alt="'+esc('Result Card · '+m.name+' · A4 page '+(i+1)+' of '+pages.length)+'" src="'+c.toDataURL('image/jpeg',.95)+'">').join('');
}
function examReportPage(x,ctx){
 if(!ctx.students.length)return '<p class="empty">No active students admitted to this class.</p>';
 const j=Math.max(0,ctx.students.findIndex(s=>s.id===advanceExamStudent));advanceExamStudent=ctx.students[j].id;
 return examStudentTiles(x,ctx,j)+'<div class="exam-report-controls"><button type="button" data-exam-report-move="-1" '+(j===0?'disabled':'')+'>−</button><input data-exam-report-search placeholder="Search student / roll number" aria-label="Search student or roll number"><button type="button" data-exam-report-move="1" '+(j===ctx.students.length-1?'disabled':'')+'>+</button></div><div data-exam-report-paper>'+examPictureView(examReportModel(x,ctx,j))+'</div><div class="exam-report-actions"><button type="button" data-exam-report-action="print">Print</button><button type="button" data-exam-report-action="preview">PDF</button><button type="button" data-exam-report-action="download">Download PDF</button></div>';
}
// Read-only class marks sheet, always scoped to the single selected examination term.
function examClassResultModel(x,ctx){
 const rows=ctx.students.map(st=>{
  const saved=new Map((x.yearResults?.[st.id]?.[advanceExamTerm]||[]).map(r=>[String(r.subject),r]));
  const maximums=ctx.subjects.map(s=>{
   const m=Number(saved.get(s.id)?.maximum);
   return Number.isFinite(m)&&m>0?m:s.maximum;
  });
  const marks=ctx.subjects.map((s,i)=>{
   const value=saved.get(s.id)?.obtained;
   return value!==''&&value!==null&&value!==undefined&&Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=maximums[i]?Number(value):'';
  });
  return {st,marks,maximums,stats:advanceExamStats(marks,maximums)};
 });
 const ranks=advanceExamRanks(rows.map(r=>r.stats));
 const maxLabel=values=>{const low=Math.min(...values),high=Math.max(...values);return low===high?String(low):low+'–'+high};
 const maximumLabels=ctx.subjects.map((s,i)=>maxLabel(rows.length?rows.map(r=>r.maximums[i]):[s.maximum]));
 const totalMaximumLabel=maxLabel(rows.length?rows.map(r=>r.stats.total):[ctx.subjects.reduce((n,s)=>n+s.maximum,0)]);
 return {rows:rows.map((r,i)=>({...r,position:ranks[i]})),maximumLabels,totalMaximumLabel};
}
function examClassResultPage(x,ctx){
 const heading='<h3 class="exam-class-result-heading">'+esc(ctx.c.name)+' · '+esc(advanceExamLabels[advanceExamTerm]||'Term '+(advanceExamTerm+1))+' · Class Result</h3>';
 if(!ctx.subjects.length)return heading+'<p class="empty">Set subject maximum marks in Session Settings first.</p>';
 if(!ctx.students.length)return heading+'<p class="empty">No active students admitted to this class.</p>';
 const model=examClassResultModel(x,ctx);
 const subjectAbbr=name=>Array.from(String(name).trim()).slice(0,3).join('').toUpperCase();
 const head=['<abbr title="Roll Number">R.No</abbr>','Name',...ctx.subjects.map((s,i)=>'<abbr title="'+esc(s.name)+'">'+esc(subjectAbbr(s.name))+'</abbr><small>'+esc(model.maximumLabels[i])+'</small>'),'<abbr title="Obtained Total">TOT</abbr><small>'+esc(model.totalMaximumLabel)+'</small>','<abbr title="Percentage">%</abbr>','<abbr title="Grade">GR</abbr>','<abbr title="Position">POS</abbr>'];
 const weights=[23,58,...ctx.subjects.map(()=>26),36,31,24,24],totalWeight=weights.reduce((a,b)=>a+b,0);
 const columns='<colgroup>'+weights.map(n=>'<col style="width:'+Number((100*n/totalWeight).toFixed(5))+'%">').join('')+'</colgroup>';
 const cellClass=i=>i===0?'class-result-roll':i===1?'class-result-name':i<ctx.subjects.length+2?'class-result-subject':['class-result-obt','class-result-percent','class-result-grade','class-result-position'][i-ctx.subjects.length-2];
 // Keep every value on a single line; longer decimal or exceptional historic
 // values scale locally instead of hiding digits or widening their column.
 const fit=(value,digits)=>{const v=String(value);const factor=Math.min(1,digits/Math.max(digits,Array.from(v).length));return '<span class="class-result-value" style="--value-fit:'+factor.toFixed(4)+'">'+esc(v)+'</span>'};
 const rows=model.rows.map(r=>{
  const q=r.stats,[,grade]=examFields(q),percent=q.percent===null?'—':q.percent.toFixed(1);
  const total=q.complete?Number(q.obtained.toFixed(2)):'—';
  const obtained=model.totalMaximumLabel===String(q.total)?total:String(total)+'/'+q.total;
  return '<tr data-class-result-row><td class="class-result-roll">'+fit(r.st.roll??'—',3)+'</td><th scope="row" class="class-result-name" title="'+esc(r.st.name)+'"><bdi>'+esc(r.st.name)+'</bdi></th>'+r.marks.map((m,i)=>'<td class="class-result-subject">'+fit(model.maximumLabels[i]===String(r.maximums[i])?(m===''?'—':m):String(m===''?'—':m)+'/'+r.maximums[i],3)+'</td>').join('')+'<td class="class-result-obt">'+fit(obtained,4)+'</td><td class="class-result-percent">'+fit(percent,5)+'</td><td class="class-result-grade">'+fit(grade,3)+'</td><td class="class-result-position">'+fit(r.position??'—',3)+'</td></tr>';
 }).join('');
 return heading+'<div class="exam-class-result-frame"><table class="exam-class-result-table" style="--class-result-font-scale:'+Number((10/totalWeight).toFixed(8))+'" aria-label="'+esc(ctx.c.name+' '+(advanceExamLabels[advanceExamTerm]||'Term '+(advanceExamTerm+1))+' Class Result')+'">'+columns+'<thead><tr>'+head.map((h,i)=>'<th scope="col" class="'+cellClass(i)+'">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div><p class="muted class-result-note">— = marks not entered; incomplete results have no rank.</p>';
}
function examReportSelect(x,ctx,j){
 if(!ctx.students[j])return;advanceExamStudent=ctx.students[j].id;
 const input=document.querySelector('[data-exam-report-search]');const value=input?.value||'';
 render();const next=document.querySelector('[data-exam-report-search]');if(next&&input===document.activeElement){next.value=value;next.focus()}
}
async function examRenderPages(m){
 // A4 portrait, 150 dpi: 150 × 225 pixels prints at 1 × 1.5 inches.
 const W=1240,H=1754,margin=42,available=W-2*margin,footerY=1680,gap=18;
 const photoW=150,photoH=225,photoX=W-margin-photoW,photoY=194;
 const leftW=photoX-gap-margin,top=photoY+106,lowerTop=photoY+photoH+13;
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const g=canvas.getContext('2d');
 function text(s,x,yy,size=28,color='#26333b',align='left',bold=false,max=available){
  g.font=(bold?'bold ':'')+size+'px Arial';g.fillStyle=color;g.textAlign=align;g.fillText(String(s??''),x,yy,max);
 }
 g.fillStyle='#fffdf8';g.fillRect(0,0,W,H);g.strokeStyle='#c8a35a';g.lineWidth=3;g.strokeRect(20,20,W-40,H-40);
 g.fillStyle='#15202b';g.fillRect(margin,margin,available,93);text(m.school,W/2,84,41,'#ffe0a0','center',true);text('ACADEMIC SESSION '+m.session,W/2,117,25,'#ffe0a0','center');
 text('STUDENT RESULT CARD',W/2,174,34,'#77561e','center',true);
 g.fillStyle='#faf2e2';g.fillRect(margin,photoY,leftW,95);g.strokeStyle='#d5bd90';g.lineWidth=2;g.strokeRect(margin,photoY,leftW,95);
 text('Student Name: '+m.name,margin+10,photoY+26,28,'#26333b','left',true,leftW-20);
 text('Roll No. '+m.roll+'  ·  Class: '+m.className+'  ·  '+m.term,margin+10,photoY+56,24,'#26333b','left',false,leftW-20);
 text('Father Name: '+(m.father||'—'),margin+10,photoY+83,26,'#26333b','left',true,leftW-20);
 // Portrait frame is physically 1 × 1.5 inches; only the student photo is loaded.
 g.fillStyle='#f1e8d6';g.fillRect(photoX,photoY,photoW,photoH);
 let photoDrawn=false;
 if(m.photo){try{
  const img=new Image();if(!/^(data:|blob:)/i.test(m.photo))img.crossOrigin='anonymous';img.src=m.photo;await img.decode();
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
  if(iw&&ih){const aspect=photoW/photoH,sw=Math.min(iw,ih*aspect),sh=sw/aspect;g.drawImage(img,(iw-sw)/2,(ih-sh)/2,sw,sh,photoX,photoY,photoW,photoH);photoDrawn=true}
 }catch{}}
 if(!photoDrawn)text('Student Photo',photoX+photoW/2,photoY+photoH/2,32,'#826841','center',true,photoW-20);
 g.strokeStyle='#c8a35a';g.lineWidth=4;g.strokeRect(photoX,photoY,photoW,photoH);
 const units=s=>s.rows.length+2.25,stackUnits=ss=>ss.reduce((n,s)=>n+units(s),0);
 function tailLayout(sections){
  let full=[],lanes=[[],[]];
  // A subject table with many term columns remains full width whenever below the portrait.
  for(const section of sections){
   if(section.title==='Subject-wise Marks'||section.title==='Examination Results'){full.push(section);continue}
   const chunks=section.title.startsWith('Friday Test')&&section.rows.length>22
    ?[{...section,rows:section.rows.slice(0,Math.ceil(section.rows.length/2))},{...section,title:section.title+' (continued)',rows:section.rows.slice(Math.ceil(section.rows.length/2))}]:[section];
   for(const q of chunks)lanes[stackUnits(lanes[0])<=stackUnits(lanes[1])?0:1].push(q);
  }
  const split=lanes[0].length>0&&lanes[1].length>0;
  return {full,lanes,split,count:stackUnits(full)+(split?Math.max(...lanes.map(stackUnits)):stackUnits(lanes[0])+stackUnits(lanes[1]))};
 }
 // Select the most readable division between the upper-left record and lower full-width area.
 // No individual rows are discarded, even if a class has many tests.
 const above=photoY+photoH-top-4,below=footerY-lowerTop-10;
 let plan=null;
 for(let k=0;k<=m.sections.length;k++){
  const upper=m.sections.slice(0,k),tail=tailLayout(m.sections.slice(k));
  const upStep=upper.length?Math.min(44,above/stackUnits(upper)):44,downStep=Math.min(44,below/(tail.count||1));
  const score=Math.min(upStep,downStep)+(upStep+downStep)*.04;
  if(!plan||score>plan.score)plan={upper,tail,upStep,downStep,score};
 }
 function table(section,x,y,width,step){
  const titleHeight=step*1.03,font=Math.min(30,step*.77);
  text(section.title,x,y+titleHeight*.81,font,'#77561e','left',true,width-4);y+=titleHeight;
  const n=section.head.length,first=n===1?1:(n===2?.54:.27),widths=section.head.map((_,i)=>i?width*(1-first)/(n-1):width*first);
  function row(cells,header,index){
   let left=x;g.fillStyle=header?'#29333b':index%2?'#fffdf8':'#f6f0e5';g.fillRect(x,y,width,step);
   cells.forEach((v,i)=>{text(v,left+(i?widths[i]/2:5),y+step*.78,Math.min(28,step*.74),header?'#ffffff':'#202020',i?'center':'left',header,widths[i]-8);left+=widths[i]});
   g.strokeStyle='#d8c5a0';g.lineWidth=.7;g.beginPath();g.moveTo(x,y+step);g.lineTo(x+width,y+step);g.stroke();y+=step;
  }
  row(section.head,true,0);section.rows.forEach((r,i)=>row(r,false,i));return y+step*.22;
 }
 if(plan){
  let y=top;for(const section of plan.upper)y=table(section,margin,y,leftW,plan.upStep);
  y=lowerTop;
  for(const section of plan.tail.full)y=table(section,margin,y,available,plan.downStep);
  if(plan.tail.split){const half=(available-gap)/2;for(let i=0;i<2;i++){let yy=y;for(const section of plan.tail.lanes[i])yy=table(section,margin+i*(half+gap),yy,half,plan.downStep)}}
  else for(const section of plan.tail.lanes.flat())y=table(section,margin,y,available,plan.downStep);
 }
 g.strokeStyle='#c8a35a';g.lineWidth=1;g.beginPath();g.moveTo(margin,footerY);g.lineTo(W-margin,footerY);g.stroke();
 text('Class Teacher __________________',margin,footerY+36,24,'#77561e');text('Principal __________________',W-margin,footerY+36,24,'#77561e','right');
 return [canvas];
}
async function examPdf(m){
 const pages=await examRenderPages(m),W=pages[0].width,H=pages[0].height;
 const enc=new TextEncoder(),chunks=[],offset=[0];let size=0;
 const write=v=>{const b=typeof v==='string'?enc.encode(v):v;chunks.push(b);size+=b.length},obj=(n,fn)=>{offset[n]=size;write(n+' 0 obj\n');fn();write('\nendobj\n')};
 write('%PDF-1.4\n');obj(1,()=>write('<< /Type /Catalog /Pages 2 0 R >>'));obj(2,()=>write('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>'));
 pages.forEach((c,i)=>{const p=3+i*3,jpeg=Uint8Array.from(atob(c.toDataURL('image/jpeg',.95).split(',')[1]),x=>x.charCodeAt(0));obj(p,()=>write('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+(p+1)+' 0 R >> >> /Contents '+(p+2)+' 0 R >>'));obj(p+1,()=>{write('<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');write(jpeg);write('\nendstream')});const cmd='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n';obj(p+2,()=>write('<< /Length '+cmd.length+' >>\nstream\n'+cmd+'endstream'))});
 const start=size;write('xref\n0 '+offset.length+'\n0000000000 65535 f \n');for(let n=1;n<offset.length;n++)write(String(offset[n]).padStart(10,'0')+' 00000 n \n');write('trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');return new Blob(chunks,{type:'application/pdf'});
}
async function examReportExport(action){
 if(!allowed(26)||advanceExamMode!=='report')return;
 const x=current(),ctx=advanceExamContext(x),j=ctx.students.findIndex(s=>s.id===advanceExamStudent);if(j<0)return;
 const m=examReportModel(x,ctx,j),filename=('TOSS-'+m.session+'-'+m.className+'-Roll-'+m.roll+'-Result.pdf').replace(/[^a-zA-Z0-9_.-]/g,'_');
 if(action==='print'){
  const w=window.open('','_blank');if(!w)throw Error('Allow pop-ups to print the result card.');w.opener=null;
  try{
   const pages=await examRenderPages(m);
   w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(filename)+'</title><style>@page{size:A4;margin:0}html,body{margin:0;background:white}.exam-a4-picture{display:block;width:210mm;height:297mm;object-fit:contain;break-after:page;page-break-after:always}.exam-a4-picture:last-child{break-after:auto;page-break-after:auto}</style></head><body>'+examPictureImages(pages,m)+'</body></html>');
   w.document.close();await Promise.all([...w.document.images].map(i=>i.decode()));w.focus();w.print();return;
  }catch(error){w.close();throw error}
 }
 const preview=action==='preview'?window.open('','_blank'):null;if(action==='preview'&&!preview)throw Error('Allow pop-ups to preview the PDF, or use Download PDF.');
 try{const blob=await examPdf(m),url=URL.createObjectURL(blob);if(preview){preview.opener=null;preview.location.href=url;}else{const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove()}setTimeout(()=>URL.revokeObjectURL(url),120000)}catch(e){preview?.close();throw e}
}

function advanceExamTermRegister(x,ctx,canEdit){
 const {classes,c,terms,subjects,students}=ctx;
 if(!subjects.length||!students.length)return '<p class="empty">'+(!subjects.length?'Set subject maximum marks in Session Settings first.':'No active students admitted to this class.')+'</p>';
 const max=subjects.map(s=>s.maximum),values=students.map(st=>{
  const saved=new Map(advanceExamStored(x,st.id).map(r=>[String(r.subject),r.obtained]));
  return subjects.map(s=>saved.get(s.id)??'');
 });
 const stats=values.map(v=>advanceExamStats(v,max)),ranks=advanceExamRanks(stats);
 const report=advanceExamReport(x,ctx,stats);
 const index=Math.max(0,students.findIndex(st=>st.id===advanceExamStudent));
 advanceExamStudent=students[index].id;
 const form='<form id="advance-exam-term-form" novalidate data-advance-exam-form data-exam-cards data-session="'+esc(x.id)+'" data-class="'+esc(c.id)+'" data-term="'+advanceExamTerm+'" data-mode="term" data-date="'+esc(advanceExamDate)+'">';
 const studentNav=examStudentTiles(x,ctx,index);
 const cards=students.map((st,j)=>{
  const marks=examSubjectBoxes(x,ctx,st,values[j],canEdit);
  const savebar=canEdit?'<div class="exam-card-savebar"><small data-exam-card-status aria-live="polite">'+(stats[j].complete?'Saved':'Not entered')+'</small><button type="submit" class="primary" data-exam-save-card="'+j+'" aria-label="Save marks for '+esc(st.name)+'">Save</button></div>':'';
  return '<article class="advance-exam-result-card" data-exam-tone="'+advanceExamCardTone(st.roll,j)+'" data-exam-row="'+j+'" data-exam-student-id="'+esc(st.id)+'" '+(j===index?'data-selected':'')+'>'+savebar+advanceExamIdentity(x,c,st)+marks+'<div class="exam-cumulative" role="table" aria-label="Exam Result Summary">'+examCumulativeCards(report,j)+'</div>'+'</article>';
 }).join('');
 return form+'<div class="error" role="alert"></div>'+studentNav+'<div class="exam-card-stack">'+cards+'</div>'+(canEdit?'':'<p class="muted">View only</p>')+'</form>';
}
function advanceExamShowCard(form,index){
 const cards=[...form.querySelectorAll('[data-exam-row]')],card=cards[index];if(!card)return;
 advanceExamStudent=card.dataset.examStudentId;
 cards.forEach((row,i)=>{row.toggleAttribute('data-selected',i===index)});
 form.querySelectorAll('[data-exam-student-tile]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
}
function advanceExamPick(kind,value,x){
 if(kind==='mode'&&['term','friday','friday-class-result','report','class-result'].includes(value)){
  advanceExamMode=value;advanceExamStage=1;advanceExamTerm=0;advanceExamClass='';advanceExamStudent='';advanceExamDate='';return true;
 }
 if(kind==='term'&&advanceExamStage>=1&&x){
  const i=Number(value);if(!Number.isInteger(i)||i<0||i>=(['friday','friday-class-result'].includes(advanceExamMode)?afrTerms(x):(x.terms||[])).length)return false;
  if(['friday','friday-class-result'].includes(advanceExamMode)&&advanceExamStage===3&&advanceExamClass){advanceExamTerm=i;afrUnlock.clear();return true;}
  advanceExamTerm=i;advanceExamStage=2;advanceExamClass='';advanceExamStudent='';advanceExamDate='';return true;
 }
 if(kind==='class'&&advanceExamStage>=2&&x&&(x.classes||[]).some(c=>c.id===value&&c.active!==false)){
  advanceExamClass=value;advanceExamStage=3;advanceExamStudent='';return true;
 }
 return false;
}
// Dashboard shortcuts explicitly select a main module; ordinary Exam entry is
// always the unselected main tabs.
function advanceExamOpenMode(value){
 const x=current();advanceExamSession=x?.id||'';
 if(advanceExamPick('mode',value,x))advanceExamEntryPending=true;
}
function advanceExamModeTabs(){
 return '<div class="advance-exam-modes" aria-label="Exam modules">'+[['term','Examination'],['friday','Friday Test'],['friday-class-result','Friday Test Class Result'],['report','Result Card'],['class-result','Class Result']].map(([id,label])=>advanceExamButton('mode',id,label,advanceExamStage>=1&&advanceExamMode===id)).join('')+'</div>';
}

/* TOSS Zafarwal FridayTestRegister, recovery source 314ab0578055c14db5e7ff806beb1d7f61b8bb8d, App.js:27639-28410.
   Adapted to this school's calendar, enrollments and existing Friday result store. */
const afrKey='__friday_total__';
let afrUnlock=new Set(),afrScope='';
function afrToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
// Read the same academic calendar used by Session Settings (Step 11).
function afrFridayName(v){
 const n=String(v||'').toLowerCase().replace(/[\s_\-–—]+/g,' ').trim();
 return /(?:\bfriday\b.*\btests?\b|\btests?\b.*\bfriday\b|fridaytest|(?:فرائیڈے|فرائڈے|فرائيڈے|جمعہ|جمعۃ|جُمعہ).*(?:ٹیسٹ|امتحان)|(?:ٹیسٹ|امتحان).*(?:فرائیڈے|فرائڈے|جمعہ|جمعۃ))/.test(n);
}
function afrDay(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return '';const p=new Date(v+'T12:00:00Z');return Number.isFinite(p.getTime())&&p.toISOString().slice(0,10)===v?v:''}
function afrFridays(start,end){
 if(!afrDay(start)||!afrDay(end)||start>end)return [];
 const dates=[];for(let p=new Date(start+'T12:00:00Z'),n=0;p.toISOString().slice(0,10)<=end&&n<1100;p.setUTCDate(p.getUTCDate()+1),n++)if(p.getUTCDay()===5)dates.push(p.toISOString().slice(0,10));
 return dates;
}
function afrTerms(x){
 const saved=x.wizardSettings?.step4?.terms;
 return Array.isArray(saved)&&saved.length&&saved.every(t=>afrDay(t.start)&&afrDay(t.end)&&t.start<=t.end)?saved:(x.terms||[]);
}
function afrDates(x,t){
 if(!t)return [];
 const termIndex=(x.terms||[]).indexOf(t),calendarTerm=termIndex>=0?afrTerms(x)[termIndex]:null;
 const start=afrDay(calendarTerm?.start)||afrDay(t.start)||afrDay(t.startDate),end=afrDay(calendarTerm?.end)||afrDay(t.end)||afrDay(t.endDate);
 if(!start||!end||start>end)return [];
 const calendar=typeof advanceCalendarEvents==='function'?advanceCalendarEvents(x):[];
 const isFridayTest=v=>afrFridayName(v)||/^(?:friday|جمعہ|فرائیڈے)$/i.test(String(v||'').trim());
 const chosen=new Set((x.calendarTests||[]).filter(v=>isFridayTest(v.name||v.label||v.title)).map(v=>String(v.id)));
 const recorded=new Set(Object.keys(x.fridayExamResults||{})),scheduled=new Set();
 const add=(from,to=from)=>{const a=afrDay(from),b=afrDay(to)||a;if(!a||!b||a>b)return;if(a===b)scheduled.add(a);else for(const d of afrFridays(a,b))scheduled.add(d);};
 // Existing test IDs, explicit calendar event labels and legacy typed date records.
 for(const e of x.events||[])if(chosen.has(String(e.testId))||afrFridayName(e.name||e.title||e.label))add(e.start||e.date,e.end||e.start||e.date);
 for(const [d,r] of Object.entries(x.calendarRecords||{}))if(afrFridayName(r?.type)||afrFridayName(r?.title||r?.name||r?.label))add(d);
 // Use all matching entries from the calendar renderer, not just a specific English spelling.
 // The renderer can also publish a saved result as a calendar event; that alone is not a schedule.
 for(const e of calendar)if(['test','event'].includes(e.kind)&&(afrFridayName(e.name)||e.kind==='test'&&isFridayTest(e.name))&&!(e.start===e.end&&recorded.has(e.start)&&!scheduled.has(e.start)))add(e.start,e.end||e.start);
 if(!scheduled.size){
  // If the calendar has term dates but no separate Friday Test entries yet, display the
  // normal teaching Fridays of that term without creating or changing any calendar data.
  const breaks=calendar.filter(e=>['holiday','vacation','exam'].includes(e.kind));
  const holidays=Array.isArray(x.wizardSettings?.step10?.holidays)?x.wizardSettings.step10.holidays:x.holidays||[];
  const vacations=Object.values(x.wizardSettings?.step2||{});
  for(const h of [...holidays,...vacations])if(h?.start)breaks.push(h);
  for(const d of afrFridays(start,end))if(!breaks.some(h=>h.start<=d&&d<=(h.end||h.start)))scheduled.add(d);
 }
 return [...new Set([...scheduled,...recorded])].filter(d=>afrDay(d)&&d>=start&&d<=end).sort();
}
function afrGrade(v){return v>=90?'A+':v>=80?'A':v>=75?'B+':v>=70?'B':v>=65?'C+':v>=60?'C':v>=50?'D':'F'}
function afrSaved(x,id,d){
 const rows=x.fridayExamResults?.[d]?.[id];if(!Array.isArray(rows)||!rows.length)return null;
 const row=rows.find(v=>v.subject===afrKey);
 if(row&&row.obtained!==''&&row.obtained!=null&&Number.isFinite(Number(row.obtained)))return {value:Number(row.obtained),absent:!!row.absent};
 // Legacy per-subject marks remain untouched unless explicitly reopened.
 if(rows.some(v=>v.obtained===''||v.obtained==null||!Number.isFinite(Number(v.obtained))||!(Number(v.maximum)>0)))return null;
 const max=rows.reduce((a,v)=>a+Number(v.maximum),0),obt=rows.reduce((a,v)=>a+Number(v.obtained),0);
 return max?{value:Math.round(10000*obt/max)/100,legacy:true,absent:false}:null;
}
function afrMetric(values,dates){
 const conducted=dates.filter(d=>values[d]!==''&&values[d]!=null).length,obtained=dates.reduce((a,d)=>a+(Number(values[d])||0),0),total=dates.length*100;
 const complete=dates.length>0&&conducted===dates.length,percentage=complete?100*obtained/total:null;
 return {conducted,pending:dates.length-conducted,obtained,total,complete,percentage,grade:complete?afrGrade(percentage):'Pending'};
}
function afrRanks(metrics){
 const sorted=metrics.map((m,i)=>({m,i})).filter(r=>r.m.complete).sort((a,b)=>b.m.percentage-a.m.percentage||b.m.obtained-a.m.obtained),ranks={};let rank=0,last='';
 for(const {m,i} of sorted){const key=m.percentage.toFixed(6)+'|'+m.obtained;if(last!==key){rank++;last=key}ranks[i]=rank}return ranks;
}
function afrCanUnlock(x){
 return WORKSPACE==='owner'&&writable(26,x)&&(typeof owner==='function'&&owner()||typeof advanceFullAdmin==='function'&&advanceFullAdmin());
}
function afrUid(id,t){return JSON.stringify([id,t])}
function afrApply(x,id,dates,values,unlocked,todayDate){
 const next={};let latest='';
 for(const d of dates){
  if(d>todayDate||!Object.prototype.hasOwnProperty.call(values,d))continue;
  const raw=String(values[d]).trim(),saved=afrSaved(x,id,d);
  if(raw===''||saved&&!unlocked)continue;
  if(!/^\d{1,3}(?:\.\d{1,2})?$/.test(raw)||Number(raw)<0||Number(raw)>100)throw Error('Friday Test marks must be between 0 and 100.');
  if(saved&&saved.value===Number(raw))continue;
  next[d]={subject:afrKey,name:'Friday Test',maximum:100,obtained:Number(raw),absent:false};latest=d;
 }
 if(latest)for(const d of dates)if(d<latest&&!afrSaved(x,id,d)&&!next[d])next[d]={subject:afrKey,name:'Friday Test',maximum:100,obtained:0,absent:true};
 return next;
}
function afrData(x,ctx,form){
 const dates=ctx.terms.map(t=>afrDates(x,t));
 const edits=new Map();
 for(const n of form?.querySelectorAll('[data-afr-mark]')||[])edits.set(JSON.stringify([n.dataset.student,n.dataset.term,n.dataset.date]),n.value);
 const values=ctx.students.map(st=>dates.map((ds,i)=>Object.fromEntries(ds.map(d=>[d,edits.get(JSON.stringify([st.id,String(i),d]))??afrSaved(x,st.id,d)?.value??'']))));
 const metrics=values.map(v=>v.map((m,i)=>afrMetric(m,dates[i])));
 const overall=values.map(v=>afrMetric(Object.assign({},...v),[...new Set(dates.flat())]));
 const ranks=dates.map((_,i)=>afrRanks(metrics.map(v=>v[i]))),overallRanks=afrRanks(overall);
 const cumulative=values.map(v=>dates.map((_,i)=>afrMetric(Object.assign({},...v.slice(0,i+1)),[...new Set(dates.slice(0,i+1).flat())])));
 const cumulativeRanks=dates.map((_,i)=>afrRanks(cumulative.map(v=>v[i])));
 return {dates,values,metrics,overall,ranks,overallRanks,cumulative,cumulativeRanks};
}
function afrSummaryLine(label,m,rank,kind){
 const values=[label,m.total,m.obtained,m.percentage===null?'—':m.percentage.toFixed(2)+'%',m.complete?m.grade:'—',rank??'—'];
 return '<div class="exam-summary-row" role="row" data-exam-summary-type="'+kind+'">'+values.map((v,i)=>'<span role="'+(i===0?'rowheader':'cell')+'"'+(i>=1?' dir="ltr"':'')+'>'+esc(v)+'</span>').join('')+'</div>';
}
function afrCumulativeCards(data,j){
 const labels=['1st Term','2nd Term','3rd Term','4th Term','5th Term','6th Term','7th Term','8th Term'];
 const heading='<div class="exam-summary-row exam-summary-head" role="row">'+['Term','TM','OM','%','Grade','Pos.'].map(v=>'<span role="columnheader">'+v+'</span>').join('')+'</div>';
 const cards=data.metrics[j].map((m,i)=>{
  const line=afrSummaryLine(labels[i]||'Term '+(i+1),m,data.ranks[i][j],'term');
  const subtotal=i>0&&i<data.dates.length-1?afrSummaryLine('T1–T'+(i+1),data.cumulative[j][i],data.cumulativeRanks[i][j],'subtotal'):'';
  return '<section class="exam-term-tile" role="rowgroup">'+line+subtotal+'</section>';
 }).join('');
 return heading+cards+'<section class="exam-overall-tile" role="rowgroup" aria-label="Overall Result">'+afrSummaryLine('Overall',data.overall[j],data.overallRanks[j],'overall')+'</section>';
}
function afrTestBoxes(x,ctx,st,data,j,canEdit,todayDate){
 const max=Math.max(0,...data.dates.map(ds=>ds.length));
 const boxes=Array.from({length:max},(_,k)=>{
  const rows=ctx.terms.map((_,i)=>{
   const d=data.dates[i][k],active=i===advanceExamTerm;
   if(!d)return '<div class="exam-term-mark afr-term-mark"><span>T'+(i+1)+'<small>—</small></span><output>—</output></div>';
   const saved=afrSaved(x,st.id,d),unlocked=afrUnlock.has(afrUid(st.id,i)),value=data.values[j][i][d],blocked=!canEdit||d>todayDate||!!saved&&!unlocked;
   const status=saved?.absent?'Absent':saved?'Saved':d>todayDate?'Future':'',dateLabel=new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',timeZone:'UTC'});
   const label='<span title="'+esc(d+(status?' · '+status:''))+'">T'+(i+1)+'<small>'+esc(dateLabel)+(saved?.absent?' A':'')+'</small></span>';
   const mark=active?'<input type="number" inputmode="decimal" min="0" max="100" step="0.01" data-afr-mark data-student="'+esc(st.id)+'" data-term="'+i+'" data-date="'+d+'" aria-label="'+esc(st.name+' Test '+(k+1)+' '+d+(status?' '+status:''))+'" value="'+esc(value)+'" '+(blocked?'disabled':'')+'>':'<output title="'+esc(d+(status?' · '+status:''))+'">'+esc(value===''?'—':value)+'</output>';
   return '<div class="exam-term-mark afr-term-mark" data-afr-date="'+d+'">'+label+mark+'</div>';
  }).join('');
  return '<section class="exam-subject-box afr-test-box"><strong>Test '+(k+1)+'</strong><small>Total: 100</small>'+rows+'</section>';
 }).join('');
 return '<div class="exam-subject-boxes">'+boxes+'</div>';
}
function afrClassResultPage(x,ctx){
 const term=advanceExamLabels[advanceExamTerm]||'Term '+(advanceExamTerm+1);
 const heading='<h3 class="exam-class-result-heading">'+esc(ctx.c.name)+' · '+esc(term)+' · Friday Test Class Result</h3>';
 const data=afrData(x,ctx),dates=data.dates[advanceExamTerm]||[];
 if(!dates.length)return heading+'<p class="empty">No Friday Test dates in this term.</p>';
 if(!ctx.students.length)return heading+'<p class="empty">No active students admitted to this class.</p>';
 const head=['<abbr title="Roll Number">R.No</abbr>','Name',...dates.map((d,i)=>'<abbr title="Test '+(i+1)+' · '+esc(d)+'">T'+(i+1)+'</abbr><small>'+Number(d.slice(8,10))+'/'+Number(d.slice(5,7))+'</small><small>100</small>'),'<abbr title="Obtained Total">TOT</abbr><small>'+dates.length*100+'</small>','<abbr title="Percentage">%</abbr>','<abbr title="Grade">GR</abbr>','<abbr title="Position">POS</abbr>'];
 const weights=[23,58,...dates.map(()=>26),36,31,24,24],totalWeight=weights.reduce((a,b)=>a+b,0);
 const columns='<colgroup>'+weights.map(n=>'<col style="width:'+Number((100*n/totalWeight).toFixed(5))+'%">').join('')+'</colgroup>';
 const cellClass=i=>i===0?'class-result-roll':i===1?'class-result-name':i<dates.length+2?'class-result-subject':['class-result-obt','class-result-percent','class-result-grade','class-result-position'][i-dates.length-2];
 const fit=(value,digits)=>{const v=String(value);const factor=Math.min(1,digits/Math.max(digits,Array.from(v).length));return '<span class="class-result-value" style="--value-fit:'+factor.toFixed(4)+'">'+esc(v)+'</span>'};
 const rows=ctx.students.map((st,j)=>{
  const q=data.metrics[j][advanceExamTerm],values=data.values[j][advanceExamTerm];
  const total=q.conducted?Number(q.obtained.toFixed(2)):'—',pct=q.percentage===null?'—':q.percentage.toFixed(1);
  return '<tr data-class-result-row data-afr-class-result-row><td class="class-result-roll">'+fit(st.roll??'—',3)+'</td><th scope="row" class="class-result-name" title="'+esc(st.name)+'"><bdi>'+esc(st.name)+'</bdi></th>'+dates.map(d=>'<td class="class-result-subject" title="'+esc(d+(afrSaved(x,st.id,d)?.absent?' · Absent':''))+'">'+fit(values[d]===''?'—':values[d],3)+'</td>').join('')+'<td class="class-result-obt">'+fit(total,4)+'</td><td class="class-result-percent">'+fit(pct,5)+'</td><td class="class-result-grade">'+fit(q.complete?q.grade:'—',3)+'</td><td class="class-result-position">'+fit(data.ranks[advanceExamTerm][j]??'—',3)+'</td></tr>';
 }).join('');
 return heading+'<div class="exam-class-result-frame"><table class="exam-class-result-table" style="--class-result-font-scale:'+Number((10/totalWeight).toFixed(8))+'" aria-label="'+esc(ctx.c.name+' '+term+' Friday Test Class Result')+'">'+columns+'<thead><tr>'+head.map((h,i)=>'<th scope="col" class="'+cellClass(i)+'">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div><p class="muted class-result-note">— = marks not entered; incomplete results have no rank. Total Tests: '+dates.length+' · Total Marks: '+dates.length*100+'</p>';
}

function afrRender(x,ctx,canEdit){
 const scope=JSON.stringify([x.id,ctx.c.id]);if(afrScope!==scope){afrScope=scope;afrUnlock.clear()}
 const data=afrData(x,ctx),todayDate=afrToday(),canUnlock=afrCanUnlock(x);
 const selectedDates=data.dates[advanceExamTerm]||[],term=advanceExamLabels[advanceExamTerm]||'Term '+(advanceExamTerm+1);
 let out='<form novalidate data-afr-form data-exam-cards data-session="'+esc(x.id)+'" data-class="'+esc(ctx.c.id)+'" data-term="'+advanceExamTerm+'"><div class="afr-term-info" aria-label="Selected term Friday Test details"><div><small>Term</small><strong>'+esc(term)+'</strong></div><div><small>Total Tests</small><strong>'+selectedDates.length+'</strong></div><div><small>Total Marks</small><strong>'+selectedDates.length*100+'</strong></div></div><div class="error" role="alert"></div>';
 if(!data.dates.some(ds=>ds.length))return out+'<p class="empty">No Friday Test dates fall within the configured term dates.</p></form>';
 if(!ctx.students.length)return out+'<p class="empty">No active students admitted to this class.</p></form>';
 const index=Math.max(0,ctx.students.findIndex(st=>st.id===advanceExamStudent));advanceExamStudent=ctx.students[index].id;
 out+=examStudentTiles(x,ctx,index)+'<div class="exam-card-stack">';
 ctx.students.forEach((st,j)=>{
 const key=afrUid(st.id,advanceExamTerm),unlocked=afrUnlock.has(key),hasSaved=data.dates[advanceExamTerm].some(d=>afrSaved(x,st.id,d));
 const savebar=canEdit?'<div class="exam-card-savebar"><small data-afr-card-status aria-live="polite">'+(hasSaved?'Saved':'Not entered')+'</small><div class="afr-card-actions">'+(canUnlock&&hasSaved?'<button type="button" data-afr-unlock="'+esc(st.id)+'" aria-pressed="'+unlocked+'">'+(unlocked?'Unlocked — Cancel':'Unfreeze')+'</button>':'')+'<button type="submit" class="primary" data-afr-save-card="'+esc(st.id)+'" aria-label="Save Friday Test marks for '+esc(st.name)+'">Save</button></div></div>':'';
 out+='<article class="advance-exam-result-card afr-student-card" data-exam-tone="'+advanceExamCardTone(st.roll,j)+'" data-exam-row="'+j+'" data-exam-student-id="'+esc(st.id)+'" data-afr-student="'+esc(st.id)+'" '+(j===index?'data-selected':'')+'>'+savebar+advanceExamIdentity(x,ctx.c,st)+afrTestBoxes(x,ctx,st,data,j,canEdit,todayDate)+'<div class="exam-cumulative" role="table" aria-label="Friday Test Result Summary" data-afr-summary="'+j+'">'+afrCumulativeCards(data,j)+'</div></article>';
 });
 return out+'</div>'+(canEdit?'':'<p class="muted">View only</p>')+'</form>';
}
function afrLive(form){
 const x=current();if(!x)return;const ctx=advanceExamContext(x),data=afrData(x,ctx,form);
 for(const n of form.querySelectorAll('[data-afr-summary]'))n.innerHTML=afrCumulativeCards(data,Number(n.dataset.afrSummary));
}
function afrMarkDirty(input){
 const form=input.closest('[data-afr-form]'),card=input.closest('[data-afr-student]');form.dataset.dirty='1';
 if(card){card.dataset.dirty='1';const status=card.querySelector('[data-afr-card-status]');if(status)status.textContent='Unsaved'}
}
document.addEventListener('input',e=>{if(e.target.matches?.('[data-afr-mark]')){afrMarkDirty(e.target);afrLive(e.target.closest('[data-afr-form]'))}});
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-afr-unlock]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 if(advanceExamBusy||!allowed(26)||advanceExamMode!=='friday')return;const x=current();if(!x)return;const ctx=advanceExamContext(x),form=b.closest('[data-afr-form]');
 if(!afrCanUnlock(x)||!ctx.students.some(st=>st.id===b.dataset.afrUnlock))return;
 if(form?.dataset.dirty==='1'&&!confirm('Discard unsaved Friday Test changes?'))return;
 const key=afrUid(b.dataset.afrUnlock,advanceExamTerm);if(afrUnlock.has(key))afrUnlock.delete(key);else afrUnlock.add(key);render();
},true);
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||!e.target.matches?.('[data-afr-mark]'))return;
 e.preventDefault();
 const btn=e.target.closest('[data-afr-student]')?.querySelector('[data-afr-save-card]');
 if(btn&&!btn.disabled)e.target.closest('[data-afr-form]')?.requestSubmit(btn);
},true);
document.addEventListener('submit',async e=>{
 const form=e.target;if(!form.matches?.('[data-afr-form]'))return;e.preventDefault();e.stopImmediatePropagation();if(advanceExamBusy)return;
 const err=form.querySelector('.error');err.textContent='';let locked=[];
 try{
 const x=current();if(!x||!writable(26,x)||WORKSPACE!=='owner'||advanceExamMode!=='friday')throw Error('Friday Test edit access required.');
 const ctx=advanceExamContext(x),i=advanceExamTerm;if(form.dataset.session!==x.id||form.dataset.class!==ctx.c?.id||Number(form.dataset.term)!==i)throw Error('Selection changed. Reopen Friday Test.');
 const dates=afrDates(x,ctx.terms[i]),before=x.fridayExamResults,next=clone(before||{}),todayDate=afrToday(),byStudent=new Map(),single=e.submitter?.dataset?.afrSaveCard;let changes=0;
 if(!single||!ctx.students.some(st=>st.id===single))throw Error('Use the Save button on this student card.');
 for(const n of form.querySelectorAll('[data-afr-mark]:not(:disabled)'))if(Number(n.dataset.term)===i&&dates.includes(n.dataset.date)){if(!byStudent.has(n.dataset.student))byStudent.set(n.dataset.student,{});byStudent.get(n.dataset.student)[n.dataset.date]=n.value;}
 for(const st of ctx.students){if(single&&st.id!==single)continue;const vals=byStudent.get(st.id)||{};
 const updated=afrApply(x,st.id,dates,vals,afrCanUnlock(x)&&afrUnlock.has(afrUid(st.id,i)),todayDate);
 for(const [d,r] of Object.entries(updated)){next[d]??={};next[d][st.id]=[r];changes++}}
 if(!changes){toast('No new Friday Test marks to save.');return}
 advanceExamBusy=true;for(const n of form.elements)if(!n.disabled){n.disabled=true;locked.push(n)}
 x.fridayExamResults=next;if(!save()){if(before===undefined)delete x.fridayExamResults;else x.fridayExamResults=before;throw Error('Could not queue Friday Test marks.')}
 await BOOT.flush();
 if(single)afrUnlock.delete(afrUid(single,i));else afrUnlock.clear();
 delete form.dataset.dirty;if(typeof advanceIdleDirty!=='undefined')advanceIdleDirty=false;
 render();
 // Preserve unsaved edits on the other students when only one card was saved.
 if(single){const refreshed=document.querySelector('[data-afr-form]');if(refreshed){
  for(const n of refreshed.querySelectorAll('[data-afr-mark]:not(:disabled)'))if(n.dataset.student!==single){
   const value=byStudent.get(n.dataset.student)?.[n.dataset.date];if(value!==undefined&&String(n.value)!==String(value)){n.value=value;afrMarkDirty(n);}
  }
  if(refreshed.dataset.dirty==='1'){if(typeof advanceIdleDirty!=='undefined')advanceIdleDirty=true;afrLive(refreshed);}
 }}
 toast('Friday Test saved. Earlier blank tests before a new mark are recorded Absent (0).');
 }catch(ex){err.textContent=ex.message||String(ex);toast(err.textContent)}
 finally{advanceExamBusy=false;for(const n of locked)n.disabled=false}
},true);

window.AdvanceExamPage=function(){
 if(!allowed(26))return '<section class="panel">Examination access required.</section>';
 // When entering from another panel, discard the old navigation selection.
 // Renders inside Exam (e.g. saving a mark) preserve the current path.
 if(typeof document.querySelector==='function'&&!document.querySelector('#root .advance-exam')&&!advanceExamEntryPending)advanceExamStage=0;
 const x=current();
 if(!x){advanceExamEntryPending=false;return '<section class="panel advance-exam">'+advanceExamModeTabs()+(advanceExamStage?'<p class="empty">Create a Session in Tab 01 first.</p>':'')+'</section>';}
 const {classes,c,terms,dates,subjects,students}=advanceExamContext(x),canEdit=writable(26,x)&&WORKSPACE==='owner';
 advanceExamEntryPending=false;
 let out=picker(x)+'<section class="panel advance-exam">'+advanceExamModeTabs();
 if(advanceExamStage===0)return out+'</section>';
 if(!terms.length)return out+'<p class="empty">Configure terms in Session Settings first.</p></section>';
 const termGrid='<div class="exam-term-grid" style="--term-columns:'+Math.min(4,terms.length)+'" aria-label="Terms">'+terms.map((t,i)=>advanceExamButton('term',i,(advanceExamLabels[i]||'Term '+(i+1)),advanceExamStage>=2&&i===advanceExamTerm)).join('')+'</div>';
 out+=termGrid;
 if(advanceExamStage===1)return out+'</section>';
 if(!classes.length)return out+'<p class="empty">Configure classes in Session Settings first.</p></section>';
 const classGrid='<div class="exam-class-grid" aria-label="Classes" style="--columns:6">'+classes.map(v=>advanceExamButton('class',v.id,v.name,advanceExamStage===3&&v.id===c?.id)).join('')+'</div>';
 out+=classGrid;
 if(advanceExamStage<3||!c)return out+'</section>';
 if(advanceExamMode==='term'&&canEdit&&subjects.length&&students.length)out+='<div class="exam-save-toolbar"><small data-exam-save-count aria-live="polite">No unsaved cards</small><button type="submit" form="advance-exam-term-form" class="primary" data-exam-save-all>Save All</button></div>';
 if(!['class-result','friday-class-result'].includes(advanceExamMode))out+='<dl class="exam-overview">'+[['Session',x.name||x.start?.slice(0,4)||'—'],['Class',c.name],['Students',students.length],advanceExamMode==='friday'?['Total Tests',afrDates(x,terms[advanceExamTerm]).length]:['Subjects',subjects.length]].map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>';
 if(advanceExamMode==='report')return out+examReportPage(x,{classes,c,terms,dates,subjects,students})+'</section>';
 if(advanceExamMode==='class-result')return out+examClassResultPage(x,{classes,c,terms,dates,subjects,students})+'</section>';
 if(advanceExamMode==='friday-class-result')return out+afrClassResultPage(x,{classes,c,terms,dates,subjects,students})+'</section>';
 if(advanceExamMode==='friday')return out+afrRender(x,{classes,c,terms,dates,subjects,students},canEdit)+'</section>';
 if(advanceExamMode==='term')return out+advanceExamTermRegister(x,{classes,c,terms,subjects,students},canEdit)+'</section>';
 for(const i of [advanceExamTerm]){
 out+='<div class="advance-exam-term">';
 if(advanceExamMode==='friday'){out+='<label>Friday Test Date<select data-exam-date>'+dates.map(d=>opt(d,d,advanceExamDate)).join('')+'</select></label><small>Maximum marks follow the saved class subjects. Friday results are stored separately.</small>';if(!advanceExamDate){out+='<p class="empty">No Friday dates in this term.</p></div>';continue;}}
 out+='<h3>'+esc(c.name)+' · '+esc((advanceExamLabels[i]||'Term '+(i+1)))+'</h3>';
 if(!subjects.length){out+='<p class="empty">Set subject maximum marks in Session Settings first.</p></div>';continue;}
 if(!students.length){out+='<p class="empty">No active students admitted to this class.</p></div>';continue;}
 const max=subjects.map(s=>s.maximum),values=students.map(st=>{const rows=advanceExamStored(x,st.id);return subjects.map(s=>rows.find(r=>String(r.subject)===s.id)?.obtained??'')});
 const stats=values.map(v=>advanceExamStats(v,max)),ranks=advanceExamRanks(stats);
 out+='<form data-advance-exam-form data-session="'+esc(x.id)+'" data-class="'+esc(c.id)+'" data-term="'+i+'" data-mode="'+advanceExamMode+'" data-date="'+esc(advanceExamDate)+'"><div class="advance-exam-scroll"><table class="advance-exam-table"><thead><tr><th rowspan="2">Roll No.</th><th rowspan="2">Name</th>'+subjects.map(s=>'<th>'+esc(s.name)+'</th>').join('')+'<th rowspan="2">Total Marks</th><th rowspan="2">Obtained Marks</th><th rowspan="2">Percentage</th><th rowspan="2">Position</th></tr><tr>'+subjects.map(s=>'<th>TM: '+esc(s.maximum)+'</th>').join('')+'</tr></thead><tbody>';
 students.forEach((st,j)=>{const q=stats[j];out+='<tr data-exam-row="'+j+'"><td>'+esc(st.roll??'')+'</td><td>'+esc(st.name)+'</td>'+subjects.map((s,k)=>'<td><input type="number" inputmode="decimal" min="0" max="'+s.maximum+'" step="0.01" aria-label="'+esc(st.name+' '+s.name+' Obtained Marks')+'" data-exam-mark data-max="'+s.maximum+'" value="'+esc(values[j][k])+'" '+(canEdit?'':'disabled')+'></td>').join('')+'<td>'+q.total+'</td><td data-exam-obt>'+q.obtained+'</td><td data-exam-percent>'+(q.percent===null?'—':q.percent.toFixed(2)+'%')+'</td><td data-exam-position>'+(ranks[j]??'—')+'</td></tr>'});
 out+='</tbody></table></div><p class="muted">Only completed student rows receive a percentage and position. Enter all subject marks for each edited student before saving.</p><div class="error" role="alert"></div>'+(canEdit?'<button class="primary" type="submit">Save Marks</button>':'<p class="muted">View only</p>')+'</form></div>';
 }
 return out+'</section>';
};
function advanceExamLive(form){
 const rows=[...form.querySelectorAll('[data-exam-row]')],stats=rows.map(row=>{const inputs=[...row.querySelectorAll('[data-exam-mark]')];return advanceExamStats(inputs.map(n=>n.value),inputs.map(n=>Number(n.dataset.max)))}),ranks=advanceExamRanks(stats);
 if(form.hasAttribute('data-exam-cards')){
  const x=current(),report=advanceExamReport(x,advanceExamContext(x),stats);
  rows.forEach((row,i)=>{
   row.querySelector('.exam-cumulative').innerHTML=examCumulativeCards(report,i);
  });
  return;
 }
 rows.forEach((row,i)=>{row.querySelector('[data-exam-obt]').textContent=stats[i].obtained;row.querySelector('[data-exam-percent]').textContent=stats[i].percent===null?'—':stats[i].percent.toFixed(2)+'%';row.querySelector('[data-exam-position]').textContent=ranks[i]??'—'});
}
function advanceExamSaveStatus(form){
 if(!form.hasAttribute('data-exam-cards'))return;
 const dirty=form.querySelectorAll('[data-exam-row][data-dirty="1"]');
 const count=form.closest('.advance-exam')?.querySelector('[data-exam-save-count]');
 if(count)count.textContent=dirty.length?dirty.length+' unsaved card'+(dirty.length===1?'':'s'):'No unsaved cards';
}
document.addEventListener('input',e=>{if(e.target.matches?.('[data-exam-mark]')){
 const row=e.target.closest('[data-exam-row]'),form=e.target.closest('form');row.dataset.dirty='1';
 const status=row.querySelector('[data-exam-card-status]');if(status)status.textContent='Unsaved';
 advanceExamSaveStatus(form);advanceExamLive(form);
}});
// Preserve the dashboard's explicit Term Exam and Friday Test shortcuts.
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-action="dashboard-shortcut"][data-i="26"]');
 if(b&&typeof advanceDashboardAccess==='function'&&advanceDashboardAccess()&&allowed(26)&&['term','friday'].includes(b.dataset.mode))advanceExamOpenMode(b.dataset.mode);
},true);
function advanceExamCanNavigate(){return !advanceExamBusy&&(!document.querySelector('[data-advance-exam-form] [data-dirty="1"], [data-afr-form][data-dirty="1"]')||confirm('Discard unsaved examination marks?'))}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-exam-pick]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(!allowed(26)||!advanceExamCanNavigate())return;const k=b.dataset.examPick,v=b.dataset.examValue;if(advanceExamPick(k,v,current()))render()},true);
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-exam-student-tile],[data-exam-report-move],[data-exam-report-action],[data-exam-picture-zoom]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(!allowed(26)||advanceExamBusy)return;
 if(b.hasAttribute('data-exam-picture-zoom')){const view=b.closest('[data-exam-report-paper]')?.querySelector('[data-exam-picture-id]');if(view){const zoom=view.classList.toggle('exam-picture-zoomed');b.setAttribute('aria-pressed',String(zoom));b.textContent=zoom?'Fit A4':'Zoom +'}return}
 if(b.hasAttribute('data-exam-report-action')){examReportExport(b.dataset.examReportAction).catch(ex=>toast(ex.message));return}
 const x=current(),ctx=advanceExamContext(x);
 const index=b.hasAttribute('data-exam-student-tile')?Number(b.dataset.examStudentTile):ctx.students.findIndex(s=>s.id===advanceExamStudent)+Number(b.dataset.examReportMove);
 if(advanceExamMode==='term'||advanceExamMode==='friday')advanceExamShowCard(b.closest('[data-exam-cards]'),index);
 else if(advanceExamMode==='report')examReportSelect(x,ctx,index);
},true);
document.addEventListener('input',e=>{
 if(!e.target.matches?.('[data-exam-report-search]')||!allowed(26))return;
 const x=current(),ctx=advanceExamContext(x),q=e.target.value.trim().toLowerCase();if(!q)return;
 const j=ctx.students.findIndex(s=>s.name.toLowerCase().includes(q)||String(s.roll)===q||('roll '+s.roll)===q);
 if(j>=0&&ctx.students[j].id!==advanceExamStudent){const value=e.target.value;examReportSelect(x,ctx,j);const next=document.querySelector('[data-exam-report-search]');if(next){next.value=value;next.focus()}}
});
document.addEventListener('change',e=>{
 if(e.target.matches?.('[data-exam-class-select]')){
  if(!advanceExamCanNavigate()){e.target.value=advanceExamClass;return;}
  advanceExamClass=e.target.value;advanceExamStudent='';render();return;
 }
 if(!e.target.matches?.('[data-exam-date]'))return;if(!advanceExamCanNavigate()){e.target.value=advanceExamDate;return}advanceExamDate=e.target.value;render()});
async function advanceExamSubmit(form,submitter){
 if(advanceExamBusy)return;
 const err=form.querySelector('.error'),cards=form.hasAttribute('data-exam-cards'),locked=[];err.textContent='';
 const single=cards&&submitter?.hasAttribute('data-exam-save-card');
 try{
 const selected=single?submitter.closest('[data-exam-row]'):null;
 if(single&&(!selected||selected.closest('form')!==form))throw Error('Reopen this student card.');
 const dirty=[...form.querySelectorAll('[data-exam-row][data-dirty="1"]')].filter(row=>!single||row===selected);
 const x=current();if(!x||!writable(26,x)||WORKSPACE!=='owner')throw Error('Examination edit access required');
 const ctx=advanceExamContext(x);if(x.id!==form.dataset.session||ctx.c?.id!==form.dataset.class||String(advanceExamTerm)!==form.dataset.term||advanceExamMode!==form.dataset.mode||advanceExamDate!==form.dataset.date)throw Error('Selection changed. Reopen the register.');
 if(advanceExamMode==='friday'&&!ctx.dates.includes(advanceExamDate))throw Error('Select a valid Friday.');
 const updates=[];
 for(const row of dirty){
 const st=ctx.students[Number(row.dataset.examRow)],inputs=[...row.querySelectorAll('[data-exam-mark]')];if(!st||(form.hasAttribute('data-exam-cards')&&row.dataset.examStudentId!==st.id)||inputs.length!==ctx.subjects.length)throw Error('Student or subject list changed. Reopen the register.');
 const v=inputs.map(n=>n.value),q=advanceExamStats(v,ctx.subjects.map(s=>s.maximum));const invalid=inputs.findIndex(n=>n.value===''||!n.checkValidity());
 if(!q.complete||invalid!==-1){
  if(form.hasAttribute('data-exam-cards')&&invalid!==-1){advanceExamShowCard(form,Number(row.dataset.examRow));inputs[invalid].focus();}
  throw Error('Enter valid marks for every subject: '+st.name);
 }
 updates.push([st.id,ctx.subjects.map((s,i)=>({subject:s.id,name:s.name,maximum:s.maximum,obtained:Number(v[i])}))]);
 }
 if(!updates.length){toast('No new marks to save.');return;}
 advanceExamBusy=true;
 for(const control of form.elements)if(control.matches('[data-exam-mark],button[type=submit]')&&!control.disabled){control.disabled=true;locked.push(control);}
 const key=advanceExamMode==='term'?'yearResults':'fridayExamResults',before=x[key],next=clone(before||{});
 for(const [id,rows] of updates){if(key==='yearResults'){next[id]??={};next[id][advanceExamTerm]=rows}else{next[advanceExamDate]??={};next[advanceExamDate][id]=rows}}
 x[key]=next;if(!save()){if(before===undefined)delete x[key];else x[key]=before;throw Error('Could not queue marks for cloud save.')}
 await BOOT.flush();
 if(cards){
  for(const row of dirty){delete row.dataset.dirty;const status=row.querySelector('[data-exam-card-status]');if(status)status.textContent='Saved';}
  advanceExamSaveStatus(form);
  if(form.isConnected&&!form.querySelector('[data-dirty="1"]')&&typeof advanceIdleDirty!=='undefined')advanceIdleDirty=false;
 }else render();
 toast(single?'Student marks saved':updates.length+' student card'+(updates.length===1?'':'s')+' saved');
 }catch(ex){err.textContent=ex.message||String(ex);if(cards)toast(err.textContent);}
 finally{advanceExamBusy=false;for(const control of locked)control.disabled=false;}
}
document.addEventListener('submit',e=>{
 const form=e.target;if(!form.matches?.('[data-advance-exam-form]'))return;e.preventDefault();e.stopImmediatePropagation();
 advanceExamSubmit(form,e.submitter);
},true);
'''
s=s.replace(anchor,js+'\n'+anchor,1)
p.write_text(s)
p=Path('academic.css')
p.write_text(p.read_text()+'\n'+"\n.advance-exam{min-width:0}.advance-exam-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px}.advance-exam-classes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin-bottom:10px}.advance-exam-classes button{min-width:0;padding:6px 3px;font-size:12px}.advance-exam-term{border:1px solid #c3a05c;border-radius:10px;margin:8px 0;padding:7px;background:#fffaf0;min-width:0}.advance-exam-term>button{width:100%;text-align:left}.advance-exam-scroll{max-width:100%;overflow:auto;margin:8px 0}.advance-exam-table{border-collapse:separate;border-spacing:0;min-width:100%;width:max-content;font-size:12px;text-align:center}.advance-exam-table th,.advance-exam-table td{padding:6px;border-right:1px solid #d6e1db;border-bottom:1px solid #d6e1db;white-space:nowrap;background:#fff;color:#17362b}.advance-exam-table th{background:#d9eddf;color:#17452f}.advance-exam-table td:nth-child(2){text-align:left;min-width:115px}.advance-exam-table input{width:58px;min-width:58px;padding:6px 3px;text-align:center;direction:ltr}.advance-exam-table td:first-child,.advance-exam-table th:first-child{position:sticky;left:0;z-index:1;min-width:49px}.advance-exam-table td:nth-child(2){position:sticky;left:49px;z-index:1}.advance-exam-table [data-exam-position]{font-weight:800;color:#17683c}.advance-exam-table [data-exam-percent]{font-weight:700}.advance-exam-table input:invalid{border-color:#b42a2a;background:#ffe8e8}.advance-exam h3{font-size:14px;margin:8px 0}\n")
p.write_text(p.read_text()+r'''

/* Friday Test uses the Term Exam card, portrait, grid and result styles. */
.afr-card-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;min-width:0}
.afr-term-info{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin:3px 0 5px;padding:5px;border:1px solid currentColor;border-radius:7px}.afr-term-info>div{display:grid;gap:3px;text-align:center;min-width:0}.afr-term-info>div+div{border-inline-start:1px solid currentColor}.afr-term-info small{font-size:.72rem}.afr-term-info strong{font-size:.9rem;overflow-wrap:anywhere}
.afr-term-mark>span{display:grid;gap:0;line-height:1.05;white-space:nowrap;font-size:.68rem;min-width:0}
.afr-term-mark>span small{font-size:.57rem;line-height:1.05;white-space:nowrap;margin:0}
.afr-term-mark input:disabled{opacity:.75;cursor:not-allowed}
.afr-card-actions button[aria-pressed=true]{outline:2px solid currentColor}
@media print{body:has([data-afr-form]) [data-afr-unlock],body:has([data-afr-form]) [data-afr-save-card]{display:none!important}.afr-student-card{break-inside:avoid}}

.advance-exam-filters{display:grid;gap:5px;margin:6px 0}.advance-exam-filter,.advance-exam-student-nav label{display:grid;gap:2px;min-width:0;margin:0;font-size:.75rem;font-weight:700}
.advance-exam-filters select,.advance-exam-student-nav select{width:100%;min-width:0;text-overflow:ellipsis;font-size:.875rem;min-height:36px}
.advance-exam-term-choices{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px}
.advance-exam-term-choices button{min-width:0;min-height:36px;padding:4px 5px;font-size:.73rem;white-space:normal;overflow-wrap:anywhere;border:1.5px solid #c99d42}
.advance-exam-student-nav{display:block;margin:0 0 5px}.advance-exam-student-nav label{width:100%}
.advance-exam-student-label{display:flex;justify-content:space-between;gap:6px}
.advance-exam [data-exam-cards] .advance-exam-student-nav select{border:3px solid #b38527;border-radius:9px}
.advance-exam-result-card,.advance-exam-mark-grid{min-width:0}.advance-exam [data-exam-cards] [hidden]{display:none!important}
.advance-exam [data-exam-cards] .advance-exam-result-card{--exam-card-fill:#eaf5ff;--exam-head-fill:#d5eafe;border:2px solid #c39a40;border-radius:10px;padding:5px;background:var(--exam-card-fill);margin:0 0 5px}
.advance-exam [data-exam-cards] .advance-exam-result-card[data-exam-tone="pink"]{--exam-card-fill:#fff0f6;--exam-head-fill:#fce1ef}
.advance-exam [data-exam-cards] .advance-exam-result-card[data-exam-tone="green"]{--exam-card-fill:#ebf8eb;--exam-head-fill:#d9efd9}
.advance-exam [data-exam-cards] .advance-exam-result-card header{display:flex;justify-content:space-between;gap:4px;align-items:center;padding:4px 6px;border:1.5px solid #c99d42;border-radius:7px;background:var(--exam-head-fill);color:#17362b}
.advance-exam-result-card header div{min-width:0}.advance-exam-result-card header strong{display:block;font-size:.9rem;overflow-wrap:anywhere}.advance-exam-result-card header span{font-size:.69rem;color:#17362b}
.advance-exam [data-exam-cards] .advance-exam-roll-badge{border:3px solid #b38527;border-radius:7px;padding:2px 5px;color:#513707;background:#fff7df;font-weight:800;white-space:nowrap}
.advance-exam-result-summary{margin:5px 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;text-align:center}.advance-exam-result-summary>div{border:1.5px solid #c99d42;border-radius:6px;background:white;min-width:0;padding:3px 2px;color:#17362b}
.advance-exam-result-summary dt{font-size:.66rem;font-weight:700}.advance-exam-result-summary dd{font-size:.83rem;font-weight:800;margin:0;overflow-wrap:anywhere}
.advance-exam [data-exam-cards] .advance-exam-mark-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px}
.advance-exam [data-exam-cards] .advance-exam-mark-grid label{display:grid;grid-template-rows:1fr auto auto;min-width:0;margin:0;padding:2px 2px 1px;gap:1px;font-size:.71rem;line-height:1.15;font-weight:700;overflow-wrap:anywhere;background:#fff;border:1.5px solid #c99d42;color:#17362b;border-radius:6px}
.advance-exam-subject-name{min-width:0;overflow-wrap:anywhere}.advance-exam-max{text-align:center;font-size:.67rem;white-space:nowrap;font-weight:600}
.advance-exam [data-exam-cards] .advance-exam-mark-grid input{box-sizing:border-box;min-width:0;width:100%;font-size:16px;text-align:center;direction:ltr;min-height:32px;padding:2px 0;margin:0;border:1.5px solid #c99d42;border-radius:5px;appearance:textfield}
.advance-exam-mark-grid input::-webkit-inner-spin-button,.advance-exam-mark-grid input::-webkit-outer-spin-button{appearance:none;margin:0}
.advance-exam [data-exam-cards] .advance-exam-mark-grid input:invalid{border-color:#b42a2a;background:#ffe8e8}
.exam-save-toolbar,.exam-card-savebar{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;margin:4px 0;padding:3px 6px;border-radius:7px;background:#123d37;border:1px solid #88bfb2}.exam-card-savebar{margin:0 0 4px}.exam-save-toolbar small,.exam-card-savebar small{color:#f2fff9!important;font-weight:700;font-size:11px}.exam-save-toolbar button,.exam-card-savebar button{min-height:30px;padding:4px 13px!important;font-size:12px!important;background:#d3ffe8!important;color:#123b2d!important;border:1px solid #84c6a0!important;border-radius:6px;white-space:nowrap}.exam-save-toolbar button:disabled,.exam-card-savebar button:disabled{opacity:.55}.advance-exam-save{width:100%;margin-top:5px}.advance-exam [data-exam-cards] .error:empty{display:none}
@media(min-width:700px){.advance-exam-filters{grid-template-columns:minmax(0,1fr) minmax(0,2fr);align-items:end}.advance-exam [data-exam-cards] .advance-exam-mark-grid label{padding:3px 6px;font-size:.8rem}}

.advance-exam.panel{background:#10191e;color:#eff8fa;border:1px solid #ad8c41;border-radius:14px}
.advance-exam .advance-exam-modes button{background:#101c25;color:#eff8fa;border:1px solid #bc9844}
.advance-exam .advance-exam-modes button.primary{background:linear-gradient(125deg,#ffdd73,#eaae00);color:#201807}
.exam-class-grid,.exam-term-grid,.exam-overview{display:grid;gap:3px;margin:8px 0;min-width:0}
.exam-class-grid{grid-template-columns:repeat(var(--columns),minmax(0,1fr))}
.exam-term-grid{grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
.advance-exam :is(.exam-class-grid,.exam-term-grid) button{min-width:0;padding:5px 1px;white-space:normal;overflow-wrap:anywhere;font-size:clamp(10px,2.8vw,14px);background:#e7f7f4;color:#123e37;border:1px solid #91c8bf;border-radius:7px}
.advance-exam :is(.exam-class-grid,.exam-term-grid) button.primary{background:#006d61;color:white;border-color:#e9c75b}
.exam-overview{grid-template-columns:repeat(4,minmax(0,1fr))}
.exam-overview div{min-width:0;background:#18334c;border-radius:6px;padding:4px;text-align:center}.exam-overview dt{font-size:.67rem}.exam-overview dd{margin:0;overflow-wrap:anywhere}
.advance-exam .advance-exam-term{background:#12222b;color:#f1f6fa}
.advance-exam [data-exam-cards] header.exam-identity{display:grid;grid-template-columns:auto minmax(0,1fr);justify-content:start;background:#101d28;color:white}
.exam-portrait{width:4.5rem;height:4.5rem;display:grid;place-items:center;background:#11375a;border:2px solid #c99d42;border-radius:8px;color:#ffd569;font-size:1.6rem;overflow:hidden}.exam-portrait img{width:100%;height:100%;object-fit:cover}
.exam-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px 4px;align-content:center}.exam-details strong{grid-column:1/-1;color:#ffda77}.exam-details small{font-size:.68rem;line-height:1.12;color:#dbe6eb;overflow-wrap:anywhere}.exam-details b{font-weight:600;color:white}

.exam-term-grid{grid-auto-flow:row;grid-template-columns:repeat(var(--term-columns),minmax(0,1fr))}
.advance-exam .exam-term-grid button{background:#e9e1fa;color:#33235a;border-color:#a690ca}
.advance-exam .exam-term-grid button.primary{background:#573282;color:#fff;border-color:#dcc2ff}
.exam-result-tiles{display:grid;grid-template-columns:repeat(var(--result-columns),minmax(0,1fr));gap:3px;margin:5px 0}
.exam-result-tiles>div,.exam-year-details>div{min-width:0;padding:4px 1px;text-align:center;border-radius:6px;overflow-wrap:anywhere}
.exam-result-tiles>div{display:grid;gap:1px;background:#182633;color:#faf5ea;border:1px solid #b99955;font-size:.72rem}
.exam-result-tiles .exam-annual-tile{background:#73510e;color:white}.exam-result-tiles small{font-size:.64rem}
.exam-year-details{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px;margin:5px 0 0}
.exam-year-details>div{background:#123f50;color:#f4fbff;border:1px solid #65a9b3}
.exam-year-details dt{font-size:.65rem}.exam-year-details dd{margin:1px 0 0;font-size:.78rem;font-weight:700}

.exam-subject-boxes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:6px 0}
.exam-subject-box{min-width:0;padding:4px;background:#fffaf0;color:#133e39;border:1.5px solid #b58b36;border-radius:7px;display:grid;grid-template-rows:auto auto;align-content:start}
.exam-subject-box>strong{font-size:clamp(.67rem,2.7vw,.95rem);overflow-wrap:anywhere;line-height:1.15;min-height:2.3em}.exam-subject-box>small{font-size:.7rem;margin:3px 0}
.exam-term-mark{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:2px;margin:2px 0;font-size:.7rem}
.exam-term-mark output,.exam-term-mark input{display:block;text-align:center;box-sizing:border-box;width:100%;min-width:0;padding:3px 0;border-radius:4px;background:#eef4f5;color:#123b37;font-size:.82rem}
.exam-term-mark input{border:1.5px solid #91701d;font-size:16px;appearance:textfield}.exam-term-mark input::-webkit-inner-spin-button{appearance:none}
.exam-totals-strip,.exam-cumulative{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,125px),1fr));gap:4px;margin:6px 0}
.exam-totals-strip>*{background:#234458;border-radius:6px;color:white;padding:5px;text-align:center;align-content:center}
.exam-cumulative>section{padding:6px;border-radius:8px;background:#16374a;color:white;border:1px solid #527687}.exam-cumulative>.exam-annual-tile{background:#473919;border-color:#c9a346}
.exam-cumulative strong{color:#ffe098}.exam-cumulative dl{margin:4px 0 0}.exam-cumulative dl div{display:flex;justify-content:space-between;gap:4px;font-size:.72rem}.exam-cumulative dd{margin:0;font-weight:bold}


.advance-exam .advance-exam-modes{grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
html body #root .advance-exam .advance-exam-modes button{font-size:clamp(11px,3.1vw,15px);font-weight:800;padding:10px 2px;min-width:0;min-height:54px;line-height:1.15;white-space:normal;color:white!important;border:2px solid #d4b16c!important;border-radius:11px;box-shadow:0 3px 0 #94703c}
html body #root .advance-exam [data-exam-value="term"][data-exam-pick="mode"]{background:#80581c!important}
html body #root .advance-exam [data-exam-value="friday"][data-exam-pick="mode"]{background:#1b518a!important}
html body #root .advance-exam [data-exam-value="friday-class-result"][data-exam-pick="mode"]{background:#1b6577!important}
html body #root .advance-exam [data-exam-value="report"][data-exam-pick="mode"]{background:#106344!important}
html body #root .advance-exam [data-exam-value="class-result"][data-exam-pick="mode"]{background:#654284!important}
html body #root .advance-exam .advance-exam-modes button.primary{outline:2px solid #ffd57a;outline-offset:1px;background:#ffd487!important;color:#211609!important}
html body #root .advance-exam .exam-class-grid{grid-template-columns:repeat(6,minmax(0,1fr));background:#152f49;padding:4px;border-radius:8px}
html body #root .advance-exam .exam-class-grid button{background:#244d74!important;color:#eff8ff!important;border-color:#779bbd!important;font-size:clamp(10px,2.6vw,12px);font-weight:600;min-height:29px;padding:4px 1px;border-radius:5px}
html body #root .advance-exam .exam-class-grid button.primary{background:#a4dbff!important;color:#142d43!important}
html body #root .advance-exam .exam-term-grid{background:#3c2655;padding:4px;border-radius:8px}
html body #root .advance-exam .exam-term-grid button{background:#5e3c83!important;color:#fff!important;font-size:clamp(10px,2.9vw,13px);font-weight:700;min-height:38px;padding:6px 1px;border-radius:8px}
html body #root .advance-exam .exam-term-grid button.primary{background:#e1bbff!important;color:#301840!important}
html body #root .advance-exam .exam-overview{background:#17354a;border:2px solid #c9a356;border-radius:10px;gap:0;padding:7px 1px}
html body #root .advance-exam .exam-overview>div{background:transparent!important;border-radius:0;padding:4px 1px}
html body #root .advance-exam .exam-overview>div+div{border-inline-start:1px solid #c9a356}
.exam-student-tiles{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin:7px 0}
html body #root .advance-exam .exam-student-tiles button{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;padding:4px 1px;background:#172c40!important;color:#fff!important;border:1px solid #c6a36c!important;border-radius:7px;overflow:hidden}
html body #root .advance-exam .exam-student-tiles button[aria-pressed="true"]{border:2px solid #ffcf73!important;background:#285477!important}
.exam-tile-photo{display:grid;place-items:center;width:100%;aspect-ratio:1;max-width:52px;border-radius:5px;background:#d3e8f9;color:#1b3554;overflow:hidden}
.exam-tile-photo img{width:100%;height:100%;object-fit:cover}
.exam-student-tiles strong,.exam-student-tiles small{font-size:10px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#fff!important}
html body #root .advance-exam [data-exam-cards] header.exam-identity{grid-template-columns:auto minmax(0,1fr) auto}.advance-exam-roll-badge{text-align:center}.advance-exam-roll-badge strong{font-size:1.3rem!important;color:#513707!important}.exam-card-stack{display:flex;flex-direction:column;gap:7px}.exam-card-stack [data-selected]{order:-1}
.exam-report-controls,.exam-report-actions{display:flex;gap:5px;margin:8px 0}.exam-report-controls input{flex:1;min-width:0}.exam-report-actions button{flex:1;min-width:0;font-size:12px}
html body #root .advance-exam .exam-report-actions button{background:#176444!important;color:white!important;border:1px solid #bd9c60!important}
html body #root .advance-exam .exam-paper{background:#fffdf8!important;color:#202020!important}
.exam-picture-view{display:grid;gap:8px;width:100%;max-width:794px;margin:0 auto;min-width:0}
html body #root .advance-exam .exam-a4-picture{display:block!important;width:100%!important;height:auto!important;max-width:100%;max-height:none!important;aspect-ratio:210/297;object-fit:contain;border:0!important;border-radius:2px;box-shadow:0 4px 16px #0006;background:#fffdf8}
.exam-picture-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0;color:inherit}.exam-picture-toolbar button{min-height:33px;padding:5px 12px}.exam-picture-view.exam-picture-zoomed{display:block;overflow:auto;max-width:100%;overscroll-behavior:contain}html body #root .advance-exam .exam-picture-view.exam-picture-zoomed .exam-a4-picture{width:1240px!important;max-width:none!important}


/* Compact fixed-column ledger: all subjects and summaries in a single row.
   Column proportions match the approved 12-subject preview, with a font
   that scales to the panel width rather than requiring horizontal scrolling. */
.advance-exam:has(.exam-class-result-frame){padding:4px;min-width:0}
.advance-exam:has(.exam-class-result-frame) :is(.exam-class-grid,.exam-term-grid){margin:4px 0;gap:2px;padding:2px}
.exam-class-result-heading{font-weight:800;text-align:center;padding:3px;margin:3px 0!important;border:1px solid #c8a35a;border-radius:4px;color:#fff;background:#193b57}
.exam-class-result-frame{width:100%;min-width:0;max-width:100%;border:1px solid #c8a35a;border-radius:4px;box-sizing:border-box;container:class-result / inline-size}
.exam-class-result-table{border-collapse:collapse;table-layout:fixed;width:100%;max-width:100%;min-width:0;text-align:center;font-size:9px;font-size:clamp(4px,calc(100cqw * var(--class-result-font-scale)),12px);direction:ltr;font-variant-numeric:tabular-nums;margin:0}
html body #root .advance-exam .exam-class-result-table :is(th,td){box-sizing:border-box;min-width:0;max-width:none;padding:2px .25px;white-space:nowrap;overflow-wrap:normal;line-height:1.12;vertical-align:middle}
html body #root .advance-exam .exam-class-result-table thead th{background:#193b57!important;color:#fff!important;border-bottom:1px solid #c8a35a;border-right:.5px solid #b7a78c;font-size:.85em;font-weight:700}
html body #root .advance-exam .exam-class-result-table thead small{display:block;color:#ffe0a0!important;font-size:1em;margin-top:1px;white-space:nowrap;line-height:1.05}
html body #root .advance-exam .exam-class-result-table tbody :is(td,th){background:#e5f2ff!important;color:#152d42!important;border-bottom:.5px solid #cdbb90;border-right:.5px solid #cdbb90;font-weight:600;font-size:inherit}
html body #root .advance-exam .exam-class-result-table tbody tr:nth-child(even) :is(td,th){background:#ffedf4!important;color:#152d42!important}
html body #root .advance-exam .exam-class-result-table tbody .class-result-name{padding-inline:1px;text-align:left}
.exam-class-result-table .class-result-name bdi{display:block;width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.exam-class-result-table .class-result-value{font-size:calc(1em * var(--value-fit,1));white-space:nowrap}
html body #root .advance-exam .exam-class-result-table tbody :is(.class-result-obt,.class-result-percent,.class-result-grade,.class-result-position){color:#152d42!important;font-weight:800}
.exam-class-result-table abbr{text-decoration:none}
.class-result-note{font-size:10px;margin:3px 0!important}
.exam-picture-loading{aspect-ratio:210/297;display:grid;place-items:center;background:#fffdf8;color:#5a4525;border:1px solid #c8a35a;border-radius:2px;text-align:center}
html body #root .advance-exam .exam-paper :is(td,h2,h3,footer,.exam-paper-profile){color:#202020!important}
html body #root .advance-exam .exam-paper th{color:white!important;background:#29333b!important}
.exam-paper{background:#fffdf8;color:#202020;border:2px solid #c8a35a;border-radius:7px;padding:10px;font:12px Arial,sans-serif;box-sizing:border-box}.exam-paper *{box-sizing:border-box}.exam-letterhead{background:#15202b;color:#ffe0a0;border-bottom:3px solid #c8a35a;padding:12px;text-align:center}.exam-letterhead strong{display:block;font: bold 18px Georgia,serif}.exam-letterhead small{color:#ffe0a0}.exam-paper h2{text-align:center;color:#6e521e;font-size:15px;margin:9px 0}.exam-paper-profile{display:flex;align-items:center;gap:9px;border:1px solid #d7bd8b;padding:7px;background:#faf2e2}.exam-paper-profile img{width:1in;height:1.5in;object-fit:cover;border:1px solid #a78342;border-radius:4px}.exam-paper h3{color:#77561e;font-size:12px;margin:12px 0 4px;border-bottom:1px solid #bca064;padding-bottom:3px}.exam-paper table{width:100%;border-collapse:collapse;table-layout:fixed;text-align:center;font-size:10px}.exam-paper th{background:#29333b;color:#fff;padding:5px 2px}.exam-paper td{padding:5px 2px;border-bottom:1px solid #e2d8c3;overflow-wrap:anywhere;color:#202020}.exam-paper tr:nth-child(even) td{background:#f6f0e5}.exam-paper th:first-child,.exam-paper td:first-child{text-align:left;width:27%}.exam-paper footer{border-top:1px solid #c8a35a;margin-top:18px;padding-top:8px;display:flex;justify-content:space-between;color:#6e521e}
''')
PY
node --check app.js
node --check academic.js
node <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const s=fs.readFileSync('academic.js','utf8');
const a=s.indexOf('function advanceExamStats('),b=s.indexOf('function advanceExamContext(',a);
assert(a>=0&&b>a);
const c={};vm.createContext(c);vm.runInContext(s.slice(a,b),c);
const q=c.advanceExamStats(['45','48','47'],[50,50,50]);
assert.equal(q.total,150);assert.equal(q.obtained,140);assert.equal(q.complete,true);
assert.equal(c.advanceExamStats(['','48','47'],[50,50,50]).complete,false);
assert.equal(c.advanceExamStats(['51','48','47'],[50,50,50]).complete,false);
assert.equal(JSON.stringify(c.advanceExamRanks([q,q,c.advanceExamStats(['40','40','40'],[50,50,50])])), '[1,1,3]');

const begin=s.indexOf("let advanceExamMode=");
const end=s.indexOf("const prevPage=page;",begin);
assert.ok(begin>=0&&end>begin);
const members=Object.fromEntries(Array.from({length:40},(_,i)=>['test-'+i,{classId:'class-test',roll:i+1,profile:{name:'Test student '+(i+1)}}]));
const subjects=Array.from({length:12},(_,i)=>({id:'s'+i,name:'Subject '+(i+1),marks:100}));
const fixture={id:'exam-test',classes:[{id:'class-test',name:'Class Test',subjects}],terms:Array.from({length:3},()=>({start:'2026-01-01',end:'2026-02-01'})),familyEnrollments:members};
const sandbox=vm.createContext({window:{},registry:{students:{},parents:{}},document:{addEventListener(){}},WORKSPACE:'owner',
 current:()=>fixture,allowed:()=>true,writable:()=>true,picker:()=>'',days:()=>['2026-01-02'],
 esc:v=>String(v??''),opt:(id,name,active)=>'<option value="'+id+'" '+(id===active?'selected':'')+'>'+name+'</option>'});
vm.runInContext(s.slice(begin,end),sandbox);
vm.runInContext("advanceExamContext(current());advanceExamPick('mode','term',current());advanceExamPick('term','0',current());advanceExamPick('class','class-test',current())",sandbox);
for(let term=0;term<3;term++){
 vm.runInContext('advanceExamTerm='+term,sandbox);
 const html=sandbox.window.AdvanceExamPage();
 assert.match(html,new RegExp('data-term="'+term+'"'));
 assert.equal((html.match(/data-exam-row=/g)||[]).length,40);
 assert.equal((html.match(/class="exam-subject-boxes"/g)||[]).length,40);
 assert.equal((html.match(/data-exam-mark /g)||[]).length,480);
 assert.equal((html.match(/data-exam-save-card=/g)||[]).length,40);
 assert.equal((html.match(/data-exam-save-all>/g)||[]).length,1);
 assert.ok(html.includes('form="advance-exam-term-form"'));
 assert.ok(html.indexOf('exam-class-grid')<html.indexOf('data-exam-save-all'));
 assert.ok(html.indexOf('data-exam-save-all')<html.indexOf('data-exam-save-card'));
 assert.ok(html.indexOf('data-exam-save-card')<html.indexOf('data-exam-mark '));
 assert.ok(!html.includes('data-exam-card-action'));
 for(const [index,color] of ['blue','pink','green','pink'].entries())assert.ok(html.includes('data-exam-tone="'+color+'" data-exam-row="'+index+'"'));
 assert.equal((html.match(/data-exam-row=[^>]* hidden>/g)||[]).length,0);
 assert.equal((html.match(/data-exam-student-tile=/g)||[]).length,40);
 assert.ok(!html.includes('data-exam-student-select'));
 assert.ok(!html.includes('advance-exam-scroll'));
}
sandbox.writable=()=>false;
assert.ok(!sandbox.window.AdvanceExamPage().includes('data-exam-save-card'));
assert.ok(!sandbox.window.AdvanceExamPage().includes('data-exam-save-all'));
sandbox.writable=()=>true;
vm.runInContext("advanceExamMode='friday'",sandbox);
assert.ok(sandbox.window.AdvanceExamPage().includes('data-afr-form'));

sandbox.registry={students:{},parents:{}};
for(const count of [3,4,5,8]){
 fixture.terms=Array.from({length:count},()=>({start:'2026-01-01',end:'2026-02-01'}));
 fixture.yearResults={'test-0':Object.fromEntries(fixture.terms.map((_,i)=>[i,subjects.map(sub=>({subject:sub.id,maximum:100,obtained:i===count-1?75:90}))]))};
 vm.runInContext("advanceExamMode='term';advanceExamTerm="+(count-1),sandbox);
 const html=sandbox.window.AdvanceExamPage();
 assert.equal((html.match(/class="exam-subject-box"/g)||[]).length,40*subjects.length);
 assert.equal((html.match(/class="exam-term-mark"/g)||[]).length,40*subjects.length*count);
 assert.ok(html.includes('--term-columns:'+Math.min(4,count)));
 assert.equal((html.match(/class="exam-summary-row exam-summary-head"/g)||[]).length,40);
 assert.equal((html.match(/class="exam-term-tile"/g)||[]).length,40*count);
 assert.equal((html.match(/class="exam-overall-tile"/g)||[]).length,40);
 assert.equal((html.match(/data-exam-summary-type="term"/g)||[]).length,40*count);
 assert.equal((html.match(/data-exam-summary-type="subtotal"/g)||[]).length,40*(count-2));
 assert.ok(!html.includes('Annual Result'));
 assert.ok(!html.includes('Term totals'));
 assert.ok(html.includes('<span role="cell" dir="ltr">'+((count-1)*1080+900)+'</span>'));
 assert.ok(html.includes('<span role="cell" dir="ltr">A</span>'));
 assert.ok(html.includes('<span role="cell" dir="ltr">1</span>'));
 assert.ok(html.includes('<span role="cell" dir="ltr">—</span>'));
}
const result=vm.runInContext(`(()=>{
 advanceExamTerm=3;
 const scores=[[142,152,159,165],[145,140,165,168]];
 const source={yearResults:Object.fromEntries(scores.map((seq,j)=>[String(j),seq.map(n=>[{subject:'all',obtained:n,maximum:175}])]))};
 const ctx={terms:[1,2,3,4],subjects:[{id:'all',maximum:175}],students:[{id:'0'},{id:'1'}]};
 return advanceExamReport(source,ctx,scores.map(seq=>advanceExamStats([seq[3]],[175])));
})()`,sandbox);
assert.deepEqual(Array.from(result.cumulative[0],q=>q.obtained),[142,294,453,618]);
assert.deepEqual(Array.from(result.ranks,r=>r[0]),[2,1,1,1]);
assert.deepEqual(Array.from(result.termRanks,r=>r[0]),[2,1,2,2]);
assert.equal(result.cumulative[0][3].percent.toFixed(2),'88.29');
(async()=>{
 fixture.yearResults={};
 vm.runInContext("advanceExamMode='term';advanceExamTerm=0;advanceExamContext(current())",sandbox);
 let writes=0,flushes=0,shouldFail=false;
 sandbox.save=()=>{writes++;return true};sandbox.clone=v=>JSON.parse(JSON.stringify(v));
 sandbox.BOOT={flush:async()=>{flushes++;if(shouldFail)throw Error('offline')}};
 sandbox.toast=()=>{};sandbox.render=()=>{throw Error('Must preserve other inputs')};
 const err={textContent:''},count={textContent:''};
 const rows=[0,1].map(i=>{
  const inputs=subjects.map(()=>({value:i?'':'75',disabled:false,checkValidity:()=>true,focus(){},matches:()=>true}));
  const status={textContent:'Unsaved'};
  return {dataset:{examRow:String(i),examStudentId:'test-'+i,dirty:'1'},inputs,status,
   querySelector:()=>status,querySelectorAll:()=>inputs,toggleAttribute(){},closest:()=>form};
 });
 const form={dataset:{session:fixture.id,class:'class-test',mode:'term',term:'0',date:vm.runInContext('advanceExamDate',sandbox)},
  hasAttribute:()=>true,isConnected:true,elements:rows.flatMap(r=>r.inputs),
  querySelector:q=>q==='.error'?err:rows.find(r=>r.dataset.dirty==='1'),
  querySelectorAll:q=>q.includes('data-dirty')?rows.filter(r=>r.dataset.dirty==='1'):q.includes('data-exam-student-tile')?[]:rows,
  closest:()=>({querySelector:()=>count})};
 const single={hasAttribute:()=>true,closest:()=>rows[0]},all={hasAttribute:()=>false};
 await sandbox.advanceExamSubmit(form,single);
 assert.equal(writes,1);assert.equal(flushes,1);assert.equal(fixture.yearResults['test-0'][0][0].obtained,75);
 assert.equal(fixture.yearResults['test-1'],undefined);assert.equal(rows[0].dataset.dirty,undefined);
 assert.equal(rows[1].dataset.dirty,'1');assert.equal(rows[1].inputs[0].value,'');assert.equal(count.textContent,'1 unsaved card');
 await sandbox.advanceExamSubmit(form,all);assert.equal(writes,1);assert.match(err.textContent,/Enter valid marks/);
 rows[1].inputs.forEach(i=>i.value='89');
 shouldFail=true;await sandbox.advanceExamSubmit(form,all);assert.equal(rows[1].dataset.dirty,'1');assert.equal(err.textContent,'offline');
 shouldFail=false;await sandbox.advanceExamSubmit(form,all);assert.equal(writes,3);assert.equal(flushes,3);
 assert.equal(rows[1].dataset.dirty,undefined);assert.equal(rows[1].status.textContent,'Saved');assert.equal(count.textContent,'No unsaved cards');
 assert.equal(fixture.yearResults['test-1'][0][0].obtained,89);
 assert.ok(form.elements.every(n=>!n.disabled));
 await sandbox.advanceExamSubmit(form,all);assert.equal(writes,3);
})().catch(e=>{console.error(e);process.exitCode=1});
JS

node <<'JS'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('academic.js','utf8'),a=src.indexOf("let advanceExamMode="),b=src.indexOf("const prevPage=page;",a);
const fixture={id:'demo',name:'2026',classes:[{id:'c',name:'Nursery',subjects:[{id:'s',name:'English',marks:50}]}],terms:[{start:'2026-01-01',end:'2026-03-31'},{start:'2026-04-01',end:'2026-06-30'},{start:'2026-07-01',end:'2026-12-31'}],familyEnrollments:{A:{classId:'c',roll:1,profile:{name:'Ahad'}},B:{classId:'c',roll:2,profile:{name:'Second'}}},yearResults:{A:{0:[{subject:'s',obtained:45,maximum:50}],1:[{subject:'s',obtained:40,maximum:50}],2:[{subject:'s',obtained:50,maximum:50}]}},fridayExamResults:{'2026-01-02':{A:[{subject:'s',obtained:45,maximum:50}]}}};
const c=vm.createContext({window:{},registry:{students:{},parents:{}},document:{addEventListener(){}},WORKSPACE:'owner',current:()=>fixture,allowed:()=>true,writable:()=>true,picker:()=>'',days:()=>[],esc:v=>String(v??'')});
vm.runInContext(src.slice(a,b),c);
// Verify every stage with explicit navigation for all four main modes.
const state=()=>c.window.AdvanceExamPage();
const pick=(kind,value)=>vm.runInContext('advanceExamPick('+JSON.stringify(kind)+','+JSON.stringify(value)+',current())',c);
assert.equal((state().match(/data-exam-pick="mode"/g)||[]).length,5);
assert.ok(!state().includes('exam-term-grid'));assert.ok(!state().includes('exam-class-grid'));assert.ok(!state().includes('exam-overview'));
assert.equal(pick('class','c'),false);assert.equal(pick('term','0'),false);
for(const mode of ['term','friday','friday-class-result','report','class-result']){
 assert.equal(pick('mode',mode),true);let step=state();
 assert.ok(step.includes('exam-term-grid'));assert.ok(!step.includes('exam-class-grid'));assert.ok(!step.includes('exam-overview'));
 assert.equal(pick('term','99'),false);assert.equal(pick('term','0'),true);step=state();
 assert.ok(step.indexOf('exam-term-grid')<step.indexOf('exam-class-grid'));assert.ok(!step.includes('exam-overview'));assert.ok(!step.includes('data-class-result-row'));assert.ok(!step.includes('data-exam-mark'));
 assert.equal(pick('class','invalid'),false);assert.equal(pick('class','c'),true);step=state();
 assert.ok(step.includes('exam-class-grid'));assert.ok(step.includes(['class-result','friday-class-result'].includes(mode)?'data-class-result-row':mode==='report'?'A4 Result Card picture view':'exam-overview'));
 assert.equal(pick('term','1'),true);assert.equal(state().includes('exam-overview'),mode==='friday');assert.equal(state().includes('data-class-result-row'),mode==='friday-class-result');
}
pick('mode','report');pick('term','0');pick('class','c');
const html=c.window.AdvanceExamPage();
assert.match(html,/A4 Result Card picture view/);assert.match(html,/Download PDF/);const model=vm.runInContext('examReportModel(current(),advanceExamContext(current()),0)',c);assert.equal(model.sections[0].rows[0][3],'90.00%');assert.equal(model.sections[0].rows[1][2],45);assert.match(model.sections[2].title,/Friday Test/);
assert.ok(html.indexOf('exam-term-grid')<html.indexOf('exam-class-grid'));
fixture.terms.push({start:'2027-01-01',end:'2027-03-31'});
fixture.yearResults.A[3]=[{subject:'s',obtained:0,maximum:50}];
for(const [i,expected] of [45,85,135,135].entries()){
 vm.runInContext('advanceExamTerm='+i,c);
 const report=vm.runInContext('examReportModel(current(),advanceExamContext(current()),0)',c);
 assert.equal(report.sections[0].rows.length,i+2);
 assert.equal(report.sections[0].rows.at(-1)[0],'Overall Result');
 assert.equal(report.sections[0].rows.at(-1)[1],(i+1)*50);
 assert.equal(report.sections[0].rows.at(-1)[2],expected);
 assert.equal(report.sections[0].rows.at(-1)[3],(expected/((i+1)*50)*100).toFixed(2)+'%');
 assert.equal(report.sections[0].rows.at(-1)[5],1);
 assert.deepEqual(Array.from(report.sections[1].head),['Subject',...Array.from({length:i+1},(_,t)=>'T'+(t+1)),'Total']);
 assert.equal(report.sections[1].rows[0].at(-1),expected+' / '+(i+1)*50);
 assert.equal(report.sections[1].rows.at(-1).at(-1),expected+' / '+(i+1)*50);
 assert.equal(report.sections[1].rows[0].length,report.sections[1].head.length);
}
assert.equal(vm.runInContext('examReportModel(current(),advanceExamContext(current()),0).sections[1].rows[0][4]',c),'0 / 50');
// Class results are deliberately single-term, unlike cumulative individual cards.
fixture.classes[0].subjects.push({id:'m',name:'Math',marks:100});
fixture.classes.push({id:'other',name:'Other class',subjects:[{id:'s',name:'English',marks:50}]});
fixture.familyEnrollments.C={classId:'c',roll:3,profile:{name:'Third'}};
fixture.familyEnrollments.D={classId:'other',roll:1,profile:{name:'Other pupil'}};
fixture.familyEnrollments.E={classId:'c',roll:4,profile:{name:'Fourth'}};
fixture.yearResults.B={};
fixture.yearResults.C={};
for(let i=0;i<4;i++){
 fixture.yearResults.A[i].push({subject:'m',obtained:80+i*5,maximum:100});
 fixture.yearResults.B[i]=[{subject:'s',obtained:40,maximum:50},{subject:'m',obtained:90,maximum:100}];
 fixture.yearResults.C[i]=[{subject:'s',obtained:40,maximum:50},{subject:'m',obtained:90,maximum:100}];
}
fixture.yearResults.E={0:[{subject:'s',obtained:0,maximum:50}]};
vm.runInContext("advanceExamMode='class-result'",c);
for(let i=0;i<4;i++){
 vm.runInContext('advanceExamTerm='+i,c);
 const sheet=vm.runInContext('examClassResultModel(current(),advanceExamContext(current()))',c);
 assert.equal(sheet.rows.length,4);
 assert.deepEqual(Array.from(sheet.maximumLabels),['50','100']);
 assert.equal(sheet.totalMaximumLabel,'150');
 assert.equal(sheet.rows[0].stats.obtained,[125,125,140,95][i]);
 assert.equal(sheet.rows[0].stats.percent,[125,125,140,95][i]/150*100);
 assert.equal(sheet.rows[1].position,i===2?2:1);
 assert.equal(sheet.rows[2].position,sheet.rows[1].position);
 assert.equal(sheet.rows[3].position,null);
 assert.equal(sheet.rows[3].stats.complete,false);
 if(i===0)assert.deepEqual(Array.from(sheet.rows[3].marks),[0,'']);
 const page=c.window.AdvanceExamPage();
 assert.match(page,/data-exam-value="class-result"/);
 assert.match(page,/Class Result/);
 assert.match(page,/title="English">ENG<\/abbr><small>50<\/small>/);
 assert.match(page,/title="Math">MAT<\/abbr><small>100<\/small>/);
 assert.match(page,/title="Obtained Total">TOT<\/abbr><small>150<\/small>/);
 assert.match(page,/title="Percentage">%<\/abbr>/);
 assert.match(page,/title="Grade">GR<\/abbr>/);
 assert.match(page,/title="Position">POS<\/abbr>/);
 assert.equal((page.match(/data-class-result-row/g)||[]).length,4);
 assert.ok(!page.includes('Other pupil'));
 assert.ok(!page.includes('data-exam-mark'));
 assert.ok(!page.includes('exam-class-result-scroll'));
 assert.ok(!page.includes('exam-overview'));
 assert.ok(page.indexOf('exam-term-grid')<page.indexOf('exam-class-grid'));
}
// Historic maximums can differ from today's class setup without changing saved grades.
fixture.yearResults.A[3][0].maximum=60;
const historical=vm.runInContext('examClassResultModel(current(),advanceExamContext(current()))',c);
assert.equal(historical.maximumLabels[0],'50–60');
assert.equal(historical.totalMaximumLabel,'150–160');
assert.equal(historical.rows[0].stats.total,160);
const before=JSON.stringify(fixture.yearResults);
c.window.AdvanceExamPage();
assert.equal(JSON.stringify(fixture.yearResults),before);
fixture.id='next-session';assert.ok(!state().includes('exam-term-grid'));assert.ok(!state().includes('exam-class-grid'));
fixture.id='demo';state();pick('mode','report');pick('term','3');pick('class','c');
vm.runInContext("advanceExamMode='report'",c);
const incomplete=vm.runInContext('examReportModel(current(),advanceExamContext(current()),3)',c);
assert.equal(incomplete.sections[0].rows.at(-1)[3],'—');
assert.equal(incomplete.sections[1].rows[0].at(-1),'— / 200');
JS

node <<'JS'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('academic.js','utf8'),a=src.indexOf("let advanceExamMode="),b=src.indexOf("const prevPage=page;",a);
const drawn=[],rects=[];const g={fillRect(){},strokeRect(x,y,w,h){rects.push([x,y,w,h])},fillText(v,x,y){drawn.push([v,y,this.font])},beginPath(){},moveTo(){},lineTo(){},stroke(){}};
const doc={addEventListener(){},createElement(){return {getContext:()=>g,toDataURL:()=> 'data:image/jpeg;base64,AA=='}}};
const c=vm.createContext({window:{},document:doc,esc:v=>String(v??''),Blob,TextEncoder,Uint8Array,atob});
vm.runInContext(src.slice(a,b),c);
(async()=>{const m={school:'TOSS',session:'2026',term:'First Term',className:'Nursery',name:'Test student',father:'Test father',roll:1,sections:[
 {title:'Examination Results',head:['Term','Marks'],rows:Array.from({length:9},(_,i)=>['Term '+i,50])},
 {title:'Subject-wise Marks',head:['Subject','T1','T2','T3','T4'],rows:Array.from({length:12},(_,i)=>['Subject '+i,50,40,45,50])},
 {title:'Friday Test',head:['Date','Marks'],rows:Array.from({length:52},(_,i)=>['Friday '+i,50])},
 {title:'Attendance',head:['Present','Absent'],rows:[[100,2]]},
 {title:'Student Fee Rates',head:['Fee Head','Amount'],rows:Array.from({length:7},(_,i)=>['Fee '+i,1000])},
 {title:'Shared Family Ledger',head:['Month','Previous','Total','Paid','Balance'],rows:[['December',10,20,10,10]]}
 ]};
const pages=await c.examRenderPages(m);assert.equal(pages.length,1);assert.ok(pages.every(p=>p.width===1240&&p.height===1754));const pictures=c.examPictureImages(pages,m);assert.equal((pictures.match(/class="exam-a4-picture"/g)||[]).length,1);
assert.ok(rects.some(([, ,w,h])=>w===150&&h===225));assert.ok(drawn.some(([v])=>v==='Father Name: Test father'));for(let i=0;i<52;i++)assert.ok(drawn.some(([v])=>v==='Friday '+i));for(let i=0;i<12;i++)assert.ok(drawn.some(([v])=>v==='Subject '+i));for(let i=0;i<7;i++)assert.ok(drawn.some(([v])=>v==='Fee '+i));assert.ok(drawn.every(([,y])=>y>=0&&y<1754));
drawn.length=0;const normal={...m,sections:m.sections.map((s,i)=>({...s,rows:s.rows.slice(0,[4,8,8,1,7,1][i])}))};await c.examRenderPages(normal);assert.ok(drawn.some(([v,,f])=>v==='Subject 0'&&Number(f.match(/([\d.]+)px/)[1])>21));
const pdf=await c.examPdf(m);assert.equal(pdf.type,'application/pdf');const data=await pdf.text();assert.match(data,/MediaBox \[0 0 595.28 841.89\]/);assert.match(data,/\/Count 1\b/);})().catch(e=>{console.error(e);process.exitCode=1});
JS


node <<'JS'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('academic.js','utf8'),a=src.indexOf("let advanceExamMode="),b=src.indexOf("const prevPage=page;",a);
const fixture={id:'master-school-session',name:'2026',classes:[{id:'c',name:'Nursery',subjects:[]}],terms:[{start:'2026-01-01',end:'2026-03-31'},{start:'2026-04-01',end:'2026-06-30'}],familyEnrollments:{A:{classId:'c',roll:1,profile:{name:'First'}},B:{classId:'c',roll:2,profile:{name:'Second'}}},calendarTests:[{id:'f',name:'Friday Test'},{id:'t',name:'Talent Test'}],events:[{testId:'f',start:'2026-01-02'},{testId:'f',start:'2026-01-09'},{testId:'f',start:'2026-01-16'},{testId:'t',start:'2026-01-23'},{testId:'f',start:'2026-04-03'}],fridayExamResults:{'2026-01-02':{B:[{subject:'math',obtained:45,maximum:50}]}}};
const c=vm.createContext({window:{},registry:{students:{},parents:{}},document:{addEventListener(){}},WORKSPACE:'owner',current:()=>fixture,allowed:()=>true,writable:()=>true,owner:()=>true,picker:()=>'',days:()=>[],esc:v=>String(v??'')});
vm.runInContext(src.slice(a,b),c);const run=s=>vm.runInContext(s,c),json=v=>JSON.parse(JSON.stringify(v));
assert.deepEqual(json(run('afrDates(current(),current().terms[0])')),['2026-01-02','2026-01-09','2026-01-16']);
assert.equal(run("afrSaved(current(),'B','2026-01-02').value"),90);
assert.equal(run("afrGrade(75)"),'B+');assert.equal(run("afrGrade(65)"),'C+');
assert.equal(run("afrMetric({'a':0,'b':80},['a','b']).percentage"),40);
assert.equal(run("afrMetric({'a':0},['a','b']).complete"),false);
const pending=run("afrApply(current(),'A',afrDates(current(),current().terms[0]),{'2026-01-09':'80','2026-01-16':'95'},false,'2026-01-09')");
assert.equal(pending['2026-01-02'].absent,true);assert.equal(pending['2026-01-02'].obtained,0);assert.equal(pending['2026-01-09'].obtained,80);assert.equal(pending['2026-01-16'],undefined);
assert.equal(Object.keys(run("afrApply(current(),'B',['2026-01-02'],{'2026-01-02':'70'},false,'2026-01-09')")).length,0);
assert.equal(run("afrApply(current(),'B',['2026-01-02'],{'2026-01-02':'70'},true,'2026-01-09')['2026-01-02'].obtained"),70);
assert.throws(()=>run("afrApply(current(),'A',['2026-01-02'],{'2026-01-02':'101'},false,'2026-01-09')"),/between 0 and 100/);
assert.deepEqual(json(run("afrRanks([afrMetric({a:90},['a']),afrMetric({a:90},['a']),afrMetric({a:70},['a']),afrMetric({},['a'])])")),{0:1,1:1,2:2});
c.window.AdvanceExamPage();run("advanceExamPick('mode','friday',current());advanceExamPick('term','0',current());advanceExamPick('class','c',current())");
let html=c.window.AdvanceExamPage();assert.equal((html.match(/data-afr-student=/g)||[]).length,2);assert.equal((html.match(/data-afr-mark /g)||[]).length,6);assert.equal((html.match(/class="exam-subject-box afr-test-box"/g)||[]).length,6);assert.equal((html.match(/class="exam-cumulative"/g)||[]).length,2);assert.equal((html.match(/data-afr-save-card=/g)||[]).length,2);assert.match(html,/Unfreeze/);assert.match(html,/Overall Result/);assert.doesNotMatch(html,/Export Excel|Save All|data-afr-export/);assert.match(html,/2026-04-03/);assert.doesNotMatch(html,/2026-01-23/);
assert.match(html,/data-student="B" data-term="0" data-date="2026-01-02"[^>]*value="90" disabled/);
c.owner=()=>false;assert.doesNotMatch(c.window.AdvanceExamPage(),/data-afr-unlock=/);
c.writable=()=>false;assert.doesNotMatch(c.window.AdvanceExamPage(),/type="submit" class="primary"/);
assert.equal(fixture.fridayExamResults['2026-01-02'].B[0].obtained,45,'Legacy result must not be changed by rendering');
JS


node <<'JS'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('academic.js','utf8'),a=src.indexOf('function afrFridayName('),b=src.indexOf('function afrGrade(',a);
const c=vm.createContext({advanceCalendarEvents:x=>x.renderedCalendar||[]});vm.runInContext(src.slice(a,b),c);
const j=v=>JSON.parse(JSON.stringify(v)),run=(x,i)=>j(c.afrDates(x,c.afrTerms(x)[i]));
const x={terms:[{start:'2026-01-01',end:'2026-01-31'},{start:'2026-02-01',end:'2026-02-28'},{start:'2026-03-01',end:'2026-03-31'}],wizardSettings:{step4:{terms:[{start:'2026-01-01',end:'2026-01-15'},{start:'2026-01-16',end:'2026-02-28'},{start:'2026-03-01',end:'2026-03-31'}]}},renderedCalendar:[{kind:'test',name:'Friday Test 1',start:'2026-01-09',end:'2026-01-09'},{kind:'test',name:'جمعہ ٹیسٹ',start:'2026-01-23',end:'2026-01-23'},{kind:'test',name:'Friday Tests',start:'2026-02-06',end:'2026-02-06'},{kind:'test',name:'Talent Test',start:'2026-03-06',end:'2026-03-06'},{kind:'test',name:'Friday Test - March',start:'2026-03-13',end:'2026-03-13'}]};
assert.deepEqual(run(x,0),['2026-01-09']);assert.deepEqual(run(x,1),['2026-01-23','2026-02-06']);assert.deepEqual(run(x,2),['2026-03-13']);
assert.deepEqual(j(c.afrDates(x,x.terms[0])),['2026-01-09']); // actual displayed wizard boundary wins
const fallback={terms:[{start:'2026-01-01',end:'2026-01-31'}],renderedCalendar:[{kind:'holiday',start:'2026-01-09',end:'2026-01-09'},{kind:'vacation',start:'2026-01-16',end:'2026-01-23'}]};
assert.deepEqual(run(fallback,0),['2026-01-02','2026-01-30']);
const legacy={terms:[{start:'2026-01-01',end:'2026-01-31'}],calendarRecords:{'2026-01-02':{type:'fridaytest'},'2026-01-09':{type:'talent'}},fridayExamResults:{'2026-01-16':{A:[]}}};
assert.deepEqual(run(legacy,0),['2026-01-02','2026-01-16']);
assert.equal(c.afrDay('2026-02-31'),'');
assert.deepEqual(run({terms:[{start:'2026-01-01',end:'2026-01-31'},{start:'2026-02-01',end:'2026-02-28'}],calendarTests:[{id:'f',name:'Friday'}],events:[{testId:'f',start:'2026-01-02'}]},1),[]); // don't invent dates in a manually scheduled session
JS


node <<'JS'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('academic.js','utf8'),a=src.indexOf("let advanceExamMode="),b=src.indexOf("const prevPage=page;",a);
const terms=[{start:'2026-01-01',end:'2026-03-31'},{start:'2026-04-01',end:'2026-06-30'},{start:'2026-07-01',end:'2026-12-31'}],dates=['2026-01-02','2026-04-03','2026-07-03'];
const fixture={id:'session',name:'2026',classes:[{id:'c',name:'Nursery',subjects:[]}],terms,familyEnrollments:{A:{classId:'c',roll:1,profile:{name:'First'}},B:{classId:'c',roll:2,profile:{name:'Second'}}},events:dates.map(start=>({name:'Friday Test',start})),fridayExamResults:{'2026-04-03':{A:[{subject:'__friday_total__',obtained:75,maximum:100}],B:[{subject:'__friday_total__',obtained:85,maximum:100}]},'2026-07-03':{A:[{subject:'__friday_total__',obtained:90,maximum:100}],B:[{subject:'__friday_total__',obtained:70,maximum:100}]}}};
const handlers={},err={textContent:''};let rendered=0;
const c=vm.createContext({window:{},registry:{students:{},parents:{}},document:{addEventListener(type,handler){(handlers[type]??=[]).push(handler)},querySelector:()=>null},WORKSPACE:'owner',current:()=>fixture,allowed:()=>true,writable:()=>true,owner:()=>true,picker:()=>'',days:()=>[],esc:v=>String(v??''),clone:v=>JSON.parse(JSON.stringify(v)),BOOT:{flush:async()=>{}},save:()=>true,render:()=>{rendered++},toast:()=>{}});
vm.runInContext(src.slice(a,b),c);const run=s=>vm.runInContext(s,c);
run("advanceExamContext(current());advanceExamPick('mode','friday',current());advanceExamPick('term','0',current());advanceExamPick('class','c',current())");
let html=run('afrRender(current(),advanceExamContext(current()),true)');
assert.equal((html.match(/class="exam-subject-box afr-test-box"/g)||[]).length,2);
assert.equal((html.match(/class="exam-term-mark afr-term-mark"/g)||[]).length,6);
assert.match(html,/data-afr-summary="0"/);assert.match(html,/T1–T2/);assert.doesNotMatch(html,/data-afr-save-all|data-afr-export/);assert.match(html,/data-afr-save-card="A"/);assert.match(html,/data-afr-save-card="B"/);assert.match(html,/data-exam-tone="blue"/);assert.match(html,/data-exam-tone="pink"/);
const input=(student,value)=>({dataset:{student,term:'0',date:'2026-01-02'},value,disabled:false});
const inputs=[input('A','80'),input('B','95')],refreshedInput=input('B',''),status={textContent:''},card={dataset:{},querySelector:()=>status};
const refreshed={dataset:{},querySelectorAll:s=>s==='[data-afr-mark]:not(:disabled)'?[refreshedInput]:[]};
refreshedInput.closest=s=>s==='[data-afr-form]'?refreshed:card;
refreshed.querySelectorAll=s=>s==='[data-afr-mark]:not(:disabled)'||s==='[data-afr-mark]'?[refreshedInput]:[];
const form={matches:s=>s==='[data-afr-form]',dataset:{session:'session',class:'c',term:'0',dirty:'1'},querySelector:()=>err,querySelectorAll:()=>inputs,elements:inputs};
c.document.querySelector=s=>s==='[data-afr-form]'?refreshed:null;
(async()=>{
 const submit=handlers.submit.find(f=>String(f).includes('data-afr-form'));assert.ok(submit);
 await submit({target:form,submitter:{dataset:{afrSaveCard:'A'}},preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(err.textContent,'');assert.equal(fixture.fridayExamResults['2026-01-02'].A[0].obtained,80);assert.equal(fixture.fridayExamResults['2026-01-02'].B,undefined);
 assert.equal(rendered,1);assert.equal(refreshedInput.value,'95');assert.equal(refreshed.dataset.dirty,'1');assert.equal(status.textContent,'Unsaved');
 const report=run("afrData(current(),advanceExamContext(current()))");assert.equal(report.cumulative[0][1].total,200);assert.equal(report.cumulative[0][1].obtained,155);assert.equal(report.overall[0].obtained,245);assert.equal(report.overall[0].grade,'A');
})().catch(err=>{console.error(err);process.exitCode=1});
JS


node <<'JS'
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('academic.js','utf8'),a=src.indexOf("let advanceExamMode="),b=src.indexOf("const prevPage=page;",a);
const mk=n=>[{subject:'__friday_total__',obtained:n,maximum:100}];
const fixture={id:'school',name:'2026',classes:[{id:'c',name:'Nursery',subjects:[]}],terms:[{start:'2026-01-01',end:'2026-03-31'},{start:'2026-04-01',end:'2026-06-30'},{start:'2026-07-01',end:'2026-12-31'}],familyEnrollments:{A:{classId:'c',roll:1,profile:{name:'First'}},B:{classId:'c',roll:2,profile:{name:'Second'}},C:{classId:'c',roll:3,profile:{name:'Third'}}},events:['2026-01-02','2026-01-09','2026-04-03'].map(start=>({name:'Friday Test',start})),fridayExamResults:{'2026-01-02':{A:mk(90),B:mk(80),C:mk(95)},'2026-01-09':{A:mk(95),B:mk(90)},'2026-04-03':{A:mk(70),B:mk(99)}}};
const c=vm.createContext({window:{},registry:{students:{},parents:{}},document:{addEventListener(){}},WORKSPACE:'owner',current:()=>fixture,allowed:()=>true,writable:()=>true,owner:()=>true,picker:()=>'',days:()=>[],esc:v=>String(v??'')});
vm.runInContext(src.slice(a,b),c);const run=s=>vm.runInContext(s,c);
c.window.AdvanceExamPage();run("advanceExamPick('mode','friday',current());advanceExamPick('term','0',current());advanceExamPick('class','c',current())");
let page=c.window.AdvanceExamPage();
assert.match(page,/First Term<\/strong>/);assert.match(page,/<small>Total Tests<\/small><strong>2<\/strong>/);assert.match(page,/<small>Total Marks<\/small><strong>200<\/strong>/);
assert.doesNotMatch(page,/Save All|Export Excel|data-afr-export|data-afr-save-all/);assert.equal((page.match(/data-afr-save-card=/g)||[]).length,3);
assert.match(page,/data-exam-value="friday"[^>]*>Friday Test<\/button><button[^>]*data-exam-value="friday-class-result"[^>]*>Friday Test Class Result/);
run("advanceExamPick('mode','friday-class-result',current());advanceExamPick('term','0',current());advanceExamPick('class','c',current())");
page=c.window.AdvanceExamPage();assert.equal((page.match(/data-afr-class-result-row/g)||[]).length,3);assert.match(page,/First Term · Friday Test Class Result/);
assert.match(page,/Test 1 · 2026-01-02/);assert.match(page,/Test 2 · 2026-01-09/);assert.doesNotMatch(page,/2026-04-03/);assert.match(page,/>185<\/span>/);assert.match(page,/>92.5<\/span>/);
assert.match(page,/>170<\/span>/);assert.match(page,/>85.0<\/span>/);assert.match(page,/>95<\/span>/);assert.doesNotMatch(page,/data-afr-save-card|data-afr-mark|data-afr-form/);
assert.equal(run("afrData(current(),advanceExamContext(current())).ranks[0][0]"),1);assert.equal(run("afrData(current(),advanceExamContext(current())).ranks[0][1]"),2);assert.equal(run("afrData(current(),advanceExamContext(current())).ranks[0][2]"),undefined);
run("advanceExamPick('term','1',current())");page=c.window.AdvanceExamPage();assert.match(page,/Second Term · Friday Test Class Result/);assert.match(page,/Test 1 · 2026-04-03/);assert.doesNotMatch(page,/2026-01-02/);assert.match(page,/Total Tests: 1 · Total Marks: 100/);
run("advanceExamPick('term','2',current())");page=c.window.AdvanceExamPage();assert.match(page,/No Friday Test dates in this term/);
JS
