// Device-local agreement checkpoints. Never write an incomplete agreement to payroll.
function advanceAgreementDraftStore(key,action,value){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('toss-agreement-checkpoints-v1',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('drafts');
  request.onerror=()=>reject(request.error);request.onsuccess=()=>{
   const db=request.result,tx=db.transaction('drafts',action==='read'?'readonly':'readwrite'),store=tx.objectStore('drafts');
   const req=action==='read'?store.get(key):action==='clear'?store.delete(key):store.put(value,key);
   tx.oncomplete=()=>{db.close();resolve(req.result)};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error('Draft storage failed'))};
  };
 });
}
function advanceAgreementDraft(form,context){
 let busy=false,message="";
 const key=()=>JSON.stringify([BOOT.advanceAgreementDraftScope(),advanceStaffSession()?.id||'',context().role,context().id||'new']);
 const controls=()=>Array.from(form.querySelectorAll('[data-agreement-section] input,[data-agreement-section] select,[data-agreement-section] textarea')).filter(n=>!n.closest('[data-point-skill],[data-agreement-salary-summary]')&&n.name&&n.type!=='hidden'&&!n.readOnly&&!n.disabled);
 const rows=()=>{const count=new Map();return controls().map(n=>{const stem=n.name+'|'+n.type+(['radio','checkbox'].includes(n.type)?'|'+n.value:'');const ix=(count.get(stem)||0)+1;count.set(stem,ix);return [stem+'|'+ix,n]})};
 const note=(text)=>{message=text;for(const n of form.querySelectorAll('[data-draft-note]'))n.textContent=message};
 const run=async(fn)=>{if(busy)return;busy=true;try{await fn()}catch(e){note('Draft not saved / restored: '+(e.message||'Storage unavailable'))}finally{busy=false}};
 const waitDocs=async()=>{for(let i=0;i<100&&form.querySelector('.teacher-agreement-private input:disabled');i++)await new Promise(r=>setTimeout(r,50));if(form.querySelector('.teacher-agreement-private input:disabled'))throw Error('Private documents have not loaded. Retry.')};
 const checkpoint=async(step)=>run(async()=>{
  const k=key(),c=context();await c.worksheet?.ready;await c.details?.ready;await waitDocs();
  if(!form.isConnected||k!==key())throw Error('Agreement changed; save this step again.');
  const values=Object.fromEntries(rows().map(([id,n])=>[id,n.type==='file'?{file:n.files[0]||null}:['radio','checkbox'].includes(n.type)?{checked:n.checked}:{value:n.value}]));
  const draft={step,at:Date.now(),values,assessment:c.worksheet?.draftSnapshot()};
  await advanceAgreementDraftStore(k,'write',draft);note('✓ '+step+' saved on this device. Final agreement not submitted.');
 });
 const restore=()=>run(async()=>{
  const k=key(),c=context(),draft=await advanceAgreementDraftStore(k,'read');if(!draft){note('No saved draft on this device.');return}
  await c.worksheet?.ready;await c.details?.ready;
  // Private files may have their own asynchronous load. Wait for their inputs.
  await waitDocs();
  if(!form.isConnected||k!==key())throw Error('Agreement changed; reopen the correct profile.');
  if(form.querySelector('.teacher-agreement-private input:disabled'))throw Error('Private documents have not loaded. Retry.');
  const available=rows();
  // Joining date can adjust the effective month, so restore it first.
  available.sort((a,b)=>Number(b[1].name==='joiningDate')-Number(a[1].name==='joiningDate'));
  for(const [id,n] of available){const v=draft.values[id];if(!v)continue;if(n.type==='file'){if(v.file){const t=new DataTransfer();t.items.add(v.file);n.files=t.files;n.dispatchEvent(new Event('change',{bubbles:true}))}}else if(n.type==='radio'){if(v.checked){n.checked=true;n.dispatchEvent(new Event('change',{bubbles:true}))}}else{if(n.type==='checkbox')n.checked=!!v.checked;else n.value=v.value??'';n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}))}}
  if(draft.assessment)c.worksheet?.restoreDraft(draft.assessment);
  note('✓ Draft restored · '+draft.step+'. Continue filling or save the final agreement.');
 });
 function button(label,fn){const b=E('button',label);b.type='button';b.className='advance-step-save';b.onclick=fn;return b}
 function add(host,step){const status=E('small',message||'Save unfinished work on this device');status.dataset.draftNote='';status.setAttribute('role','status');host.append(button('Save Step · '+step,()=>checkpoint(step)),status)}
 function attach(sections){const a=sections[0];const resume=button('Resume Saved Draft',restore);a.insertBefore(resume,a.children[1]||null);
  for(const [i,step] of ['Personal & Family','Salary & Agreement','Appointment & Documents'].entries())add(sections[i],step);
  try{const k=key();advanceAgreementDraftStore(k,'read').then(d=>{if(d&&form.isConnected&&k===key())note('Draft available · '+d.step+'. Tap Resume Saved Draft.')}).catch(()=>{})}catch(e){note('Draft storage unavailable: '+e.message)}
 }
 return {attach,add,checkpoint,clear:async()=>{try{await advanceAgreementDraftStore(key(),'clear')}catch(e){console.warn('Draft cleanup failed',e)}}};
}
