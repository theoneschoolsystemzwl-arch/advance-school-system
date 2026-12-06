/* Advance workspace bridge: no legacy Firebase configuration or old records are imported. */
function advanceSyllabusModel(x){
 const classes=(x.classes||[]).filter(c=>c.active!==false&&c.name).map(c=>({id:String(c.id),name:String(c.name),subjects:(c.subjects||[]).map(s=>String(s.name||'').trim()).filter(Boolean)}));
 const terms=(x.terms||[]).map((t,i)=>{const e=x.exams?.[i]||{};return {id:`term${i+1}`,order:i+1,label:t.label||`Term ${i+1}`,shortLabel:`T${i+1}`,color:col(t.color),startDate:t.start||'',endDate:t.end||'',revisionStartDate:t.revisionStart||'',revisionEndDate:t.revisionEnd||'',examStartDate:e.start||'',examEndDate:e.end||'',resultDate:e.result||''};});
 const calendarRecords={}, academicVacations=[];
 for(const h of x.holidays||[]){if(!h.start||!h.end)continue;const name=String(h.name||h.label||'Holiday'),vacation=/vacation|summer|winter/i.test(name);if(vacation)academicVacations.push({label:name,type:/winter/i.test(name)?'winterVacation':'summerVacation',startDate:h.start,endDate:h.end});for(const d of days(h.start,h.end))calendarRecords[d]={type:vacation?'summerHoliday':'governmentHoliday',title:name};}
 for(const t of terms)for(const d of days(t.examStartDate,t.examEndDate))calendarRecords[d]={type:'examination',title:t.label+' Examination'};
 for(const ev of x.events||[]){if(!ev.start)continue;const type=String(ev.kind||ev.type||''),name=String(ev.name||ev.title||'');if(/friday/i.test(name+' '+type))for(const d of days(ev.start,ev.end||ev.start))if(!calendarRecords[d])calendarRecords[d]={type:'fridayTest',title:name||'Friday Test'};}
 const sessionRecord={id:x.id,sessionName:x.name,name:x.name,termStructure:terms.length,academicTerms:terms,calendarRecords,academicVacations,academicClasses:classes,academicClassSubjects:Object.fromEntries(classes.map(c=>[c.id,{subjects:c.subjects}])),schoolTimings:x.wizardSettings?.step5?.schoolTimings||x.timings||{}};
 const academicSession={id:x.id,name:x.name||x.year,startDate:x.start,endDate:x.end};
 const books=classes.map(c=>({sessionId:x.id,className:c.name,classId:roleSafe(c.name),rows:(x.books?.[c.id]||[]).map(b=>({book:b.name||b.book||b.subject,company:b.company||b.publisher||'',series:b.series||b.edition||''}))}));
 const students=Object.entries(x.familyEnrollments||{}).filter(([id,e])=>!['leave','deleted'].includes(String(e.status||'').toLowerCase())).map(([id,e])=>{const p=e.profile||registry.students?.[id]||{},account=p.account||e.account||registry.students?.[id]?.account,parent=x.familyAccounts?.[account]?.profile||registry.parents?.[account]||{};return {id,studentId:id,admissionNo:id,className:classes.find(c=>c.id===e.classId)?.name||'',rollNo:e.roll,studentName:p.name,photoUrl:p.photo||'',dateOfBirth:p.dob||p.birthDate||'',gender:p.gender||'',fatherName:parent.father?.name||parent.name||'',fatherPhone:parent.father?.phone||'',fatherCnic:parent.father?.cnic||'',homeAddress:p.address||parent.address||'',parentAccountNo:account};});
 return {academicSession,sessionRecord,classes,books,students,terms};
}
function roleSafe(value){return String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,'-')}
function advanceSyllabusAccess(){return allowed(26)&&(owner()||(typeof advanceFullAdmin==='function'&&advanceFullAdmin()))}
function advanceSyllabusEditable(x){return advanceSyllabusAccess()&&current()===x&&writable(26,x)&&WORKSPACE==='owner'&&!!BOOT.cloud&&x.status!=='Closed'}
function advanceSyllabusSession(x){
 const data=advanceSyllabusModel(x), records=()=>Array.isArray(x.syllabusPlans)?x.syllabusPlans:[];
 let saving=false;
 async function persist(action,id,payload){
  if(!advanceSyllabusEditable(x)||saving)throw Error('Examination edit access required, or a save is already running.');
  saving=true;
  let before, next;
  try{
   await BOOT.flush();if(!advanceSyllabusEditable(x))throw Error('Session changed.');
   before=x.syllabusPlans;
   const old=records();
   if(action==='remove'){if(!old.some(r=>r.id===id))throw Error('Saved syllabus no longer exists.');next=old.filter(r=>r.id!==id);}
   else {const c=data.classes.find(c=>c.name===payload.className);if(!c||payload.recordType!=='syllabusPlanner')throw Error('Class is no longer available.');const clean=clone({...payload,id:id||sid(),classId:c.id,publishedToParents:false,status:'Draft',audienceScope:'schoolOnly',sharedStudentIds:[],sharedParentAccounts:[]});if(action==='update'&&!old.some(r=>r.id===id))throw Error('Saved syllabus no longer exists.');next=[...old.filter(r=>r.id!==id&&r.classId!==c.id&&r.className!==c.name),clean];}
   x.syllabusPlans=next;if(!save())throw Error('Could not queue syllabus save.');await BOOT.flush();
  }catch(e){if(x.syllabusPlans===next){if(before===undefined)delete x.syllabusPlans;else x.syllabusPlans=before;}throw e;}
  finally{saving=false;}
 }
 return {profile:{displayName:auth?.name||'School Management'},schoolName:S.school.name||'School',canEdit:()=>advanceSyllabusEditable(x),stores:{documents:{academicSession:data.academicSession,get records(){return records().map(r=>({...r,className:data.classes.find(c=>c.id===r.classId)?.name||r.className}))},add:p=>persist('add','',p),update:(id,p)=>persist('update',id,p),remove:id=>persist('remove',id)},students:{records:data.students},books:{records:data.books},sessions:{records:[data.sessionRecord]}}};
}
let advanceSyllabusLoading;
function advanceSyllabusAssets(){
 if(window.AdvanceSyllabusMount)return Promise.resolve();
 if(!advanceSyllabusLoading){const load=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('Unable to load syllabus module. Refresh and try again.'))};document.head.append(s);});advanceSyllabusLoading=load('/advance-syllabus-runtime.js').then(()=>load('/advance-syllabus.js')).catch(e=>{advanceSyllabusLoading=null;throw e;});}
 return advanceSyllabusLoading;
}
if(typeof customElements!=='undefined'&&!customElements.get('advance-syllabus-panel'))customElements.define('advance-syllabus-panel',class extends HTMLElement{
 connectedCallback(){
  if(this.shadowRoot)return;const shadow=this.attachShadow({mode:'open'}),css=document.createElement('link'),host=document.createElement('div');css.rel='stylesheet';css.href='/advance-syllabus.css';host.textContent='Loading Syllabus Generator…';shadow.append(css,host);
  const x=current();if(!x||!advanceSyllabusAccess()){host.textContent='Owner / Admin Examination access required.';return;}
  advanceSyllabusAssets().then(()=>{if(!this.isConnected||current()!==x||!advanceSyllabusAccess())return;host.textContent='';this.cleanup=window.AdvanceSyllabusMount(host,advanceSyllabusSession(x));}).catch(e=>{host.textContent=e.message;});
 }
 disconnectedCallback(){queueMicrotask(()=>{if(!this.isConnected&&this.cleanup){this.cleanup();this.cleanup=null;}})}
});
function advanceSyllabusPage(x){
 if(!advanceSyllabusAccess())return '<p class="empty">Owner / Admin Examination access is required for Syllabus Generator.</p>';
 if(!(x.classes||[]).some(c=>c.active!==false)||!(x.terms||[]).length||!x.start||!x.end||x.terms.some(t=>!t.start||!t.end))return '<p class="empty">Complete Session Settings: classes, term dates and subjects first.</p>';
 return '<advance-syllabus-panel></advance-syllabus-panel>';
}
