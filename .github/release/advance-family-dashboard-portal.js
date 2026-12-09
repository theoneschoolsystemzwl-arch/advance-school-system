// Private family dashboard and account-scoped message threads.
const familyDashboardCollection='advanceFamilyDashboards',familyEditCollection='advanceFamilyProfileEdits';
const familyDb=x=>x.f.db.getFirestore(x.app);
const familyRef=(x,collection,id)=>x.f.db.doc(familyDb(x),collection,id);
let familySyncBusy=false;
const familyPublished=new Map(),familyPhotoCache=new Map();
async function familyPhoto(value){
 if(typeof value!=='string'||!/^data:image\/(jpeg|png|webp);base64,/.test(value))return '';
 if(value.length<=60000)return value;
 if(familyPhotoCache.has(value))return familyPhotoCache.get(value);
 let photo='';try{photo=await advancePublicCompress(null,value);if(photo.length>90000)photo=''}catch(e){}
 if(familyPhotoCache.size>150)familyPhotoCache.clear();familyPhotoCache.set(value,photo);return photo;
}
async function familyPublish(target){
 if(!advanceSchoolOwnerAuthority()||!BOOT.cloud||familySyncBusy||!window.AdvanceFamilyDashboardRecords)return;
 familySyncBusy=true;
 try{
  await BOOT.flush();const {f}=await context(),db=f.db.getFirestore(f.authentication.app),source=window.AdvanceClassScopeSource();
  if(!target&&!document.querySelector('#dialog[open],#root [data-dirty],#root [data-session-step-dirty]')&&!document.activeElement?.matches?.('#root input,#root textarea,#root select'))await familySyncEdits(f,db,source);
  const records=window.AdvanceFamilyDashboardRecords(source);
  const existing=target?null:await f.db.getDocsFromServer(f.db.collection(db,familyDashboardCollection));
  const known=new Map(existing?.docs.map(s=>[s.id,s.data().payload])||[]);
  for(const [id,d] of Object.entries(records)){
   if(target&&target!==id)continue;
   try{
    const a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',id))).data();
    if(a?.role!=='Parent'||!['active','pending'].includes(a.status))continue;
    for(const person of [...d.parents,...d.children])person.photo=await familyPhoto(person.photo);
    const payload=JSON.stringify(d);
    if(new TextEncoder().encode(payload).length>850000)throw Error('Family dashboard too large');
    const ref=f.db.doc(db,familyDashboardCollection,id);
    if((target?(await f.db.getDocFromServer(ref)).data()?.payload:known.get(id))!==payload)await f.db.setDoc(ref,{payload});
    const classes=[...new Map(d.children.filter(c=>c.classId).map(c=>[c.classId,{id:c.classId,name:c.className}])).values()];
    const diary={sessionId:d.sessionId,sessionName:d.sessionName,start:d.start,end:d.end,school:d.school,classes,classIds:classes.map(c=>c.id)};
    const sig=JSON.stringify(diary);if(familyPublished.get(id)!==sig){await f.db.setDoc(f.db.doc(db,'advanceDiaryFamilies',id),diary);familyPublished.set(id,sig)}
   }catch(e){console.warn('Family publication pending',id,e.code||e.message)}
  }
  if(existing)for(const s of existing.docs)if(!Object.hasOwn(records,s.id)){await f.db.deleteDoc(s.ref);const ref=f.db.doc(db,'advanceDiaryFamilies',s.id),old=(await f.db.getDocFromServer(ref)).data();if(old?.classes?.length)await f.db.setDoc(ref,{...old,classes:[],classIds:[]});familyPublished.delete(s.id)}
 }finally{familySyncBusy=false}
}
async function familySyncEdits(f,db,source){
 const snaps=await f.db.getDocsFromServer(f.db.query(f.db.collection(db,familyEditCollection),f.db.where('status','==','pending')));
 for(const snap of snaps.docs){
  const v=snap.data(),a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',snap.id))).data();let reason='';
  if(a?.uid!==v.uid||a?.status!=='active'||a?.role!=='Parent')reason='Family login is no longer active.';
  else try{await window.AdvanceFamilyApplyProfile(source,snap.id,v.expected,v.fields)}catch(e){reason=String(e.message||e.code).slice(0,250)}
  await f.db.runTransaction(db,async tx=>{const old=await tx.get(snap.ref);if(old.data()?.revision===v.revision&&old.data()?.status==='pending')tx.update(snap.ref,{status:reason?'rejected':'applied',reason,processedAt:f.db.serverTimestamp()})});
 }
}
function familyPerson(host,person){
 const card=E('section');card.className='panel family-person';if(person.photo&&/^data:image\/(jpeg|png|webp);base64,/.test(person.photo)){const im=E('img');im.src=person.photo;im.alt=person.name;im.className='family-photo';card.append(im)}
 card.append(E('h3',(person.kind?person.kind[0].toUpperCase()+person.kind.slice(1)+' · ':'')+person.name));scopeTable(card,['Profile','Details'],person.rows||[]);host.append(card);
}
async function familyEditProfile(host,x,p,d){
 const h=E('h3','Edit parents profile');host.replaceChildren(h,E('p','Update contact and basic information. School admission IDs and fee records are not editable.'));
 const f=x.f.db,ref=familyRef(x,familyEditCollection,p.id),base=d?.editable;if(!base){host.append(E('p','Profile has not synchronized yet.'));return}
 const previous=(await f.getDocFromServer(ref)).data();if(!host.contains(h))return;
 const status=E('p',previous?.status==='pending'?'Changes awaiting school synchronization.':previous?.status==='rejected'?'Needs review: '+previous.reason:previous?.status==='applied'?'Profile synchronized.':'');host.append(status);
 const inputs=[],groups=E('div');groups.className='family-edit-groups';host.append(groups);
 for(const person of ['father','mother']){const card=E('fieldset');card.append(E('legend',person==='father'?'Father profile':'Mother profile'));groups.append(card);
  for(const [key,value] of Object.entries(base).filter(([key])=>key.startsWith(person+'_'))){const label=E('label',key.slice(person.length+1)),i=E('input');i.value=previous?.status==='pending'?previous.fields[key]:value;i.maxLength=250;i.disabled=previous?.status==='pending';label.append(i);card.append(label);inputs.push([key,i])}
 }
 const b=B('Save profile',async()=>{b.disabled=true;try{const fields=Object.fromEntries(inputs.map(([k,i])=>[k,i.value.trim()]));if(JSON.stringify(fields)===JSON.stringify(base)){status.textContent='No changes.';b.disabled=false;return}await f.runTransaction(familyDb(x),async tx=>{const old=await tx.get(ref);if(old.data()?.status==='pending')throw Error('Previous changes awaiting school synchronization.');tx.set(ref,{uid:x.auth.currentUser.uid,revision:crypto.randomUUID().replaceAll('-',''),expected:base,fields,status:'pending',createdAt:f.serverTimestamp()})});status.textContent='Saved · awaiting school synchronization.';inputs.forEach(([,i])=>i.disabled=true)}catch(e){status.textContent=e.message||e.code;b.disabled=false}});b.disabled=previous?.status==='pending';host.append(b);
}
function familyChat(host,x,id,staff){
 const f=x.f.db,db=familyDb(x),thread=f.collection(db,'advanceFamilyMessages',id,'messages');
 const list=E('div'),status=E('p'),entry=E('textarea');list.className='family-chat-list';list.setAttribute('role','log');entry.placeholder='Write a message…';entry.maxLength=2000;
 host.replaceChildren(E('h3','Private Family Messages · '+id),E('small','Only this family, Owner and authorized Admin can see this conversation.'),list,status);
 const tag=staff?null:scopeSelect(host,'Tag recipient',[['Owner','@Owner'],['Admin','@Admin'],['School','@School']],()=>{});host.append(entry);
 const send=B('Send message',async()=>{const body=entry.value.trim();if(!body)return;send.disabled=true;try{await f.setDoc(f.doc(thread),{uid:x.auth.currentUser.uid,senderId:staff?.id||id,role:staff?.role||'Parent',tag:staff?id:tag.value,body,createdAt:f.serverTimestamp()});entry.value='';await load()}catch(e){status.textContent='Message not sent: '+(e.code||e.message)}finally{send.disabled=false}});host.append(send);
 let busy=false;
 async function load(){if(busy||!host.isConnected||!host.contains(list))return;busy=true;try{const snap=await f.getDocsFromServer(f.query(thread,f.orderBy('createdAt','desc'),f.limit(100)));if(!host.contains(list))return;list.replaceChildren();for(const s of [...snap.docs].reverse()){const m=s.data(),line=E('article');line.className='family-message '+(m.role==='Parent'?'from-family':'from-school');line.append(E('strong',m.role+' · '+m.senderId+' → @'+m.tag),E('p',m.body),E('small',m.createdAt?.toDate?.().toLocaleString('en-PK')||''));list.append(line)}if(!snap.size)list.append(E('p','No messages yet.'));status.textContent='';list.scrollTop=list.scrollHeight}catch(e){status.textContent='Messages unavailable: '+(e.code||e.message)}finally{busy=false}}
 queueMicrotask(load);const timer=setInterval(()=>{if(!host.isConnected||!host.contains(list)){clearInterval(timer);return}if(!document.hidden)void load()},5000);
}
function familyDashboard(box,x,p,epoch){
 box.replaceChildren();const top=E('section'),profiles=E('div'),nav=E('nav'),childCard=E('section'),children=E('div'),detail=E('div'),chat=E('section'),status=E('p');
 top.className='panel';profiles.className='family-profile-grid';nav.className='family-toolbar';childCard.className='panel';children.className='family-toolbar';chat.className='panel';
 top.append(E('h2','Family Dashboard · '+p.id),E('p',p.name),nav,status,profiles);childCard.append(E('h2','Students'),children,detail);box.append(top,childCard,chat);
 let d=null,selected='',tab='Profile',editing=false,busy=false,last='';
 nav.append(B('Profile / File',()=>{editing=false;showParents()}),B('Edit Profile',async()=>{editing=true;await familyEditProfile(profiles,x,p,d)}),B('Change Password',()=>{const uid=x.auth.currentUser?.uid;window.AdvancePasswordDialog?.(async(old,next)=>{await call(x.app,{action:'me'});const u=x.auth.currentUser;if(!uid||u?.uid!==uid||!u.email)throw Error('Session changed');await x.f.auth.reauthenticateWithCredential(u,x.f.auth.EmailAuthProvider.credential(u.email,old));await call(x.app,{action:'me'});if(x.auth.currentUser?.uid!==uid)throw Error('Session changed');await x.f.auth.updatePassword(u,next)})}),B('Refresh',()=>load(true)),B('Logout',logout));
 function showParents(){profiles.replaceChildren();if(d?.parents?.length)d.parents.forEach(v=>familyPerson(profiles,v));else profiles.append(E('p','Waiting for school profile synchronization.'))}
 function showChildren(){children.replaceChildren();const rows=d?.children||[];if(!rows.length){detail.replaceChildren(E('p','No active children synchronized yet. School can open Owner dashboard to publish the records.'));return}if(!rows.some(c=>c.id===selected))selected=rows[0].id;rows.forEach((c,i)=>{const b=B((i+1)+'. '+c.name,()=>{selected=c.id;tab='Profile';showChildren()});b.setAttribute('aria-pressed',String(c.id===selected));children.append(b)});showChild(rows.find(c=>c.id===selected))}
 function showChild(c){detail.replaceChildren(E('h3',c.name+' · '+c.id+' · '+c.className));const menu=E('nav'),out=E('div');menu.className='family-toolbar';detail.append(menu,out);for(const t of ['Profile','Fees','Attendance','Diary','Syllabus','Books','Exams','Friday tests','Calendar','News']){const b=B(t,()=>{tab=t;showChild(c)});b.setAttribute('aria-pressed',String(t===tab));menu.append(b)}
  if(tab==='Profile')familyPerson(out,c);
  else if(tab==='Fees'){out.append(E('h4','Family ledger (all children)'),E('p','Amounts in PKR'));scopeTable(out,['Month','Due','Paid','Discount','Advance','Balance'],(d.fees||[]).map(r=>[r.month,r.due/100,r.paid/100,r.discount/100,r.advance/100,r.balance/100]));const sub=E('div');if(d.fees?.length){const s=scopeSelect(out,'Month details',d.fees.map((r,i)=>[String(i),r.month]),v=>fee(v));out.append(sub);fee(s.value)}function fee(v){sub.replaceChildren();scopeTable(sub,['Item','Due','Paid'],(d.fees[+v]?.items||[]).map(([k,a,b])=>[k,a/100,b/100]))}out.append(E('h4','Selected student fee amounts'));scopeTable(out,['Fee','Amount'],(c.feeReferences||[]).map(([k,v])=>[k,v/100]))}
  else if(tab==='Attendance')scopeTable(out,['Date','Status'],Object.entries(c.attendance||{}).sort().reverse());
  else if(tab==='Diary'){if(!c.classId){out.append(E('p','Class not assigned.'));return}void diaryIdentity(x,p).then(()=>{if(out.isConnected)diaryEditor(out,x,{id:d.sessionId,name:d.sessionName,start:d.start,end:d.end},{id:c.classId,name:c.className},p,false,d.school)}).catch(e=>out.append(E('p',e.code||e.message)))}
  else if(tab==='Books')scopeTable(out,['Book','Publisher','Edition'],(c.books||[]).map(b=>[b.name,b.publisher,b.edition]));
  else if(tab==='Syllabus')scopeTable(out,['Study slot','Chapter / topic','Page from','Page to','Classwork','Homework','Notes'],(c.syllabus||[]).map(r=>[r.label,...['chapterName','pageFrom','pageTo','classwork','homework','notes'].map(k=>r.fields?.[k])]));
  else if(tab==='Exams')scopeTable(out,['Term',...(c.subjects||[]).map(s=>s.name+' / '+s.maximum)],(c.terms||[]).map((t,i)=>[t.label,...(c.subjects||[]).map(s=>c.exams?.[i]?.find(m=>m.subject===s.id)?.obtained??'—')]));
  else if(tab==='Friday tests')scopeTable(out,['Date','Marks / 100'],(c.friday||[]).map(r=>[r.date,typeof r.value==='number'?r.value:r.value?.find?.(m=>m.subject==='__friday_total__')?.obtained]));
  else if(tab==='Calendar')scopeTable(out,['Event','Start','End'],[...(d.calendar||[]),...(c.classCalendar||[])].map(r=>[r.name,r.start,r.end]));
  else for(const n of d.news||[])out.append(E('h4',n.title),E('p',n.text));
 }
 async function load(force=false){if(busy||!box.isConnected)return;busy=true;if(force)status.textContent='Refreshing…';try{const snap=await x.f.db.getDocFromServer(familyRef(x,familyDashboardCollection,p.id));const raw=snap.data()?.payload||'';if(raw!==last||force||!d){last=raw;d=raw?JSON.parse(raw):await panelRecord(x,p);if(!editing)showParents();showChildren()}status.textContent=d?'Session · '+d.sessionName:'Waiting for the school to synchronize your family account.'}catch(e){status.textContent='Refresh failed: '+(e.code||e.message)}finally{busy=false}}
 familyChat(chat,x,p.id,null);queueMicrotask(()=>load(true));clearInterval(portalTimer);portalTimer=setInterval(async()=>{if(epoch!==portalEpoch||!box.isConnected){clearInterval(portalTimer);return}try{const m=await call(x.app,{action:'me'});if(m.mustChange)throw Error('Password reset required');if(!document.hidden)await load()}catch(e){await logout();toast('Account access ended. Login again.')}},15000);
}
window.AdvanceFamilyStaffChat=async function(id){
 if(!advanceSchoolOwnerAuthority())throw Error('Full Owner Authority required');
 const host=dialog('Family Messages'),{f}=await context(),app=f.authentication.app,auth=f.auth.getAuth(app),x={f,app,auth},db=familyDb(x);
 const records=window.AdvanceFamilyDashboardRecords(window.AdvanceClassScopeSource());const b=await f.db.getDocFromServer(f.db.doc(db,'advanceAdminBindings',auth.currentUser.uid)).catch(()=>null);const staff=b?.exists()?{id:b.data().id,role:'Admin'}:{id:'O1',role:'Owner'};
 const ids=Object.keys(records);if(!ids.length){host.append(E('p','No active families.'));return}
 const thread=E('section'),select=scopeSelect(host,'Family',ids.map(k=>[k,k+' · '+records[k].parents[0].name]),v=>familyChat(thread,x,v,staff));if(ids.includes(id))select.value=id;host.append(thread);familyChat(thread,x,select.value,staff);
};
if(typeof advanceSchoolOwnerAuthority==='function'&&advanceSchoolOwnerAuthority()&&BOOT.cloud){setTimeout(()=>familyPublish().catch(console.warn),600);setInterval(()=>{if(!document.hidden)void familyPublish().catch(console.warn)},30000)}
