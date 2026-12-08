// Daily diary: one canonical record per school Firebase project, session, class and date.
function diaryDate(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function diaryDb(x){return x.f.db.getFirestore(x.app)}
function diaryRef(x,session,cls,date){return x.f.db.doc(diaryDb(x),'advanceStudentDiaries',session,'classes',cls,'days',date)}
function diaryNode(tag,text,style){const n=E(tag,text);if(style)n.className=style;return n}
function diaryDateInput(start,end){const n=E('input');n.type='date';n.min=start||'';n.max=end||'';n.value=start&&diaryDate()<start?start:end&&diaryDate()>end?end:diaryDate();return n}
function diaryImage(d){
 const c=E('canvas'),g=c.getContext('2d');c.width=1080;
 const font='30px Arial, sans-serif',wrap=(value,width)=>{g.font=font;const lines=[];for(const p of String(value||'—').split('\n')){let line='';for(const word of p.split(/\s+/)){let w=word;while(g.measureText(w).width>width){let i=1;while(i<w.length&&g.measureText(w.slice(0,i+1)).width<=width)i++;if(line){lines.push(line);line=''}lines.push(w.slice(0,i));w=w.slice(i)}const next=line?line+' '+w:w;if(g.measureText(next).width>width&&line){lines.push(line);line=w}else line=next}lines.push(line||'—')}return lines};
 const rows=d.rows.map(r=>({name:wrap(r.name,175),work:wrap(r.work,385),home:wrap(r.home,365)}));
 const heights=rows.map(r=>Math.max(85,Math.max(r.name.length,r.work.length,r.home.length)*40+28));c.height=300+heights.reduce((a,b)=>a+b,0)+120;
 if(c.height>16000)throw Error('Diary is too long to generate a readable image. Shorten the entries.');
 g.fillStyle='#fffdf7';g.fillRect(0,0,c.width,c.height);g.fillStyle='#123d49';g.fillRect(0,0,c.width,215);g.textAlign='center';g.fillStyle='#f7df93';g.font='bold 32px Arial';g.fillText(String(d.school||'The One School System').slice(0,70),540,48,1000);g.fillStyle='#fff';g.font='bold 48px Arial';g.fillText('STUDENT DIARY',540,107);g.font='30px Arial';g.fillText('Home & Class Work',540,151);g.font='26px Arial';g.fillText('Class: '+d.className+'   |   Session: '+d.sessionName+'   |   Date: '+d.date,540,193,1000);g.fillStyle='#d8e9e5';g.fillRect(28,230,1024,64);g.textAlign='left';g.fillStyle='#123d49';g.font='bold 29px Arial';['Subject','Class Work','Homework / Instructions'].forEach((x,i)=>g.fillText(x,[45,253,655][i],272,380));
 let y=294;rows.forEach((r,i)=>{const h=heights[i];g.fillStyle=i%2?'#f1f7f5':'#ffffff';g.fillRect(28,y,1024,h);g.strokeStyle='#8bb1ad';g.lineWidth=2;g.strokeRect(28,y,1024,h);for(const x of [233,635]){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+h);g.stroke()}g.fillStyle='#163943';g.font=font;[r.name,r.work,r.home].forEach((lines,j)=>lines.forEach((line,k)=>{const rtl=/^[\s\u0600-\u06ff]+/.test(line);g.direction=rtl?'rtl':'ltr';g.textAlign=rtl?'right':'left';g.fillText(line,rtl?[217,619,1035][j]:[45,253,655][j],y+40+k*40,[175,385,365][j])}));g.direction='ltr';g.textAlign='left';y+=h});
 g.fillStyle='#123d49';g.font='bold 32px Arial';g.fillText('Class Teacher: '+d.teacherName,42,y+62,990);g.strokeStyle='#c5a65a';g.lineWidth=4;g.strokeRect(12,12,1056,c.height-24);return c;
}
function diaryPreview(host,d){
 host.replaceChildren();if(!d){host.append(E('p','No diary saved for this date.'));return}
 const img=E('img');img.className='student-diary-image';img.alt='Student Diary — '+d.className+' — '+d.date;img.src=d.image;host.append(img);
 const controls=diaryNode('div',undefined,'student-diary-buttons'),download=E('a','Download image');download.href=d.image;download.download='Student-Diary-'+d.date+'.jpg';download.className='button';
 const whatsapp=B('WhatsApp',()=>{});whatsapp.disabled=true;whatsapp.title='WhatsApp sharing will be enabled later';controls.append(download,whatsapp);host.append(controls,E('small','Saved diary · '+d.date+' · '+d.teacherName));
}
async function diaryIdentity(x,p){await x.f.db.setDoc(x.f.db.doc(diaryDb(x),'advanceDiaryIdentity',x.auth.currentUser.uid),{id:p.id})}
async function diaryTeacher(panel,data,access){
 const {x,p,g,k,acl}=access||{};panel.replaceChildren(E('h3','Student Diary'));
 if(!x||!acl||!g||!g.modules.includes('diary')){panel.append(E('p','Diary access is being initialized. Refresh after the Owner publishes class access.'));return}
 try{
  await diaryIdentity(x,p);
  await x.f.db.setDoc(x.f.db.doc(diaryDb(x),'advanceDiaryTeacherBindings',x.auth.currentUser.uid,'sessions',g.sessionId,'classes',data.classId),{id:p.id,scope:k,revision:g.revision});
  if(!panel.isConnected)return;
  diaryEditor(panel,x,{id:g.sessionId,name:data.session,start:data.start,end:data.end},{id:data.classId,name:data.name,subjects:data.diarySubjects||data.subjects},p,g.duty==='Teacher',data.school);
 }catch(e){panel.append(E('p','Diary access unavailable: '+(e.code||e.message)))}
}
function diaryEditor(panel,x,session,cls,p,editable,school){
 panel.replaceChildren(E('h3','Student Diary · '+cls.name),E('p','Session: '+session.name));
 const date=diaryDateInput(session.start,session.end),label=E('label','Date');label.append(date);panel.append(label);
 const status=E('p','Loading…'),editor=E('div'),preview=E('div');editor.className='student-diary-edit';panel.append(status,editor,preview);
 let request=0,prior=null;
 async function load(){const n=++request;editor.replaceChildren();preview.replaceChildren();status.textContent='Loading diary…';
  try{const snap=await x.f.db.getDocFromServer(diaryRef(x,session.id,cls.id,date.value));if(n!==request)return;prior=snap.exists()?snap.data():null;
   status.textContent=prior?'Saved diary':'No diary saved for this date.';diaryPreview(preview,prior);
   if(!editable)return;
   const subjects=(cls.subjects||[]).filter(s=>s.name).slice(0,100);if(!subjects.length){status.textContent='No subjects configured for this class.';return}
   const fields=[];for(const s of subjects){const old=prior?.rows?.find(r=>r.id===String(s.id||s.name)),row=diaryNode('section',undefined,'student-diary-row');row.append(E('strong',s.name));
    const work=E('textarea'),home=E('textarea');for(const el of [work,home]){el.rows=2;el.maxLength=350;el.dir='auto'}work.placeholder='Chapter, topic, page number / class work';home.placeholder='Homework / instructions';work.value=old?.work||'';home.value=old?.home||'';
    const l1=E('label','Class Work'),l2=E('label','Homework / Instructions');l1.append(work);l2.append(home);row.append(l1,l2);editor.append(row);fields.push({s,work,home})}
   editor.append(E('p','Class Teacher: '+p.name));const saveButton=B('Save & Generate Diary',async()=>{
    const day=date.value;if(!day||day<session.start||day>session.end)throw Error('Select a date inside this session.');
    const rows=fields.map(({s,work,home})=>({id:String(s.id||s.name),name:String(s.name),work:work.value.trim(),home:home.value.trim()}));
    if(!rows.some(r=>r.work||r.home))throw Error('Enter class work or homework before saving.');
    const d={sessionId:session.id,classId:cls.id,sessionName:session.name,className:cls.name,date:day,teacherId:p.id,teacherName:p.name,school:school||'The One School System',rows,version:crypto.randomUUID()};
    const image=diaryImage(d).toDataURL('image/jpeg',0.82);if(image.length>650000)throw Error('Diary image too large. Shorten the text.');d.image=image;
    status.textContent='Saving…';date.disabled=true;try{await x.f.db.runTransaction(diaryDb(x),async tx=>{const ref=diaryRef(x,session.id,cls.id,day),latest=await tx.get(ref);if((latest.exists()?latest.data().version:null)!==(prior?.version??null))throw Error('Another user changed this diary. Select the date again to reload.');tx.set(ref,{...d,updatedAt:x.f.db.serverTimestamp()})});prior=d;status.textContent='Saved successfully ✓';diaryPreview(preview,d)}catch(e){status.textContent='Save failed: '+(e.code||e.message);throw e}finally{date.disabled=false}
   });saveButton.className='primary';editor.append(saveButton)
  }catch(e){if(n===request)status.textContent='Unable to load diary: '+(e.code||e.message)}
 }
 date.onchange=load;panel.append(B('Refresh diary',load));load();
}
async function diaryFamily(panel,x,p){
 panel.replaceChildren(E('h3','Student Diary'),E('p','Loading assigned classes…'));
 try{await diaryIdentity(x,p);const snap=await x.f.db.getDocFromServer(x.f.db.doc(diaryDb(x),'advanceDiaryFamilies',p.id));const d=snap.data();panel.replaceChildren(E('h3','Student Diary'));
  if(!snap.exists()||!d.classes?.length){panel.append(E('p','No active class diary is available. Ask the school to synchronize student classes.'));return}
  const list=diaryNode('div',undefined,'student-diary-buttons'),body=E('div');panel.append(list,body);
  for(const cls of d.classes)list.append(B(cls.name,()=>diaryEditor(body,x,{id:d.sessionId,name:d.sessionName,start:d.start,end:d.end},cls,p,false,d.school)));
  diaryEditor(body,x,{id:d.sessionId,name:d.sessionName,start:d.start,end:d.end},d.classes[0],p,false,d.school)
 }catch(e){panel.replaceChildren(E('h3','Student Diary'),E('p','Unable to load diary: '+(e.code||e.message)))}
}
function diaryCanonical(v){return JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)}
let diaryFamilySyncBusy=false,diaryLastSignature='',diaryLastSync=0;
async function diarySyncFamilies(force=false){
 if(diaryFamilySyncBusy||!owner()||!BOOT.cloud||!window.AdvanceDiaryContext)return;
 const source=window.AdvanceDiaryContext();if(!source)return;
 const signature=JSON.stringify([source.id,source.school,source.classes,source.members]);
 if(!force&&signature===diaryLastSignature)return;
 diaryFamilySyncBusy=true;try{
  await BOOT.flush();const {f}=await context(),db=f.db.getFirestore(f.authentication.app);
  const existing=(await f.db.getDocsFromServer(f.db.collection(db,'advanceDiaryFamilies'))).docs;
  const previous=new Map(existing.map(s=>[s.id,s.data()])),updates=[];
  for(const [id,ids] of Object.entries(source.members)){const classes=source.classes.filter(c=>ids.includes(c.id));const d={sessionId:source.id,sessionName:source.name,start:source.start,end:source.end,school:source.school,classes,classIds:classes.map(c=>c.id)};if(diaryCanonical(previous.get(id))!==diaryCanonical(d))updates.push([id,d]);previous.delete(id)}
  for(const [id,d] of previous){if(d.classes?.length)updates.push([id,{...d,classes:[],classIds:[]}] )}
  for(let i=0;i<updates.length;i+=350){const batch=f.db.writeBatch(db);for(const [id,d] of updates.slice(i,i+350))batch.set(f.db.doc(db,'advanceDiaryFamilies',id),d);await batch.commit()}
  diaryLastSignature=signature;diaryLastSync=Date.now();
 }finally{diaryFamilySyncBusy=false}
}
function diaryOwnerShortcut(){
 if(!BOOT.cloud||!(owner()||auth?.role==='Admin'&&typeof advanceFullAdmin==='function'&&advanceFullAdmin())||!(tab===0||tab===8||group===1))return;
 const host=document.querySelector('#root .sticky-tabs');if(!host||host.querySelector('[data-diary-owner]'))return;
 const b=B('Student Diary',async()=>{
  const source=window.AdvanceDiaryContext?.();if(!source?.id)throw Error('No active session.');
  showDialog('Student Diary','<section id="advance-diary-owner-panel"></section>',true);
  const panel=document.querySelector('#advance-diary-owner-panel');if(!panel)return;
  const {f}=await context(),x={f,app:f.authentication.app,auth:f.authentication};
  panel.append(E('h3','Session: '+source.name));const buttons=diaryNode('div',undefined,'student-diary-buttons'),body=E('div');panel.append(buttons,body);
  for(const cls of source.classes)buttons.append(B(cls.name,()=>diaryEditor(body,x,source,cls,auth,false,source.school)));
  if(source.classes.length)diaryEditor(body,x,source,source.classes[0],auth,false,source.school);
  if(owner())panel.append(B('Sync parent / student access',async()=>{await diarySyncFamilies(true);toast('Student diary access synchronized.')}));
 });b.dataset.diaryOwner='1';b.className='primary student-diary-shortcut';host.append(b);
}
if(typeof owner==='function'&&BOOT.cloud&&(owner()||auth?.role==='Admin')){
 const watch=()=>diaryOwnerShortcut();new MutationObserver(watch).observe(document.querySelector('#root'),{childList:true,subtree:true});watch();
 if(owner()){const sync=()=>diarySyncFamilies().catch(e=>console.warn('Diary family access sync pending',e.code||e.message));setTimeout(sync,3500);setInterval(sync,30000)}
}
