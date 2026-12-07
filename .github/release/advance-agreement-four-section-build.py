from pathlib import Path
import subprocess
HERE=Path(__file__).resolve().parent
def apply(root):
    root=Path(root);p=root/'employee.js';s=p.read_text()
    def replace(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
    replace('function agreement(role,existing=null,source=null,mount=false){',(HERE/'advance-agreement-four-section.js').read_text()+'\nfunction agreement(role,existing=null,source=null,mount=false){')
    replace("function categoryFields(){roleReady=false;","function categoryFields(){advanceResetAgreementLayout(f);roleReady=false;")
    replace(" roleReady=true;\n }\nchoices.addEventListener"," roleReady=true;if(f.advanceAgreementRefresh)f.advanceAgreementRefresh();\n }\nchoices.addEventListener")
    anchor="photo.closest('.toss-agreement-card').dataset.tossAgreementDocuments='true';}"
    replace(anchor,anchor+"\n f.advanceAgreementRefresh=()=>advanceFourSectionAgreement(f,role,{details,smartWorksheet,monthlyPolicyControls,packageControls,appointmentSection,teacherControls,authorityPanel});f.advanceAgreementRefresh();")
    replace("get=advanceAgreementDetails(host,v.details||{},role)}","get=advanceAgreementDetails(host,v.details||{},role);if(host.isConnected)f.advanceAgreementRefresh?.()}")
    # New registrations open Teacher first, unless the Owner still needs their EMP1 agreement.
    replace("function unifiedStaffStartRole(){return owner()&&!data().records.O1?'Owner':'Employee'}","function unifiedStaffStartRole(){return owner()&&!data().records.O1?'Owner':unifiedStaffCanEdit('Teacher')?'Teacher':'Employee'}")
    replace("const row=label=>{const tr=E('tr'),l=E('td',label),v=E('td'),p=E('td','—');tr.append(l,v,p);table.append(tr);return {tr,v,p}};","const row=label=>{const tr=E('tr'),l=E('td',label),cell=E('td'),v=E('div'),p=E('td','—');v.className='advance-points-detail';cell.append(v);tr.append(l,cell,p);table.append(tr);return {tr,v,p}};")
    replace("const b=E('div'),l=E('label',label),file=controls(l,'file',{label});","const b=E('details'),heading=E('summary',label),l=E('label','Upload certificate'),file=controls(l,'file',{label});b.append(heading);")
    replace("const training=row('Professional training')","table.insertBefore(exp.tr,computer.tr);const training=row('Professional training')")
    replace("years.disabled=!has.checked;claimed.disabled=expSelect.value==='new';","years.disabled=!has.checked;years.hidden=!has.checked;claimed.disabled=expSelect.value==='new';claimed.hidden=expSelect.value==='new';")
    # Admins input the same private education/work history when only the Owner can approve point assessments.
    replace("const education=role==='Teacher'?()=>prior?.education||[]:","const education=role==='Teacher'&&owner()?()=>prior?.education||[]:")
    replace("const experience=role==='Teacher'?()=>prior?.experienceHistory||[]:","const experience=role==='Teacher'&&owner()?()=>prior?.experienceHistory||[]:")
    replace("Fixed pay · Sunday + extra-time annual incentive · statutory overtime where applicable","Daily policy · Sunday + extra-time annual incentive · no separate package overtime")
    # The one points ledger remains in B, salary control and generated figures travel to C.
    replace("section.append(settings,savePolicy,policyStatus,result,applySalary);","const salarySummary=E('section');salarySummary.className='toss-agreement-card';salarySummary.dataset.agreementSalarySummary='true';salarySummary.append(E('h3','Smart Salary calculation'),settings,savePolicy,policyStatus,result,applySalary);section.append(salarySummary);settings.addEventListener('input',refresh);settings.addEventListener('change',refresh);")
    replace("Final Agreement Pay: PKR ","Suggested Agreement Pay: PKR ")
    # Add Grade to the single qualification ledger without impacting legacy salary formula.
    replace("percent=E('small','Percentage —');","grade=controls(r.v,'text',{label:'Grade',placeholder:'Grade'}),percent=E('small','Percentage —');")
    replace("year.value=data.year||'';total.value","year.value=data.year||'';grade.value=data.grade||'';total.value")
    replace("const item={r,degree,status,total,obtained,year,percent,proof};","const item={r,degree,status,total,obtained,year,grade,percent,proof};")
    replace("status:q.status.value,year:q.year.value?","status:q.status.value,grade:q.grade.value,year:q.year.value?")
    # Persist edited assessment records even if the Owner keeps manually agreed pay.
    replace("applied=false,loading=!!employeeId;","applied=false,loading=!!employeeId,assessmentDirty=false;")
    # Input/edit tracking remains separate from refreshes of stored data.
    replace("section.addEventListener('input',refresh);section.addEventListener('change',refresh);","section.addEventListener('input',()=>{assessmentDirty=true;refresh()});section.addEventListener('change',()=>{assessmentDirty=true;refresh()});")
    replace("settings.addEventListener('input',refresh);settings.addEventListener('change',refresh);","settings.addEventListener('input',()=>{assessmentDirty=true;refresh()});settings.addEventListener('change',()=>{assessmentDirty=true;refresh()});")
    replace("button('+ Add qualification',()=>addDegree())","button('+ Add qualification',()=>{assessmentDirty=true;addDegree()})")
    replace("button('+ Add school experience',()=>addJob())","button('+ Add school experience',()=>{assessmentDirty=true;addJob()})")
    replace("qualifications.splice(qualifications.indexOf(item),1);","assessmentDirty=true;qualifications.splice(qualifications.indexOf(item),1);")
    replace("jobs.splice(jobs.indexOf(item),1);","assessmentDirty=true;jobs.splice(jobs.indexOf(item),1);")
    replace("async function prepare(){if(!applied)return null;if(!latest||!policy||Number(form.querySelector('[name=agreementPay]').value)!==latest.agreementPay)throw Error('Reapply the current salary assessment before saving.');","async function prepare(){if(!applied&&!assessmentDirty)return null;if(!policy||loading)throw Error('Salary assessment is still loading. Retry.');if(Number(pointRate.value)!==policy.pointRate)throw Error('Save changed point value before saving assessment.');")
    replace("declaredYears:Number(claimed.value),model:latest","declaredYears:Number(claimed.value),model:latest,actualAgreementPay:Number(form.querySelector('[name=agreementPay]').value)")
    p.write_text(s)
    css=root/'compact.css';css.write_text(css.read_text()+'\n'+(HERE/'advance-agreement-four-section.css').read_text())
    subprocess.run(['node','--check',str(p)],check=True)
