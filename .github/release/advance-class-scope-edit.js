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
 const msg=E('p','Loading your saved edits…');msg.setAttribute('role','status');panel.append(msg);
 let prior;
 try{prior=await scopePending(x,p,g)}catch(e){
  if(!panel.contains(msg))return;msg.textContent='Could not load your saved edits: '+(e.code||e.message)+'. Tap Retry. No existing records were changed.';
  panel.append(B('Retry edit access',()=>scopeEditable(panel,data,key,access)));return;
 }
 if(!msg.isConnected||!panel.contains(msg))return;const related=prior.filter(r=>r.scope===k&&r.module===key);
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
   if(key!=='studentAttendance')card.append(B('Save · '+r.name,()=>submit([form]).catch(e=>{msg.textContent='Save failed: '+(e.code||e.message);throw e})));
   grid.append(card);
  }
  if(!forms.length)grid.append(E('p','No enrolled students in this class.'));
  container.append(grid);
  if(key==='studentAttendance')container.append(B('Save attendance',()=>submit(forms).catch(e=>{msg.textContent='Save failed: '+(e.code||e.message);throw e})));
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

// Editable class-specific calendar events and actual saved syllabus study slots.
async function scopeActivityEditor(panel,data,key,access){
 const {x,p,g,k,acl}=access;panel.replaceChildren(E('h3',scopeLabels[key]+' · '+data.name));
 const status=E('p','Loading saved changes…'),body=E('div');panel.append(status,body);
 let pending;
 try{pending=(await scopePending(x,p,g)).filter(r=>r.scope===k&&r.module===key&&r.status==='pending')}catch(e){status.textContent='Unable to load: '+(e.code||e.message);panel.append(B('Retry',()=>scopeActivityEditor(panel,data,key,access)));return}
 if(!status.isConnected||!panel.contains(status))return;
 const rows=key==='syllabus'?(data.syllabus||[]).filter(r=>(acl.syllabusSlots||[]).includes(r.key)):Object.entries(data.classCalendar||{}).map(([date,value])=>({date,value}));
 const dates=key==='calendar'?acl.calendarDates||[]:[];
 status.textContent='Class-specific updates only. Saved changes synchronize to the school.';
 if(key==='calendar'){
  panel.append(E('h4','School calendar (view only)'));scopeTable(panel,['Event','Start','End'],(data.calendar||[]).map(r=>[r.name,r.start,r.end]));panel.append(E('h4','Class event or reminder'));
 }else if(!rows.length){status.textContent='No syllabus study slots exist yet. Owner or Admin must initialize the class syllabus in the Syllabus Generator.';return}
 const fields=key==='syllabus'?[['chapterName','Chapter / topic'],['pageFrom','Page from'],['pageTo','Page to'],['classwork','Classwork'],['homework','Homework'],['notes','Notes']]:[['','Class event / reminder']];
 const options=key==='syllabus'?rows.map(r=>[r.key,r.label]):dates.map(d=>[d,d]);
 if(!options.length){status.textContent='No editable class dates.';return}
 const select=scopeSelect(panel,key==='syllabus'?'Study slot':'Date',options,show);panel.append(body);if(key==='calendar'){const today=new Date().toISOString().slice(0,10);if(dates.includes(today))select.value=today}show(select.value);
 function show(date){body.replaceChildren();const edits=[];for(const [field,label] of fields){const value=key==='syllabus'?rows.find(r=>r.key===date)?.fields?.[field]??'':rows.find(r=>r.date===date)?.value??'';const latest=pending.filter(r=>r.date===date&&r.subject===field).sort((a,b)=>(a.createdAt?.seconds||0)-(b.createdAt?.seconds||0)).at(-1);const base=latest?.value??value,input=E('textarea'),l=E('label',label);input.value=base;input.maxLength=350;input.rows=2;l.append(input);body.append(l);edits.push({field,input,base})}
 const button=B('Save '+(key==='calendar'?'class event':'syllabus'),async()=>{button.disabled=true;try{const f=x.f.db,db=f.getFirestore(x.app),batch=f.writeBatch(db),records=[];
 for(const item of edits){const value=item.input.value.trim();if(value===item.base)continue;const id=crypto.randomUUID().replaceAll('-',''),record={revision:g.revision,sessionId:g.sessionId,scope:k,classId:data.classId,module:key,student:'',term:-1,date,subject:item.field,value,expected:item.base,status:'pending',createdAt:f.serverTimestamp()};batch.set(f.doc(db,'advanceClassGrants',p.id,'edits',id),record);records.push(record)}
 if(!records.length){status.textContent='No changes.';return}await batch.commit();for(const r of records)pending.push({...r,createdAt:{seconds:Date.now()/1000}});status.textContent='Saved successfully ✓ · awaiting school sync';show(date);
 }catch(e){status.textContent='Save failed: '+(e.code||e.message)}finally{button.disabled=false}});body.append(button)}
}

