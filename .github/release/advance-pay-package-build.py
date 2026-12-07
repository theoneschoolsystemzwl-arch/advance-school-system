"""Master payroll packages; review-only private and class features remain disabled by default."""
from pathlib import Path
import subprocess
HERE=Path(__file__).resolve().parent
def apply(root, review_private=False):
 def edit(name,fn):
  p=root/name;s=p.read_text();p.write_text(fn(s))
 def patch(s,a,b):
  assert s.count(a)==1,(a[:100],s.count(a))
  return s.replace(a,b,1)
 def employee(s):
  s=patch(s,'function agreement(role,existing=null,source=null,mount=false){',(HERE/'advance-pay-packages.js').read_text()+'\n'+(HERE/'advance-pay-package-form.js').read_text()+'\nconst REVIEW_PRIVATE='+str(review_private).lower()+';\nfunction agreement(role,existing=null,source=null,mount=false){')
  s=patch(s,'let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,roleReady=false;',"""let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,packageControls=null,appointmentControls=null,appointmentSection=null,roleReady=false;
 let details=null;""")
  s=patch(s,'authorityPanel?.remove();authorityPanel=unifiedStaffFormAuthorities(f,role,r);',"""authorityPanel?.remove();packageControls?.section.remove();appointmentSection?.remove();details?.host.remove();details=REVIEW_PRIVATE?advancePrivateAgreementDetails(f,r?.id,role):null;
 const prior=role==='Teacher'&&r?window.AdvanceTeacherAgreement.read(r.id):r;
 packageControls=advancePackageControls(f,prior||r||source,role);
 if(REVIEW_PRIVATE){const appointmentHost=E('div');appointmentHost.className='advance-appointment-host';f.append(appointmentHost);appointmentSection=appointmentHost;appointmentControls=advanceAppointmentControls(appointmentHost,prior||r||source,role);}
 authorityPanel=unifiedStaffFormAuthorities(f,role,r);
 if(role==='Admin')for(const check of authorityPanel.querySelectorAll('[name=requestedFullOwnerAuthority],[name=full-owner-authority]'))check.addEventListener('change',()=>packageControls.setAdministrator(check.checked));
 if(teacherControls){for(const key of ['teacherPaySystem','bonusPayRule','payRuleUnlock']){const i=f.querySelector('[name="'+key+'"]');if(i)i.closest('label').hidden=true}
 const month=f.querySelector('[name=payRuleEffectiveMonth]');if(month&&prior&&!prior.payPackage){const now=today().slice(0,7);month.value=now>=month.min&&now<=month.max?now:month.value}}
 const status=f.querySelector('[name=employmentStatus]'),leave=f.querySelector('[name=leavingDate]');if(status&&leave){status.addEventListener('change',()=>{if(status.value==='Leave'&&!leave.value)leave.value=today();if(status.value==='Active')leave.value=''})}""")
  s=patch(s,"...(role==='Teacher'?{}:commonControls.values(fd))};","...(role==='Teacher'?{}:commonControls.values(fd)),...(appointmentControls?appointmentControls(fd):{}),payPackage:packageControls.value,payAdministrator:packageControls.administrator};")
  s=patch(s,"const image=await imageFile(fd.get('photo'));const reserved=","if(role!=='Teacher'&&r){const month=profile.payRuleEffectiveMonth,oldVersion=(r.agreementHistory||[]).filter(v=>v.month<=month).sort((a,b)=>b.month.localeCompare(a.month))[0],oldPackage=oldVersion?.payPackage||(!oldVersion?r.payPackage:'')||'';if(oldPackage!==profile.payPackage){const x=current();if(!x)throw Error('Select academic session first.');const saved=await BOOT.staffPayRead(x.id);if(saved.some(v=>v.staffId===r.id&&v.month>=month))throw Error('Saved payroll keeps its original package. Choose an effective month after the last saved pay.')}}const privateDetails=details?await details(fd):null;const image=await imageFile(fd.get('photo'));const reserved=")
  s=patch(s,"preview.textContent=unifiedStaffLabel(entry);","try{if(privateDetails)await BOOT.advanceEmploymentPrivateWrite(id,'agreement',privateDetails.expected,{details:privateDetails.details})}catch(e){throw Error('Agreement saved; private details failed. Reopen profile and retry: '+e.message)}preview.textContent=unifiedStaffLabel(entry);")
  s=patch(s,"const teacherValues=role==='Teacher'?teacherControls?.values(fd):null;","const teacherValues=role==='Teacher'?{...teacherControls?.values(fd),payPackage:profile.payPackage,payRuleUnlock:true}:null;")
  # Salary must be editable with a new effective month; retain legacy rule flags for older months.
  s=patch(s,"salary.readOnly=locked;effective.readOnly=false;","salary.readOnly=false;effective.readOnly=false;")
  s=patch(s,"const snapshot=r=>({month:r.payRuleEffectiveMonth", "const snapshot=r=>({payPackage:r.payPackage||'',month:r.payRuleEffectiveMonth")
  s=patch(s,"for(const [name,label] of fields)line(box,label,agreementProfile?.[name]??r[name]);","for(const [name,label] of fields)line(box,label,agreementProfile?.[name]??r[name]);line(box,'Payroll package',advancePayPackageNames[agreementProfile?.payPackage||r.payPackage]||'Legacy agreement');if(REVIEW_PRIVATE){const privateHost=E('section');privateHost.className='toss-agreement-card';box.append(privateHost);BOOT.advanceEmploymentPrivateRead(r.id,'agreement').then(v=>{for(const [k,val] of advanceExtraProfileRows(v.details||{}))line(privateHost,k,val)}).catch(e=>privateHost.append(E('p','Private agreement unavailable: '+e.message)))}")
  s=patch(s,"['Profile status',r.status],['Agreement terms',r.terms]","['Payroll package',advancePayPackageNames[a?.payPackage||r.payPackage]||'Legacy agreement'],['Profile status',r.status],['Agreement terms',r.terms]")
  s=patch(s,'function profileRows(r){',"""function advanceExtraProfileRows(r){return [['Mother name',r.motherName||'—'],['Father phone',r.familyFatherPhone||r.fatherPhone||'—'],['Brothers',r.brotherCount||'—'],['Sisters',r.sisterCount||'—'],['Marriage date',r.marriageDate||'—'],['Family members',(r.siblings||[]).map(v=>[v.name,v.relation,v.qualification].filter(Boolean).join(' · ')).join('; ')],['Qualifications',(r.education||[]).map(v=>Object.values(v).filter(Boolean).join(' · ')).join('; ')],['Experience',(r.experienceHistory||[]).map(v=>Object.values(v).filter(Boolean).join(' · ')).join('; ')],['Bank / payment service',r.bankName||'—'],['Account / wallet number',r.accountNumber||'—']]}
function profileRows(r){""")
  s=patch(s,"window.AdvanceEmployee={resetRegistration:","""async function advanceMarkEmploymentLeave(id,date,sessionId){
 guard();const r=data().records[id],x=current();if(!r||!unifiedStaffCanEdit(r.role)||!x||x.id!==sessionId||['Closed','Historical'].includes(x.status)||!validISO(date)||date<x.start||date>x.end||date>today()||r.joiningDate&&date<r.joiningDate)throw Error('Choose a valid leave date in this session.');
 const before={...r},membership=clone(x.teacherMembership||{});
 r.employmentStatus='Leave';r.leavingDate=date;
 if(r.role==='Teacher'){const m=x.teacherMembership?.[id];const profile=window.AdvanceTeacherAgreement.read(id);if(!profile){Object.assign(r,before);throw Error('Teacher agreement not found in session.')}x.teacherMembership??={};x.teacherMembership[id]={...m,profile:{...profile,employmentStatus:'Leave'},start:m?.start||profile.joiningDate,status:'Leave',leave:date}}
 try{await persist()}catch(e){Object.assign(r,before);x.teacherMembership=membership;throw e}
}
window.AdvanceEmployee={markEmploymentLeave:advanceMarkEmploymentLeave,resetRegistration:""")
  # Preserve leave and overtime on administrator/worker attendance.
  s=patch(s,"input(f,'Out time','out','time');submit(f,'Save attendance (Owner record)'","input(f,'Out time','out','time');for(const [k,l] of [['leaveOut','Short leave out'],['leaveIn','Short leave in'],['overtimeIn','Overtime in'],['overtimeOut','Overtime out']])input(f,l,k,'time');const markLabel=E('label','Full-day status'),mark=E('select');mark.name='payDayStatus';for(const [v,l] of [['','Normal / not marked'],['approved','Approved leave'],['absent','Unapproved absence']]){const o=E('option',l);o.value=v;mark.append(o)}markLabel.append(mark);f.append(markLabel);submit(f,'Save attendance (Owner record)'")
  s=patch(s,"const a={in:String(fd.get('in')||''),out:String(fd.get('out')||'')};","const a=Object.fromEntries(['in','out','leaveOut','leaveIn','overtimeIn','overtimeOut'].map(k=>[k,String(fd.get(k)||'')]));for(const [a1,b1] of [['leaveOut','leaveIn'],['overtimeIn','overtimeOut']])if(!!a[a1]!==!!a[b1]||a[a1]&&a[b1]<a[a1])throw Error('Enter matching start and end times.');")
  s=patch(s,"r.attendance[date]=a;","a.payDayStatus=String(fd.get('payDayStatus')||'');(r.attendance??={})[date]=a;")
  s=patch(s,"['Single','Married','Divorced','Widowed']","['Single','Engaged','Married','Divorced','Widowed']")
  s=patch(s,"function exportProfile(r,pdf){guard();","async function exportProfile(r,pdf){guard();const confidential=REVIEW_PRIVATE?await BOOT.advanceEmploymentPrivateRead(r.id,'agreement'):null;const printable=[...profileRows(r),...(confidential?advanceExtraProfileRows(confidential.details||{}):[])];")
  s=patch(s,"window.AdvanceProfilePDF.download(r,profileRows(r))","window.AdvanceProfilePDF.download(r,printable)")
  s=patch(s,"for(const [key,value] of profileRows(r))line(article","for(const [key,value] of printable)line(article")
  # Remove legacy package label from visible profile and print for new agreements.
  s=patch(s,"line(box,'Pay system',agreementProfile.teacherPaySystem==='time'?'Gold — Hour & Bonus Pay':'Silver — Attendance Day Pay');line(box,'Gold rule',agreementProfile.bonusPayRule);","if(!agreementProfile.payPackage){line(box,'Legacy pay system',agreementProfile.teacherPaySystem==='time'?'Gold — Hour & Bonus Pay':'Silver — Attendance Day Pay');line(box,'Legacy Gold rule',agreementProfile.bonusPayRule);}")
  s=patch(s,"['Pay rule',a.teacherPaySystem==='time'?'Gold':'Silver'],['Gold bonus rule',a.bonusPayRule||'basic'],","...(!a.payPackage?[['Legacy pay rule',a.teacherPaySystem==='time'?'Gold':'Silver'],['Legacy Gold rule',a.bonusPayRule||'basic']]:[]),")
  return s
 edit('employee.js',employee)
 def academic(s):
  s=patch(s,'function teacherPayCalculate({dates,attendance,timing,holiday,basic,system,bonusRule,overtimeMode,adjust,openingBonus=0,join=\'\',leave=\'\'}) {',(HERE/'advance-pay-packages.js').read_text()+"""
function teacherPayCalculate(args){
 const old=teacherPayCalculateLegacy(args);if(!args.payPackage)return old;
 const p=advancePackagePay(args),num=v=>Math.max(0,Number(v)||0),round=Math.round,adj=args.adjust;
 const platinum=args.payPackage==='platinum',sundayBonus=platinum?0:old.sundayBonus,holidayPay=platinum?0:old.holidayPay;
 const gross=round(Math.max(0,p.base+p.overtimePay+sundayBonus+holidayPay+num(adj.bonus)+num(adj.previous)));
 const net=round(Math.max(0,gross-num(adj.advance)-num(adj.cut)-num(adj.tax)-num(adj.fine))),paid=Math.min(net,round(num(adj.paid)));
 const bonusTotal=round(num(args.openingBonus)),bonusPaid=Math.min(bonusTotal,round(num(adj.bonusPaid)));
 return {...old,payPackage:args.payPackage,perHour:round(p.rate*6000)/100,scheduledMinutes:p.scheduled,regularPaidMinutes:p.regular,leaveMinutes:p.leaveMinutes,workingDays:p.workingDays,eligibleDays:p.eligible,presentDays:p.present,absentDays:platinum?p.unauthorized:p.eligible-p.present,approvedLeaveDays:p.approved,unverifiedDays:p.unverified,overtimeMinutes:p.overtime,overtimePay:round(p.overtimePay),sundayBonus,holidayPay,baseAttendancePay:round(p.base),attendanceDeduction:round(Math.max(0,args.basic-(platinum?p.base:p.regular*p.rate))),bonusMorningMinutes:0,bonusEveningMinutes:0,currentBonusEarned:0,bonusTotal,bonusPaid,bonusBalance:bonusTotal-bonusPaid,gross,net,paid,balance:net-paid,status:paid>=net&&net>0?'Paid':paid>0?'Partial Paid':'Pending'};
}
function teacherPayCalculateLegacy({dates,attendance,timing,holiday,basic,system,bonusRule,overtimeMode,adjust,openingBonus=0,join='',leave=''}) {""")
  s=patch(s,"'School Timing',...taTimeLabels,'Daily H.M'","'School Timing',...taTimeLabels,'Full-day status','Daily H.M'")
  s=patch(s,"+'<td data-ta-hours>'+taHM(teacherAttendanceMinutes(x,d,r))","+'<td><select data-ta-pay-day '+(editable&&!auto&&payAccess()?'':'disabled')+'>'+[['','Normal / unmarked'],['approved','Approved leave'],['absent','Unapproved absence']].map(([v,l])=>opt(v,l,r.payDayStatus||'')).join('')+'</select></td><td data-ta-hours>'+taHM(teacherAttendanceMinutes(x,d,r))")
  s=patch(s,"map(n=>[n.dataset.taTime,n.value]))}}","map(n=>[n.dataset.taTime,n.value])),payDayStatus:row.querySelector('[data-ta-pay-day]')?.value||''}}")
  s=patch(s,"if(e.target.matches('[data-ta-time]')){","if(e.target.matches('[data-ta-time],[data-ta-pay-day]')){")
  s=patch(s,"for(let i=0;i<6;i+=2){const a=v[taTimeFields[i]]","const mark=row.querySelector('[data-ta-pay-day]:not(:disabled)');if(mark&&payAccess()){if(!['','approved','absent'].includes(mark.value))throw Error('Invalid full-day status');v.payDayStatus=mark.value}for(let i=0;i<6;i+=2){const a=v[taTimeFields[i]]")
  s=patch(s,"source:'saved-month'};","source:'saved-month',payPackage:old.payPackage||''};")
  s=patch(s,"source:history.length?'agreement-history':'agreement-current'}","source:history.length?'agreement-history':'agreement-current',payPackage:effective.payPackage||''}")
  s=patch(s,"const teacherAgreementExtra=[","const teacherAgreementExtra=['payPackage','appointmentDuty','assignedClasses','requestedModuleAccess','employmentStatus',")
  s=patch(s,"history.push({effectiveMonth,agreementPay:","history.push({effectiveMonth,...(old.payPackage?{payPackage:old.payPackage}:{}),agreementPay:")
  s=patch(s,"{effectiveMonth:month,agreementPay:entry.agreementPay,","{effectiveMonth:month,...(entry.payPackage?{payPackage:entry.payPackage}:{}),agreementPay:entry.agreementPay,")
  s=patch(s,"const calc=teacherPayCalculate({dates,attendance,timing:d=>taTiming(x,d),holiday:d=>taAuto(x,d),basic,system,bonusRule,overtimeMode,adjust,","let calc=null,calcError='';try{calc=teacherPayCalculate({dates,attendance,timing:d=>taTiming(x,d),holiday:d=>taAuto(x,d),basic,system,bonusRule,overtimeMode,adjust,payPackage:rule?.payPackage,")
  s=patch(s,"join:t.joiningDate,leave:t.leavingDate});","join:t.joiningDate,leave:t.leavingDate});}catch(e){calcError=e.message}")
  s=patch(s,"return {old,rule,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc};","return {old,rule,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc,calcError};")
  s=patch(s,"if(!q.old?.frozen)f.querySelector('[data-pay-preview]').innerHTML=payGrid(q.calc)","if(!q.old?.frozen)f.querySelector('[data-pay-preview]').innerHTML=q.calc?payGrid(q.calc):esc(q.calcError||'Calculation pending')")
  s=patch(s,"if(!q.rule)return '<p class=\"empty\">Complete a Teacher Agreement","if(q.calcError)return '<p>'+esc(q.calcError)+'</p>';if(!q.rule)return '<p class=\"empty\">Complete a Teacher Agreement")
  s=patch(s,"q.rule?payGrid(q.old?.frozen?q.old:q.calc):","q.rule&&q.calc?payGrid(q.old?.frozen?q.old:q.calc):")
  s=patch(s,"if(old?.frozen||!q.rule||!f.reportValidity())","if(old?.frozen||!q.rule||!q.calc||!f.reportValidity())")
  s=patch(s,"['Absent',r.absentDays],['Basic hours'","['Absent',r.absentDays],...(r.payPackage==='platinum'?[['Approved leave',r.approvedLeaveDays||0],['Unmarked days (not deducted)',r.unverifiedDays||0]]:[]),['Basic hours'")
  s=patch(s,"esc(q.overtimeMode)+'</strong></div><div><small>Rule source","esc(q.rule.payPackage==='platinum'?'Not applicable':q.overtimeMode)+'</strong></div><div><small>Rule source")
  s=patch(s,"+'</div><details><summary>Sunday and holiday bonuses</summary>","+'</div><details '+(q.rule.payPackage==='platinum'?'hidden':'')+'><summary>Sunday and holiday bonuses</summary>")
  s=patch(s,"if(q.system==='time'&&q.dates.some","if(q.rule.payPackage!=='platinum'&&q.system==='time'&&q.dates.some")
  s=patch(s,"['Pay rule',r.system==='time'?'Gold · hourly':'Silver · daily']","['Pay rule',advancePayPackageNames[r.payPackage]||(r.system==='time'?'Legacy Gold':'Legacy Silver')]")
  s=patch(s,"esc(q.system==='day'?'Silver · Attendance Day Pay':q.bonusRule==='bonus'?'Gold · Bonus Time Pay':'Gold · Basic Hour Pay')","esc(advancePayPackageNames[q.rule.payPackage]||(q.system==='day'?'Legacy Silver':q.bonusRule==='bonus'?'Legacy Gold bonus':'Legacy Gold basic'))")
  s=patch(s,"return html+payGenerate(x,payState(x))+'<button type=\"button\" data-pay-reload>Refresh records</button>';","return html+payGenerate(x,payState(x))+advanceEmploymentPayActions(t,x,unifiedPayView.month)+'<button type=\"button\" data-pay-reload>Refresh records</button>';")
  s=patch(s,"return html+window.AdvanceStaffPayPage(unifiedPayRoutes[t.role][0],true);","return html+window.AdvanceStaffPayPage(unifiedPayRoutes[t.role][0],true)+advanceEmploymentPayActions(t,x,unifiedPayView.month);")
  s=patch(s,"function unifiedPayMonths(x){", """const EXTRA_PRIVATE_PAY="""+str(review_private).lower()+""";
function advanceEmploymentPayActions(t,x,month){
 const exists=t.role==='Teacher'?(payRows[x.id]||[]).some(r=>r.teacherId===t.id&&r.month===month):(staffPayRows[x.id]||[]).some(r=>r.staffId===t.id&&r.month===month);
 const editable=!['Closed','Historical'].includes(x.status);
 return '<section class="panel"><h3>Employment status</h3>'+(editable&&t.employmentStatus!=='Leave'&&!t.leavingDate?'<button type="button" data-employment-leave="'+esc(t.id)+'">Mark Leave</button>':'')+(EXTRA_PRIVATE_PAY&&exists?'<label>Payment receipt (PDF or photo)<input type="file" data-employment-receipt-file accept="application/pdf,image/*"></label><button type="button" data-employment-receipt="save" data-employee="'+esc(t.id)+'" data-month="'+esc(month)+'">Upload receipt</button><button type="button" data-employment-receipt="read" data-employee="'+esc(t.id)+'" data-month="'+esc(month)+'">Download saved receipt</button>':EXTRA_PRIVATE_PAY?'<p>Save payroll before uploading its payment receipt.</p>':'')+'<p data-employment-pay-status role="status"></p></section>';
}
if(typeof document!=='undefined')document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-employment-receipt],[data-employment-leave]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();if(!payAccess()||!staffPayAccess())return;
 const msg=b.closest('section').querySelector('[data-employment-pay-status]');b.disabled=true;
 try{
 if(b.dataset.employmentLeave){const date=prompt('Leave effective date (YYYY-MM-DD)',today());if(!date)return;await window.AdvanceEmployee.markEmploymentLeave(b.dataset.employmentLeave,date,current()?.id);render();return}
 const id=b.dataset.employee,month=b.dataset.month,x=current(),r=unifiedPayRows(x).find(v=>v.id===id&&v.month===month);
 if(!r)throw Error('Saved payroll record not found.');
 const receiptKey='receipt_'+x.id+'_'+month,prior=await BOOT.advanceEmploymentPrivateRead(id,receiptKey);
 if(b.dataset.employmentReceipt==='save'){
  if(['Closed','Historical'].includes(x.status))throw Error('Closed sessions are read only.');
  const file=b.closest('section').querySelector('[data-employment-receipt-file]').files[0];if(!file)throw Error('Choose a receipt file first.');
  const d=await advanceUploadDocument(file,advanceUploadLimits.agreement);const {name,mime,base64}=d;
  await BOOT.advanceEmploymentPrivateWrite(id,receiptKey,prior.revision||0,{receipt:{name,mime,base64}});msg.textContent='Receipt saved.';
 }else{
  const d=prior.receipt;if(!d)throw Error('No saved receipt yet.');
  const bytes=Uint8Array.from(atob(d.base64),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:d.mime})),a=document.createElement('a');a.href=url;a.download=d.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 }catch(err){msg.textContent=err.message||'Operation failed.'}finally{b.disabled=false}
},true);
function unifiedPayMonths(x){""")
  s=patch(s,"if(b.hasAttribute('data-unified-pay-refresh')){const x=current();","if(b.hasAttribute('data-unified-pay-refresh')){advanceStaffAttendanceCache.clear();const x=current();")
  # Staff payroll reads the saved effective-month agreement. Existing payroll keeps its amount.
  s=patch(s,"const basic=old?old.basic/100:(version?.salary??t.salary??'');const amount=k=>(old?.[k]||0)/100;", """const pkg=version?.payPackage||(!version?t.payPackage:'')||'';
 const baseSalary=version?.salary??t.salary??'';
 const staffCalc=old||!pkg?null:advanceStaffPackageCalculation(x,t,staffPayState.month,pkg,baseSalary);
 if(!old&&pkg&&!staffCalc?.ok)return html+'<p class="error">'+esc(staffCalc?.error||'Attendance not ready')+'</p></section>';
 const basic=old?old.basic/100:staffCalc?Math.round(staffCalc.pay.base*100)/100:baseSalary;const amount=k=>old?(old[k]||0)/100:k==='bonus'&&staffCalc?Math.round(staffCalc.pay.overtimePay*100)/100:0;
 if(pkg)html+='<p>Payroll package: '+esc(advancePayPackageNames[pkg])+(old?' · Saved month':' · Attendance register')+'</p>';""")
  s=patch(s,"function staffPaySummary(r){", """const advanceStaffAttendanceCache=new Map();
function advanceStaffPackageCalculation(x,t,month,payPackage,basic){
 try{
 let attendance=t.attendance||{};
 if(t.id!=='O1'&&t.role!=='Employee'){
 let source=advanceStaffAttendanceCache.get(t.id);
 if(!source){source={loading:true};advanceStaffAttendanceCache.set(t.id,source);window.AdvanceRoles.ownerCall({action:'ownerAttendanceList',id:t.id}).then(v=>{source.rows=v.rows||[]}).catch(e=>{source.error=e.message||'Could not read self attendance'}).finally(()=>{source.loading=false;if([38,40,44,46].includes(tab))render()})}
 if(source.loading)throw Error('Loading self-recorded attendance…');
 if(source.error)throw Error(source.error+' · Refresh records to retry');
 attendance=advanceMergeStaffAttendance(attendance,source.rows);
 }
 const dates=days(x.start,x.end).filter(d=>d.startsWith(month));
 if(payPackage!=='platinum'&&!dates.some(d=>attendance[d]))throw Error('Save attendance in the staff register before generating pay.');
 return {ok:true,pay:advancePackagePay({dates,attendance,timing:d=>taTiming(x,d),holiday:d=>taAuto(x,d),basic,payPackage,join:t.joiningDate,leave:t.leavingDate})};
 }catch(e){return {ok:false,error:e.message}}
}
function staffPaySummary(r){""")
  s=patch(s,"field('basic','Monthly salary (PKR)',basic)","field('basic',staffCalc?'Attendance pay (PKR)':'Monthly salary (PKR)',basic)")
  s=patch(s,"const field=(k,l,v)=>'<label>'+l+'<input name=\"'+k+'\" type=\"number\"","const field=(k,l,v)=>'<label>'+l+'<input '+(pkg&&['basic','bonus'].includes(k)?'readonly ':'')+'name=\"'+k+'\" type=\"number\"")
  s=patch(s,"field('bonus','Bonus (PKR)',amount('bonus'))","field('bonus',staffCalc?'Overtime pay (PKR)':'Bonus (PKR)',amount('bonus'))")
  s=patch(s,"const q=staffPayReadForm(f);await BOOT.flush();","""const prior=(staffPayRows[x.id]||[]).find(r=>r.staffId===t.id&&r.month===month);
 const agreement=(t.agreementHistory||[]).filter(a=>a.month<=month).sort((a,b)=>b.month.localeCompare(a.month))[0];
 const pkg=agreement?.payPackage||(!agreement?t.payPackage:'')||'';
 let q=staffPayReadForm(f);if(prior&&pkg)q=staffPayCalculate(prior.basic,prior.bonus,q.deduction,q.paid);if(!prior&&pkg){const calc=advanceStaffPackageCalculation(x,t,month,pkg,agreement?.salary??t.salary);if(!calc.ok)throw Error(calc.error);q=staffPayCalculate(Math.round(calc.pay.base*100),Math.round(calc.pay.overtimePay*100),q.deduction,q.paid)}
 await BOOT.flush();""")
  s=s.replace("months.map(m=>[m,m])","months.map(m=>[m,new Date(m+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})])")
  return s
 edit('academic.js',academic)
 def bootstrap(s):
  return patch(s,"window.__advanceBoot={mode,initial,adminProfile,persist,flush,advanceStaffIdentity,",(HERE/'advance-agreement-private.js').read_text()+"\nwindow.__advanceBoot={mode,initial,adminProfile,persist,flush,advanceEmploymentPrivateRead,advanceEmploymentPrivateWrite,advanceStaffIdentity,")
 if review_private:edit('bootstrap.js',bootstrap)
 def profile_pdf(s):
  s=patch(s,"g.fillStyle='#174d43';g.fillRect(0,0,w,110);","g.fillStyle='#174d43';g.fillRect(0,0,w,110);if(!r.profiles){const tone=g.createLinearGradient(0,0,w,110);tone.addColorStop(0,'#123b66');tone.addColorStop(1,'#176b73');g.fillStyle=tone;g.fillRect(0,0,w,110);g.fillStyle='#d6b65b';g.fillRect(0,110,w,7)}")
  return s
 edit('profile-pdf.js',profile_pdf)


 edit('compact.css',lambda s:s+'''
.advance-package-card,.advance-appointment-host,.advance-agreement-repeat,.advance-agreement-row{grid-column:1/-1;min-width:0}
.advance-package-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.advance-package-option{border:1px solid currentColor;border-radius:9px;padding:6px;display:grid!important;justify-items:center;gap:5px;text-align:center;min-width:0;cursor:pointer}
.advance-package-option strong,.advance-package-option small{display:block;overflow-wrap:anywhere}
.advance-package-option[data-package="silver"]{border-color:#aab8c6}.advance-package-option[data-package="gold"]{border-color:#c99a24}.advance-package-option[data-package="platinum"]{border-color:#78a9c3}
.advance-package-option:has(input:checked){box-shadow:inset 0 0 0 2px var(--appearance-accent,#b99736);font-weight:700}
.advance-agreement-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:6px;min-width:0}
.advance-agreement-row>h3{grid-column:1/-1}
.advance-agreement-row label,.advance-agreement-row input,.advance-agreement-row select{min-width:0;max-width:100%}
.advance-agreement-repeat>div{display:grid;gap:5px}
''')
 for name in ('academic.js','employee.js','bootstrap.js','profile-pdf.js'):subprocess.run(['node','--check',str(root/name)],check=True)
 subprocess.run(['node',str(HERE/'test-advance-pay-packages.cjs')],check=True)
