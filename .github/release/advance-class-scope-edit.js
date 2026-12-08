// Class writes are immutable, authenticated, per-field edits; only an Owner may acknowledge them.
const scopeWriteModules=['exams','friday','studentAttendance'];
function scopeEditsRef(x,id){return x.f.db.collection(x.f.db.getFirestore(x.app),'advanceClassGrants',id,'edits')}
async function scopePending(x,p,g){
 const f=x.f.db,q=f.query(scopeEditsRef(x,p.id),f.where('revision','==',g.revision));
 const docs=await f.getDocsFromServer(q);
 return docs.docs.map(s=>({id:s.id,...s.data()}));
}
function scopeEditValue(data,r){
 if(r.module==='exams')return data.exams?.[r.student]?.[r.term]?.find(v=>v.subject===r.subject)?.obtained??null;
 if(r.module==='friday')return data.friday?.[r.date]?.[r.student]??null;
 return data.attendance?.[r.student]?.[r.date]??'';
}
function scopeEditOverlay(data,r){
 if(r.module==='exams'){data.exams??={};data.exams[r.student]??=[];const rows=data.exams[r.student][r.term]||[];data.exams[r.student][r.term]=[...rows.filter(v=>v.subject!==r.subject),{subject:r.subject,obtained:r.value}]}
 if(r.module==='friday'){data.friday??={};data.friday[r.date]??={};data.friday[r.date][r.student]=r.value}
 if(r.module==='studentAttendance'){data.attendance??={};data.attendance[r.student]??={};data.attendance[r.student][r.date]=r.value}
}
function scopeMonthChooser(panel,dates,onChange){
 const months=[...new Set(dates.map(d=>d.slice(0,7)))];
 const current=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
 const s=scopeSelect(panel,'Month',months.map(m=>[m,m]),onChange);if(months.includes(current))s.value=current;onChange(s.value);return s;
}
function scopeOwnAttendance(panel,data){
 panel.replaceChildren(E('h3','My attendance'),E('p','Monthly attendance recorded by the school. Only your own record is shown.'));
 const dates=data.ownAttendanceDates?.length?data.ownAttendanceDates:Object.keys(data.ownAttendance||{}).sort();
 if(!dates.length){panel.append(E('p','No attendance dates published yet.'));return}
 const host=E('div');scopeMonthChooser(panel,dates,m=>{host.replaceChildren();let days=dates.filter(d=>d.startsWith(m));scopeTable(host,['Date','Status','Check in','Check out','Short leave out','Short leave in','Overtime in','Overtime out'],days.map(d=>{const r=data.ownAttendance?.[d]||{};return [d,r.status||data.ownAttendanceCalendar?.[d]||(r.checkIn||r.checkOut?'Recorded':'Not marked'),r.checkIn||'—',r.checkOut||'—',r.leaveOut||'—',r.leaveIn||'—',r.overtimeIn||'—',r.overtimeOut||'—']}))});panel.append(host);
}
async function scopeEditable(panel,data,key,access){
 const {x,p,g,k,acl}=access;
 panel.replaceChildren(E('h3',scopeLabels[key]),E('small','Edit the assigned class only. Saved changes are stored securely and sync to the school when Owner is online.'));
 const msg=E('p','');msg.setAttribute('role','status');panel.append(msg);
 const prior=await scopePending(x,p,g);if(!msg.isConnected||!panel.contains(msg))return;const related=prior.filter(r=>r.scope===k&&r.module===key);
 const sort=(a,b)=>(a.createdAt?.seconds||0)-(b.createdAt?.seconds||0)||(a.createdAt?.nanoseconds||0)-(b.createdAt?.nanoseconds||0)||a.id.localeCompare(b.id);
 related.filter(r=>r.status==='pending').sort(sort).forEach(r=>scopeEditOverlay(data,r));
 const report=()=>{const waiting=related.filter(r=>r.status==='pending').length,rejected=related.filter(r=>r.status==='rejected');msg.textContent=(waiting?waiting+' changes saved · awaiting school sync. ':'')+(rejected.length?rejected.length+' change(s) need review: '+rejected.at(-1).reason:'')};report();
 const container=E('div');let term=0,date='';
 function show(){
  container.replaceChildren();
  const grid=E('div');grid.className='member-class-register';
  const forms=[];
  for(const r of data.students||[]){
   const card=E('section');card.className='panel member-class-edit-card';card.append(E('strong','Roll '+r.roll+' · '+r.name));
   const fields=[];
   const add=(label,base,descriptor,max)=>{
    const l=E('label',label),input=E(key==='studentAttendance'?'select':'input');input.setAttribute('aria-label',label);
    if(key==='studentAttendance')for(const [v,n] of [['','Not marked'],['P','Present'],['A','Absent'],['L','Leave']]){const o=E('option',n);o.value=v;input.append(o)}
    else{input.type='number';input.min='0';input.max=String(max);input.step='0.01';input.inputMode='decimal';input.placeholder='—'}
    input.value=base??'';l.append(input);card.append(l);fields.push({input,descriptor,base,max});
   };
   if(key==='exams')for(const s of data.subjects||[])add(s.name+' / '+s.maximum,scopeEditValue(data,{module:key,student:r.id,term,subject:s.id}),{term,subject:s.id,date:''},s.maximum);
   if(key==='friday')add('Total marks / 100',scopeEditValue(data,{module:key,student:r.id,date}),{term:-1,subject:'',date},100);
   if(key==='studentAttendance')add('Attendance',scopeEditValue(data,{module:key,student:r.id,date}),{term:-1,subject:'',date});
   const form={student:r.id,fields};forms.push(form);
   if(key!=='studentAttendance')card.append(B('Save · '+r.name,()=>submit([form])));
   grid.append(card);
  }
  if(!forms.length)grid.append(E('p','No enrolled students in this class.'));
  container.append(grid);
  if(key==='studentAttendance')container.append(B('Save attendance',()=>submit(forms)));
 }
 async function submit(forms){
  const fresh=await scopeGet(x,p.id);if(!fresh?.enabled||fresh.revision!==g.revision)throw Error('Class assignment changed. Refresh first.');
  const all=[];
  for(const form of forms)for(const field of form.fields){
   const v=field.input.value;
   if(key!=='studentAttendance'&&v===''){if(field.base!==null)throw Error('Enter a valid mark; use 0 for zero marks.');continue}
   const value=key==='studentAttendance'?v:Number(v);
   if(key!=='studentAttendance'&&(!field.input.checkValidity()||!Number.isFinite(value)||value<0||value>field.max))throw Error('Enter valid marks between 0 and '+field.max);
   if(value!==field.base)all.push({field,record:{revision:g.revision,sessionId:g.sessionId,scope:k,classId:data.classId,module:key,student:form.student,...field.descriptor,value,expected:field.base,status:'pending'}});
  }
  if(!all.length){msg.textContent='No changes to save.';return}
  if(all.length>450)throw Error('Save fewer rows at a time.');
  const f=x.f.db,db=f.getFirestore(x.app);let saved=0;
  // Small batches stay under Firestore's rules-access budget even without cached ACL reads.
  for(let i=0;i<all.length;i+=5){
   const batch=f.writeBatch(db),chunk=all.slice(i,i+5);
   for(const a of chunk){a.id=crypto.randomUUID().replaceAll('-','');batch.set(f.doc(db,'advanceClassGrants',p.id,'edits',a.id),{...a.record,createdAt:f.serverTimestamp()})}
   try{await batch.commit()}catch(e){msg.textContent=saved+' change(s) saved; remaining changes failed: '+(e.code||e.message);throw e}
   for(const a of chunk){scopeEditOverlay(data,a.record);a.field.base=a.record.value;related.push({id:a.id,...a.record});saved++}
  }
  msg.textContent='Saved successfully · '+saved+' change(s). School sync pending.';
 }
 if(key==='exams'){
  const options=(data.terms||[]).filter(t=>acl.terms.includes(t.id));if(!options.length){panel.append(E('p','No term configured.'));return}
  term=options[0].id;scopeSelect(panel,'Term',options.map(t=>[String(t.id),t.label]),v=>{term=Number(v);show()});panel.append(container);show();
 }else{
  const dates=key==='friday'?acl.fridayDates:acl.attendanceDates;if(!dates.length){panel.append(E('p',key==='friday'?'No Friday Test is scheduled in the academic calendar yet.':'No editable attendance dates.'));return}
  const dateHost=E('div');scopeMonthChooser(panel,dates,m=>{dateHost.replaceChildren();const set=dates.filter(d=>d.startsWith(m)).sort().reverse();date=set[0];scopeSelect(dateHost,key==='friday'?'Friday Test date':'Attendance date',set.map(d=>[d,d]),v=>{date=v;show()});show()});panel.append(dateHost,container);
 }
}

