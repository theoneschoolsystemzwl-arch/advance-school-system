// Salary basis determines the agreed monthly amount, not the attendance package.
function advanceSalaryBasisControls(form,role,prior,worksheet){
 const section=E('fieldset');section.className='advance-salary-basis';section.append(E('legend','Salary Basis · Select one'));
 const salary=form.querySelector(role==='Teacher'?'[name=agreementPay]':'[name=salary]'),scale=form.querySelector('[name=payScale]'),scaleLabel=scale?.closest('label');
 const savedBasis=prior?.salaryBasis;let value=savedBasis==='points'&&role==='Teacher'?'points':'scale';
 const radios=[];
 const note=E('small');
 for(const [id,title,desc] of [['scale','Scale Based Salary','Enter the pay scale and agreed monthly salary manually.'],['points','Points Based Salary','Qualification, computer and experience points × point value, adjusted in the salary calculator.']]){
  const label=E('label'),radio=E('input');radio.type='radio';radio.name='salaryBasis';radio.value=id;radio.checked=value===id;radio.disabled=id==='points'&&!worksheet&&value!=='points';radios.push(radio);
  const info=E('span');info.append(E('strong',title),E('small',desc));label.append(radio,info);section.append(label);
  radio.addEventListener('change',()=>{if(radio.checked){value=id;refresh(true)}});
 }
 function refresh(userChanged=false){
  for(const radio of radios)radio.checked=radio.value===value;
  const points=value==='points';salary.readOnly=points;if(scaleLabel){scaleLabel.hidden=points;scaleLabel.style.setProperty('display',points?'none':'',points?'important':'');}
  worksheet?.setBasis(points,userChanged);
  note.textContent=points?(worksheet?'Calculated pay is filled automatically after a valid points assessment. Update the adjustment to change it.':'Existing points salary is preserved. The Owner can recalculate it.'):'Enter the monthly agreement pay. The pay package is a separate attendance rule.';
 }
 section.append(note);form.append(section);refresh();
 return {section,refresh,get value(){return value},validate(){if(value==='points'&&worksheet)worksheet.validateBasis(salary.value);if(value==='points'&&!worksheet&&savedBasis!=='points')throw Error('Owner approval is required for points salary.');if(!salary.value||!Number.isFinite(Number(salary.value))||Number(salary.value)<0)throw Error('Enter valid agreement pay.');}};
}
