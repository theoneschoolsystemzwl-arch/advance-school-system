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
 patch('employee.js','let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,packageControls=null,appointmentControls=null,appointmentSection=null,roleReady=false;','let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,packageControls=null,appointmentControls=null,appointmentSection=null,roleReady=false,smartWorksheet=null,monthlyPolicyControls=null;', (HERE/'advance-smart-salary.js').read_text()+'\n'+(HERE/'advance-smart-salary-form.js').read_text()+'\n'+(HERE/'advance-monthly-policy-form.js').read_text())
 patch('employee.js','authorityPanel=unifiedStaffFormAuthorities(f,role,r);','smartWorksheet?.section.remove();monthlyPolicyControls?.section.remove();smartWorksheet=advanceSmartSalaryWorksheet(f,role,r?.id);monthlyPolicyControls=advanceMonthlyPolicyControls(f,role,r?.id,packageControls);\n authorityPanel=unifiedStaffFormAuthorities(f,role,r);')
 patch('employee.js',"const privateDetails=details?await details(fd):null;","const smartAssessment=smartWorksheet?await smartWorksheet.prepare():null,monthlyPolicy=monthlyPolicyControls?.prepare();const privateDetails=details?await details(fd):null;")
 patch('employee.js',"preview.textContent=unifiedStaffLabel(entry);","try{if(smartAssessment)await BOOT.advanceSalaryAssessmentWrite(id,smartAssessment.expected,smartAssessment.record,smartAssessment.files);if(monthlyPolicy)await BOOT.advanceMonthlyPolicyWrite(id,monthlyPolicy.expected,monthlyPolicy.record)}catch(e){throw Error('Agreement saved but private payroll settings failed. Reopen and retry: '+e.message)}preview.textContent=unifiedStaffLabel(entry);")
 patch('employee.js',"function profileRows(r){","""function advanceSalaryProfileRows(v){if(!v?.payload)return [];const a=JSON.parse(v.payload);return [['Salary assessment effective month',v.effectiveMonth],['Qualification assessment',(a.degrees||[]).map(d=>[d.degree,d.year,d.status,d.total?Math.round(d.obtained*100/d.total)+'%':''].filter(Boolean).join(' · ')).join('; ')],['Prior school experience',(a.experience||[]).map(j=>[j.school,j.designation,j.start,j.end,j.certificateVerified?'Certificate verified':'Unverified'].filter(Boolean).join(' · ')).join('; ')],['Computer experience',a.computer?a.computerYears+' years':'No'],['Total assessment points',a.model?.points??'—'],['Point value (PKR)',v.pointRate],['Salary proposed (PKR)',a.model?.agreementPay??'—']]}
function profileRows(r){""")
 patch('employee.js',"const printable=[...profileRows(r),...(confidential?advanceExtraProfileRows(confidential.details||{}):[])];","const assessment=r.role==='Teacher'?await BOOT.advanceSalaryAssessmentRead(r.id):null;const printable=[...profileRows(r),...(confidential?advanceExtraProfileRows(confidential.details||{}):[]),...advanceSalaryProfileRows(assessment)];")
 patch('employee.js',"for(const [k,val] of advanceExtraProfileRows(v.details||{}))line(privateHost,k,val)","for(const [k,val] of advanceExtraProfileRows(v.details||{}))line(privateHost,k,val);if(r.role==='Teacher')BOOT.advanceSalaryAssessmentRead(r.id).then(a=>{for(const [k,val] of advanceSalaryProfileRows(a))line(privateHost,k,val)}).catch(e=>privateHost.append(E('p','Assessment unavailable: '+e.message)))")
 if (root/'bootstrap.js').exists():
  patch('bootstrap.js','window.__advanceBoot={mode,initial,','window.__advanceBoot={advanceSalaryPolicyRead,advanceSalaryPolicyWrite,advanceAnnualLedgerRead,advanceAnnualLedgerEntryRead,advanceAnnualPayWrite,advanceSalaryAssessmentRead,advanceSalaryAssessmentWrite,advanceSalaryEvidenceRead,advanceMonthlyPolicyRead,advanceMonthlyPolicyWrite,mode,initial,',(HERE/'advance-salary-policy-client.js').read_text()+'\n'+(HERE/'advance-annual-incentive.js').read_text()+'\n'+(HERE/'advance-annual-storage-client.js').read_text()+'\n'+(HERE/'advance-payroll-completion-client.js').read_text())
 # Production safe add-on: monthly salary formula remains unchanged; conditional incentive requires Owner confirmation.
 patch('academic.js','function payGenerate(x,c){','function payGenerate(x,c){',(HERE/'advance-annual-incentive.js').read_text()+'\n'+(HERE/'advance-annual-pay-ui.js').read_text()+'\n'+(HERE/'advance-monthly-pay-runtime.js').read_text())
 patch('academic.js',"+'</div><div class=\"error\" role=\"alert\"></div>'+(can?", "+'</div>'+advanceAnnualPayPanel({x,t,month:c.month,pkg:q.rule.payPackage,basic:q.basic,attendance:x.tossAttendance?.teacher?.[t.id]||{},old:r,contract:t.agreementType==='Permanent'?'Permanent':t.agreementDuration})+'<div class=\"error\" role=\"alert\"></div>'+(can?")
 patch('academic.js',"await BOOT.flush();await BOOT.teacherPayWrite(x.id,id,old?.revision||0,{...q.calc,teacherId:c.teacher.id,teacherName:c.teacher.name,sessionId:x.id,sessionName:x.name,month:c.month,payDate:today(),special:q.special,frozen:action==='freeze'||q.calc.status==='Paid',paymentUnlocked:false});", """await BOOT.flush();const record={...q.calc,teacherId:c.teacher.id,teacherName:c.teacher.name,sessionId:x.id,sessionName:x.name,month:c.month,payDate:today(),special:q.special,frozen:action==='freeze'||q.calc.status==='Paid',paymentUnlocked:false};
 if(old?.annualCycleMonth){const ap=old.annualPayoutPaisa/100;record.annualPayoutPaisa=old.annualPayoutPaisa;record.annualCycleMonth=old.annualCycleMonth;record.gross=old.gross;record.net=old.net;record.paid=Math.min(Math.max(0,Math.round(Number(q.adjust.paid)||0)),record.net);record.balance=record.net-record.paid;record.status=record.paid===record.net?'Paid':record.paid?'Partial Paid':'Pending';record.frozen=true;}
 if(!await advanceAnnualSaveChoice(f,{x,t:c.teacher,pkg:q.rule.payPackage,basic:q.basic,attendance:x.tossAttendance?.teacher?.[c.teacher.id]||{},contract:c.teacher.agreementType==='Permanent'?'Permanent':c.teacher.agreementDuration},record,old?.revision||0))await BOOT.teacherPayWrite(x.id,id,old?.revision||0,record);""")
 patch('academic.js',"return {ok:true,pay:advancePackagePay({dates,attendance,","""const pp=advanceMonthlyPolicyFor(t.id,month);if(pp.loading)throw Error('Loading private pay policy…');if(pp.error)throw Error(pp.error);if(pp.policy){const m=advanceMonthlyPolicyCalculation({x,t,month,pkg:payPackage,basic,attendance,policy:pp.policy});return {ok:true,attendance,pay:{base:m.basePaisa/100,overtimePay:m.overtimePaisa/100},daily:true}}
 return {ok:true,attendance,pay:advancePackagePay({dates,attendance,""")
 patch('academic.js',"+'</div></fieldset><p data-staff-pay-preview></p>", "+'</div></fieldset>'+advanceAnnualPayPanel({x,t,month:staffPayState.month,pkg,basic:baseSalary,attendance:staffCalc?.attendance||{},old,contract:t.agreementType==='Permanent'?'Permanent':t.agreementDuration})+'<p data-staff-pay-preview></p>")
 patch('academic.js',"await BOOT.flush();await BOOT.staffPayWrite(x.id,t.id+'_'+month,Number(f.dataset.revision),{...q,sessionId:x.id,role,staffId:t.id,staffName:t.name,month,payDate:today()});", """await BOOT.flush();const rec={...q,sessionId:x.id,role,staffId:t.id,staffName:t.name,month,payDate:today(),...(prior?.annualCycleMonth?{annualPayoutPaisa:prior.annualPayoutPaisa,annualCycleMonth:prior.annualCycleMonth}:{})};
 const annualAttendance=prior?{}:advanceStaffPackageCalculation(x,t,month,pkg,agreement?.salary??t.salary).attendance;
 if(!await advanceAnnualSaveChoice(f,{x,t,pkg,basic:agreement?.salary??t.salary,attendance:annualAttendance||{},contract:t.agreementType==='Permanent'?'Permanent':t.agreementDuration},rec,Number(f.dataset.revision)))await BOOT.staffPayWrite(x.id,t.id+'_'+month,Number(f.dataset.revision),rec);""")
 patch('academic.js',"return {old,rule,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc,calcError};","""if(!old&&rule?.payPackage){const p=advanceMonthlyPolicyFor(t.id,month);if(p.loading){calc=null;calcError='Loading private pay policy…'}else if(p.error){calc=null;calcError=p.error}else if(p.policy)try{const m=advanceMonthlyPolicyCalculation({x,t,month,pkg:rule.payPackage,basic,attendance,policy:p.policy});calc=advanceDailyTeacherResult(calc||{basic,system,bonusRule,overtimeMode,payPackage:rule.payPackage},m,adjust);calcError=''}catch(e){calc=null;calcError=e.message}}
 if(old?.payRuleVersion==='daily-annual-v1'&&!old.annualCycleMonth){const n=v=>Math.max(0,Math.round(Number(v)||0)),gross=old.baseAttendancePay+old.overtimePay+n(adjust.bonus)+n(adjust.previous),net=Math.max(0,gross-n(adjust.advance)-n(adjust.cut)-n(adjust.tax)-n(adjust.fine)),paid=Math.min(net,n(adjust.paid));calc={...old,...adjust,gross,net,paid,balance:net-paid,status:paid===net?'Paid':paid?'Partial Paid':'Pending'};calcError=''}
 if(old?.annualCycleMonth&&calc){const paid=Math.min(old.net,Math.max(0,Math.round(Number(adjust.paid)||0)));calc={...old,paid,balance:old.net-paid,status:paid===old.net?'Paid':paid?'Partial Paid':'Pending'}}return {old,rule,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc,calcError};""")

 # Show the version of the daily rule on the saved pay slip instead of silently changing its formula.
 patch('academic.js',"['Per day',payMoney(r.perDay)]","...(r.payRuleVersion==='daily-annual-v1'?[['Monthly rule','Daily · non-Sunday days']]:[]),['Per day',payMoney(r.perDay)]")
 # Preserve existing ledger payout in pay history by displaying a dedicated line.
 patch('academic.js',"function payGrid(r){return '<div class=\"teacher-pay-grid\">'+payFields(r).map","function payGrid(r){return '<div class=\"teacher-pay-grid\">'+(r.annualCycleMonth?[...payFields(r),['Annual Bonus payout',payMoney(r.annualPayoutPaisa/100)],['Annual cycle',r.annualCycleMonth+' / 12']]:payFields(r)).map")
 patch('academic.js',"['Basic pay',r.basic],['Bonus',r.bonus],['Deduction',r.deduction]","['Basic pay',r.basic],['Bonus',r.bonus],...(r.annualCycleMonth?[['Annual payout (included)',r.annualPayoutPaisa]]:[]),['Deduction',r.deduction]")

 patch('academic.js',"if(pkg)html+='<p>Payroll package: '+esc(advancePayPackageNames[pkg])","if(staffCalc?.daily)html+='<p>Daily payroll policy · statutory overtime paid monthly</p>';if(pkg)html+='<p>Payroll package: '+esc(advancePayPackageNames[pkg])")

 # Install independently tested scoped class portal after payroll changes.
 import runpy,subprocess
 runpy.run_path(str(Path(__file__).with_name('advance-class-scope-build.py')))['apply'](root)
 subprocess.run(['node',str(Path(__file__).with_name('test-class-scope.cjs'))],check=True)
 subprocess.run(["node",str(Path(__file__).with_name("test-role-panels.cjs"))],check=True)

 # Replace the visual agreement layout after all legacy handlers and private forms are installed.
 runpy.run_path(str(Path(__file__).with_name('advance-agreement-four-section-build.py')))['apply'](root)

 # Use fresh HTML navigation and show the installed agreement revision.
 runpy.run_path(str(Path(__file__).with_name('advance-master-freshness.py')))['apply'](root)

 # Apply the same compact agreement structure to the saved profile and its export.
 runpy.run_path(str(Path(__file__).with_name('advance-compact-staff-profile.py')))['apply'](root)

 # Separate salary assessment basis from attendance package on the actual new/edit form.
 runpy.run_path(str(Path(__file__).with_name('advance-salary-basis.py')))['apply'](root)