// Owner-only reconciliation: refresh ACL/published data from the active session,
// import pending edits via the normal revision-aware workspace save, then acknowledge.
let scopeOwnerBusy=false;
async function scopeOwnerSync(){
 if(scopeOwnerBusy||!owner()||!BOOT.cloud||!window.AdvanceClassScopeApplyChanges||document.hidden)return;
 if(document.querySelector('#dialog[open],#root [data-dirty],#root [data-session-step-dirty]')||document.activeElement?.matches?.('#root input:not([type=button]):not([type=submit]),#root textarea,#root select,[contenteditable=true]'))return;
 scopeOwnerBusy=true;
 try{
  await BOOT.flush();
  const {f}=await context(),db=f.db.getFirestore(f.authentication.app);
  const grants=(await f.db.getDocsFromServer(f.db.collection(db,'advanceClassGrants'))).docs;
  const pending=[];
  for(const g of grants){
   const ref=f.db.collection(db,'advanceClassGrants',g.id,'edits');
   const docs=await f.db.getDocsFromServer(f.db.query(ref,f.db.where('status','==','pending')));
   for(const d of docs.docs)pending.push({id:d.id,teacher:g.id,record:d.data()})
  }
  pending.sort((a,b)=>(a.record.createdAt?.seconds||0)-(b.record.createdAt?.seconds||0)||(a.record.createdAt?.nanoseconds||0)-(b.record.createdAt?.nanoseconds||0)||a.id.localeCompare(b.id));
  const outcomes=pending.length?await window.AdvanceClassScopeApplyChanges(pending.slice(0,150)):[];
  // Publish only the same existing grant's classes; never create or expand a grant automatically.
  const source=window.AdvanceClassScopeSource();
  for(const snap of grants){
   const g=snap.data();if(!g.enabled||g.sessionId!==source.id)continue;
   const staff=S.employeeDirectory?.records?.[snap.id];if(staff?.role!=='Teacher'||staff.employmentStatus==='Leave'||/leave|blocked|deleted/i.test(staff.status||''))continue;
   for(const k of g.scopes){
    const ref=f.db.doc(db,'advanceClassGrants',snap.id,'classes',k);
    await f.db.runTransaction(db,async tx=>{
     const grantSnap=await tx.get(f.db.doc(db,'advanceClassGrants',snap.id)),old=await tx.get(ref);
     if(!grantSnap.exists()||!old.exists()||grantSnap.data().revision!==g.revision||!grantSnap.data().enabled||old.data().revision!==g.revision)return;
     const prior=old.data(),cls=JSON.parse(prior.payload).classId,c=(source.classes||[]).find(v=>v.id===cls&&v.active!==false);
     if(!c||g.duty==='Teacher'&&!(staff.assignedClasses||[]).includes(c.id))return;
     const data=window.AdvanceClassScopeProjection(source,c,g.modules,snap.id),payload=JSON.stringify(data),acl=data.editAcl;
     if(new TextEncoder().encode(payload).length>600000)throw Error('Class projection too large');
     if(prior.payload!==payload||JSON.stringify(prior.acl)!==JSON.stringify(acl))tx.set(ref,{revision:g.revision,sessionId:g.sessionId,payload,acl});
    })
   }
  }
  // Mark receipts only after workspace save and refreshed projections succeed.
  for(let i=0;i<outcomes.length;i+=400){
   const batch=f.db.writeBatch(db);
   for(const a of outcomes.slice(i,i+400))batch.update(f.db.doc(db,'advanceClassGrants',a.teacher,'edits',a.id),{status:a.status,reason:a.reason,processedAt:f.db.serverTimestamp()});
   await batch.commit();
  }
  if(outcomes.length)window.AdvanceClassScopeRefreshOwner?.();
 }catch(e){console.warn('Class record synchronization pending',e.code||e.message)}
 finally{scopeOwnerBusy=false}
}
if(typeof owner==='function'&&owner()&&BOOT.cloud){setTimeout(scopeOwnerSync,1500);setInterval(scopeOwnerSync,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)scopeOwnerSync()})}
