"""Master-only conditional annual incentive and Smart Salary integration."""
from pathlib import Path
HERE=Path(__file__).resolve().parent
def apply(root):
 root=Path(root)
 def patch(name,anchor,replacement,prefix=''):
  p=root/name;s=p.read_text()
  assert s.count(anchor)==1,(name,anchor,s.count(anchor))
  if prefix:
   # All three scripts use private IIFEs; helpers must stay inside their own closure.
   markers=["(()=>{'use strict';","(()=>{\n'use strict';"]
   matched=[m for m in markers if m in s];assert len(matched)==1,(name,matched)
   s=s.replace(matched[0],matched[0]+'\n'+prefix+'\n',1)
  p.write_text(s.replace(anchor,replacement,1))
 patch('employee.js','let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,packageControls=null,appointmentControls=null,appointmentSection=null,roleReady=false;','let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,packageControls=null,appointmentControls=null,appointmentSection=null,roleReady=false,smartWorksheet=null;', (HERE/'advance-smart-salary.js').read_text()+'\n'+(HERE/'advance-smart-salary-form.js').read_text())
 patch('employee.js','authorityPanel=unifiedStaffFormAuthorities(f,role,r);','smartWorksheet?.remove();smartWorksheet=advanceSmartSalaryWorksheet(f,role);\n authorityPanel=unifiedStaffFormAuthorities(f,role,r);')
 if (root/'bootstrap.js').exists():
  patch('bootstrap.js','window.__advanceBoot={mode,initial,','window.__advanceBoot={advanceSalaryPolicyRead,advanceSalaryPolicyWrite,advanceAnnualLedgerRead,advanceAnnualLedgerEntryRead,advanceAnnualPayWrite,mode,initial,',(HERE/'advance-salary-policy-client.js').read_text()+'\n'+(HERE/'advance-annual-incentive.js').read_text()+'\n'+(HERE/'advance-annual-storage-client.js').read_text())
 # Production safe add-on: monthly salary formula remains unchanged; conditional incentive requires Owner confirmation.
 patch('academic.js','function payGenerate(x,c){','function payGenerate(x,c){',(HERE/'advance-annual-incentive.js').read_text()+'\n'+(HERE/'advance-annual-pay-ui.js').read_text())
 patch('academic.js',"+'</div><div class=\"error\" role=\"alert\"></div>'+(can?", "+'</div>'+advanceAnnualPayPanel({x,t,month:c.month,pkg:q.rule.payPackage,basic:q.basic,attendance:x.tossAttendance?.teacher?.[t.id]||{},old:r,contract:t.agreementType==='Permanent'?'Permanent':t.agreementDuration})+'<div class=\"error\" role=\"alert\"></div>'+(can?")
 patch('academic.js',"await BOOT.flush();await BOOT.teacherPayWrite(x.id,id,old?.revision||0,{...q.calc,teacherId:c.teacher.id,teacherName:c.teacher.name,sessionId:x.id,sessionName:x.name,month:c.month,payDate:today(),special:q.special,frozen:action==='freeze'||q.calc.status==='Paid',paymentUnlocked:false});", """await BOOT.flush();const record={...q.calc,teacherId:c.teacher.id,teacherName:c.teacher.name,sessionId:x.id,sessionName:x.name,month:c.month,payDate:today(),special:q.special,frozen:action==='freeze'||q.calc.status==='Paid',paymentUnlocked:false};
 if(old?.annualCycleMonth){const ap=old.annualPayoutPaisa/100;record.annualPayoutPaisa=old.annualPayoutPaisa;record.annualCycleMonth=old.annualCycleMonth;record.gross=old.gross;record.net=old.net;record.paid=Math.min(Math.max(0,Math.round(Number(q.adjust.paid)||0)),record.net);record.balance=record.net-record.paid;record.status=record.paid===record.net?'Paid':record.paid?'Partial Paid':'Pending';record.frozen=true;}
 if(!await advanceAnnualSaveChoice(f,{x,t:c.teacher,pkg:q.rule.payPackage,basic:q.basic,attendance:x.tossAttendance?.teacher?.[c.teacher.id]||{},contract:c.teacher.agreementType==='Permanent'?'Permanent':c.teacher.agreementDuration},record,old?.revision||0))await BOOT.teacherPayWrite(x.id,id,old?.revision||0,record);""")
 patch('academic.js',"return {ok:true,pay:advancePackagePay({dates,attendance,","return {ok:true,attendance,pay:advancePackagePay({dates,attendance,")
 patch('academic.js',"+'</div></fieldset><p data-staff-pay-preview></p>", "+'</div></fieldset>'+advanceAnnualPayPanel({x,t,month:staffPayState.month,pkg,basic:baseSalary,attendance:staffCalc?.attendance||{},old,contract:t.agreementType==='Permanent'?'Permanent':t.agreementDuration})+'<p data-staff-pay-preview></p>")
 patch('academic.js',"await BOOT.flush();await BOOT.staffPayWrite(x.id,t.id+'_'+month,Number(f.dataset.revision),{...q,sessionId:x.id,role,staffId:t.id,staffName:t.name,month,payDate:today()});", """await BOOT.flush();const rec={...q,sessionId:x.id,role,staffId:t.id,staffName:t.name,month,payDate:today(),...(prior?.annualCycleMonth?{annualPayoutPaisa:prior.annualPayoutPaisa,annualCycleMonth:prior.annualCycleMonth}:{})};
 const annualAttendance=prior?{}:advanceStaffPackageCalculation(x,t,month,pkg,agreement?.salary??t.salary).attendance;
 if(!await advanceAnnualSaveChoice(f,{x,t,pkg,basic:agreement?.salary??t.salary,attendance:annualAttendance||{},contract:t.agreementType==='Permanent'?'Permanent':t.agreementDuration},rec,Number(f.dataset.revision)))await BOOT.staffPayWrite(x.id,t.id+'_'+month,Number(f.dataset.revision),rec);""")
 patch('academic.js',"return {old,rule,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc,calcError};","""if(old?.annualCycleMonth&&calc){const paid=Math.min(old.net,Math.max(0,Math.round(Number(adjust.paid)||0)));calc={...old,paid,balance:old.net-paid,status:paid===old.net?'Paid':paid?'Partial Paid':'Pending'}}return {old,rule,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc,calcError};""")

 # Preserve existing ledger payout in pay history by displaying a dedicated line.
 patch('academic.js',"function payGrid(r){return '<div class=\"teacher-pay-grid\">'+payFields(r).map","function payGrid(r){return '<div class=\"teacher-pay-grid\">'+(r.annualCycleMonth?[...payFields(r),['Annual Bonus payout',payMoney(r.annualPayoutPaisa/100)],['Annual cycle',r.annualCycleMonth+' / 12']]:payFields(r)).map")
 patch('academic.js',"['Basic pay',r.basic],['Bonus',r.bonus],['Deduction',r.deduction]","['Basic pay',r.basic],['Bonus',r.bonus],...(r.annualCycleMonth?[['Annual payout (included)',r.annualPayoutPaisa]]:[]),['Deduction',r.deduction]")
