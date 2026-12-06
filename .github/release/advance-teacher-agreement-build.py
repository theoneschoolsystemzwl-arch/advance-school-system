from pathlib import Path
import sys,subprocess
root=Path(sys.argv[1]);source=Path(__file__).resolve().parent
def patch(s,a,b):
 assert s.count(a)==1,(a[:120],s.count(a))
 return s.replace(a,b,1)
p=root/'employee.js';s=p.read_text()
s=patch(s,'function agreement(role,existing=null,source=null){',(source/'advance-teacher-agreement-form.js').read_text()+'\nfunction agreement(role,existing=null,source=null){')
s=patch(s,"const box=panel('Employee Agreement');const f=E('form');","const box=panel(role==='Teacher'?'Teacher Agreement':'Employee Agreement');const f=E('form');")
s=patch(s,"function categoryFields(){emailInput.required=role!=='Employee';designation.placeholder=role==='Employee'?'Guard / Canteen / Cleaner / Other':''}choices.addEventListener('change',categoryFields);categoryFields();","""let teacherControls=null,teacherSession=null;
function categoryFields(){emailInput.required=role!=='Employee';designation.placeholder=role==='Employee'?'Guard / Canteen / Cleaner / Other':'';
 const salary=f.querySelector('[name=salary]');salary.closest('label').hidden=role==='Teacher';salary.disabled=role==='Teacher';
 if(role==='Teacher'){if(!owner()&&!advanceFullAdmin())throw Error('Owner/Admin agreement access required.');if(!teacherControls){teacherSession=window.AdvanceTeacherAgreement.session();const prior=r?window.AdvanceTeacherAgreement.read(r.id):null;if(r&&!prior)throw Error('Transfer this teacher to the selected session first.');teacherControls=teacherAgreementControls(f,prior||source,teacherSession);if(prior)f.querySelector('[name=joiningDate]').value=prior.joiningDate;}}
 else if(teacherControls){teacherControls.p.remove();teacherControls=null;teacherSession=null}}
choices.addEventListener('change',()=>{try{categoryFields()}catch(e){toast(e.message)}});categoryFields();""")
# place new teacher selection field ahead of photo even after category switching; preserve original login role and profile data.
s=patch(s,"const image=await imageFile(fd.get('photo'));const id=r?.id||serial(role);","const teacherValues=role==='Teacher'?teacherControls?.values(fd):null;const privateAgreement=role==='Teacher'?await teacherControls?.privatePrepare():null;if(role==='Teacher'&&!teacherValues)throw Error('Complete Teacher Agreement.');const image=await imageFile(fd.get('photo'));const id=r?.id||serial(role);")
s=patch(s,"d.records[id]=entry;r=entry;d.next[role]=", """let teacherChange=null;const oldRecord=d.records[id];if(role==='Teacher'){teacherChange=window.AdvanceTeacherAgreement.save({...entry,...teacherValues},oldRecord,teacherSession.id);entry.salary=oldRecord?.salary||'';entry.joiningDate=oldRecord?.joiningDate||entry.joiningDate;}
 d.records[id]=entry;r=entry;d.next[role]=""")
s=patch(s,"await persist();preview.textContent=id;selectedFolder=entry.role;","try{await persist()}catch(e){teacherChange?.rollback();if(oldRecord)d.records[id]=oldRecord;else delete d.records[id];throw e}if(privateAgreement){try{await BOOT.teacherAgreementPrivateWrite(teacherSession.id,id,privateAgreement.expected,privateAgreement.record)}catch(e){throw Error('Agreement saved, but private documents could not save. Reopen and retry: '+e.message)}}preview.textContent=id;selectedFolder=entry.role;")
s=patch(s,"for(const [name,label] of fields)line(box,label,r[name]);line(box,'Account ID',r.id);","""const agreementProfile=r.role==='Teacher'?window.AdvanceTeacherAgreement.read(id):null;
 for(const [name,label] of fields)line(box,label,agreementProfile?.[name]??r[name]);
 if(agreementProfile){line(box,'Agreement session',agreementProfile.sessionName);for(const [k,l] of teacherExtraFields)line(box,l,agreementProfile[k]);line(box,'Monthly agreement pay',agreementProfile.agreementPay??agreementProfile.salary);line(box,'Pay system',agreementProfile.teacherPaySystem==='time'?'Gold — Hour & Bonus Pay':'Silver — Attendance Day Pay');line(box,'Gold rule',agreementProfile.bonusPayRule);line(box,'Effective month',agreementProfile.payRuleEffectiveMonth);}
 line(box,'Account ID',r.id);""")
