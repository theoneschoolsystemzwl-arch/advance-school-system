let unifiedPayRole='Teacher';
window.AdvanceResetUnifiedPayroll=n=>{unifiedPayRole=n===45?'All':'Teacher'};
const unifiedPayRoutes={Owner:[46,47],Admin:[38,39],Teacher:[28,29],Employee:[40,41]};
function unifiedPayEffective(n){if(n!==44&&n!==45)return n;return unifiedPayRoutes[unifiedPayRole]?.[n===45?1:0]||28}
function unifiedPayRoleFor(n){return Object.keys(unifiedPayRoutes).find(r=>unifiedPayRoutes[r].includes(n))||unifiedPayRole}
function unifiedPayHistoryMode(n){return [29,39,41,45,47].includes(n)}
function unifiedPayEmpLabel(id,name){return [S.employeeDirectory?.records?.[id]?.employeeId||(id==='O1'?'EMP1':''),id,name].filter(Boolean).join(' · ')}
function unifiedAllPayHistory(){
 const x=current();if(!x)return nothing();
 payFetch(x);staffPayFetch(x);
 if(payLoading[x.id]||staffPayLoading[x.id])return '<p>Loading all payroll records…</p>';
 if(payError[x.id]||staffPayError[x.id])return '<p class="error">'+esc(payError[x.id]||staffPayError[x.id])+'</p><button type="button" data-unified-pay-refresh>Retry</button>';
 const teacher=(payRows[x.id]||[]).map(r=>({role:'Teacher',id:r.teacherId,name:r.teacherName,month:r.month,net:Math.round(r.net*100),paid:Math.round(r.paid*100),balance:Math.round(r.balance*100)}));
 const staff=(staffPayRows[x.id]||[]).map(r=>({...r,id:r.staffId,name:r.staffName}));
 const rows=[...teacher,...staff].sort((a,b)=>b.month.localeCompare(a.month)||a.id.localeCompare(b.id,undefined,{numeric:true}));
 const total=rows.reduce((a,r)=>({net:a.net+r.net,paid:a.paid+r.paid,balance:a.balance+r.balance}),{net:0,paid:0,balance:0});
 return '<section class="panel teacher-pay-panel"><h3>All Employee Pay Record · '+esc(x.name)+'</h3><div class="teacher-pay-grid">'+[['Total',total.net],['Paid',total.paid],['Balance',total.balance]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+staffPayMoney(v)+'</strong></div>').join('')+'</div>'+(rows.length?rows.map(r=>'<article class="panel"><strong>'+esc(unifiedPayEmpLabel(r.id,r.name))+'</strong><p>'+esc(r.role+' · '+r.month)+'</p><p>'+staffPayMoney(r.net)+' · Paid '+staffPayMoney(r.paid)+' · Balance '+staffPayMoney(r.balance)+'</p></article>').join(''):'<p>No payroll records saved for this session.</p>')+'<button type="button" data-unified-pay-refresh>Refresh records</button></section>';
}
window.AdvanceUnifiedPayrollPage=function(n){
 if(!payAccess()||!staffPayAccess())return '<section class="panel">Owner/Admin payroll access required.</section>';
 const history=unifiedPayHistoryMode(n),role=unifiedPayRoleFor(n);
 if(n!==44&&n!==45)unifiedPayRole=role;
 const choices=history?['All','Owner','Admin','Teacher','Employee']:['Owner','Admin','Teacher','Employee'];
 if(!choices.includes(unifiedPayRole))unifiedPayRole='Teacher';
 const controls='<section class="panel"><h3>'+ (history?'Employee Pay Record':'Employee Pay Generate')+'</h3><div class="toss-staff-subnav">'+choices.map(r=>'<button type="button" data-unified-pay-role="'+r+'" data-history="'+String(history)+'" class="'+(unifiedPayRole===r?'active':'')+'">'+(r==='Employee'?'Worker':r)+'</button>').join('')+'</div></section>';
 if(history&&unifiedPayRole==='All')return controls+unifiedAllPayHistory();
 const effective=unifiedPayRoutes[unifiedPayRole][history?1:0];return controls+(unifiedPayRole==='Teacher'?window.AdvanceTeacherPayPage(effective):window.AdvanceStaffPayPage(effective));
};
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-unified-pay-role],[data-unified-pay-refresh]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();if(!payAccess()||!staffPayAccess()||staffPayBusy||payBusy)return;
 if(b.hasAttribute('data-unified-pay-refresh')){const x=current();if(x){payFetch(x,true);staffPayFetch(x,true);render()}return}
 const role=b.dataset.unifiedPayRole,history=b.dataset.history==='true';if(!Object.hasOwn(unifiedPayRoutes,role)&&!(history&&role==='All'))return;
 unifiedPayRole=role;group=3;tab=history?45:44;academicContentOpen=true;render();
},true);
