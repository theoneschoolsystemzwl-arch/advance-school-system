"""Package and payment filters for consolidated payroll; legacy snapshots stay separately visible."""
from pathlib import Path
import subprocess
HERE=Path(__file__).resolve().parent
def apply(root):
 p=root/'academic.js';s=p.read_text()
 def patch(a,b):
  nonlocal s
  assert s.count(a)==1,(a[:100],s.count(a))
  s=s.replace(a,b,1)
 patch("let unifiedPayRole='Teacher';","""let unifiedPayRole='Teacher';
let advancePayPackageFilter='all',advancePayPaymentFilter='all';
const advancePayPackageLabel=p=>advancePayPackageNames[p]||'Legacy agreement';
function advanceStaffPackageAt(t,month){
 const version=(t?.agreementHistory||[]).filter(v=>v.month<=month).sort((a,b)=>b.month.localeCompare(a.month))[0];
 return version?.payPackage||(!version&&(!t?.payRuleEffectiveMonth||t.payRuleEffectiveMonth<=month)?t?.payPackage:'')||'legacy';
}
function advancePayrollPackage(t,month,rows=[]){
 const row=rows.find(r=>r.id===t.id&&r.month===month);if(row)return row.payPackage||'legacy';
 if(t.role==='Teacher'){const v=(t.payRuleHistory||[]).filter(v=>v.effectiveMonth<=month).sort((a,b)=>b.effectiveMonth.localeCompare(a.effectiveMonth))[0];return v?.payPackage||(!v&&(!t.payRuleEffectiveMonth||t.payRuleEffectiveMonth<=month)?t.payPackage:'')||'legacy'}
 return advanceStaffPackageAt(t,month);
}
function advancePayrollPaymentState(r){return r.balance<=0?'paid':r.paid>0?'partial':'pending'}
function advancePayrollPackageTabs(history,roster,rows,month){
 const groups=['all','silver','gold','platinum'];if(rows.some(r=>r.payPackage==='legacy')||roster.some(r=>advancePayrollPackage(r,month,rows)==='legacy'))groups.push('legacy');
 if(!groups.includes(advancePayPackageFilter))advancePayPackageFilter='all';
 return '<div class="advance-pay-package-tabs" role="group" aria-label="Payroll packages">'+groups.map(p=>{const subset=history?rows.filter(r=>p==='all'||r.payPackage===p):roster.filter(r=>p==='all'||advancePayrollPackage(r,month,rows)===p);return '<button type="button" data-pay-package-tab="'+p+'" aria-pressed="'+(advancePayPackageFilter===p)+'" class="'+(advancePayPackageFilter===p?'primary':'')+'"><strong>'+esc(p==='all'?'All packages':advancePayPackageLabel(p))+'</strong><small>'+subset.length+(history?' records':' employees')+'</small></button>'}).join('')+'</div>'+(history?'<div class="emp-pay-tabs" role="group" aria-label="Payment status">'+[['all','All payments'],['paid','Paid'],['partial','Partial'],['pending','Unpaid']].map(([id,label])=>'<button type="button" data-pay-payment-tab="'+id+'" class="'+(advancePayPaymentFilter===id?'primary':'')+'" aria-pressed="'+(advancePayPaymentFilter===id)+'">'+label+'</button>').join('')+'</div>':'')
}""")
 patch("window.AdvanceResetUnifiedPayroll=n=>{unifiedPayRole='Teacher';","window.AdvanceResetUnifiedPayroll=n=>{advancePayPackageFilter='all';advancePayPaymentFilter='all';unifiedPayRole='Teacher';")
 patch("role:'Teacher',id:r.teacherId,name:r.teacherName,month:r.month,net:Math.round","role:'Teacher',id:r.teacherId,name:r.teacherName,month:r.month,payPackage:r.payPackage||'legacy',net:Math.round")
 patch("({...r,id:r.staffId,name:r.staffName})","({...r,id:r.staffId,name:r.staffName,payPackage:advanceStaffPackageAt(S.employeeDirectory?.records?.[r.staffId],r.month)})")
 patch("function unifiedPayCards(roster,id){","function unifiedPayCards(roster,id){")
 patch("esc(r.role==='Employee'?'Worker':r.role)+'</small></button>'","esc(r.role==='Employee'?'Worker':r.role)+'</small><small class=\"advance-pay-package-chip\" data-package=\"'+esc(advancePayrollPackage(r,unifiedPayView.month,unifiedPayRows(current())))+'\">'+esc(advancePayPackageLabel(advancePayrollPackage(r,unifiedPayView.month,unifiedPayRows(current()))))+'</small></button>'")
 patch("const rows=unifiedPayRows(x),roster=unifiedPayRoster(x,history?rows:[]);","""const allRows=unifiedPayRows(x),allRoster=unifiedPayRoster(x,history?allRows:[]);
 const scope=history&&unifiedPayView.mode==='Monthly'?allRows.filter(r=>r.month===unifiedPayView.month):allRows;
 html+=advancePayrollPackageTabs(history,allRoster,scope,unifiedPayView.month);
 const rows=allRows.filter(r=>(advancePayPackageFilter==='all'||r.payPackage===advancePayPackageFilter)&&(!history||advancePayPaymentFilter==='all'||advancePayrollPaymentState(r)===advancePayPaymentFilter));
 const roster=allRoster.filter(r=>history?(advancePayPackageFilter==='all'&&advancePayPaymentFilter==='all'||rows.some(row=>row.id===r.id&&(unifiedPayView.mode!=='Monthly'||row.month===unifiedPayView.month))):(advancePayPackageFilter==='all'||advancePayrollPackage(r,unifiedPayView.month,allRows)===advancePayPackageFilter));""")
 patch("html+=unifiedPayCards(roster,unifiedPayView.id)+'</section>';","html+=unifiedPayCards(roster,unifiedPayView.id)+(roster.length?'':'<p>No employees in this package.</p>')+'</section>';")
 patch("if(!t)return html+'<p>Select an employee to generate pay.</p>';","if(!t)return html+'<p>Select an employee to generate pay.</p>';html+='<section class=\"panel advance-pay-package-banner\" data-package=\"'+esc(advancePayrollPackage(t,unifiedPayView.month,allRows))+'\"><strong>'+esc(advancePayPackageLabel(advancePayrollPackage(t,unifiedPayView.month,allRows)))+' Package</strong><button type=\"button\" data-pay-edit-agreement=\"'+esc(t.id)+'\">Edit Agreement / Package</button></section>';")
 patch("e.target.closest?.('[data-unified-employee],[data-unified-record-mode],[data-unified-pay-refresh]')","e.target.closest?.('[data-unified-employee],[data-unified-record-mode],[data-unified-pay-refresh],[data-pay-package-tab],[data-pay-payment-tab],[data-pay-edit-agreement]')")
 patch("if(b.dataset.unifiedEmployee){unifiedPayView.id=b.dataset.unifiedEmployee;","if(b.dataset.payEditAgreement){const r=S.employeeDirectory?.records?.[b.dataset.payEditAgreement];if(r)window.AdvanceEmployee.agreement(r.role,r.id);return}if(b.dataset.payPackageTab){advancePayPackageFilter=b.dataset.payPackageTab;unifiedPayView.id='';render();return}if(b.dataset.payPaymentTab){advancePayPaymentFilter=b.dataset.payPaymentTab;render();return}if(b.dataset.unifiedEmployee){unifiedPayView.id=b.dataset.unifiedEmployee;")
 # Distinguish saved package labels and payment status in record tables.
 patch("['Employee','Net pay','Paid','Balance','Pay date'],roster.map(r=>{const a=by(r.id,month);return [label(r),...money(a),a?.payDate||'—']})","['Employee','Package','Net pay','Paid','Balance','Pay date'],roster.map(r=>{const a=by(r.id,month);return [label(r),advancePayPackageLabel(a?.payPackage||advancePayrollPackage(r,month,rows)),...money(a),a?.payDate||'—']})")
 patch("['Month','Net pay','Paid','Balance','Pay date'],months.map(m=>{const a=by(id,m);return [m,...money(a),a?.payDate||'—']})","['Month','Package','Net pay','Paid','Balance','Pay date'],months.map(m=>{const a=by(id,m);return [m,a?advancePayPackageLabel(a.payPackage):'—',...money(a),a?.payDate||'—']})")
 p.write_text(s)
 css=root/'compact.css';css.write_text(css.read_text()+'''
.advance-pay-package-tabs{display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr));gap:6px;margin:8px 0}
.advance-pay-package-tabs button{min-width:0;display:grid;gap:3px;white-space:normal;padding:7px 3px}
.advance-pay-package-tabs button small{font-size:11px}
.advance-pay-package-tabs button[data-pay-package-tab="silver"],[data-package="silver"].advance-pay-package-chip,[data-package="silver"].advance-pay-package-banner{border-color:#a5b9c9}
.advance-pay-package-tabs button[data-pay-package-tab="gold"],[data-package="gold"].advance-pay-package-chip,[data-package="gold"].advance-pay-package-banner{border-color:#d3a52c}
.advance-pay-package-tabs button[data-pay-package-tab="platinum"],[data-package="platinum"].advance-pay-package-chip,[data-package="platinum"].advance-pay-package-banner{border-color:#78b6db}
.advance-pay-package-tabs button[aria-pressed="true"]{outline:2px solid var(--appearance-accent,#ad8e38);outline-offset:1px}
.advance-pay-package-chip{border:1px solid currentColor;border-radius:5px;padding:2px 4px}
.advance-pay-package-banner{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;border-width:2px;align-items:center}
''')
 subprocess.run(['node','--check',str(p)],check=True)

 subprocess.run(['node',str(HERE/'test-package-pay-tabs.cjs'),str(root)],check=True)
