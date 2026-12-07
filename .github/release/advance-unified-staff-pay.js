let unifiedPayRole='Teacher';
let unifiedPayView={id:'',month:'',session:'',mode:'Monthly'};
window.AdvanceResetUnifiedPayroll=n=>{unifiedPayRole='Teacher';unifiedPayView={id:'',month:'',session:'',mode:'Monthly'}};
const unifiedPayRoutes={Owner:[46,47],Admin:[38,39],Teacher:[28,29],Employee:[40,41]};
function unifiedPayEffective(n){if(n!==44&&n!==45)return n;return unifiedPayRoutes[unifiedPayRole]?.[n===45?1:0]||28}
function unifiedPayRoleFor(n){return Object.keys(unifiedPayRoutes).find(r=>unifiedPayRoutes[r].includes(n))||unifiedPayRole}
function unifiedPayHistoryMode(n){return [29,39,41,45,47].includes(n)}
function unifiedPayEmpLabel(id,name){return [S.employeeDirectory?.records?.[id]?.employeeId||(id==='O1'?'EMP1':''),id,name].filter(Boolean).join(' · ')}
function unifiedPayMonths(x){return [...new Set(days(x.start,x.end).map(d=>d.slice(0,7)))]}
function unifiedPayRows(x){
 const teacher=(payRows[x.id]||[]).map(r=>({role:'Teacher',id:r.teacherId,name:r.teacherName,month:r.month,net:Math.round(r.net*100),paid:Math.round(r.paid*100),balance:Math.round(r.balance*100),payDate:r.payDate}));
 const staff=(staffPayRows[x.id]||[]).map(r=>({...r,id:r.staffId,name:r.staffName}));
 const rows=[...teacher,...staff];return rows;
}
function unifiedPayRoster(x,rows=[]){
 const directory=S.employeeDirectory?.records||{},byId=new Map();
 for(const r of Object.values(directory))if(Object.hasOwn(unifiedPayRoutes,r.role)&&r.status!=='Deleted')byId.set(r.id,r.id==='O1'?{...r,name:S.school?.owner||r.name,photo:S.school?.photo||r.photo}:r);
 for(const r of teacherRoster(x))byId.set(r.id,{...directory[r.id],...r,role:'Teacher'});
 for(const r of rows)if(!byId.has(r.id))byId.set(r.id,{...directory[r.id],id:r.id,name:r.name,role:r.role,historical:true});
 const n=r=>Number((directory[r.id]?.employeeId||(r.id==='O1'?'EMP1':'EMP999999999')).slice(3))||999999999;
 return [...byId.values()].sort((a,b)=>n(a)-n(b)||a.id.localeCompare(b.id,undefined,{numeric:true}));
}
function unifiedPayPortrait(r){
 const photo=r.photo|| (r.id==='O1'?S.school?.photo:'')||'';
 return /^data:image\/(jpeg|png|webp);base64,/.test(photo)||/^\/school-gallery\/[\w.-]+\.jpg$/.test(photo)?'<img src="'+esc(photo)+'" alt="">':'<span class="emp-fallback">'+esc((r.name||r.id).slice(0,1))+'</span>';
}
function unifiedPayCards(roster,id){
 return '<div class="emp-roster">'+roster.map(r=>'<button type="button" class="emp-card" data-unified-employee="'+esc(r.id)+'" aria-pressed="'+(id===r.id)+'">'+unifiedPayPortrait(r)+'<strong>'+esc(S.employeeDirectory?.records?.[r.id]?.employeeId||(r.id==='O1'?'EMP1':r.id))+'</strong><small>'+esc(r.name||r.id)+'</small><small>'+esc(r.role==='Employee'?'Worker':r.role)+'</small></button>').join('')+'</div>';
}
function unifiedPayTotals(rows){return rows.reduce((a,r)=>({net:a.net+r.net,paid:a.paid+r.paid,balance:a.balance+r.balance}),{net:0,paid:0,balance:0})}
function unifiedPayTable(headers,rows){return '<div class="emp-pay-scroll"><table class="emp-pay-table"><thead><tr>'+headers.map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function unifiedPayRecord(x,roster,rows,months){
 const mode=unifiedPayView.mode,month=unifiedPayView.month,id=unifiedPayView.id,by=(emp,m)=>rows.find(r=>r.id===emp&&r.month===m);
 const money=r=>r?[staffPayMoney(r.net),staffPayMoney(r.paid),staffPayMoney(r.balance)]:['—','—','—'];
 const label=r=>unifiedPayEmpLabel(r.id,r.name);
 const controls='<div class="emp-pay-tabs">'+['Monthly','Employee','Overall','Yearly'].map(m=>'<button type="button" data-unified-record-mode="'+m+'" class="'+(mode===m?'primary':'')+'">'+m+'</button>').join('')+'</div>';
 const monthly=rows.filter(r=>r.month===month),emp=rows.filter(r=>r.id===id);
 const chosen=mode==='Monthly'?monthly:mode==='Employee'?emp:rows,total=unifiedPayTotals(chosen);
 let html=controls+'<div class="teacher-pay-grid">'+[['Net pay',total.net],['Paid',total.paid],['Balance',total.balance]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+staffPayMoney(v)+'</strong></div>').join('')+'</div>';
 if(mode==='Monthly')return html+unifiedPayTable(['Employee','Net pay','Paid','Balance','Pay date'],roster.map(r=>{const a=by(r.id,month);return [label(r),...money(a),a?.payDate||'—']}));
 if(mode==='Employee')return html+unifiedPayCards(roster,id)+(id?unifiedPayTable(['Month','Net pay','Paid','Balance','Pay date'],months.map(m=>{const a=by(id,m);return [m,...money(a),a?.payDate||'—']})):'<p>Select an employee.</p>');
 if(mode==='Overall')return html+unifiedPayTable(['Employee',...months,'Year total'],roster.map(r=>[label(r),...months.map(m=>{const a=by(r.id,m);return a?staffPayMoney(a.net):'—'}),staffPayMoney(unifiedPayTotals(rows.filter(a=>a.id===r.id)).net)]));
 return html+unifiedPayTable(['Employee','Months saved','Net pay','Paid','Balance'],roster.map(r=>{const list=rows.filter(a=>a.id===r.id);return [label(r),String(list.length),...money(unifiedPayTotals(list))]}))+unifiedPayTable(['Month','Net pay','Paid','Balance'],months.map(m=>[m,...money(unifiedPayTotals(rows.filter(r=>r.month===m)))]));
}
window.AdvanceUnifiedPayrollPage=function(n){
 if(!payAccess()||!staffPayAccess())return '<section class="panel">Owner/Admin payroll access required.</section>';
 const x=current();if(!x)return nothing();const history=unifiedPayHistoryMode(n),months=unifiedPayMonths(x);
 if(unifiedPayView.session!==x.id){unifiedPayView.session=x.id;unifiedPayView.month=months.includes(today().slice(0,7))?today().slice(0,7):months[0];unifiedPayView.id=''}
 if(!months.includes(unifiedPayView.month))unifiedPayView.month=months[0];
 payFetch(x);staffPayFetch(x);
 const options=(key,items,value)=>'<select data-unified-pay-select="'+key+'">'+items.map(([v,l])=>opt(v,l,value)).join('')+'</select>';
 let html='<section class="panel teacher-pay-panel"><h2>'+(history?'Employee Pay Record':'Employee Pay Generator')+'</h2><label>Session'+options('session',A.sessions.map(s=>[s.id,s.name]),x.id)+'</label>'+(!history||unifiedPayView.mode==='Monthly'?'<label>Month'+options('month',months.map(m=>[m,m]),unifiedPayView.month)+'</label>':'');
 if(payLoading[x.id]||staffPayLoading[x.id])return html+'<p>Loading private payroll records…</p></section>';
 if(payError[x.id]||staffPayError[x.id])return html+'<p class="error">'+esc(payError[x.id]||staffPayError[x.id])+'</p><button type="button" data-unified-pay-refresh>Retry</button></section>';
 const rows=unifiedPayRows(x),roster=unifiedPayRoster(x,history?rows:[]);
 if(!roster.some(r=>r.id===unifiedPayView.id))unifiedPayView.id='';
 if(history)return html+unifiedPayRecord(x,roster,rows,months)+'<button type="button" data-unified-pay-refresh>Refresh records</button></section>';
 const t=roster.find(r=>r.id===unifiedPayView.id);
 html+=unifiedPayCards(roster,unifiedPayView.id)+'</section>';
 if(!t)return html+'<p>Select an employee to generate pay.</p>';
 unifiedPayRole=t.role;
 if(t.role==='Teacher'){
  if(!teacherRoster(x).some(r=>r.id===t.id))return html+'<p>No agreement for this employee in the selected session.</p>';
  paySelection={session:x.id,teacher:t.id,month:unifiedPayView.month};
  return html+payGenerate(x,payState(x))+'<button type="button" data-pay-reload>Refresh records</button>';
 }
 if(!staffPayRoster(x,t.role).some(r=>r.id===t.id))return html+'<p>No eligible agreement for this employee in the selected session.</p>';
 staffPayState={key:x.id+'|'+t.role,id:t.id,month:unifiedPayView.month};
 return html+window.AdvanceStaffPayPage(unifiedPayRoutes[t.role][0],true);
};
document.addEventListener('change',e=>{
 const b=e.target.closest?.('[data-unified-pay-select]');if(!b||!payAccess()||payBusy||staffPayBusy)return;
 if(b.dataset.unifiedPaySelect==='session'&&A.sessions.some(x=>x.id===b.value)){selected=b.value;unifiedPayView.session=''}
 else if(b.dataset.unifiedPaySelect==='month'&&current()&&unifiedPayMonths(current()).includes(b.value))unifiedPayView.month=b.value;
 render();
});
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-unified-employee],[data-unified-record-mode],[data-unified-pay-refresh]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();if(!payAccess()||!staffPayAccess()||staffPayBusy||payBusy)return;
 if(b.hasAttribute('data-unified-pay-refresh')){const x=current();if(x){payFetch(x,true);staffPayFetch(x,true);render()}return}
 if(b.dataset.unifiedEmployee){unifiedPayView.id=b.dataset.unifiedEmployee;tab=unifiedPayHistoryMode(tab)?45:44;}
 else if(['Monthly','Employee','Overall','Yearly'].includes(b.dataset.unifiedRecordMode))unifiedPayView.mode=b.dataset.unifiedRecordMode;
 render();
},true);
