// Keep the agreement button available for diagnostics, even if setup or validation failed.
function advanceAgreementSubmit(form,setup,fn){
 const b=E('button','Save Agreement');b.type='submit';b.className='primary';b.dataset.agreementSave='true';
 // This is the same selected-record cloud submission, not a second write path.
 const top=E('button');top.type='submit';top.className='primary';top.dataset.staffRecordSave='true';
 const label=()=>{const role=form.querySelector('[name=employeeRole]:checked')?.value;top.textContent='Save '+({Owner:'Owner',Admin:'Admin',Teacher:'Teacher',Employee:'Worker'}[role]||'Staff')+' Form · Cloud';};
 label();form.addEventListener('change',label);
 form.insertBefore(top,form.querySelector('[data-agreement-section]')||form.firstChild);

 const m=E('p');m.setAttribute('role','alert');m.setAttribute('aria-live','assertive');m.dataset.agreementSaveStatus='true';m.tabIndex=-1;
 form.noValidate=true;form.append(b,m);
 let saving=false;
 const fail=message=>{m.textContent='Save failed: '+message;m.dataset.error='true';m.scrollIntoView({block:'nearest'});};
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(saving)return;
  const setupError=setup();if(setupError){fail(setupError);return}
  const invalid=[...form.elements].filter(n=>n.willValidate&&!n.validity.valid);
  if(invalid.length){
   const problems=invalid.map(n=>{const label=n.closest('label');const name=label?[...label.childNodes].filter(x=>x.nodeType===3).map(x=>x.textContent.trim()).filter(Boolean).join(' '):'';return (name||n.getAttribute('aria-label')||n.name||'Required field')+': '+(n.validationMessage||'Check this value')});
   fail(problems.join(' · '));return;
  }
  saving=true;b.disabled=top.disabled=true;m.dataset.error='false';m.textContent='Saving agreement…';
  try{await fn(new FormData(form),m)}catch(e){fail(e?.message||'Unable to save agreement. Try again.')}finally{saving=false;b.disabled=top.disabled=false}
 });
}
