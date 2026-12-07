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