// Upgrade existing published grants even when the Owner is viewing a profile.
// Class edits remain UID-bound; this never creates a grant or adds another class.
async function scopeUpgradeExistingGrant(f,db,teacherId,source,staff,{onlyMissing=false}={}){
 if(!owner())throw Error('Owner required');
 const grantRef=f.db.doc(db,'advanceClassGrants',teacherId);
 const grantSnap=await f.db.getDocFromServer(grantRef);if(!grantSnap.exists())return {ready:0,total:0,reason:'No published class assignment'};
 const g=grantSnap.data();if(!g.enabled)return {ready:0,total:0,reason:'Class access disabled'};
 if(g.sessionId!==source.id)return {ready:0,total:g.scopes.length,reason:'Published assignment belongs to another session. Publish the current assignment.'};
 if(staff?.role!=='Teacher'||staff.employmentStatus==='Leave'||/leave|blocked|deleted/i.test(staff.status||''))return {ready:0,total:g.scopes.length,reason:'Teacher agreement is inactive or missing'};
 let ready=0;const reasons=[];
 for(const k of g.scopes){
  const ref=f.db.doc(db,'advanceClassGrants',teacherId,'classes',k);
  try{
   const result=await f.db.runTransaction(db,async tx=>{
    const latest=await tx.get(grantRef),old=await tx.get(ref);
    if(!latest.exists()||!old.exists()||latest.data().revision!==g.revision||!latest.data().enabled||old.data().revision!==g.revision)return 'Class authorization changed';
    const prior=old.data(),cls=JSON.parse(prior.payload).classId,c=(source.classes||[]).find(v=>String(v.id)===String(cls)&&v.active!==false);
    if(!c)return 'Published class is not in the active session';
    // The existing owner-issued grant is authoritative for legacy records; when
    // a newer explicit agreement exists it must also contain this class.
    if(g.duty==='Teacher'&&Array.isArray(staff.assignedClasses)&&staff.assignedClasses.length&&!staff.assignedClasses.some(v=>String(v)===String(c.id)))return 'Agreement no longer assigns this class';
    if(onlyMissing&&prior.acl?.modules&&prior.acl?.syllabusSlots&&prior.acl?.calendarDates&&prior.acl?.classId===String(c.id)&&Array.isArray(prior.acl.terms)&&Array.isArray(prior.acl.attendanceDates)&&Array.isArray(prior.acl.fridayDates))return '';
    const modules=(prior.acl?.modules||JSON.parse(prior.payload).modules||g.modules).filter(k=>g.modules.includes(k)&&panelClassModules.includes(k));const data=window.AdvanceClassScopeProjection(source,c,modules,teacherId),payload=JSON.stringify(data),acl={...data.editAcl,modules};
    if(new TextEncoder().encode(payload).length>600000)throw Error('Class projection too large');
    if(prior.payload!==payload||JSON.stringify(prior.acl)!==JSON.stringify(acl))tx.set(ref,{revision:g.revision,sessionId:g.sessionId,payload,acl});
    return '';
   });
   if(result)reasons.push(result);else ready++;
  }catch(e){reasons.push(e.code||e.message)}
 }
 return {ready,total:g.scopes.length,reason:reasons.join('; ')};
}

