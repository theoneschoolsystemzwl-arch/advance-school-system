// Confidential non-teacher payroll; separate role and session records.
const staffPayRole=n=>[38,39].includes(n)?'Admin':'Employee';
let staffPayState={key:'',id:'',month:''},staffPayRows={},staffPayLoading={},staffPayError={},staffPayBusy=false;
const staffPayAccess=()=>WORKSPACE==='owner'&&BOOT.cloud&&(owner()||advanceFullAdmin());
const staffPayAmount=v=>{const s=String(v??'');if(!/^\d{1,8}(\.\d{1,2})?$/.test(s))throw Error('Enter a valid nonnegative PKR amount.');return Math.round(Number(s)*100)};
const staffPayMoney=v=>'PKR '+(Number(v||0)/100).toLocaleString('en-PK',{maximumFractionDigits:2});
function staffPayCalculate(basic,bonus,deduction,paid){
 const net=basic+bonus-deduction;if(net<0||paid>net)throw Error('Deductions or payments exceed salary due.');
 return {basic,bonus,deduction,paid,net,balance:net-paid};
}
function staffPayRoster(x,role){
 return Object.values(S.employeeDirectory?.records||{}).filter(r=>r.role===role&&new RegExp('^'+(role==='Admin'?'A':'E')+'[1-9][0-9]{0,8}$').test(r.id)&&r.status!=='Deleted'&&(!r.joiningDate||r.joiningDate<=x.end));
}
function staffPayFetch(x,force=false){
 if(!staffPayAccess()||staffPayLoading[x.id]||(!force&&(staffPayRows[x.id]||staffPayError[x.id])))return;
 staffPayLoading[x.id]=true;delete staffPayError[x.id];
 BOOT.staffPayRead(x.id).then(rows=>staffPayRows[x.id]=rows).catch(e=>staffPayError[x.id]=e.message||'Load failed').finally(()=>{delete staffPayLoading[x.id];if([38,39,40,41].includes(tab)&&current()?.id===x.id)render()});
}
window.AdvanceStaffPayPage=function(n){
 if(!staffPayAccess())return '<section class="panel">Owner/Admin payroll access required.</section>';
 const x=current();if(!x)return '<section class="panel">Select a session first.</section>';
 const role=staffPayRole(n),history=n===39||n===41,key=x.id+'|'+role,rows=(staffPayRows[x.id]||[]).filter(r=>r.role===role),roster=staffPayRoster(x,role),months=[...new Set(days(x.start,x.end).map(d=>d.slice(0,7)))];
 if(staffPayState.key!==key)staffPayState={key,id:roster[0]?.id||'',month:months.includes(today().slice(0,7))?today().slice(0,7):months[0]};
 const t=roster.find(r=>r.id===staffPayState.id)||roster[0];staffPayState.id=t?.id||'';
 staffPayFetch(x);let html='<section class="panel teacher-pay-panel"><h2>'+role+(history?' Pay Record':' Pay Generate')+'</h2><p>'+esc(x.name)+'</p>';
 if(staffPayLoading[x.id])return html+'<p>Loading private payroll records…</p></section>';
 if(staffPayError[x.id])return html+'<p class="error">'+esc(staffPayError[x.id])+'</p><button type="button" data-staff-pay-reload>Retry</button></section>';
 if(history){const sorted=rows.slice().sort((a,b)=>b.month.localeCompare(a.month)||a.staffId.localeCompare(b.staffId));return html+(sorted.length?sorted.map(r=>'<article class="panel"><strong>'+esc(r.staffId+' · '+r.staffName+' · '+r.month)+'</strong>'+staffPaySummary(r)+'</article>').join(''):'<p>No payroll records saved for this session.</p>')+'<button type="button" data-staff-pay-reload>Refresh records</button></section>'}
 if(!t)return html+'<p>Add '+role+' agreement first.</p></section>';
 const old=rows.find(r=>r.staffId===t.id&&r.month===staffPayState.month),editable=!['Closed','Historical'].includes(x.status)&&(!t.joiningDate||t.joiningDate.slice(0,7)<=staffPayState.month);
 const field=(k,l,v)=>'<label>'+l+'<input name="'+k+'" type="number" min="0" max="99999999.99" step="0.01" required value="'+esc(v)+'"></label>';
 const select=(k,opts,value)=>'<select data-staff-pay-select="'+k+'">'+opts.map(([v,l])=>opt(v,l,value)).join('')+'</select>';
 html+='<label>'+role+select('id',roster.map(r=>[r.id,r.id+' · '+r.name]),t.id)+'</label><label>Month'+select('month',months.map(m=>[m,m]),staffPayState.month)+'</label>';
 const basic=old?old.basic/100:(t.salary||'');const amount=k=>(old?.[k]||0)/100;
 return html+'<form data-staff-pay-form data-session="'+esc(x.id)+'" data-id="'+esc(t.id)+'" data-month="'+esc(staffPayState.month)+'" data-revision="'+(old?.revision||0)+'"><fieldset '+(!editable?'disabled':'')+'><div class="teacher-pay-grid">'+field('basic','Monthly salary (PKR)',basic)+field('bonus','Bonus (PKR)',amount('bonus'))+field('deduction','Deduction (PKR)',amount('deduction'))+field('paid','Total paid this month (PKR)',amount('paid'))+'</div></fieldset><p data-staff-pay-preview></p><p class="error" role="alert"></p>'+(editable?'<button class="primary" type="submit">Save Pay</button>':'<p>Read only or outside employment dates.</p>')+'</form>'+(old?staffPaySummary(old):'')+'</section>';
};
function staffPaySummary(r){return '<div class="teacher-pay-grid">'+[['Basic pay',r.basic],['Bonus',r.bonus],['Deduction',r.deduction],['Net pay',r.net],['Paid',r.paid],['Balance',r.balance]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+staffPayMoney(v)+'</strong></div>').join('')+'</div>'}
function staffPayReadForm(f){const d=new FormData(f);return staffPayCalculate(...['basic','bonus','deduction','paid'].map(k=>staffPayAmount(d.get(k))))}
document.addEventListener('change',e=>{const s=e.target.closest?.('[data-staff-pay-select]');if(!s||!staffPayAccess()||staffPayBusy)return;staffPayState[s.dataset.staffPaySelect]=s.value;render()});
document.addEventListener('input',e=>{const f=e.target.closest?.('[data-staff-pay-form]');if(!f)return;const p=f.querySelector('[data-staff-pay-preview]');try{const q=staffPayReadForm(f);p.textContent='Net: '+staffPayMoney(q.net)+' · Balance: '+staffPayMoney(q.balance)}catch(e){p.textContent=e.message}});
document.addEventListener('click',e=>{if(!e.target.closest?.('[data-staff-pay-reload]')||!staffPayAccess()||staffPayBusy)return;staffPayFetch(current(),true);render()});
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.matches?.('[data-staff-pay-form]'))return;e.preventDefault();e.stopImmediatePropagation();
 if(!staffPayAccess()||staffPayBusy||![38,40].includes(tab))return;
 const err=f.querySelector('.error'),button=f.querySelector('[type=submit]');staffPayBusy=true;if(button)button.disabled=true;
 try{const x=current(),role=staffPayRole(tab),t=x&&staffPayRoster(x,role).find(r=>r.id===f.dataset.id),month=f.dataset.month;
 if(!x||!t||x.id!==f.dataset.session||['Closed','Historical'].includes(x.status)||!days(x.start,x.end).some(d=>d.startsWith(month))||t.joiningDate&&t.joiningDate.slice(0,7)>month)throw Error('Select an editable session and valid staff month.');
 const q=staffPayReadForm(f);await BOOT.flush();await BOOT.staffPayWrite(x.id,t.id+'_'+month,Number(f.dataset.revision),{...q,sessionId:x.id,role,staffId:t.id,staffName:t.name,month,payDate:today()});
 staffPayRows[x.id]=await BOOT.staffPayRead(x.id);render();toast('Payroll saved.');
 }catch(e){err.textContent=e.message||'Save failed. Refresh records before retrying.'}finally{staffPayBusy=false;if(button)button.disabled=false}
},true);
