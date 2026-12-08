from pathlib import Path
import subprocess
HERE=Path(__file__).resolve().parent
def apply(root):
 root=Path(root);p=root/'employee.js';s=p.read_text()
 def rep(a,b):
  nonlocal s
  assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
 rep('function agreement(role,existing=null,source=null,mount=false){',(HERE/'advance-salary-basis.js').read_text()+'\nfunction agreement(role,existing=null,source=null,mount=false){')
 rep('roleReady=false,smartWorksheet=null,monthlyPolicyControls=null;','roleReady=false,smartWorksheet=null,monthlyPolicyControls=null,salaryBasisControls=null;')
 rep('smartWorksheet?.section.remove();monthlyPolicyControls?.section.remove();','salaryBasisControls?.section.remove();smartWorksheet?.section.remove();monthlyPolicyControls?.section.remove();')
 rep('monthlyPolicyControls=advanceMonthlyPolicyControls(f,role,r?.id,packageControls);','monthlyPolicyControls=advanceMonthlyPolicyControls(f,role,r?.id,packageControls);salaryBasisControls=advanceSalaryBasisControls(f,role,{...(r||source||{}),...(prior||{})},smartWorksheet);')
 rep('appointmentSection,teacherControls,authorityPanel});','appointmentSection,teacherControls,authorityPanel,salaryBasisControls});')
 rep("fields([role==='Teacher'?'agreementPay':'salary','agreementType'","fields(['payScale',role==='Teacher'?'agreementPay':'salary','agreementType'")
 rep("labelText(role==='Teacher'?'agreementPay':'salary','Final Agreement Pay (PKR)');","labelText('payScale','Pay scale / grade (optional)');labelText(role==='Teacher'?'agreementPay':'salary','Final Agreement Pay (PKR)');if(parts.salaryBasisControls){move(parts.salaryBasisControls.section,sections[2]);sections[2].insertBefore(parts.salaryBasisControls.section,sections[2].children[1]);parts.salaryBasisControls.refresh();}")
 rep("role=selected;const profile={","role=selected;salaryBasisControls.validate();const profile={salaryBasis:salaryBasisControls.value,")
 # Automatic valid calculation only after editing an assessment or explicitly choosing points.
 rep('assessmentDirty=false;','assessmentDirty=false,pointsBasis=false,basisEdited=false;')
 rep("latest=model;applySalary.disabled=!policy||loading;result.textContent=", "latest=model;applySalary.disabled=!policy||loading;if(pointsBasis&&(assessmentDirty||basisEdited)&&policy&&!loading&&Number(pointRate.value)===policy.pointRate){form.querySelector('[name=agreementPay]').value=String(model.agreementPay);applied=true;}result.textContent=")
 # Prevent submission of points without a valid calculation, but retain an unchanged saved points amount.
 rep("return {section,prepare};","return {section,prepare,setBasis(points,changed=false){pointsBasis=points;if(changed)basisEdited=true;salarySummary.hidden=!points;salarySummary.style.setProperty('display',points?'':'none',points?'':'important');section.classList.toggle('advance-scale-worksheet',!points);if(points&&changed)refresh();},validateBasis(value){if(!assessmentDirty&&!basisEdited&&assessment&&String(JSON.parse(assessment.payload).actualAgreementPay??JSON.parse(assessment.payload).model?.agreementPay)===String(value))return;if(!latest||loading||!policy||Number(pointRate.value)!==policy.pointRate||Number(value)!==latest.agreementPay)throw Error('Complete the points assessment and apply the calculated Agreement Pay.');}};")
 # Don't apply the calculator while scale salary is selected; qualifications can still be edited.
 rep("const applySalary=button('Apply to Agreement Pay',()=>{if(!latest||!policy)return;","const applySalary=button('Apply to Agreement Pay',()=>{if(!pointsBasis||!latest||!policy)return;")
 rep("['Agreement pay (PKR)',v.agreementPay??v.salary],","['Salary basis',v.salaryBasis==='points'?'Points Based Salary':'Scale Based Salary'],...(v.salaryBasis!=='points'?[['Pay scale',v.payScale]]:[]),['Agreement pay (PKR)',v.agreementPay??v.salary],")
 p.write_text(s)
 # Make the chosen basis survive session-based teacher edits/transfers.
 p=root/'academic.js'
 if p.exists():
  s=p.read_text();anchor="const teacherAgreementExtra=['payPackage',";assert s.count(anchor)==1;s=s.replace(anchor,"const teacherAgreementExtra=['salaryBasis','payPackage',",1);p.write_text(s);subprocess.run(['node','--check',str(p)],check=True)
 css=root/'compact.css';css.write_text(css.read_text()+'''
html body #root#root .advance-salary-basis{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;min-width:0;padding:8px;border:1px solid var(--appearance-edge,#b2c2d0);border-radius:9px}
html body #root#root .advance-salary-basis>label{display:flex!important;align-items:flex-start;gap:6px;border:1px solid var(--appearance-edge,#b2c2d0);padding:7px;border-radius:8px;min-width:0;cursor:pointer}
html body #root#root .advance-salary-basis>label:has(input:checked){box-shadow:inset 0 0 0 2px var(--appearance-accent,#b99736)}
html body #root#root .advance-salary-basis>label input{width:auto!important;min-width:0!important;margin:3px 0}
html body #root#root .advance-salary-basis>label span{display:grid;gap:3px;min-width:0}
html body #root#root .advance-salary-basis>label small{font-size:11px;line-height:1.25}
html body #root#root .advance-salary-basis>small{grid-column:1/-1}
html body #root#root .advance-scale-worksheet table tr>:last-child{display:none!important}
html body #root#root .advance-scale-worksheet table tr>:nth-child(2){width:76%!important}
''')
 subprocess.run(['node','--check',str(root/'employee.js')],check=True)
 # Render only the replacement agreement, never the old blue-print cards.
 # A session/permission error must not leave a half-built legacy form onscreen.
 p=root/'employee.js';s=p.read_text()
 def final(a,b):
  nonlocal s
  assert s.count(a)==1,(a[:100],s.count(a))
  s=s.replace(a,b,1)
 start=s.index("if(tossAgreementMaster()){f.classList.add('toss-compact-agreement');choices.classList.add('toss-compact-role-choice');tossCompactAgreementCards(f,")
 end=s.index("const emailInput=",start)
 assert 'Personal & contact details' in s[start:end]
 s=s[:start]+"f.classList.add('toss-compact-agreement');choices.classList.add('toss-compact-role-choice');"+s[end:]
 final("if(tossAgreementMaster()){tossCompactAgreementCards(f,[[\"Profile & confirmation\",[[\"photo\",6],[\"terms\",6],[\"confirmed\",6]]]]);photo.closest('.toss-agreement-card').dataset.tossAgreementDocuments='true';}","")
 final("choices.addEventListener('change',()=>{try{categoryFields()}catch(e){toast(e.message)}});categoryFields();const photo=", "const photo=")
 final("f.advanceAgreementRefresh=()=>advanceFourSectionAgreement(f,role,{details,smartWorksheet,monthlyPolicyControls,packageControls,appointmentSection,teacherControls,authorityPanel,salaryBasisControls});f.advanceAgreementRefresh();", """const readyMessage=E('p');readyMessage.setAttribute('role','alert');readyMessage.hidden=true;box.append(readyMessage);
 f.advanceAgreementRefresh=()=>advanceFourSectionAgreement(f,role,{details,smartWorksheet,monthlyPolicyControls,packageControls,appointmentSection,teacherControls,authorityPanel,salaryBasisControls});
 function initializeAgreement(){
  try{categoryFields();readyMessage.hidden=true;}
  catch(e){roleReady=false;try{f.advanceAgreementRefresh()}catch(layoutError){f.style.setProperty('display','none','important');readyMessage.textContent='New agreement could not open: '+layoutError.message;readyMessage.hidden=false;return}readyMessage.textContent='Agreement setup: '+e.message;readyMessage.hidden=false;}
  const saveButton=f.querySelector('button[type=submit]');if(saveButton)saveButton.disabled=!roleReady;
 }
 choices.addEventListener('change',initializeAgreement);
 initializeAgreement();""")
 # Existing agreements keep their saved amount, while a new Owner-entered Teacher
 # agreement starts in Points mode. Changing salary basis remains explicit.
 final("let value=savedBasis==='points'&&role==='Teacher'?'points':'scale';","let value=role==='Teacher'&&(savedBasis==='points'||(!prior?.id&&!!worksheet))?'points':'scale';")
 final("form.dataset.agreementRevision='simple-v2';","form.dataset.agreementRevision='points-v3';")
 final("version.textContent='Compact Agreement · '+","version.textContent='New Points Agreement · '+")
 # A legacy teacher can be opened without discarding basic identity information.
 # Do not invent a session membership or silently transfer a teacher.
 final("const prior=r?window.AdvanceTeacherAgreement.read(r.id):null;if(r&&!prior)throw Error('Transfer this teacher to the selected session first.');","const prior=r?window.AdvanceTeacherAgreement.read(r.id):null;if(r&&!prior)throw Error('Select the open session containing this teacher to edit payroll. Existing record is preserved.');")
 # Preserve 0-valued sibling counts when the private data form is populated.
 final("input(personal,label,key,type,false,prior?.[key]||'');","input(personal,label,key,type,false,prior?.[key]??'');")
 final("if(type!=='file')i.value=value||'';","if(type!=='file')i.value=value??'';")
 # Re-enable the correct Save state after the submit helper is attached.
 final("profileView(id,!oldRecord);});}","profileView(id,!oldRecord);});f.querySelector('button[type=submit]').disabled=!roleReady;}")
 p.write_text(s)
 subprocess.run(['node','--check',str(p)],check=True)
 # One single B section: salary points ledger and all agreement-pay fields.
 p=root/'employee.js';s=p.read_text()
 a=s.index('function advanceFourSectionAgreement(');b=s.index('// Salary basis determines',a)
 layout=s[a:b]
 layout=layout.replace("['B',role==='Teacher'?'Qualification & Salary Points':'Qualification & Experience'],['C','Agreement Pay'],['D','Appointment & Status']","['B',role==='Teacher'?'Salary Points & Agreement':'Qualification & Agreement Pay'],['C','Appointment & Status']")
 layout=layout.replace('sections[2]','sections[1]').replace('grids[2]','grids[1]').replace('sections[3]','sections[2]').replace('grids[3]','grids[2]')
 layout=layout.replace("sections[1].insertBefore(summary,grids[1]);","sections[1].append(summary);")
 layout=layout.replace("labelText('payMode','Payment method');","sections[1].append(grids[1]);labelText('payMode','Payment method');")
 layout=layout.replace("sections[1].insertBefore(parts.salaryBasisControls.section,sections[1].children[1]);","sections[1].insertBefore(parts.salaryBasisControls.section,sections[1].children[1]);")
 # Never display blank section B, even if a non-Owner has no private assessment.
 layout=layout.replace("if(parts.smartWorksheet?.section){","if(!parts.smartWorksheet?.section&&role==='Teacher'){const status=E('p',owner()?'Salary points are unavailable. Reopen the agreement to retry.':'Qualification and experience details can be edited below. Only the Owner may approve salary points.');status.className='advance-assessment-status';sections[1].append(status)}\n if(parts.smartWorksheet?.section){")
 layout=layout.replace("form.dataset.agreementRevision='points-v3';","form.dataset.agreementRevision='points-v4';")
 s=s[:a]+layout+s[b:]
 # Optional policy reads must not abort initialization before the visible salary ledger.
 final("Promise.all([BOOT.advanceSalaryPolicyRead(),employeeId?BOOT.advanceSalaryAssessmentRead(employeeId):Promise.resolve(null)])","Promise.resolve().then(()=>Promise.all([BOOT.advanceSalaryPolicyRead(),employeeId?BOOT.advanceSalaryAssessmentRead(employeeId):Promise.resolve(null)]))")
 final("(employeeId?BOOT.advanceMonthlyPolicyRead(employeeId):Promise.resolve(null)).then","Promise.resolve().then(()=>employeeId?BOOT.advanceMonthlyPolicyRead(employeeId):null).then")
 # Create a visible qualification row immediately while loading a new record.
 final("if(a)load(JSON.parse(a.payload));if(!qualifications.length)addDegree();","if(a){for(const q of qualifications)q.r.tr.remove();qualifications.length=0;load(JSON.parse(a.payload));}if(!qualifications.length)addDegree();")
 final("return {section,prepare,setBasis(points,changed=false)","if(!employeeId&&!qualifications.length)addDegree();\n return {section,prepare,setBasis(points,changed=false)")
 # Always initialize visible salary basis before optional appointment widgets.
 old="if(REVIEW_PRIVATE){const appointmentHost=E('div');appointmentHost.className='advance-appointment-host';f.append(appointmentHost);appointmentSection=appointmentHost;appointmentControls=advanceAppointmentControls(appointmentHost,prior||r||source,role);}";assert s.count(old)==1;s=s.replace(old,'',1)
 anchor="salaryBasisControls=advanceSalaryBasisControls(f,role,{...(r||source||{}),...(prior||{})},smartWorksheet);";assert s.count(anchor)==1
 s=s.replace(anchor,anchor+"\n "+old,1)
 # UI errors belong directly beneath the category selector, not offscreen.
 final("readyMessage.hidden=true;box.append(readyMessage);","readyMessage.hidden=true;choices.before(readyMessage);")
 final("node.matches('button[type=submit],p[role=status]')","node.matches('button[type=submit],p[role=status],p[role=alert]')")
 p.write_text(s)
 subprocess.run(['node','--check',str(p)],check=True)
 css=root/'compact.css';css.write_text(css.read_text()+"""
html body #root#root#root#root#root .advance-linear-agreement .advance-sibling-counts label{display:grid!important;grid-template-columns:minmax(0,1fr)!important;white-space:nowrap!important;overflow-wrap:normal!important;word-break:normal!important;gap:3px!important}
html body #root#root#root#root#root .advance-linear-agreement .advance-sibling-counts input{width:100%!important;min-width:0!important;max-width:100%!important}
html body #root#root .advance-linear-agreement .advance-assessment-status{padding:7px;border:1px solid var(--appearance-edge,#b2c2d0);border-radius:6px;font-size:12px}
""")
 # Present the points total before the applicable basic pay is provided.
 # This is an estimate only; the final agreement is still validated with a real basic wage.
 p=root/'employee.js';s=p.read_text()
 final('const rec=records(),model=advanceSmartSalary(rec);','const rec=records(),hasBasic=Number.isSafeInteger(rec.lawfulBasic)&&rec.lawfulBasic>0,model=advanceSmartSalary({...rec,lawfulBasic:hasBasic?rec.lawfulBasic:1});')
 final('latest=model;applySalary.disabled=!policy||loading;','if(!hasBasic){result.textContent="Total Points: "+model.points+" | Points Pay: PKR "+model.premium.toLocaleString("en-PK")+" | Enter applicable basic wage to finalize.";return;}latest=model;applySalary.disabled=!policy||loading;')
 p.write_text(s)
 subprocess.run(['node','--check',str(p)],check=True)
 css=root/'compact.css';css.write_text(css.read_text()+"""
html body #root#root#root .advance-linear-agreement [data-agreement-section=B] table th:nth-child(1){width:25%!important}
html body #root#root#root .advance-linear-agreement [data-agreement-section=B] table th:nth-child(2){width:60%!important}
html body #root#root#root .advance-linear-agreement [data-agreement-section=B] table th:nth-child(3){width:15%!important}
html body #root#root#root .advance-linear-agreement .advance-points-detail>select{grid-column:1/-1!important;min-width:0!important;width:100%!important}
html body #root#root#root .advance-linear-agreement .advance-points-detail>input:not([type=checkbox]){min-width:0!important;width:100%!important}
html body #root#root#root .advance-linear-agreement .advance-scale-worksheet table th:nth-child(3){display:none!important}
html body #root#root#root .advance-linear-agreement .advance-scale-worksheet table th:nth-child(2){width:75%!important}
""")
 # Replace the legacy calculator with the approved fixed Point & Skill accordion.
 p=root/'employee.js';s=p.read_text()
 a=s.index('function advanceSmartSalaryWorksheet(');b=s.index('function advanceMonthlyPolicyControls(',a)
 s=s[:a]+(HERE/'advance-point-skill-form.js').read_text()+'\n'+s[b:]
 # Remove the previously injected basis function (the new unified worksheet owns it).
 a=s.index('// Salary basis determines the agreed monthly amount');b=s.index('function agreement(role,',a)
 s=s[:a]+s[b:]
 final("smartWorksheet=advanceSmartSalaryWorksheet(f,role,r?.id);","smartWorksheet=advanceSmartSalaryWorksheet(f,role,r?.id,{...(r||source||{}),...(prior||{})});")
 final("['B',role==='Teacher'?'Salary Points & Agreement':'Qualification & Agreement Pay']","['B','Point & Skill Based Salary']")
 final("form.dataset.agreementRevision='points-v4';","form.dataset.agreementRevision='point-skill-v1';")
 final("version.textContent='New Points Agreement · '+","version.textContent='Point & Skill Agreement · '+")
 final("fields(['payScale',role==='Teacher'?'agreementPay':'salary'","fields([role==='Teacher'?'agreementPay':'salary'")
 final("if(/Qualifications|Employment experience/.test(title))move(s,sections[1]);","if(!parts.smartWorksheet&&/Qualifications|Employment experience/.test(title))move(s,sections[1]);")
 # All employee profiles and exports read the same calculation, with no Scale label.
 final("r.role==='Teacher'?await BOOT.advanceSalaryAssessmentRead(r.id):null","await BOOT.advanceSalaryAssessmentRead(r.id)")
 final("r.role==='Teacher'?BOOT.advanceSalaryAssessmentRead(r.id):Promise.resolve(null)","BOOT.advanceSalaryAssessmentRead(r.id)")
 final("...(r.role==='Teacher'?[['Computer skills',s.computer?s.computerYears+' years':s.computer===false?'No':'—'],['Total points',s.model?.points],['Point value (PKR)',assessment?.pointRate],['Generated points pay (PKR)',s.model?.premium],['Adjustment +/- (PKR)',s.adjustment]]:[])","...['English','Math','Computer'].map((name,i)=>[name,s.stages?.[i]?.yes?(s.stages[i].years||0)+' years':'—']),['Total points',s.model?.points],['Point value (PKR)',assessment?.pointRate],['Generated points pay (PKR)',s.model?.premium],['Salary Minus (PKR)',s.minus??(s.adjustment==null?'':Math.max(0,-s.adjustment))]")
 final("['Salary basis',v.salaryBasis==='points'?'Points Based Salary':'Scale Based Salary'],...(v.salaryBasis!=='points'?[['Pay scale',v.payScale]]:[]),","['Salary basis','Point & Skill Based Salary'],")
 # Combine B + agreement details into the same card in the saved profile/PDF.
 final("['B · Qualification & Experience',rows([","['B · Point & Skill Based Salary',rows([")
 final("])],\n ['C · Agreement Pay',rows([",",")
 final("['D · Appointment & Status'","['C · Appointment & Status'")
 p.write_text(s)
 subprocess.run(['node','--check',str(p)],check=True)
 css=root/'compact.css';css.write_text(css.read_text()+"""
html body #root#root#root .advance-point-skill{display:grid!important;gap:6px;min-width:0;padding:6px!important}
html body #root#root#root .advance-skill-summary{display:grid;grid-template-columns:1fr 1fr;gap:5px}
html body #root#root#root .advance-skill-summary strong{background:#e5f4e9;color:#14552b!important;text-align:center;border-radius:7px;padding:9px}
html body #root#root#root .advance-skill-stage{border:1px solid var(--appearance-edge,#c9bbdf);border-radius:9px;margin:6px 0;min-width:0;overflow:hidden}
html body #root#root#root .advance-skill-head{width:100%;display:flex!important;align-items:center;gap:7px;justify-content:flex-start;padding:8px!important;text-align:left;min-width:0}
html body #root#root#root .advance-skill-head b{background:#4a287c;color:white;border-radius:5px;padding:5px 8px}
html body #root#root#root .advance-skill-head [data-skill-points]{margin-left:auto;white-space:nowrap;color:#12612e;background:#e3f5e9;padding:4px;border-radius:5px}
html body #root#root#root .advance-skill-body{display:grid;gap:6px;padding:8px;border-top:1px solid var(--appearance-edge,#c9bbdf)}
html body #root#root#root .advance-skill-classes,html body #root#root#root .advance-skill-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
html body #root#root#root .advance-skill-check{display:flex!important;align-items:center;justify-content:flex-start!important;gap:7px;padding:5px!important}
html body #root#root#root .advance-skill-check input{width:16px!important;min-width:16px!important}
html body #root#root#root .advance-skill-job{display:grid;gap:5px;padding:7px;border:1px solid var(--appearance-edge,#c9bbdf);border-radius:8px}
""")

 # Save independent checkpoints without approving a salary or allocating an employee ID.
 p=root/'employee.js';s=p.read_text()
 final('function advanceFourSectionAgreement(form,role,parts){',(HERE/'advance-agreement-draft.js').read_text()+'\nfunction advanceFourSectionAgreement(form,role,parts){')
 final("for(const node of [...form.children])if(node!==top&&node!==preview&&node!==parking&&!sections.includes(node)&&!node.matches('button[type=submit],p[role=status],p[role=alert]'))move(node,parking);","for(const node of [...form.children])if(node!==top&&node!==preview&&node!==parking&&!sections.includes(node)&&!node.matches('button[type=submit],p[role=status],p[role=alert]'))move(node,parking);\n form.advanceDraft?.attach(sections);")
 final("f.advanceAgreementRefresh=()=>advanceFourSectionAgreement","f.advanceDraft=advanceAgreementDraft(f,()=>({role,id:existing||null,worksheet:smartWorksheet,details}));\n f.advanceAgreementRefresh=()=>advanceFourSectionAgreement")
 final("prepare.host=host;return prepare;","prepare.host=host;prepare.ready=pending;return prepare;")
 final("preview.textContent=unifiedStaffLabel(entry);","await f.advanceDraft?.clear();preview.textContent=unifiedStaffLabel(entry);")
 p.write_text(s);subprocess.run(['node','--check',str(p)],check=True)
 if (root/'bootstrap.js').exists():
  p=root/'bootstrap.js';s=p.read_text()
  final('window.__advanceBoot={advanceSalaryPolicyRead,','window.__advanceBoot={advanceAgreementDraftScope:()=>{const u=cloud?.authentication?.currentUser?.uid;if(!u)throw Error("Sign in before saving a draft");return u},advanceSalaryPolicyRead,')
  p.write_text(s);subprocess.run(['node','--check',str(p)],check=True)
 css=root/'compact.css';css.write_text(css.read_text()+"""
html body #root#root#root .advance-step-save{width:100%;border:1px solid #674497!important;border-radius:7px;background:#f0eafa!important;color:#351567!important;font-weight:600;padding:9px!important}
html body #root#root#root [data-draft-note]{display:block;color:var(--text,#356a48);font-size:12px;overflow-wrap:anywhere}
""")

 # The academic current() helper is private to academic.js. Never assume it is global.
 p=root/'employee.js';s=p.read_text()
 final('function advanceAppointmentControls(f,prior,role){',"""function advanceStaffSession(){return window.AdvanceTeacherAgreement.staffSession()}
function advanceAppointmentControls(f,prior,role){""")
 # Existing appointment, profile and payroll paths must all use the same live session.
 s=s.replace('current()?.classes','advanceStaffSession()?.classes').replace('const x=current();','const x=advanceStaffSession();').replace('x=current();','x=advanceStaffSession();')
 final("const readyMessage=E('p');","let setupError='';const readyMessage=E('p');")
 final("try{categoryFields();readyMessage.hidden=true;}","try{categoryFields();setupError='';readyMessage.hidden=true;}")
 final("catch(e){roleReady=false;try{f.advanceAgreementRefresh()}catch(layoutError){f.style.setProperty('display','none','important');readyMessage.textContent='New agreement could not open: '+layoutError.message;readyMessage.hidden=false;return}readyMessage.textContent='Agreement setup: '+e.message;readyMessage.hidden=false;}","catch(e){roleReady=false;setupError=e.message||'Agreement setup failed';try{f.advanceAgreementRefresh()}catch(layoutError){setupError+=' · Layout: '+layoutError.message}readyMessage.textContent='Agreement setup: '+setupError;readyMessage.hidden=false;}")
 final("const saveButton=f.querySelector('button[type=submit]');if(saveButton)saveButton.disabled=!roleReady;","")
 final("submit(f,'Save Agreement',async(fd,m)=>{","advanceAgreementSubmit(f,()=>!roleReady?(setupError||'Agreement is not ready. Select an open academic session.'):null,async(fd,m)=>{")
 final("profileView(id,!oldRecord);});f.querySelector('button[type=submit]').disabled=!roleReady;}","profileView(id,!oldRecord);});}")
 final('function advanceAgreementDraftStore(key,action,value){',(HERE/'advance-agreement-submit.js').read_text()+'\nfunction advanceAgreementDraftStore(key,action,value){')
 p.write_text(s);subprocess.run(['node','--check',str(p)],check=True)
 css=root/'compact.css';css.write_text(css.read_text()+"""
html body #root#root#root [data-agreement-save-status]{white-space:normal;overflow-wrap:anywhere;padding:8px;border-radius:6px}
html body #root#root#root [data-agreement-save-status]:empty{display:none}
html body #root#root#root [data-agreement-save-status][data-error=true]{color:#a00025!important;background:#ffebee!important;border:1px solid #d88a9b!important;font-weight:600}
""")

 # Display the compact table metadata in the existing profile and print/PDF.
 p=root/'employee.js';s=p.read_text()
 final("d.degree,d.year,d.status,d.total?Math.round(d.obtained*100/d.total)+'%':''","d.degree,d.board,d.year,d.subject,d.grade,d.status,d.percent!==undefined?(d.percent===''?'':d.percent+'%'):(d.total&&d.obtained!==''?Math.round(d.obtained*100/d.total)+'%':'')")
 final("q.degree,q.year,q.grade,q.total&&q.obtained!=null?Math.round(q.obtained*100/q.total)+'%':''","q.degree,q.board,q.year,q.subject,q.grade,q.percent!==undefined?(q.percent===''?'':q.percent+'%'):(q.total&&q.obtained!=null&&q.obtained!==''?Math.round(q.obtained*100/q.total)+'%':'')")
 final("j.school,j.designation||j.role,j.start||j.joining","j.school,j.designation||j.role,j.subject||j.classes,j.start||j.joining")
 p.write_text(s);subprocess.run(['node','--check',str(p)],check=True)
 css=root/'compact.css';css.write_text(css.read_text()+"""
html body #root#root#root .advance-point-table-section{display:grid!important;gap:7px;min-width:0;max-width:100%;padding:8px;border:1px solid var(--appearance-edge,#c9bbdf);border-radius:10px}
html body #root#root#root .advance-point-table-scroll{width:100%;max-width:100%;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;border-radius:6px}
html body #root#root#root .advance-linear-agreement [data-agreement-section=B] table.advance-point-table{width:max-content!important;min-width:100%!important;max-width:none!important;table-layout:auto!important;border-collapse:collapse!important}
html body #root#root#root .advance-linear-agreement [data-agreement-section=B] table.advance-point-table th,html body #root#root#root .advance-linear-agreement [data-agreement-section=B] table.advance-point-table td{width:auto!important;min-width:60px!important;white-space:nowrap!important;padding:5px!important;text-align:left!important;vertical-align:middle!important;border:1px solid var(--appearance-edge,#c9bbdf)}
html body #root#root#root .advance-point-table input,html body #root#root#root .advance-point-table select{width:125px!important;min-width:0!important;max-width:150px!important;height:36px!important;padding:5px!important;font-size:12px!important}
html body #root#root#root .advance-point-table input[type=number]{width:80px!important}
html body #root#root#root .advance-point-table input[type=file]{width:130px!important}
html body #root#root#root .advance-point-table small{display:block;max-width:130px;overflow-wrap:anywhere;white-space:normal;font-size:10px}
html body #root#root#root .advance-point-table button{padding:4px 7px!important;min-height:30px!important;width:auto!important;margin:2px}
html body #root#root#root .advance-point-table .advance-point-value,html body #root#root#root .advance-point-subtotal strong{color:#146333!important;font-weight:700;background:#e5f5e9!important}
html body #root#root#root .advance-point-subtotal{display:flex;justify-content:space-between;gap:10px;padding:6px;font-weight:600}
html body #root#root#root .advance-point-subtotal strong{padding:3px 7px;border-radius:5px}
""")
