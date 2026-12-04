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
let advanceExamMode='term',advanceExamClass='',advanceExamTerm=0,advanceExamDate='',advanceExamSession='',advanceExamBusy=false;
const advanceExamLabels=['First Term','Second Term','Third Term','Fourth Term','Fifth Term','Sixth Term','Seventh Term','Eighth Term'];
function advanceExamStats(values,maximums){
 const complete=values.length>0&&values.every((v,i)=>v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=maximums[i]);
 const total=maximums.reduce((a,b)=>a+b,0),obtained=values.reduce((a,b)=>a+(b===''?0:Number(b)||0),0);
 return {complete,total,obtained,percent:complete&&total?obtained/total*100:null};
}
function advanceExamRanks(stats){return stats.map(s=>s.complete&&s.total?1+stats.filter(t=>t.complete&&t.total&&t.obtained*s.total>s.obtained*t.total).length:null)}
function advanceExamContext(x){
 if(advanceExamSession!==x.id){advanceExamSession=x.id;advanceExamClass='';advanceExamTerm=0;advanceExamDate='';advanceExamStudent='';}
 const classes=(x.classes||[]).filter(c=>c.active!==false),c=classes.find(c=>c.id===advanceExamClass)||classes[0];advanceExamClass=c?.id||'';
 const terms=(x.terms||[]);if(advanceExamTerm>=terms.length)advanceExamTerm=0;
 const t=terms[advanceExamTerm],dates=t?days(t.start,t.end).filter(d=>new Date(d+'T12:00:00Z').getUTCDay()===5&&!(x.holidays||[]).some(h=>h.start<=d&&d<=h.end)):[];
 if(!dates.includes(advanceExamDate))advanceExamDate=dates[0]||'';
 const subjects=(c?.subjects||[]).filter(s=>s.name&&Number.isFinite(Number(s.marks))&&Number(s.marks)>0).map(s=>({id:String(s.id||s.name),name:s.name,maximum:Number(s.marks)}));
 const students=Object.entries(x.familyEnrollments||{}).filter(([id,e])=>e.classId===c?.id&&String(e.status||'').toLowerCase()!=='leave'&&String(e.status||'').toLowerCase()!=='deleted').map(([id,e])=>({id,roll:e.roll,name:e.profile?.name||registry.students[id]?.name||''})).sort((a,b)=>String(a.roll??'').localeCompare(String(b.roll??''),undefined,{numeric:true})||a.name.localeCompare(b.name));
 return {classes,c,terms,dates,subjects,students};
}
function advanceExamStored(x,id){return advanceExamMode==='term'?(x.yearResults?.[id]?.[advanceExamTerm]||[]):(x.fridayExamResults?.[advanceExamDate]?.[id]||[])}
function advanceExamButton(kind,value,label,on){return '<button type="button" class="'+(on?'primary':'')+'" data-exam-pick="'+kind+'" data-exam-value="'+esc(value)+'">'+esc(label)+'</button>'}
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
 return '<header class="exam-identity"><div class="exam-portrait">'+portrait+'</div><div class="exam-details"><strong>'+esc(st.name)+'</strong>'+fields.map(([label,value])=>'<small>'+label+' <b>'+esc(value??'—')+'</b></small>').join('')+'</div></header>';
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
 const options=students.map((st,j)=>opt(j,((st.roll??'')!==''?'Roll '+st.roll+' · ':'')+st.name,index)).join('');
 const form='<form novalidate data-advance-exam-form data-exam-cards data-session="'+esc(x.id)+'" data-class="'+esc(c.id)+'" data-term="'+advanceExamTerm+'" data-mode="term" data-date="'+esc(advanceExamDate)+'">';
 const studentNav='<div class="advance-exam-student-nav"><label><span class="advance-exam-student-label">Student <span data-exam-student-count dir="ltr">'+(index+1)+' / '+students.length+'</span></span><select data-exam-student-select>'+options+'</select></label></div>';
 // Keep drafts mounted when switching students; only the active card is visible.
 const cards=students.map((st,j)=>{
  const marks=examSubjectBoxes(x,ctx,st,values[j],canEdit);
  return '<article class="advance-exam-result-card" data-exam-tone="'+advanceExamCardTone(st.roll,j)+'" data-exam-row="'+j+'" data-exam-student-id="'+esc(st.id)+'" '+(j===index?'':'hidden')+'>'+advanceExamIdentity(x,c,st)+marks+'<div class="exam-cumulative" role="table" aria-label="Exam Result Summary">'+examCumulativeCards(report,j)+'</div>'+'</article>';
 }).join('');
 return form+studentNav+cards+'<div class="error" role="alert"></div>'+(canEdit?'<button class="primary advance-exam-save" type="submit">Save Marks</button>':'<p class="muted">View only</p>')+'</form>';
}
function advanceExamShowCard(form,index){
 const cards=[...form.querySelectorAll('[data-exam-row]')],card=cards[index];if(!card)return;
 form.querySelector('[data-exam-student-select]').value=String(index);
 form.querySelector('[data-exam-student-count]').textContent=(index+1)+' / '+cards.length;
 advanceExamStudent=card.dataset.examStudentId;
 cards.forEach((row,i)=>{row.hidden=i!==index});
}
window.AdvanceExamPage=function(){
 if(!allowed(26))return '<section class="panel">Examination access required.</section>';
 const x=current();if(!x)return '<section class="panel advance-exam"><div class="advance-exam-modes">'+advanceExamButton('mode','term','Examination',advanceExamMode==='term')+advanceExamButton('mode','friday','Friday Test',advanceExamMode==='friday')+'</div><p class="empty">Create a Session in Tab 01 first.</p></section>';
 const {classes,c,terms,dates,subjects,students}=advanceExamContext(x),canEdit=writable(26,x)&&WORKSPACE==='owner';
 let out=picker(x)+'<section class="panel advance-exam"><div class="advance-exam-modes">'+advanceExamButton('mode','term','Examination',advanceExamMode==='term')+advanceExamButton('mode','friday','Friday Test',advanceExamMode==='friday')+'</div>';
 if(!c||!terms.length)return out+'<p class="empty">Configure classes and terms in Session Settings first.</p></section>';
 const columns=Math.ceil(classes.length/2);
 out+='<div class="exam-class-grid" aria-label="Classes" style="--columns:'+columns+'">'+classes.map(v=>advanceExamButton('class',v.id,v.name,v.id===c.id)).join('')+'</div>';
 out+='<div class="exam-term-grid" style="--term-columns:'+Math.min(4,terms.length)+'" aria-label="Terms">'+terms.map((t,i)=>advanceExamButton('term',i,(advanceExamLabels[i]||'Term '+(i+1)),i===advanceExamTerm)).join('')+'</div>';
 out+='<dl class="exam-overview">'+[['Session',x.name||x.start?.slice(0,4)||'—'],['Class',c.name],['Students',students.length],['Subjects',subjects.length]].map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>';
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
document.addEventListener('input',e=>{if(e.target.matches?.('[data-exam-mark]')){e.target.closest('[data-exam-row]').dataset.dirty='1';advanceExamLive(e.target.closest('form'))}});
function advanceExamCanNavigate(){return !advanceExamBusy&&(!document.querySelector('[data-advance-exam-form] [data-dirty="1"]')||confirm('Discard unsaved examination marks?'))}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-exam-pick]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(!allowed(26)||!advanceExamCanNavigate())return;const k=b.dataset.examPick,v=b.dataset.examValue;if(k==='mode')advanceExamMode=v==='friday'?'friday':'term';else if(k==='class')advanceExamClass=v;else if(k==='term')advanceExamTerm=Number(v);render()},true);
document.addEventListener('change',e=>{
 if(e.target.matches?.('[data-exam-student-select]')){if(!advanceExamBusy)advanceExamShowCard(e.target.closest('[data-exam-cards]'),Number(e.target.value));return;}
 if(e.target.matches?.('[data-exam-class-select]')){
  if(!advanceExamCanNavigate()){e.target.value=advanceExamClass;return;}
  advanceExamClass=e.target.value;advanceExamStudent='';render();return;
 }
 if(!e.target.matches?.('[data-exam-date]'))return;if(!advanceExamCanNavigate()){e.target.value=advanceExamDate;return}advanceExamDate=e.target.value;render()});
