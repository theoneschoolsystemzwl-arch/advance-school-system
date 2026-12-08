// Scope grants are owner-issued and UID-bound. No shared-workspace read for appointed teachers.
const scopeModules=['diary','exams','friday','studentAttendance','selfAttendance','syllabus','books','calendar','feesRead'];
const scopeLabels={diary:'Student Diary',exams:'Term examinations',friday:'Friday tests',studentAttendance:'Student attendance',selfAttendance:'My attendance',syllabus:'Syllabus calendar',books:'Books',calendar:'Calendar',feesRead:'Fee clearance'};
function scopeRef(x,id){return x.f.db.doc(x.f.db.getFirestore(x.app),'advanceClassGrants',id)}
async function scopeGet(x,id){const d=await x.f.db.getDocFromServer(scopeRef(x,id));return d.exists()?d.data():null}
function scopeTable(panel,head,rows){const table=E('table'),thead=E('thead'),tr=E('tr');head.forEach(v=>tr.append(E('th',v)));thead.append(tr);table.append(thead);const tbody=E('tbody');for(const row of rows){const r=E('tr');row.forEach(v=>r.append(E('td',String(v??'—'))));tbody.append(r)}table.append(tbody);const wrap=E('div');wrap.style.overflowX='auto';wrap.append(table);panel.append(wrap)}
function scopeSelect(panel,label,items,onChange){const l=E('label',label),s=E('select');for(const [value,name] of items){const o=E('option',name);o.value=value;s.append(o)}l.append(s);panel.append(l);s.onchange=()=>onChange(s.value);return s}
async function scopeModule(panel,data,key,access){
 if(key==='diary')return diaryTeacher(panel,data,access);
 if(key==='selfAttendance')return scopeOwnAttendance(panel,data);
 if(access?.g.duty==='Teacher'&&scopeWriteModules.includes(key)){
  if(access.acl)return scopeEditable(panel,data,key,access);
  panel.replaceChildren(E('h3',scopeLabels[key]),E('p','Edit permission is not yet activated for '+data.name+' ('+access.p.id+'). The saved class assignment is intact. Owner can activate it from the Teacher profile → Secure class access → Activate / repair Edit access.'));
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
 let request=0;
 const refresh=async()=>{const n=++request;nav.replaceChildren();sub.replaceChildren();panel.replaceChildren(E('p','Checking class permissions…'));try{const g=await scopeGet(x,p.id);if(n!==request||epoch!==portalEpoch||!box.isConnected)return;
  if(!g?.enabled||g.uid!==x.auth.currentUser?.uid){panel.replaceChildren(E('h3','Class access not active'),E('p','Contact the school Owner.'));return}
  panel.replaceChildren(E('h3',g.duty+' class workspace'),E('p','Select an assigned class.'));const list=await Promise.all(g.scopes.map(async k=>[k,await x.f.db.getDocFromServer(x.f.db.doc(x.f.db.getFirestore(x.app),'advanceClassGrants',p.id,'classes',k))]));if(n!==request||epoch!==portalEpoch||!box.isConnected)return;
  for(const [k,s] of list){if(!s.exists())continue;const raw=s.data();if(raw.revision!==g.revision)continue;const data=JSON.parse(raw.payload);nav.append(B(data.name,()=>{sub.replaceChildren();panel.replaceChildren(E('h3',data.name),E('p',data.session));scopeTable(panel,['Roll','Student','Section'],data.students.map(r=>[r.roll,r.name,r.section]));for(const key of g.modules.filter(k=>data.modules.includes(k))){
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
 await refresh();clearInterval(portalTimer);let lastRevision=x.classScope?.revision;
 portalTimer=setInterval(async()=>{if(epoch!==portalEpoch||!box.isConnected){clearInterval(portalTimer);return}try{const g=await scopeGet(x,p.id);if(g?.revision!==lastRevision){lastRevision=g?.revision;await refresh()}}catch(e){nav.replaceChildren();sub.replaceChildren();panel.replaceChildren(E('p','Access verification failed.'));}},15000)
}
window.AdvanceClassScopeOwner=function(r,box){
 if(!owner()||r.role!=='Teacher'||!BOOT.cloud)return;
 const card=E('section');card.className='panel';card.append(E('h3','Secure class access'),E('p','Publish the current agreement assignment and a restricted snapshot. Coordinator sees only selected modules; Teacher sees assigned classes. Existing access is replaced on publish.'));
 const status=E('p','Checking account…');card.append(status);box.append(card);
 async function contextFor(){const {f}=await context();const db=f.db.getFirestore(f.authentication.app);return {f,db,app:f.authentication.app,account:f.db.doc(db,'advanceSparkAccounts',r.id),grant:f.db.doc(db,'advanceClassGrants',r.id)}}
 const check=async()=>{const x=await contextFor();const [a,g]=await Promise.all([x.f.db.getDocFromServer(x.account),x.f.db.getDocFromServer(x.grant)]);let detail='';if(g.exists()&&g.data().enabled){const docs=await Promise.all(g.data().scopes.map(k=>x.f.db.getDocFromServer(x.f.db.doc(x.db,'advanceClassGrants',r.id,'classes',k))));const ready=docs.filter(s=>s.exists()&&s.data().revision===g.data().revision&&s.data().acl).length;detail=' · Edit ready: '+ready+'/'+docs.length;}status.textContent='Login: '+(a.data()?.status||'not provisioned')+' · Class authorization: '+(g.exists()?(g.data().enabled?'Published':'Disabled'):'Not published')+detail;};
 card.append(B('Activate / repair Edit access',async()=>{
  status.textContent='Checking and repairing existing class access…';
  try{const x=await contextFor(),result=await scopeUpgradeExistingGrant(x.f,x.db,r.id,window.AdvanceClassScopeSource(),r);
   status.textContent='Edit ready: '+result.ready+'/'+result.total+(result.reason?' · '+result.reason:' · Teacher can now open Edit and Save.');
  }catch(e){status.textContent='Edit access repair failed: '+(e.code||e.message);throw e}
 }));
 const revision=()=>crypto.randomUUID().replaceAll('-','');
 card.append(B('Publish class access / refresh records',async()=>{if(!confirm('Publish the saved class assignment and records to this Teacher?'))return;const x=await contextFor(),a=(await x.f.db.getDocFromServer(x.account)).data();if(a?.role!=='Teacher'||a.status!=='active'||!a.uid)throw Error('Activate the Teacher account first.');if(r.employmentStatus==='Leave'||/leave|blocked|deleted/i.test(r.status||''))throw Error('Inactive Teacher cannot be granted access.');const source=window.AdvanceClassScopeSource(),duty=r.appointmentDuty==='Coordinator'?'Coordinator':'Teacher',modules=duty==='Coordinator'?scopeModules.filter(k=>(r.requestedModuleAccess||[]).includes(k)):scopeModules,classes=(source.classes||[]).filter(c=>c.active!==false&&(duty==='Coordinator'||(r.assignedClasses||[]).includes(c.id)));if(!classes.length||!modules.length)throw Error('Complete class or Coordinator module assignment first.');if(classes.length>100)throw Error('Too many classes.');const rev=revision(),scopes=[],batch=x.f.db.writeBatch(x.db);let bytes=0;
 for(const [i,c] of classes.entries()){const k='c'+i,data=window.AdvanceClassScopeProjection(source,c,modules,r.id),payload=JSON.stringify(data),size=new TextEncoder().encode(payload).length;if(size>600000||(bytes+=size)>7000000)throw Error('Class records too large for this publish. No grant changed.');scopes.push(k);batch.set(x.f.db.doc(x.db,'advanceClassGrants',r.id,'classes',k),{revision:rev,sessionId:source.id,payload,acl:data.editAcl})}
 batch.set(x.grant,{uid:a.uid,enabled:true,sessionId:source.id,duty,scopes,modules,revision:rev});await batch.commit();await check();toast('Restricted class assignment published');}));
 card.append(B('Disable class access',async()=>{if(!confirm('Revoke all class access?'))return;const x=await contextFor(),prior=(await x.f.db.getDocFromServer(x.grant)).data();await x.f.db.setDoc(x.grant,{uid:prior?.uid||'',enabled:false,sessionId:'',duty:'Teacher',scopes:[],modules:[],revision:revision()});await check();toast('Class access revoked')}));check().catch(e=>status.textContent=e.message);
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