// Owner-only reconciliation: initialize the class ACL first; a failed workspace
// flush or an open form must never block that independent migration.
let scopeOwnerBusy=false;
async function scopeOwnerSync(){
 if(scopeOwnerBusy||!owner()||!BOOT.cloud||!window.AdvanceClassScopeApplyChanges||document.hidden)return;
 scopeOwnerBusy=true;
 try{
  const {f}=await context(),db=f.db.getFirestore(f.authentication.app);
  const grants=(await f.db.getDocsFromServer(f.db.collection(db,'advanceClassGrants'))).docs;
  const source=window.AdvanceClassScopeSource();
  for(const r of Object.values(S.employeeDirectory?.records||{})){if(r.role!=='Teacher'||grants.some(g=>g.id===r.id)||!r.assignedClasses?.length)continue;try{await publishPanelGrant(f,db,r,source,Object.fromEntries(r.assignedClasses.map(id=>[id,panelClassModules])))}catch(e){console.warn('Class panel assignment',r.id,e.code||e.message)}}
  void window.AdvanceRolePanelsSync?.(f,db,source).catch(e=>console.warn('Member panel synchronization',e.code||e.message));
  for(const g of grants){
   if(!g.data().enabled)continue;
   const result=await scopeUpgradeExistingGrant(f,db,g.id,source,S.employeeDirectory?.records?.[g.id],{onlyMissing:true});
   if(result.reason)console.warn('Class edit access initialization pending',g.id,result.reason);
  }
  if(document.querySelector('#dialog[open],#root [data-dirty],#root [data-session-step-dirty]')||document.activeElement?.matches?.('#root input:not([type=button]):not([type=submit]),#root textarea,#root select,[contenteditable=true]'))return;
  await BOOT.flush();
  let retired=false;for(const r of Object.values(S.employeeDirectory?.records||{})){if(r.role==='Teacher'&&Object.keys(r.permissions||{}).length){r.permissions={};retired=true}}if(retired){if(!save())throw Error('Retired Teacher permissions could not queue');await BOOT.flush()}
  const pending=[];
  for(const g of grants){
   const ref=f.db.collection(db,'advanceClassGrants',g.id,'edits');
   const docs=await f.db.getDocsFromServer(f.db.query(ref,f.db.where('status','==','pending')));
   for(const d of docs.docs)pending.push({id:d.id,teacher:g.id,record:d.data()})
  }
  pending.sort((a,b)=>(a.record.createdAt?.seconds||0)-(b.record.createdAt?.seconds||0)||(a.record.createdAt?.nanoseconds||0)-(b.record.createdAt?.nanoseconds||0)||a.id.localeCompare(b.id));
  const outcomes=pending.length?await window.AdvanceClassScopeApplyChanges(pending.slice(0,150)):[];
  const latest=window.AdvanceClassScopeSource(),ready=new Set();
  for(const g of grants){
   if(!g.data().enabled){ready.add(g.id);continue}
   const result=await scopeUpgradeExistingGrant(f,db,g.id,latest,S.employeeDirectory?.records?.[g.id]);
   if(!result.reason)ready.add(g.id);else console.warn('Class snapshot refresh pending',g.id,result.reason);
  }
  // Acknowledge only after the corresponding teacher snapshot has refreshed.
  const acknowledged=outcomes.filter(a=>ready.has(a.teacher));
  for(let i=0;i<acknowledged.length;i+=400){
   const batch=f.db.writeBatch(db);
   for(const a of acknowledged.slice(i,i+400))batch.update(f.db.doc(db,'advanceClassGrants',a.teacher,'edits',a.id),{status:a.status,reason:a.reason,processedAt:f.db.serverTimestamp()});
   await batch.commit();
  }
  if(outcomes.length)window.AdvanceClassScopeRefreshOwner?.();
 }catch(e){console.warn('Class record synchronization pending',e.code||e.message)}
 finally{scopeOwnerBusy=false}
}
if(typeof owner==='function'&&owner()&&BOOT.cloud){setTimeout(scopeOwnerSync,300);setInterval(scopeOwnerSync,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)scopeOwnerSync()})}
