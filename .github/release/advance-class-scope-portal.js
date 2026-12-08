// Scope grants are owner-issued and UID-bound. No shared-workspace read for appointed teachers.
const scopeModules=['diary','exams','friday','studentAttendance','selfAttendance','syllabus','books','calendar','feesRead'];
const scopeLabels={diary:'Student Diary',exams:'Term examinations',friday:'Friday tests',studentAttendance:'Student attendance',selfAttendance:'My attendance',syllabus:'Syllabus',books:'Books',calendar:'Calendar',feesRead:'Fee clearance'};
function scopeRef(x,id){return x.f.db.doc(x.f.db.getFirestore(x.app),'advanceClassGrants',id)}
async function scopeGet(x,id){const d=await x.f.db.getDocFromServer(scopeRef(x,id));return d.exists()?d.data():null}
function scopeTable(panel,head,rows){const table=E('table'),thead=E('thead'),tr=E('tr');head.forEach(v=>tr.append(E('th',v)));thead.append(tr);table.append(thead);const tbody=E('tbody');for(const row of rows){const r=E('tr');row.forEach(v=>r.append(E('td',String(v??'—'))));tbody.append(r)}table.append(tbody);const wrap=E('div');wrap.style.overflowX='auto';wrap.append(table);panel.append(wrap)}
function scopeSelect(panel,label,items,onChange){const l=E('label',label),s=E('select');for(const [value,name] of items){const o=E('option',name);o.value=value;s.append(o)}l.append(s);panel.append(l);s.onchange=()=>onChange(s.value);return s}
async function scopeModule(panel,data,key,access){
 if(key==='diary')return diaryTeacher(panel,data,access);
 if(key==='selfAttendance')return scopeOwnAttendance(panel,data);
 if(['syllabus','calendar'].includes(key)&&access?.g.duty==='Teacher'&&access.acl)return scopeActivityEditor(panel,data,key,access);
 if(access?.g.duty==='Teacher'&&scopeWriteModules.includes(key)){
  if(access.acl)return scopeEditable(panel,data,key,access);
  panel.replaceChildren(E('h3',scopeLabels[key]),E('p','Edit permission is not yet activated for '+data.name+' ('+access.p.id+'). The saved class assignment is intact. Owner can activate it from the Teacher profile → Secure class access → Save class permissions.'));
  if(access.retry)panel.append(B('Check Edit Access Again',access.retry));
  return;
 }
 const rows=data.students||[];
 panel.replaceChildren(E('h3',scopeLabels[key]),E('small','School record · view only.'));
 if(key==='studentAttendance'){const dates=[...new Set(rows.flatMap(r=>Object.keys(data.attendance?.[r.id]||{})))].sort().reverse();if(!dates.length){panel.append(E('p','No saved attendance.'));return}const out=E('div');const select=scopeSelect(panel,'Date',dates.map(d=>[d,d]),show);panel.append(out);function show(d){out.replaceChildren();scopeTable(out,['Roll','Student','Attendance'],rows.map(r=>[r.roll,r.name,data.attendance?.[r.id]?.[d]||'Not marked']))}show(select.value);}
 else if(key==='exams'||key==='friday'){const opts=key==='exams'?(data.terms||[]).map(t=>[String(t.id),t.label]):Object.keys(data.friday||{}).sort().reverse().map(d=>[d,d]);if(!opts.length){panel.append(E('p','No saved records.'));return}const out=E('div'),s=scopeSelect(panel,key==='exams'?'Term':'Test date',opts,show);panel.append(out);function show(v){out.replaceChildren();scopeTable(out,key==='friday'?['Roll','Student','Total / 100']:['Roll','Student',...data.subjects.map(s=>s.name+' / '+s.maximum)],rows.map(r=>{const marks=key==='exams'?data.exams?.[r.id]?.[Number(v)]:data.friday?.[v]?.[r.id];return key==='friday'?[r.roll,r.name,typeof marks==='number'?marks:Array.isArray(marks)?marks.find(m=>m.subject==='__friday_total__')?.obtained??'—':'—']:[r.roll,r.name,...data.subjects.map(s=>(marks||[]).find(m=>m.subject===s.id)?.obtained??'—')]}))}show(s.value)}
 else if(key==='feesRead'){panel.append(E('p','Fee month: '+data.feeMonth+' · Existing ledger is family-based; only clearance status, not individual financial amounts.'));const fee=Object.values(data.fees||{});panel.append(E('p','Clear: '+fee.filter(f=>f.status==='Clear').length+' · Pending: '+fee.filter(f=>f.status==='Pending').length));scopeTable(panel,['Roll','Student','Clearance','Pending months'],rows.map(r=>[r.roll,r.name,data.fees?.[r.id]?.status,data.fees?.[r.id]?.pendingMonths]))}

 else if(key==='books')scopeTable(panel,['Book','Publisher','Edition'],(data.books||[]).map(b=>[b.name,b.publisher,b.edition]));
 else if(key==='calendar'||key==='syllabus')scopeTable(panel,['Event','Start','End'],(data.calendar||[]).map(e=>[e.name,e.start,e.end]));
 else panel.append(E('p','No records available.'));
}
async function scopePortal(x,p,box,nav,sub,panel,epoch){
 let request=0,lastRevision;
 const refresh=async()=>{const n=++request;nav.replaceChildren();sub.replaceChildren();panel.replaceChildren(E('p','Checking class permissions…'));try{const g=await scopeGet(x,p.id);if(n!==request||epoch!==portalEpoch||!box.isConnected)return;
  if(!g?.enabled||g.uid!==x.auth.currentUser?.uid){panel.replaceChildren(E('h3','My Classes'),E('p','No class permissions assigned. Contact the school Owner.'));return}
  lastRevision=g.revision;panel.replaceChildren(E('h3','Teacher Panel · My Classes'),E('p','Select an assigned class.'));const list=await Promise.all(g.scopes.map(async k=>[k,await x.f.db.getDocFromServer(x.f.db.doc(x.f.db.getFirestore(x.app),'advanceClassGrants',p.id,'classes',k))]));if(n!==request||epoch!==portalEpoch||!box.isConnected)return;
  for(const [k,s] of list){if(!s.exists())continue;const raw=s.data();if(raw.revision!==g.revision)continue;const data=JSON.parse(raw.payload);nav.append(B(data.name,()=>{sub.replaceChildren();panel.replaceChildren(E('h3',data.name),E('p',data.session));scopeTable(panel,['Roll','Student','Section'],data.students.map(r=>[r.roll,r.name,r.section]));for(const key of panelClassModules.filter(k=>g.modules.includes(k)&&data.modules.includes(k))){
    const openModule=async()=>{
     const waiting=E('p','Opening '+scopeLabels[key]+'…');waiting.setAttribute('role','status');panel.replaceChildren(E('h3',scopeLabels[key]),waiting);
     try{
      const [fresh,snap]=await Promise.all([scopeGet(x,p.id),x.f.db.getDocFromServer(x.f.db.doc(x.f.db.getFirestore(x.app),'advanceClassGrants',p.id,'classes',k))]);
      if(!panel.contains(waiting))return;
      if(!fresh?.enabled||fresh.revision!==g.revision||!snap.exists()||snap.data().revision!==fresh.revision){await refresh();return}
      await scopeModule(panel,JSON.parse(snap.data().payload),key,{x,p,g:fresh,k,acl:snap.data().acl,retry:openModule});
     }catch(e){if(panel.contains(waiting)){waiting.textContent='Could not open this module: '+(e.code||e.message);panel.append(B('Retry',openModule))}else console.warn('Class module load',e.code||e.message)}
    };
    const b=B(scopeLabels[key],openModule);b.setAttribute('aria-label',scopeLabels[key]);sub.append(b);
   }}))}
  nav.append(B('Refresh',refresh));if(!list.length)panel.append(E('p','No classes assigned.'));
 }catch(e){if(n===request){nav.replaceChildren();sub.replaceChildren();panel.replaceChildren(E('p','Class access unavailable. Recheck internet or contact Owner.'));nav.append(B('Retry',refresh));}}};
 await refresh();clearInterval(portalTimer);
 portalTimer=setInterval(async()=>{if(epoch!==portalEpoch||!box.isConnected){clearInterval(portalTimer);return}try{const g=await scopeGet(x,p.id);if(g?.revision!==lastRevision){lastRevision=g?.revision;await refresh()}}catch(e){nav.replaceChildren();sub.replaceChildren();panel.replaceChildren(E('p','Access verification failed.'));}},15000)
}
const panelClassModules=['studentAttendance','friday','exams','diary','syllabus','calendar'];
async function publishPanelGrant(f,db,r,source,selection){
 const a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',r.id))).data();
 if(a?.role!=='Teacher'||a.status!=='active'||!a.uid)throw Error('Activate the Teacher account first.');
 if(r.employmentStatus==='Leave'||/leave|blocked|deleted/i.test(r.status||''))throw Error('Inactive teacher.');
 const rev=crypto.randomUUID().replaceAll('-',''),scopes=[],modules=new Set(),batch=f.db.writeBatch(db);let bytes=0;
 for(const c of (source.classes||[]).filter(c=>c.active!==false)){
  const allowed=panelClassModules.filter(k=>(selection[String(c.id)]||[]).includes(k));if(!allowed.length)continue;
  const k='c'+scopes.length,data=window.AdvanceClassScopeProjection(source,c,allowed,r.id),payload=JSON.stringify(data);
  if(new TextEncoder().encode(payload).length>600000||(bytes+=payload.length)>7000000||scopes.length>=100)throw Error('Class records too large.');
  scopes.push(k);allowed.forEach(k=>modules.add(k));batch.set(f.db.doc(db,'advanceClassGrants',r.id,'classes',k),{revision:rev,sessionId:source.id,payload,acl:{...data.editAcl,modules:allowed}});
 }
 batch.set(f.db.doc(db,'advanceClassGrants',r.id),{uid:a.uid,enabled:scopes.length>0,sessionId:source.id,duty:'Teacher',scopes,modules:[...modules],revision:rev});
 await batch.commit();
}
window.AdvanceClassScopeOwner=function(r,box){
 if(!owner()||r.role!=='Teacher'||!BOOT.cloud)return;
 const card=E('section');card.className='panel';card.append(E('h3','Teacher Panel · Class permissions'),E('p','Select only the activities this teacher may access and edit in each class. Own attendance and pay are separate.'));
 const rows=E('div'),status=E('p','Loading class permissions…');card.append(rows,status);box.append(card);
 (async()=>{
 const {f}=await context(),db=f.db.getFirestore(f.authentication.app),source=window.AdvanceClassScopeSource();
 const g=(await f.db.getDocFromServer(f.db.doc(db,'advanceClassGrants',r.id))).data(),selected={};
 if(g?.enabled&&g.sessionId===source.id){for(const k of g.scopes){const d=(await f.db.getDocFromServer(f.db.doc(db,'advanceClassGrants',r.id,'classes',k))).data();if(d?.revision===g.revision){const v=JSON.parse(d.payload);selected[v.classId]=d.acl?.modules||v.modules||[]}}}
 else if(!g)for(const id of r.assignedClasses||[])selected[id]=panelClassModules;
 const values={};
 for(const c of (source.classes||[]).filter(c=>c.active!==false)){const section=E('section');section.className='panel';section.append(E('h4',c.name));const events=Object.entries(source.advanceClassCalendar?.[c.id]||{}).sort();if(events.length){const eventBox=E('div');eventBox.hidden=true;section.append(B('View class calendar entries',()=>{eventBox.hidden=!eventBox.hidden}),eventBox);scopeTable(eventBox,['Date','Class event'],events)}values[c.id]={};
  for(const k of panelClassModules){const label=E('label'),input=E('input');input.type='checkbox';input.checked=(selected[c.id]||[]).includes(k);label.append(input,E('span',scopeLabels[k]));section.append(label);values[c.id][k]=input}rows.append(section)}
 status.textContent='Class permissions only · no school-wide access.';
 const button=B('Save class permissions',async()=>{button.disabled=true;try{status.textContent='Saving…';const selection=Object.fromEntries(Object.entries(values).map(([id,checks])=>[id,Object.keys(checks).filter(k=>checks[k].checked)]));await publishPanelGrant(f,db,r,source,selection);await ownerCall({id:r.id,action:'permissions',permissions:{}});
 r.assignedClasses=Object.keys(selection).filter(id=>selection[id].length);r.permissions={};if(!save())throw Error('Agreement update could not queue. Class permissions were saved.');await BOOT.flush();status.textContent='Saved. Teacher can refresh their own panel.';}catch(e){status.textContent=e.code||e.message}finally{button.disabled=false}});card.append(button);
 })().catch(e=>status.textContent=e.code||e.message);
};
// An appointment edit or leave invalidates the previously published snapshot before saving.
window.AdvanceClassScopeRevokeOnEdit=async function(next,prior){
 if(next?.role!=='Teacher'||!prior||!BOOT.cloud)return;
 const sorted=v=>JSON.stringify([...(v||[])].sort());
 if(next.appointmentDuty===prior.appointmentDuty&&sorted(next.assignedClasses)===sorted(prior.assignedClasses)&&sorted(next.requestedModuleAccess)===sorted(prior.requestedModuleAccess)&&next.employmentStatus===prior.employmentStatus&&next.status===prior.status)return;
 if(!owner()&&auth?.role!=='Admin')throw Error('Owner or Admin must update class assignment.');
 const {f}=await context(),db=f.db.getFirestore(f.authentication.app),ref=f.db.doc(db,'advanceClassGrants',next.id);
 await f.db.runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||!snap.data().enabled)return;const g=snap.data();tx.set(ref,{...g,enabled:false,scopes:[],modules:[],revision:crypto.randomUUID().replaceAll('-','')});});
};