document.addEventListener('submit',async e=>{
 const form=e.target;if(!form.matches?.('[data-advance-exam-form]'))return;e.preventDefault();e.stopImmediatePropagation();if(advanceExamBusy)return;
 const err=form.querySelector('.error'),btn=form.querySelector('button[type=submit]');err.textContent='';
 try{
 const x=current();if(!x||!writable(26,x)||WORKSPACE!=='owner')throw Error('Examination edit access required');
 const ctx=advanceExamContext(x);if(x.id!==form.dataset.session||ctx.c?.id!==form.dataset.class||String(advanceExamTerm)!==form.dataset.term||advanceExamMode!==form.dataset.mode||advanceExamDate!==form.dataset.date)throw Error('Selection changed. Reopen the register.');
 if(advanceExamMode==='friday'&&!ctx.dates.includes(advanceExamDate))throw Error('Select a valid Friday.');
 const updates=[];
 for(const row of form.querySelectorAll('[data-exam-row][data-dirty="1"]')){
 const st=ctx.students[Number(row.dataset.examRow)],inputs=[...row.querySelectorAll('[data-exam-mark]')];if(!st||(form.hasAttribute('data-exam-cards')&&row.dataset.examStudentId!==st.id)||inputs.length!==ctx.subjects.length)throw Error('Student or subject list changed. Reopen the register.');
 const v=inputs.map(n=>n.value),q=advanceExamStats(v,ctx.subjects.map(s=>s.maximum));const invalid=inputs.findIndex(n=>n.value===''||!n.checkValidity());
 if(!q.complete||invalid!==-1){
  if(form.hasAttribute('data-exam-cards')&&invalid!==-1){advanceExamShowCard(form,Number(row.dataset.examRow));inputs[invalid].focus();}
  throw Error('Enter valid marks for every subject: '+st.name);
 }
 updates.push([st.id,ctx.subjects.map((s,i)=>({subject:s.id,name:s.name,maximum:s.maximum,obtained:Number(v[i])}))]);
 }
 if(!updates.length){err.textContent='No new marks to save.';return;}
 advanceExamBusy=true;btn.disabled=true;
 const key=advanceExamMode==='term'?'yearResults':'fridayExamResults',before=x[key],next=clone(before||{});
 for(const [id,rows] of updates){if(key==='yearResults'){next[id]??={};next[id][advanceExamTerm]=rows}else{next[advanceExamDate]??={};next[advanceExamDate][id]=rows}}
 x[key]=next;if(!save()){if(before===undefined)delete x[key];else x[key]=before;throw Error('Could not queue marks for cloud save.')}
 await BOOT.flush();render();toast('Examination marks saved');
 }catch(ex){err.textContent=ex.message||String(ex)}finally{advanceExamBusy=false;if(btn)btn.disabled=false}
},true);
'''
s=s.replace(anchor,js+'\n'+anchor,1)
p.write_text(s)
p=Path('academic.css')
p.write_text(p.read_text()+'\n'+"\n.advance-exam{min-width:0}.advance-exam-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px}.advance-exam-classes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin-bottom:10px}.advance-exam-classes button{min-width:0;padding:6px 3px;font-size:12px}.advance-exam-term{border:1px solid #c3a05c;border-radius:10px;margin:8px 0;padding:7px;background:#fffaf0;min-width:0}.advance-exam-term>button{width:100%;text-align:left}.advance-exam-scroll{max-width:100%;overflow:auto;margin:8px 0}.advance-exam-table{border-collapse:separate;border-spacing:0;min-width:100%;width:max-content;font-size:12px;text-align:center}.advance-exam-table th,.advance-exam-table td{padding:6px;border-right:1px solid #d6e1db;border-bottom:1px solid #d6e1db;white-space:nowrap;background:#fff;color:#17362b}.advance-exam-table th{background:#d9eddf;color:#17452f}.advance-exam-table td:nth-child(2){text-align:left;min-width:115px}.advance-exam-table input{width:58px;min-width:58px;padding:6px 3px;text-align:center;direction:ltr}.advance-exam-table td:first-child,.advance-exam-table th:first-child{position:sticky;left:0;z-index:1;min-width:49px}.advance-exam-table td:nth-child(2){position:sticky;left:49px;z-index:1}.advance-exam-table [data-exam-position]{font-weight:800;color:#17683c}.advance-exam-table [data-exam-percent]{font-weight:700}.advance-exam-table input:invalid{border-color:#b42a2a;background:#ffe8e8}.advance-exam h3{font-size:14px;margin:8px 0}\n")
p.write_text(p.read_text()+r'''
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
.advance-exam-save{width:100%;margin-top:5px}.advance-exam [data-exam-cards] .error:empty{display:none}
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
for(let term=0;term<3;term++){
 vm.runInContext('advanceExamTerm='+term,sandbox);
 const html=sandbox.window.AdvanceExamPage();
 assert.match(html,new RegExp('data-term="'+term+'"'));
 assert.equal((html.match(/data-exam-row=/g)||[]).length,40);
 assert.equal((html.match(/class="exam-subject-boxes"/g)||[]).length,40);
 assert.equal((html.match(/data-exam-mark /g)||[]).length,480);
 assert.ok(!html.includes('data-exam-card-action'));
 for(const [index,color] of ['blue','pink','green','pink'].entries())assert.ok(html.includes('data-exam-tone="'+color+'" data-exam-row="'+index+'"'));
 assert.equal((html.match(/data-exam-row=[^>]* hidden>/g)||[]).length,39);
 assert.ok(!html.includes('advance-exam-scroll'));
}
vm.runInContext("advanceExamMode='friday'",sandbox);
assert.ok(sandbox.window.AdvanceExamPage().includes('advance-exam-scroll'));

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
JS
