// Two-stage Applicant/Visitor portal. The initial request has no login or attachment;
// the separate Firebase email/password account is issued by verified school staff.
const applicantTypes={Teacher:'Job Application',Admission:'Admission Application'};
const applicantStates=['Submitted','Under review','Interview / appointment','Accepted','Rejected','More information required'];
const applicantId=()=> 'V'+Array.from(crypto.getRandomValues(new Uint8Array(10)),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
const applicantSecret=()=> Array.from(crypto.getRandomValues(new Uint8Array(18)),v=>v.toString(16).padStart(2,'0')).join('');
const applicantAlias=(f,id)=>id.toLowerCase()+'@'+f.config.projectId+'.firebaseapp.com';
const applicantMessage=e=>e?.code==='auth/admin-restricted-operation'||e?.code==='auth/operation-not-allowed'?'Firebase account creation/sign-in is restricted. Ask the school administrator to enable the required email/password account operation. No successful submission or login has been confirmed.':e?.message||'Operation failed';
const applicantPublic=async()=>{const f=await window.AdvanceFirebase.employeeContext();const app=f.app.getApps().find(a=>a.name==='advance-applicant-public')||f.app.initializeApp(f.config,'advance-applicant-public');return {f,db:f.db.getFirestore(app)}};
async function applicantAuth(name){const f=await window.AdvanceFirebase.employeeContext();const app=f.app.getApps().find(a=>a.name===name)||f.app.initializeApp(f.config,name);const auth=f.auth.getAuth(app);await f.auth.setPersistence(auth,f.auth.inMemoryPersistence);await auth.authStateReady();return {f,auth,db:f.db.getFirestore(app)}}
function applicantLink(box){const b=B('Already have an ID? Login',applicantLogin);b.className='primary';box.append(b)}
function visitorEntry(){const box=panel('Applicant / Visitor Panel',false);applicantLink(box);box.append(B('New Job Application',()=>visitorForm('Teacher')),B('New Admission Application',()=>visitorForm('Admission')));box.append(E('p','First-time applicants: send a request. The school reviews it and sends your login ID and temporary password via WhatsApp. Then log in and submit your complete application.'))}
function visitorForm(type='Teacher'){
 const box=panel('Visitor · '+applicantTypes[type],false);applicantLink(box);
 box.append(E('p','Step 1 of 2 · Request an applicant ID. Your details are visible to authorized school staff only. Attach your CV or documents after login.'));
 const form=E('form');form.className='form';box.append(form);
 input(form,'Full name','name','text',true);input(form,'Email','email','email',true);const phone=input(form,'WhatsApp number (with country code)','phone','tel',true);phone.placeholder='+92… / +62…';phone.maxLength=18;
 const details=area(form,type==='Teacher'?'Qualification / experience':'Student names, ages and requested classes','details');details.required=true;details.maxLength=1000;
 const requestId=applicantId();
 submit(form,'Send request for ID',async(fd,m)=>{try{
 const payload={type,name:String(fd.get('name')||'').trim(),email:String(fd.get('email')||'').trim(),phone:String(fd.get('phone')||'').trim().replace(/[\s()-]/g,''),details:String(fd.get('details')||'').trim()};
 if(!payload.name||!payload.details||!/^\+[1-9]\d{7,14}$/.test(payload.phone))throw Error('Enter your name, details and WhatsApp number with international country code.');
 const {f,db}=await applicantPublic();await f.db.setDoc(f.db.doc(db,'advanceApplicantIntake',requestId),{...payload,status:'Requested',createdAt:f.db.serverTimestamp()});
 form.replaceChildren(E('h3','Request received'),E('p','Reference: '+requestId),E('p','Wait for the school to send your login ID and temporary password on WhatsApp. This is not a final application.'));applicantLink(form);
 }catch(e){m.textContent=applicantMessage(e)}})
}
async function applicantLogin(){
 const box=panel('Applicant / Visitor Login',false);const form=E('form');form.className='form';box.append(form);
 const id=input(form,'Applicant ID','id','text',true);id.autocomplete='username';const pw=input(form,'Password','password','password',true);pw.autocomplete='current-password';
 submit(form,'Login',async(fd,m)=>{const key=String(fd.get('id')||'').trim().toUpperCase();if(!/^V[A-F0-9]{20}$/.test(key))throw Error('Enter the applicant ID provided by your school.');const x=await applicantAuth('advance-applicant-login');try{await x.f.auth.signInWithEmailAndPassword(x.auth,applicantAlias(x.f,key),String(fd.get('password')||''));pw.value='';await applicantDashboard(box,x,key)}catch(e){await x.f.auth.signOut(x.auth).catch(()=>{});m.textContent=applicantMessage(e)}});
 box.append(B('Back to applications',visitorEntry));
}
async function applicantDashboard(box,x,id){
 const {f,auth,db}=x,ref=f.db.doc(db,'advanceApplicants',id),snap=await f.db.getDocFromServer(ref);
 if(!snap.exists()||snap.data().uid!==auth.currentUser?.uid)throw Error('Applicant access denied. Contact your school.');
 const r=snap.data();box.replaceChildren(E('h2',r.name),E('p',id+' · '+applicantTypes[r.type]),E('p','Application status: '+r.status));
 const logout=B('Logout',async()=>{await f.auth.signOut(auth);visitorEntry()});box.append(logout);
 if(r.status==='ID issued'){
 const form=E('form');form.className='form';box.append(E('h3','First login · Set your own password'),form);
 const p=input(form,'New password (minimum 8 characters)','password','password',true),q=input(form,'Confirm password','confirm','password',true);p.minLength=q.minLength=8;p.autocomplete=q.autocomplete='new-password';
 submit(form,'Save password and continue',async(fd,m)=>{if(p.value.length<8||p.value!==q.value)throw Error('Enter matching passwords of at least eight characters.');await f.auth.updatePassword(auth.currentUser,p.value);await f.db.updateDoc(ref,{status:'Draft',updatedAt:f.db.serverTimestamp()});p.value=q.value='';await applicantDashboard(box,x,id)});return;
 }
 const nav=E('div');nav.className='applicant-nav';const content=E('section');box.append(nav,content);
 const home=()=>{content.replaceChildren(E('h3','My application'),E('p','Status: '+r.status),E('p',r.details));if(r.schoolNote)content.append(E('p','School note: '+r.schoolNote));if(['Draft','More information required'].includes(r.status))content.append(B('Complete application',edit))};
 const edit=()=>{content.replaceChildren(E('h3',applicantTypes[r.type]));if(!['Draft','More information required'].includes(r.status)){content.append(E('p','Application already submitted. Ask the school if changes are needed.'));return}
 const form=E('form');form.className='form';content.append(form);
 const details=area(form,r.type==='Teacher'?'Qualification / experience / subjects':'Children names, ages, requested classes / previous school','details');details.value=r.details;details.required=true;details.maxLength=3000;
 const attachment=input(form,r.type==='Teacher'?'CV (PDF or photo)':'Supporting document (optional, PDF or photo)','attachment','file');attachment.accept='application/pdf,image/jpeg,image/png,image/webp';if(r.type==='Teacher'&&!r.attachment)attachment.required=true;
 submit(form,'Submit final application',async(fd,m)=>{const d=String(fd.get('details')||'').trim();if(!d)throw Error('Complete your application details.');let file=fd.get('attachment'),doc=r.attachment||'',mime=r.attachmentMime||'';if(file?.size){const result=await advanceUploadDocument(file,advanceUploadLimits.cv);doc=result?.base64||'';mime=result?.mime||result?.type|| (file.type==='application/pdf'?'application/pdf':'image/jpeg');if(!['application/pdf','image/jpeg','image/png','image/webp'].includes(mime))mime='image/jpeg';if(!doc)throw Error('Could not read attachment.')}if(r.type==='Teacher'&&!doc)throw Error('Attach your CV first.');await f.db.updateDoc(ref,{details:d,attachment:doc,attachmentMime:mime,status:'Submitted',updatedAt:f.db.serverTimestamp()});await applicantDashboard(box,x,id)});
 };
 const chat=()=>{content.replaceChildren();return applicantChat(content,f,db,id,false)};
 nav.append(B('Dashboard / Status',home),B('Application',edit),B('Messages',chat),B('Refresh',()=>applicantDashboard(box,x,id)));home();
}
async function applicantChat(host,f,db,id,staff){
 const area=E('div'),message=E('textarea'),status=E('p');message.placeholder='Write a message';message.maxLength=2000;
 const messages=f.db.collection(db,'advanceApplicants',id,'messages');
 const refresh=async()=>{const snap=await f.db.getDocsFromServer(messages);area.replaceChildren();for(const doc of snap.docs.sort((a,b)=>(a.data().createdAt?.seconds||0)-(b.data().createdAt?.seconds||0)))area.append(E('p',(doc.data().sender==='applicant'?'Applicant':'School')+': '+doc.data().text));status.textContent=''};
 const send=B('Send message',async()=>{const text=message.value.trim();if(!text)return;send.disabled=true;try{await f.db.setDoc(f.db.doc(messages,crypto.randomUUID()),{sender:staff?'school':'applicant',text,createdAt:f.db.serverTimestamp()});message.value='';await refresh()}catch(e){status.textContent=applicantMessage(e)}finally{send.disabled=false}});
 host.append(E('h3','Messages with school'),area,message,send,B('Refresh messages',refresh),status);await refresh();
}
function applicantWhatsapp(box,r,id,password){
 const number=r.phone.replace(/\D/g,'');const msg='Your school applicant login is ready.\nID: '+id+'\nTemporary password: '+password+'\nLogin: '+location.origin+'\nPlease change your temporary password and submit your application.';
 box.append(E('p','Applicant ID: '+id),E('p','Temporary password: '+password),E('p','Share privately with the verified applicant. This password is not stored in the application database.'));
 const link=E('a','Send ID & password via WhatsApp');link.href='https://wa.me/'+number+'?text='+encodeURIComponent(msg);link.target='_blank';link.rel='noopener noreferrer';box.append(link);
}
async function applicantIssue(row,f,db,requestId,r){
 const issuer=await applicantAuth('advance-applicant-issuer');const id=applicantId(),password=applicantSecret();let user=null;let saved=false;
 try{
 const c=await f.auth.createUserWithEmailAndPassword(issuer.auth,applicantAlias(f,id),password);user=c.user;
 await f.db.runTransaction(db,async tx=>{const intake=f.db.doc(db,'advanceApplicantIntake',requestId),old=await tx.get(intake);if(!old.exists()||old.data().status!=='Requested')throw Error('This request already has an issued ID. Refresh.');const d=old.data();
 tx.set(f.db.doc(db,'advanceApplicants',id),{requestId,uid:user.uid,type:d.type,name:d.name,email:d.email,phone:d.phone,details:d.details,status:'ID issued',attachment:'',attachmentMime:'',schoolNote:'',updatedAt:f.db.serverTimestamp()});
 tx.update(intake,{status:'ID issued',applicantId:id});});saved=true;row.replaceChildren(E('h3',r.name+' · ID issued'));applicantWhatsapp(row,r,id,password);
 }catch(e){if(user&&!saved){const check=await f.db.getDocFromServer(f.db.doc(db,'advanceApplicants',id)).catch(()=>null);if(check?.exists()&&check.data().uid===user.uid){row.replaceChildren(E('h3',r.name+' · ID issued'));applicantWhatsapp(row,r,id,password);return}if(check&&!check.exists())await f.auth.deleteUser(user).catch(()=>{})}throw Error(applicantMessage(e))}finally{await f.auth.signOut(issuer.auth).catch(()=>{})}
}
async function visitorList(query=''){
 guard();const box=panel('Applicant / Visitor Requests');box.append(B('Legacy visitor requests',()=>legacyVisitorList(query)));
 const host=E('section');box.append(host);let filter='All';
 const reload=async()=>{host.replaceChildren(E('p','Loading requests…'));try{const f=await window.AdvanceFirebase.employeeContext(),db=f.db.getFirestore(f.authentication.app);
 const [intake,apps]=await Promise.all([f.db.getDocsFromServer(f.db.collection(db,'advanceApplicantIntake')),f.db.getDocsFromServer(f.db.collection(db,'advanceApplicants'))]);host.replaceChildren();
 const matches=(r,id)=>(filter==='All'||r.type===filter)&&(!query||[id,r.name,r.email,r.phone].some(v=>String(v||'').toLowerCase().includes(query.toLowerCase())));
 for(const doc of intake.docs){const r=doc.data();if(r.status!=='Requested'||!matches(r,doc.id))continue;const row=E('section');row.className='panel';row.append(E('h3',applicantTypes[r.type]+' · '+r.name),E('p','Status: Awaiting ID'));for(const k of ['email','phone','details'])line(row,k,r[k]);const b=B('Issue ID & temporary password',async()=>{b.disabled=true;try{await applicantIssue(row,f,db,doc.id,r)}finally{b.disabled=false}});row.append(b);host.append(row)}
 for(const doc of apps.docs){const r=doc.data();if(!matches(r,doc.id))continue;const row=E('section');row.className='panel';row.append(E('h3',doc.id+' · '+r.name),E('p',applicantTypes[r.type]+' · '+r.status));for(const k of ['email','phone','details'])line(row,k,r[k]);
 if(r.attachment){row.append(B('Download attachment',()=>{const bytes=Uint8Array.from(atob(r.attachment),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:r.attachmentMime})),a=E('a');a.href=url;a.download='application-'+doc.id+(r.attachmentMime==='application/pdf'?'.pdf':r.attachmentMime==='image/png'?'.png':r.attachmentMime==='image/webp'?'.webp':'.jpg');a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}))}
 const chat=E('section');row.append(B('Messages',()=>{chat.replaceChildren();return applicantChat(chat,f,db,doc.id,true)}),chat);
 if(!['ID issued','Draft'].includes(r.status)){const form=E('form');form.className='form';const select=E('select');select.name='status';for(const s of applicantStates){const o=E('option',s);o.value=s;o.selected=s===r.status;select.append(o)}form.append(select);const note=area(form,'School response / instructions','note');note.value=r.schoolNote||'';note.maxLength=2000;submit(form,'Save status',async(fd,m)=>{await f.db.updateDoc(doc.ref,{status:String(fd.get('status')),schoolNote:String(fd.get('note')||'').trim(),updatedAt:f.db.serverTimestamp()});await reload()});row.append(form)}
 host.append(row)}if(!host.children.length)host.append(E('p','No matching applications.'));}catch(e){host.replaceChildren(E('p',applicantMessage(e)))}};
 const nav=E('div');nav.className='applicant-nav';for(const [key,label] of [['All','All'],['Teacher','Job Applications'],['Admission','Admission Applications']])nav.append(B(label,()=>{filter=key;return reload()}));box.insertBefore(nav,host);box.append(B('Refresh requests',reload));await reload();
}
