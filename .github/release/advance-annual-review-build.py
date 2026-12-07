"""Explicit sandbox/review build only. Does not alter production payroll."""
from pathlib import Path
HERE=Path(__file__).resolve().parent
def apply(root):
 root=Path(root)
 def patch(name,anchor,replacement,prefix=''):
  p=root/name;s=p.read_text()
  assert s.count(anchor)==1,(name,anchor,s.count(anchor))
  p.write_text(prefix+'\n'+s.replace(anchor,replacement,1))
 patch('employee.js','let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,packageControls=null,appointmentControls=null,appointmentSection=null,roleReady=false;','let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,packageControls=null,appointmentControls=null,appointmentSection=null,roleReady=false,smartWorksheet=null;', (HERE/'advance-smart-salary.js').read_text()+'\n'+(HERE/'advance-smart-salary-form.js').read_text())
 patch('employee.js','authorityPanel=unifiedStaffFormAuthorities(f,role,r);','smartWorksheet?.remove();smartWorksheet=advanceSmartSalaryWorksheet(f,role);\n authorityPanel=unifiedStaffFormAuthorities(f,role,r);')
 if (root/'bootstrap.js').exists():
  patch('bootstrap.js','window.__advanceBoot={mode,initial,','window.__advanceBoot={advanceSalaryPolicyRead,advanceSalaryPolicyWrite,mode,initial,',(HERE/'advance-salary-policy-client.js').read_text())
 # Add non-financial preview; deliberately no monthly pay changes, writes or vesting.
 patch('academic.js','function payGenerate(x,c){','''function annualReviewPanel(x,t,q,month){
 if(!q.rule?.payPackage)return '';
 try{
 const snap=advanceAnnualMonth({month,agreementPaisa:Math.round(q.basic*100),payPackage:q.rule.payPackage,contract:t.agreementDuration==='1 Year'?'1 Year':t.agreementType==='Permanent'?'Permanent':t.agreementDuration,attendance:x.tossAttendance?.teacher?.[t.id]||{},timing:d=>taTiming(x,d),join:t.joiningDate,leave:t.leavingDate,asOf:today(),protectedDay:d=>taAuto(x,d)&&taAuto(x,d)!=='S'});
 return '<section class="panel"><h3>Annual Bonus Ledger — review only</h3><p>Not included in monthly salary; no incentive has been saved.</p>'+(!snap.eligible?'<p>Not eligible: requires permanent or 1-year agreement.</p>':'<div class="teacher-pay-grid">'+[['Qualified Sundays',snap.qualifiedSundays.length],['Sunday accrual',payMoney(snap.sundayPaisa/100)],['Extra-time accrual',payMoney(snap.extraPaisa/100)],['Potential reduction of unvested incentive',payMoney(snap.priorForfeitPaisa/100)],['Unverified workdays',snap.unknownDays.length]].map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>')+'</section>';
 }catch(e){return '<section class="panel"><h3>Annual Bonus Ledger — review only</h3><p>'+esc(e.message)+'</p></section>'}
}
function payGenerate(x,c){''',(HERE/'advance-annual-incentive.js').read_text())
 patch('academic.js',"+'</form></article>';\n}\nfunction payHistory", "+'</form></article>'+annualReviewPanel(x,t,q,c.month);\n}\nfunction payHistory")
