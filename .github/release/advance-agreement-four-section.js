// The registration page is a single compact form. Legacy storage values are
// retained without rendering the previous agreement blocks on screen.
function advanceResetAgreementLayout(form){
 const state=form.advanceAgreementLayout;if(!state)return;
 for(const [marker,node] of state.moves.reverse())if(marker.parentNode)marker.replaceWith(node);
 for(const s of state.sections)s.remove();state.parking.remove();form.advanceAgreementLayout=null;
}
function advanceFourSectionAgreement(form,role,parts){
 advanceResetAgreementLayout(form);
 form.classList.add('advance-four-section','advance-linear-agreement','toss-compact-agreement');form.dataset.agreementRevision='simple-v2';
 const moves=[],sections=[],grids=[];
 for(const [letter,title] of [['A',(role==='Employee'?'Worker':role)+' Information'],['B',role==='Teacher'?'Qualification & Salary Points':'Qualification & Experience'],['C','Agreement Pay'],['D','Appointment & Status']]){
  const section=E('section');section.className='toss-agreement-card advance-agreement-section';section.dataset.agreementSection=letter;
  const heading=E('h3',letter+' · '+title),grid=E('div');grid.className='advance-agreement-grid';section.append(heading,grid);sections.push(section);grids.push(grid);
 }
 const parking=E('div');parking.className='advance-agreement-legacy';parking.hidden=true;parking.style.setProperty('display','none','important');
 const top=form.querySelector('[name=employeeRole]')?.closest('fieldset'),preview=top?.nextElementSibling;
 if(!top||!preview)throw Error('Agreement category controls missing');
 preview.after(...sections,parking);form.advanceAgreementLayout={moves,sections,parking};
 function move(node,target){if(!node||node.parentNode===target)return;const marker=document.createComment('agreement field');node.before(marker);moves.push([marker,node]);target.append(node)}
 function label(name){return form.querySelector('[name="'+name+'"]')?.closest('label')}
 function fields(names,target){for(const key of names){const l=label(key);if(l){for(const c of [...l.classList])if(/^toss-agreement-span-/.test(c))l.classList.remove(c);move(l,target)}}}
 function labelText(name,text){const l=label(name);if(l){const node=[...l.childNodes].find(n=>n.nodeType===3);if(node)node.textContent=text;}}
 function show(node,visible){if(!node)return;node.hidden=!visible;node.style.setProperty('display',visible?'':'none',visible?'':'important')}
 // Exact concise personal and family block. Sibling names are not requested.
 fields(['name','cnic','dob','maritalStatus','phone','email','address','photo','marriageDate'],grids[0]);
 labelText('cnic','ID card number (CNIC)');labelText('maritalStatus','Marital status');
 const marital=form.querySelector('[name=maritalStatus]');
 if(marital?.tagName==='SELECT'){
  const existing=marital.value;
  for(const o of [...marital.options])if(!['Single','Married','Engaged'].includes(o.value)&&o.value!==existing)o.remove();
  for(const o of marital.options)if(o.value==='Single')o.textContent='Unmarried';
 }
 const family=E('div');family.className='advance-agreement-family';family.append(E('h4','Family information'));const parents=E('div');parents.className='advance-agreement-grid';family.append(parents);const counts=E('div');counts.className='advance-sibling-counts';family.append(counts);sections[0].append(family);
 fields(['fatherName','familyFatherPhone','motherName'],parents);fields(['brotherCount','sisterCount'],counts);
 const oldFather=form.querySelector('[name=fatherPhone]'),familyFather=form.querySelector('[name=familyFatherPhone]');if(familyFather&&!familyFather.value&&oldFather?.value)familyFather.value=oldFather.value;
 labelText('brotherCount','Brothers');labelText('sisterCount','Sisters');
 for(const k of ['brotherCount','sisterCount']){const v=form.querySelector('[name='+k+']');if(v){v.min='0';v.step='1';v.max='100'}}
 const marriageSync=()=>show(label('marriageDate'),marital?.value==='Engaged'||!!form.querySelector('[name=marriageDate]')?.value);
 if(marital){marital.onchange=marriageSync;marriageSync()}
 const privateHost=parts.details?.host;
 if(privateHost){
  for(const s of [...privateHost.querySelectorAll('section.advance-agreement-repeat')]){
   const title=s.querySelector('h3')?.textContent||'';
   if(/Qualifications|Employment experience/.test(title))move(s,sections[1]);
  }
  if(!form.querySelector('[name=motherName]')&&privateHost.textContent.trim())move(privateHost,sections[0]);
 }
 // The same single assessment ledger follows the family counts directly;
 // the calculated salary and adjustment are in the next pay block.
 if(parts.smartWorksheet?.section){
  move(parts.smartWorksheet.section,sections[1]);const h=parts.smartWorksheet.section.querySelector('h3');if(h)h.remove();
  const summary=parts.smartWorksheet.section.querySelector('[data-agreement-salary-summary]');if(summary){move(summary,sections[2]);sections[2].insertBefore(summary,grids[2]);}
 }
 fields([role==='Teacher'?'agreementPay':'salary','agreementType','agreementDuration','payRuleEffectiveMonth','payMode','privateBank','privateAccount','bankName','accountNumber','overtimeRateMode'],grids[2]);
 labelText(role==='Teacher'?'agreementPay':'salary','Final Agreement Pay (PKR)');
 labelText('payMode','Payment method');
 if(parts.packageControls?.section){const card=parts.packageControls.section;move(card,sections[2]);const heading=card.querySelector('h3');if(heading)heading.textContent='Select one pay package'}
 if(parts.monthlyPolicyControls?.section){const card=parts.monthlyPolicyControls.section,more=E('details'),heading=E('summary','Owner payroll policy settings');more.append(heading);sections[2].append(more);move(card,more);}
 const payment=form.querySelector('[name=payMode]'),paymentSync=()=>{const bank=payment?.value==='Bank Transfer';for(const k of ['privateBank','privateAccount','bankName','accountNumber'])show(label(k),bank)};
 if(payment){payment.onchange=paymentSync;paymentSync()}
 const paymentOvertime=()=>show(label('overtimeRateMode'),parts.packageControls?.value==='gold');const packageCard=parts.packageControls?.section;if(packageCard){packageCard.addEventListener('change',paymentOvertime);paymentOvertime()}
 // Only the requested appointment fields, not the previous long employee form.
 fields(['designation','joiningDate','leavingDate','terms','confirmed'],grids[3]);
 if(parts.appointmentSection){move(parts.appointmentSection,sections[3]);const h=parts.appointmentSection.querySelector('h3');if(h)h.remove()}
 const status=form.querySelector('[name=employmentStatus]'),leaveSync=()=>show(label('leavingDate'),status?.value==='Leave'||!!form.querySelector('[name=leavingDate]')?.value);if(status){status.addEventListener('change',leaveSync);leaveSync()}
 if(parts.authorityPanel&&role==='Admin'){const more=E('details');more.append(E('summary','Admin authority'));sections[3].append(more);move(parts.authorityPanel,more)}
 if(parts.teacherControls?.p){const docs=parts.teacherControls.p.querySelector('.teacher-agreement-private');if(docs){const more=E('details');more.append(E('summary','Optional supporting documents'));sections[3].append(more);move(docs,more);const h=docs.querySelector('h3');if(h)h.remove();for(const card of docs.querySelectorAll('.toss-agreement-card'))if(!card.querySelector('input,select,textarea'))show(card,false)}}
 // Old fields are never shown; keep their saved values solely for compatibility.
 for(const node of [...form.children])if(node!==top&&node!==preview&&node!==parking&&!sections.includes(node)&&!node.matches('button[type=submit],p[role=status]'))move(node,parking);
}
