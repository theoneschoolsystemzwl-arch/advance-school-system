// One compact agreement. Move existing live controls rather than cloning, renaming or discarding saved values.
function advanceResetAgreementLayout(form){
 const state=form.advanceAgreementLayout;if(!state)return;
 for(const [marker,node] of state.moves.reverse())if(marker.parentNode)marker.replaceWith(node);
 state.nav.remove();for(const s of state.sections)s.remove();state.parking.remove();form.advanceAgreementLayout=null;
}
function advanceFourSectionAgreement(form,role,parts){
 const remembered=form.advanceAgreementLayout?.selected??0;
 advanceResetAgreementLayout(form);
 form.classList.add('advance-four-section','toss-compact-agreement');
 const moves=[],nav=E('nav');nav.className='advance-agreement-tabs';nav.setAttribute('aria-label','Agreement sections');
 const sections=[],grids=[];
 for(const [letter,title] of [['A','Personal & family'],['B','Qualification & experience'],['C','Agreement pay'],['D','Appointment & status']]){
  const section=E('section');section.className='toss-agreement-card advance-agreement-section';section.dataset.agreementSection=letter;
  const heading=E('h3',letter+' · '+title),grid=E('div');grid.className='advance-agreement-grid';section.append(heading,grid);sections.push(section);grids.push(grid);
 }
 const parking=E('div');parking.className='advance-agreement-legacy';parking.hidden=true;parking.style.setProperty('display','none','important');
 const top=form.querySelector('[name=employeeRole]')?.closest('fieldset'),preview=top?.nextElementSibling;
 if(!top||!preview)throw Error('Agreement category controls missing');
 preview.after(nav,...sections,parking);
 const state={moves,nav,sections,parking,selected:remembered};form.advanceAgreementLayout=state;
 function move(node,target){if(!node||node.parentNode===target)return;const marker=document.createComment('agreement field');node.before(marker);moves.push([marker,node]);target.append(node)}
 function label(name){return form.querySelector('[name="'+name+'"]')?.closest('label')}
 function fields(names,target){for(const key of names){const l=label(key);if(l){for(const c of [...l.classList])if(/^toss-agreement-span-/.test(c))l.classList.remove(c);move(l,target)}}}
 function labelText(name,text){const l=label(name);if(l){const node=[...l.childNodes].find(n=>n.nodeType===3);if(node)node.textContent=text;}}
 function show(node,visible){if(!node)return;node.hidden=!visible;node.style.setProperty('display',visible?'':'none',visible?'':'important')}
 const buttons=sections.map((s,i)=>{const b=E('button',['A · Personal','B · Education','C · Pay','D · Appointment'][i]);b.type='button';b.onclick=()=>select(i);nav.append(b);return b});
 function select(i){state.selected=i;for(let n=0;n<sections.length;n++){show(sections[n],i===n);buttons[n].classList.toggle('primary',i===n);buttons[n].setAttribute('aria-pressed',String(i===n))}}
 form.advanceAgreementSelect=select;
 // A: personal, contact, one father phone field, siblings and photo.
 fields(['name','fatherName','phone','cnic','dob','gender','age','religion','maritalStatus','email','city','address','motherName','familyFatherPhone','brotherCount','sisterCount','marriageDate','photo'],grids[0]);
 const privateHost=parts.details?.host;
 if(privateHost){
  for(const s of [...privateHost.querySelectorAll('section')]){
   if(s.classList.contains('advance-agreement-repeat')){
    const title=s.querySelector('h3')?.textContent||'';
    if(title==='Family members')move(s,sections[0]);else if(/Qualifications|Employment experience/.test(title))move(s,sections[1]);
   }
  }
  if(!privateHost.querySelector('[name=motherName]')&&!form.querySelector('[name=motherName]')&&privateHost.textContent.trim())move(privateHost,sections[0]);
 }
 // B: one assessment ledger for Teacher; other staff use the repeatable confidential records.
 if(parts.smartWorksheet?.section){
  move(parts.smartWorksheet.section,sections[1]);const h=parts.smartWorksheet.section.querySelector('h3');if(h)h.textContent='Qualification, skills & work history';
  const summary=parts.smartWorksheet.section.querySelector('[data-agreement-salary-summary]');if(summary){move(summary,sections[2]);sections[2].insertBefore(summary,grids[2]);}
 }
 // C: single visible agreement base, duration, effective month and pay package.
 fields([role==='Teacher'?'agreementPay':'salary','agreementType','agreementDuration','agreementStart','agreementEnd','payRuleEffectiveMonth','payMode','privateBank','privateAccount','bankName','accountNumber','overtimeRateMode'],grids[2]);
 labelText(role==='Teacher'?'agreementPay':'salary','Final Agreement Pay (PKR)');
 labelText('agreementType','Agreement type');labelText('agreementDuration','Agreement duration');labelText('payMode','Payment method');
 if(parts.packageControls?.section){const card=parts.packageControls.section;move(card,sections[2]);const heading=card.querySelector('h3');if(heading)heading.textContent='Select one pay package';}
 if(parts.monthlyPolicyControls?.section){const card=parts.monthlyPolicyControls.section,more=E('details'),heading=E('summary','Owner payroll policy settings');more.append(heading);sections[2].append(more);move(card,more);const h=card.querySelector('h3');if(h)h.textContent='Daily pay policy · Owner approval';}
 const payment=form.querySelector('[name=payMode]'),paymentSync=()=>{const bank=payment?.value==='Bank Transfer';for(const k of ['privateBank','privateAccount','bankName','accountNumber'])show(label(k),bank)};
 if(payment){payment.onchange=paymentSync;paymentSync()}
 const marital=form.querySelector('[name=maritalStatus]'),marriageSync=()=>show(label('marriageDate'),['Engaged','Married'].includes(marital?.value)||!!form.querySelector('[name=marriageDate]')?.value);if(marital){marital.onchange=marriageSync;marriageSync()}
 const paymentOvertime=()=>show(label('overtimeRateMode'),parts.packageControls?.value==='gold');const packageCard=parts.packageControls?.section;if(packageCard){packageCard.addEventListener('change',paymentOvertime);paymentOvertime()}
 // D: appointment and role-specific authority, designation, dates, status, documents.
 fields(['designation','subject','joiningDate','leavingDate','hours','workType','department','employmentCategory','probationPeriod','reportingTo','appointmentTypeLabel','appointmentDate','security','terms','confirmed'],grids[3]);
 if(parts.appointmentSection){move(parts.appointmentSection,sections[3]);const h=parts.appointmentSection.querySelector('h3');if(h)h.textContent='Appointment & employment status'}
 if(parts.authorityPanel&&role==='Admin')move(parts.authorityPanel,sections[3]);
 if(parts.teacherControls?.p){const docs=parts.teacherControls.p.querySelector('.teacher-agreement-private');if(docs){move(docs,sections[3]);const h=docs.querySelector('h3');if(h)h.textContent='Confidential supporting documents';for(const card of docs.querySelectorAll('.toss-agreement-card'))if(!card.querySelector('input,select,textarea'))show(card,false)}}
 // Preserve legacy values and internal references without presenting any second pay rule or duplicate field.
 for(const node of [...form.children])if(node!==top&&node!==preview&&node!==nav&&node!==parking&&!sections.includes(node)&&!node.matches('button[type=submit],p[role=status]'))move(node,parking);
 // After a section changes, required fields in another section must be reachable by native validation.
 if(!form.advanceAgreementInvalid){form.advanceAgreementInvalid=true;form.addEventListener('invalid',e=>{const panel=e.target.closest('[data-agreement-section]');if(panel&&form.advanceAgreementLayout&&!form.advanceAgreementInvalidCycle){form.advanceAgreementInvalidCycle=true;form.advanceAgreementSelect(form.advanceAgreementLayout.sections.indexOf(panel));setTimeout(()=>{form.advanceAgreementInvalidCycle=false},0);}},true)}
 for(let i=0;i<sections.length;i++){const controls=E('div');controls.className='advance-agreement-step-actions';if(i>0){const back=E('button','Back');back.type='button';back.onclick=()=>select(i-1);controls.append(back)}if(i<sections.length-1){const next=E('button','Next');next.type='button';next.onclick=()=>select(i+1);controls.append(next)}sections[i].append(controls)}
 select(Math.min(3,remembered));
}
