// Dedicated member panels: only owner-generated, UID-bound account projections.
function panelRecordRef(x,p){return x.f.db.doc(x.f.db.getFirestore(x.app),'advanceRolePanels',p.id)}
async function panelRecord(x,p){const snap=await x.f.db.getDocFromServer(panelRecordRef(x,p));return snap.exists()?JSON.parse(snap.data().payload):null}
let memberPanelSyncAt=0,memberPanelBusy=false,memberPanelKnown=null;
const teacherPayHistoryCache=new Map();
const memberPanelChecked=new Map(),memberPanelPhotos=new Map();
window.AdvanceRolePanelsSync=async function(f,db,source){
 if(!owner()||memberPanelBusy||Date.now()-memberPanelSyncAt<45000)return;
 memberPanelBusy=true;memberPanelSyncAt=Date.now();
 try{
  const records=window.AdvanceRoleFamilyRecords(source);const payroll=[],failures=new Set(),sessions=window.AdvanceRoleTeacherPaySessions?.(source)||[{id:source.id,name:source.name||source.year}];for(const session of sessions){const cached=teacherPayHistoryCache.get(session.id);try{const rows=session.id===source.id||!cached||Date.now()-cached.at>300000?await BOOT.teacherPayRead(session.id):cached.rows;teacherPayHistoryCache.set(session.id,{at:session.id===source.id||!cached||Date.now()-cached.at>300000?Date.now():cached.at,rows});payroll.push(...rows.map(r=>({...r,sessionId:session.id,sessionName:session.name})));}catch(e){failures.add(String(session.id));console.warn('Teacher pay projection pending',session.id,e.code||e.message)}}
  if(!memberPanelKnown){const old=await f.db.getDocsFromServer(f.db.collection(db,'advanceRolePanels'));memberPanelKnown=new Map(old.docs.map(s=>[s.id,s.data()]))}
  const processed=new Set();
  for(const record of Object.values(records))for(const c of record.children||[]){if(processed.has(c.id)){c.photo=memberPanelPhotos.get(c.id)?.photo||'';continue}processed.add(c.id);let cached=memberPanelPhotos.get(c.id);if(!cached||cached.raw!==c.photo){let photo=c.photo;if(photo.length>60000){try{photo=await advancePublicCompress(null,photo)}catch(e){photo=''}}cached={raw:c.photo,photo};memberPanelPhotos.set(c.id,cached)}c.photo=cached.photo}
  for(const r of Object.values(S.employeeDirectory?.records||{})){if(r.role==='Teacher'&&r.employmentStatus!=='Leave'&&!/leave|blocked|deleted/i.test(r.status||'')){records[r.id]=window.AdvanceRoleTeacherSelf(source,r.id,payroll);if(failures.size&&memberPanelKnown.get(r.id)){const old=JSON.parse(memberPanelKnown.get(r.id).payload).payroll||[];records[r.id].payroll.push(...old.filter(v=>failures.has(String(v.sessionId||source.id))))}}}
  for(const [id,record] of Object.entries(records)){
   try{const known=memberPanelKnown.get(id),payload=JSON.stringify(record),checked=memberPanelChecked.get(id);
    if(checked&&((known?.payload===payload&&Date.now()-checked<600000)||(!known&&Date.now()-checked<120000)))continue;
    const a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',id))).data();memberPanelChecked.set(id,Date.now());if(!a||a.status!=='active'||!a.uid||!['Teacher','Parent','Student'].includes(a.role))continue;
    if(new TextEncoder().encode(payload).length>850000)throw Error('Member record too large.');
    if(a.role==='Teacher'&&Object.keys(a.profile?.permissions||{}).length)await f.db.updateDoc(f.db.doc(db,'advanceSparkAccounts',id),{profile:{...a.profile,permissions:{}},updatedAt:f.db.serverTimestamp()});
    if(known?.payload!==payload||known?.uid!==a.uid){const next={uid:a.uid,role:a.role,payload};await f.db.setDoc(f.db.doc(db,'advanceRolePanels',id),next);memberPanelKnown.set(id,next)}
   }catch(e){console.warn('Member panel sync',id,e.code||e.message)}
  }
  for(const [id] of memberPanelKnown)if(!Object.hasOwn(records,id)){await f.db.deleteDoc(f.db.doc(db,'advanceRolePanels',id));memberPanelKnown.delete(id);memberPanelChecked.delete(id)}
 }finally{memberPanelBusy=false}
};
function teacherSelfPanel(box,x,p){
 const card=E('section');card.className='panel';const result=E('div');card.append(E('h3','My personal record'),B('My attendance',()=>show('attendance')),B('My pay',()=>show('pay')),result);box.append(card);
 async function show(key){result.replaceChildren(E('p','Loading…'));try{const d=await panelRecord(x,p);if(!d){result.replaceChildren(E('p','School has not synchronized your personal record yet.'));return}if(key==='attendance')return scopeOwnAttendance(result,d);result.replaceChildren(E('h3','My pay'));scopeTable(result,['Month','Basic pay','Net pay','Paid','Balance','Status'],(d.payroll||[]).map(r=>[r.month,r.basic,r.net,r.paid,r.balance,r.status]));if(!d.payroll?.length)result.append(E('p','No payroll saved yet.'))}catch(e){result.replaceChildren(E('p','Unable to load: '+(e.code||e.message)))}}
}
async function familyRolePanel(box,x,p){
 const card=E('section');card.className='panel';const childNav=E('div'),body=E('div');childNav.className='member-class-nav';card.append(E('h2',p.role==='Parent'?'Parent Panel':'Student Panel'),B('Refresh',load),childNav,body);box.append(card);
 async function load(){body.replaceChildren(E('p','Loading student records…'));childNav.replaceChildren();try{const d=await panelRecord(x,p);if(!d?.children?.length){body.replaceChildren(E('p','No student record published yet. Contact the school.'));return}
  const children=p.role==='Student'?d.children.filter(c=>c.id===p.id):d.children;
  for(const c of children){const b=B('',()=>show(c,d));if(c.photo){const img=E('img');img.src=c.photo;img.alt=c.name;img.className='avatar';b.append(img)}b.append(E('strong',c.name),E('small',c.className));childNav.append(b)}if(children.length)show(children[0],d);
 }catch(e){body.replaceChildren(E('p','Unable to load: '+(e.code||e.message)))}}
 function show(c,d){body.replaceChildren(E('h3',c.name+' · '+c.className),E('p',c.id+' · Roll '+c.roll+' · Section '+c.section));const nav=E('div'),out=E('section');nav.className='member-class-subnav';body.append(nav,out);
 const tab=(name,fn)=>nav.append(B(name,()=>{out.replaceChildren(E('h3',name));fn()}));
 tab('Attendance',()=>scopeTable(out,['Date','Status'],Object.entries(c.attendance||{}).sort().reverse()));
 tab('Term examinations',()=>scopeTable(out,['Term',...c.subjects.map(s=>s.name+' / '+s.maximum)],c.terms.map((t,i)=>[t.label,...c.subjects.map(s=>c.exams[i]?.find(m=>m.subject===s.id)?.obtained??'—')])));
 tab('Friday tests',()=>scopeTable(out,['Date','Marks / 100'],c.friday.map(r=>[r.date,r.value])));
 tab('Diary',async()=>{await diaryIdentity(x,p);diaryEditor(out,x,{id:d.sessionId,name:d.sessionName,start:d.start,end:d.end},{id:c.classId,name:c.className},p,false,d.school)});
 tab('Fees',()=>{if(p.role==='Parent'){out.append(E('p','Family account ledger (all children)'));scopeTable(out,['Month','Total due','Paid','Balance'],d.fees.map(r=>[r.month,r.due/100,r.paid/100,r.balance/100]));const detail=E('div');if(d.fees.length){const select=scopeSelect(out,'Month details',d.fees.map(r=>[r.month,r.month]),show);out.append(detail);show(select.value)}function show(month){detail.replaceChildren();const row=d.fees.find(r=>r.month===month);if(row)scopeTable(detail,['Fee item','Due','Paid'],row.items.map(([k,v,p])=>[k,v/100,p/100]))}}out.append(E('p','Selected child fee amounts'));scopeTable(out,['Fee','Amount'],c.feeReferences.map(([k,v])=>[k,v/100]))});
 tab('Calendar',()=>scopeTable(out,['Event','Start','End'],[...d.calendar,...(c.classCalendar||[])].map(r=>[r.name,r.start,r.end])));tab('News',()=>{for(const n of d.news)out.append(E('h4',n.title),E('p',n.text));if(!d.news.length)out.append(E('p','No published news.'))});out.append(E('p','Select an activity.'));
 }
 await load();
}