s=patch(s,"B('Attendance record',()=>attendance(id))","B('Attendance record',()=>r.role==='Teacher'?window.AdvanceTeacherAgreement.openAttendance(id):attendance(id))")
s=patch(s,"function completion(r){const needed=fields.filter","function completion(r){const a=r.role==='Teacher'?window.AdvanceTeacherAgreement.read(r.id):null;if(a)r={...r,...a,salary:a.agreementPay??a.salary};const needed=fields.filter")
s=patch(s,"function profileRows(r){return [['School',S.school.name]","function profileRows(r){const a=r.role==='Teacher'?window.AdvanceTeacherAgreement.read(r.id):null;return [['School',S.school.name]")
s=patch(s,"...fields.map(([key,label])=>[label,r[key]||'—']),['Profile status'","...fields.map(([key,label])=>[label,a?.[key]??r[key]??'—']),...(a?[['Academic session',a.sessionName],...teacherExtraFields.map(([k,l])=>[l,a[k]||'—']),['Monthly agreed salary',a.agreementPay??a.salary??'—'],['Pay rule',a.teacherPaySystem==='time'?'Gold':'Silver'],['Gold bonus rule',a.bonusPayRule||'basic'],['Effective month',a.payRuleEffectiveMonth||'—']]:[]),['Profile status'")
p.write_text(s)
p=root/'academic.js';s=p.read_text()
s=patch(s,'function teacherTransferPanel(src,target){',(source/'advance-teacher-agreement.js').read_text()+'\nfunction teacherTransferPanel(src,target){')
s=patch(s,"{profile:{...profile,salary:r.salary||'',teacherPaySystem:r.teacherPaySystem||'day',bonusPayRule:r.bonusPayRule||'basic',overtimeRateMode:r.overtimeRateMode||'same'},start:r.joiningDate||a.start,status:'Active'}","{profile:teacherAgreementSnapshot(r),start:r.joiningDate||a.start,status:'Active'}")
# Directory agreement is independent of login staff identity; new membership must have a fresh contract.
s=patch(s,"const profileDefault=t.transferred?'':t.salary||t.agreementPay||'';\n const basic=v('basic',old?.basic??earlier?.basic??profileDefault),system=v('system',old?.system||earlier?.system||t.teacherPaySystem||'day'),bonusRule=v('bonusRule',old?.bonusRule||earlier?.bonusRule||'basic'),overtimeMode=v('overtimeMode',old?.overtimeMode||earlier?.overtimeMode||'same');","const rule=teacherAgreementRule(t,month,old);\n const {basic,system,bonusRule,overtimeMode}=rule||{basic:0,system:'day',bonusRule:'basic',overtimeMode:'same'};")
s=patch(s,"prior=old?.special?.[d]||{},type=v('special_'+d,prior.type||'none'),amount=v('fixed_'+d,prior.amount||0);","prior=old?.special?.[d]||{},r=attendance[d]||{},type=v('special_'+d,r[prefix+'BonusEnabled']?r[prefix+'BonusType']||'full':prior.type||'none'),amount=v('fixed_'+d,r[prefix+'BonusFixedAmount']??prior.amount??0);")
s=patch(s,"return {old,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc};","return {old,rule,basic,system,bonusRule,overtimeMode,adjust,dates,special,calc};")
s=patch(s,"const t=c.teacher,q=payContext(x,c),r=q.old,locked=!!r?.frozen,can=payEditable(x),number=","const t=c.teacher,q=payContext(x,c),r=q.old,locked=!!r?.frozen,can=payEditable(x);if(!q.rule)return '<p class=\"empty\">Complete a Teacher Agreement for this session and effective month before generating pay.</p>';const number=")
s=patch(s,"number('basic','Monthly agreement pay',q.basic)+paySelect('system','Pay system',[['day','Silver · attendance days'],['time','Gold · actual hours']],q.system)+paySelect('bonusRule','Bonus rule',[['basic','Basic'],['bonus','Morning / evening bonus']],q.bonusRule)+paySelect('overtimeMode','Overtime rate',[['same','Same'],['double','Double']],q.overtimeMode)","'<div><small>Fixed monthly agreement pay</small><strong>'+payMoney(q.basic)+'</strong></div><div><small>Agreement pay rule (locked)</small><strong>'+esc(q.system==='day'?'Silver · Attendance Day Pay':q.bonusRule==='bonus'?'Gold · Bonus Time Pay':'Gold · Basic Hour Pay')+'</strong></div><div><small>Overtime rate</small><strong>'+esc(q.overtimeMode)+'</strong></div><div><small>Rule source</small><strong>'+esc(q.rule.source)+'</strong></div>'")
s=patch(s,"if(old?.frozen||!f.reportValidity())throw Error('Unlock or complete the form first.');","if(old?.frozen||!q.rule||!f.reportValidity())throw Error('Unlock or complete the Teacher Agreement first.');")
s=patch(s,"['basic',...payAdjustFields.map(([k])=>k)","[...payAdjustFields.map(([k])=>k)")
# Unfreeze must not calculate from disabled form fields or discard saved payments; cloud handles atomic unlock.
s=patch(s,"const q=payContext(x,c,f),old=q.old,id=c.teacher.id+'_'+c.month;","const q=payContext(x,c,action==='unfreeze'?null:f),old=q.old,id=c.teacher.id+'_'+c.month;")
# Attendance summary is based on identical clipping and leave/overtime rules as payroll, not raw check-in/out duration.
s=patch(s,"taHM(taDayMinutes(r))+'</td></tr>'","taHM(teacherAttendanceMinutes(x,d,r))+'</td></tr>'")
s=patch(s,"function taRefresh(){","""function teacherAttendanceMinutes(x,d,r){return teacherPayCalculate({dates:[d],attendance:{[d]:r},timing:v=>taTiming(x,v),holiday:v=>taAuto(x,v),basic:0,system:'time',bonusRule:'bonus',overtimeMode:'same',adjust:{}}).regularPaidMinutes}
function taRefresh(){""")
s=patch(s,"const n=taDayMinutes(v);total+=n;present+=+(!!v.checkIn);leave+=taDuration(v.leaveOut,v.leaveIn);ot+=taDuration(v.overtimeIn,v.overtimeOut);","const x=current(),d=taContext(x).dates[Number(r.dataset.taRow)],n=teacherAttendanceMinutes(x,d,v);total+=n;present+=+(!taAuto(x,d)&&taMinutes(v.checkIn)!==null&&taMinutes(v.checkOut)!==null&&taMinutes(v.checkOut)>=taMinutes(v.checkIn));leave+=taDuration(v.leaveOut,v.leaveIn);ot+=taDuration(v.overtimeIn,v.overtimeOut);")
s=patch(s,"' · Full Month Hours: '+taHM(total)","' · Payable Regular Hours: '+taHM(total)")
# Use the same live payroll calculation on Attendance, restricted to payroll-authorized roles.
s=patch(s,"if([28,29].includes(tab)&&paySelection.session===x.id)render()","if([28,29].includes(tab)&&paySelection.session===x.id)render();else if(tab===21&&taMode==='teacher'&&current()?.id===x.id)taRefresh()")
s=patch(s,"function payContext(x,c,form){","function payContext(x,c,form,draftAttendance=null){")
s=patch(s,"attendance=clone(x.tossAttendance?.teacher?.[t.id]||{}),special={}","attendance=clone(draftAttendance||x.tossAttendance?.teacher?.[t.id]||{}),special={}")
s=patch(s,"<div data-ta-teacher-summary class=\"ta-summary\"></div><div class=\"error\"></div>","<div data-ta-teacher-summary class=\"ta-summary\"></div>'+(payAccess()?'<section class=\"panel teacher-pay-panel\"><h3>Live Payroll Calculation</h3><div data-ta-pay-preview></div></section>':'')+'<div class=\"error\"></div>")
s=patch(s,"taHM(ot)}}","taHM(ot);teacherAttendancePreview(f)}}")
s=patch(s,"function teacherAttendanceMinutes(x,d,r){","""function teacherAttendancePreview(f){
 const host=f.querySelector('[data-ta-pay-preview]');if(!host||!payAccess())return;
 const x=current(),c=taContext(x),t=c.teacher;if(!t)return;
 if(!payRows[x.id]){payFetch(x);host.textContent=payError[x.id]||'Loading payroll…';return}
 const draft=clone(x.tossAttendance?.teacher?.[t.id]||{});
 for(const row of f.querySelectorAll('[data-ta-row]')){const d=c.dates[Number(row.dataset.taRow)];draft[d]={...draft[d],...Object.fromEntries([...row.querySelectorAll('[data-ta-time]')].map(n=>[n.dataset.taTime,n.value]))}}
 const q=payContext(x,{teacher:t,month:taMonth,rows:payRows[x.id]},null,draft);
 host.innerHTML=q.rule?payGrid(q.old?.frozen?q.old:q.calc):'<p>Complete Teacher Agreement first.</p>';
}
function teacherAttendanceMinutes(x,d,r){""")
# Keep prior-month selection when navigating directly from a teacher profile.
# Payroll history read-only saved rows; live preview computes from authoritative attendance and agreement.
p.write_text(s)
p=root/'compact.css';p.write_text(p.read_text()+'''
.teacher-agreement-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;border:1px solid var(--appearance-edge,#9bc9af);border-radius:12px;padding:10px;min-width:0}
.teacher-agreement-fields h3,.teacher-agreement-fields legend{grid-column:1/-1}.teacher-agreement-fields label{min-width:0;overflow-wrap:anywhere}.teacher-agreement-fields input,.teacher-agreement-fields select{width:100%;min-width:0}
.teacher-agreement-fields label[hidden]{display:none!important}.teacher-agreement-private{grid-column:1/-1;display:grid;gap:6px}
''')
for name in ('academic.js','employee.js'):subprocess.run(['node','--check',str(root/name)],check=True)
subprocess.run(['node',str(source/'test-teacher-agreement.cjs'),str(root)],check=True)
