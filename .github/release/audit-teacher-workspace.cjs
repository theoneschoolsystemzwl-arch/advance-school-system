const fs=require('node:fs'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,updateDoc,serverTimestamp}=require('firebase/firestore');
const OWNER='tP8gZ1zpK4bXmF7b51UaO0U4utB2';
const keys=['1','6','7','8','10','11','12','16','17','18','19','20','21','26'];
const legacy=!fs.readFileSync('firestore-owner.rules','utf8').includes('match /advanceRolePanels/');
const legacyAccess=legacy?assertSucceeds:assertFails;
const p=Object.fromEntries(keys.map(k=>[k,'write']));
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-advance-spark',firestore:{rules:fs.readFileSync('firestore-owner.rules','utf8')}});
 try{
 await env.clearFirestore();
 const owner=env.authenticatedContext(OWNER).firestore();
 const db=(uid)=>env.authenticatedContext(uid,{email:uid+'@test.invalid',firebase:{sign_in_provider:'password'}}).firestore();
 const t=db('teacher'),limited=db('limited'),other=db('other');
 const acc=(d,id)=>doc(d,'advanceSparkAccounts',id),bind=(d,uid)=>doc(d,'advanceTeacherBindings',uid),ws=d=>doc(d,'advanceOwnerWorkspace',OWNER),chunk=d=>doc(d,'advanceOwnerWorkspace',OWNER,'chunks','g'+'a'.repeat(32)+'-0');
 const seed=(id,uid,permissions)=>({id,role:'Teacher',uid,alias:uid+'@test.invalid',status:'active',profile:{id,role:'Teacher',permissions}});
 await assertSucceeds(setDoc(acc(owner,'T1'),seed('T1','teacher',p)));
 await assertSucceeds(setDoc(acc(owner,'T2'),seed('T2','limited',{...p,12:'read'})));
 await assertSucceeds(setDoc(ws(owner),{snapshot:'{}',revision:1,updatedAt:serverTimestamp()}));
 await assertFails(getDoc(ws(t)));
 await assertFails(setDoc(bind(other,'other'),{id:'T1'}));
 await assertFails(setDoc(bind(limited,'limited'),{id:'T2'}));
 await assertFails(getDoc(ws(limited)));
 await assertSucceeds(setDoc(bind(t,'teacher'),{id:'T1'}));
 await legacyAccess(getDoc(ws(t)));
 if(fs.readFileSync('firestore-owner.rules','utf8').includes('match /advanceTeacherPayroll/')){
 const payroll=(d,session='s2026')=>doc(d,'advanceTeacherPayroll',session,'months','T1_2026-01');
 const row={sessionId:'s2026',teacherId:'T1',month:'2026-01',revision:1,basic:1000,net:900,paid:300,balance:600,frozen:true};
 await assertSucceeds(setDoc(payroll(owner),row));
 await assertSucceeds(getDoc(payroll(owner)));
 const admin=db('payadmin'),adminPerms=Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'write']));
 await assertSucceeds(setDoc(acc(owner,'A9'),{id:'A9',role:'Admin',uid:'payadmin',alias:'payadmin@test.invalid',status:'active',profile:{id:'A9',role:'Admin',permissions:adminPerms}}));
 await assertSucceeds(setDoc(doc(admin,'advanceAdminBindings','payadmin'),{id:'A9'}));
 await assertSucceeds(getDoc(payroll(admin)));
 if(fs.readFileSync('firestore-owner.rules','utf8').includes('match /advanceStaffPayroll/')){
  const staff=(d,id='A9_2026-01',session='s2026')=>doc(d,'advanceStaffPayroll',session,'months',id);
  const record={sessionId:'s2026',role:'Admin',staffId:'A9',staffName:'Test Admin',month:'2026-01',payDate:'2026-01-31',basic:100000,bonus:10000,deduction:5000,net:105000,paid:50000,balance:55000,revision:1};
  await assertSucceeds(setDoc(staff(owner),record));await assertSucceeds(getDoc(staff(admin)));
  await assertFails(getDoc(staff(t)));await assertFails(getDoc(staff(other)));
  await assertFails(updateDoc(staff(t),{revision:2,paid:55000,balance:50000}));
  await assertFails(setDoc(staff(owner,'A9_2026-01','s2027'),record));
  await assertFails(setDoc(staff(owner,'E1_2026-01'),{...record,staffId:'E1'}));
  await assertSucceeds(setDoc(staff(admin,'E1_2026-01'),{...record,role:'Employee',staffId:'E1'}));
  await assertFails(updateDoc(staff(admin),{revision:2,balance:1}));
  await assertFails(updateDoc(staff(admin),{revision:3}));
  await assertSucceeds(updateDoc(staff(admin),{revision:2,paid:55000,balance:50000}));
  await assertSucceeds(setDoc(staff(owner,'O1_2026-01'),{...record,role:'Owner',staffId:'O1'}));
  await assertFails(setDoc(staff(owner,'O2_2026-01'),{...record,role:'Owner',staffId:'O2'}));
  const registry=d=>doc(d,'advanceStaffRegistry','identity');
  const ids={ids:{O1:'EMP1',A9:'EMP2'},nextEmp:3,nextRole:{A:10,T:1,E:1},revision:1};
  if(fs.readFileSync('firestore-owner.rules','utf8').includes('match /advanceStaffRegistry/identity')){
    await assertSucceeds(setDoc(registry(owner),ids));
    await assertSucceeds(getDoc(registry(admin)));await assertFails(getDoc(registry(t)));await assertFails(getDoc(registry(other)));
    await assertFails(setDoc(registry(admin),{...ids,ids:{O1:'EMP1',A9:'EMP4'},revision:2}));
    await assertFails(setDoc(registry(admin),{...ids,ids:{O1:'EMP1'},revision:2}));
    await assertSucceeds(setDoc(registry(admin),{...ids,ids:{...ids.ids,T1:'EMP3'},nextEmp:4,nextRole:{A:10,T:2,E:1},revision:2}));
  }
  console.log('PASS private Admin/Employee payroll: role and session isolation, amounts, revision and Teacher denial');
 }

 if(fs.readFileSync('firestore-owner.rules','utf8').includes('match /advanceTeacherAgreementPrivate/')){
 const agree=(d,session='s2026')=>doc(d,'advanceTeacherAgreementPrivate',session,'teachers','T1');
 const detail={sessionId:'s2026',teacherId:'T1',bankName:'Test Bank',accountNumber:'12345',documents:{qualification:{name:'test.pdf',mime:'application/pdf',base64:'JVBERg=='}},revision:1};
 await assertSucceeds(setDoc(agree(owner),detail));await assertSucceeds(getDoc(agree(admin)));
 await assertFails(getDoc(agree(t)));await assertFails(getDoc(agree(other)));
 await assertFails(setDoc(agree(t),{...detail,revision:2}));await assertFails(setDoc(agree(owner,'s2027'),detail));
 await assertFails(updateDoc(agree(owner),{revision:2,documents:{bad:{name:'bad',mime:'text/html',base64:'A'}}}));
 await assertSucceeds(updateDoc(agree(admin),{revision:2,bankName:'Updated'}));
 }


 await assertFails(getDoc(payroll(t)));await assertFails(getDoc(payroll(other)));
 await assertFails(setDoc(payroll(t),{...row,revision:2}));
 await assertFails(setDoc(payroll(owner,'s2027'),row));
 await assertFails(updateDoc(payroll(owner),{revision:2,frozen:false,net:800,balance:500}));
 await assertSucceeds(updateDoc(payroll(owner),{revision:2,frozen:false,paymentUnlocked:true}));
 await assertSucceeds(updateDoc(payroll(owner),{revision:3,net:800,balance:500}));
 }
 await legacyAccess(updateDoc(ws(t),{snapshot:'{"fee":1}',revision:2,updatedAt:serverTimestamp()}));
 await legacyAccess(setDoc(chunk(t),{content:'{}',createdAt:serverTimestamp()}));
 await legacyAccess(getDoc(chunk(t)));
 await assertFails(setDoc(doc(t,'advanceAdminBindings','teacher'),{id:'T1'}));
 await assertFails(updateDoc(acc(t,'T1'),{'profile.permissions.12':'none',updatedAt:serverTimestamp()}));
 await assertFails(getDoc(acc(t,'T2')));
 await assertFails(setDoc(doc(t,'advanceRoleAuthority','T1'),{canEditRoles:true,grantedToUid:'teacher',updatedAt:serverTimestamp()}));
 for(const key of keys){
  await assertSucceeds(updateDoc(acc(owner,'T1'),{['profile.permissions.'+key]:'read'}));
  await assertFails(getDoc(ws(t)));await assertFails(getDoc(chunk(t)));
  await assertFails(updateDoc(ws(t),{snapshot:'{}',revision:3,updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(acc(owner,'T1'),{['profile.permissions.'+key]:'write'}));
 }
 await legacyAccess(getDoc(ws(t)));
 await assertSucceeds(updateDoc(acc(owner,'T1'),{status:'blocked'}));await assertFails(getDoc(ws(t)));
 if(!legacy){
   const tpanel=d=>doc(d,'advanceRolePanels','T1'),ppanel=d=>doc(d,'advanceRolePanels','ST1');
   // Restore an existing teacher account only in emulator, then prove private panel isolation.
   await assertSucceeds(updateDoc(acc(owner,'T1'),{status:'active'}));
   await assertSucceeds(setDoc(tpanel(owner),{uid:'teacher',role:'Teacher',payload:'{"payroll":[]}'}));
   await assertSucceeds(getDoc(tpanel(t)));await assertFails(getDoc(tpanel(other)));
   await assertFails(setDoc(tpanel(t),{uid:'teacher',role:'Teacher',payload:'{}'}));
   // Test the real deployed-rule path for A1/A2/A3, not a mocked client flag.
   const admins=Object.fromEntries(['A1','A2','A3'].map(id=>[id,db('test'+id.toLowerCase())]));
   const adminPerms=Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'write']));
   const authority=(d,id)=>doc(d,'advanceRoleAuthority',id);
   for(const id of Object.keys(admins)){
     const uid='test'+id.toLowerCase();
     await assertSucceeds(setDoc(acc(owner,id),{id,role:'Admin',uid,alias:uid+'@test.invalid',status:'active',profile:{id,role:'Admin',permissions:adminPerms}}));
     await assertSucceeds(setDoc(doc(admins[id],'advanceAdminBindings',uid),{id}));
     await assertSucceeds(setDoc(authority(owner,id),{canEditRoles:false,fullOwnerAuthority:id!=='A2',grantedToUid:uid,updatedAt:serverTimestamp()}));
   }
   const a1=admins.A1,a2=admins.A2,a3=admins.A3;
   const g2=d=>doc(d,'advanceClassGrants','T2'),c2=d=>doc(d,'advanceClassGrants','T2','classes','c0');
   const rev2='9'.repeat(32),grant2={uid:'limited',enabled:true,sessionId:'s1',duty:'Teacher',scopes:['c0'],modules:['exams'],revision:rev2};
   const class2={revision:rev2,sessionId:'s1',payload:'{"classId":"play"}',acl:{classId:'play',students:['ST1'],subjects:{math:25},terms:[0],fridayDates:[],attendanceDates:[],diaryDates:[],modules:['exams']}};
   const branding=d=>doc(d,'advancePublicSchool','branding'),brand={name:'Test School',owner:'Test Owner',phone:'',address:'',logo:'',photo:'',uiTheme:'royal-mosaic',uiDesign:'luxe:royal-mosaic'};
   await assertSucceeds(getDoc(authority(a1,'A1')));
   await assertSucceeds(setDoc(c2(a1),class2));await assertSucceeds(setDoc(g2(a1),grant2));
   await assertSucceeds(getDoc(c2(a1)));await assertSucceeds(getDoc(c2(limited)));await assertFails(getDoc(c2(t)));
   await assertSucceeds(setDoc(branding(a1),brand));
   await assertSucceeds(setDoc(c2(a3),class2));await assertSucceeds(setDoc(g2(a3),grant2));await assertSucceeds(setDoc(branding(a3),{...brand,uiTheme:'prism-ocean',uiDesign:'crystal:prism-ocean'}));
   await assertFails(getDoc(c2(a2)));await assertFails(setDoc(c2(a2),class2));await assertFails(setDoc(g2(a2),grant2));await assertFails(setDoc(branding(a2),brand));
   await assertFails(setDoc(authority(a2,'A2'),{canEditRoles:true,fullOwnerAuthority:true,grantedToUid:'testa2',updatedAt:serverTimestamp()}));
   await assertFails(setDoc(authority(a1,'A2'),{canEditRoles:true,fullOwnerAuthority:true,grantedToUid:'testa2',updatedAt:serverTimestamp()}));
   await assertSucceeds(setDoc(authority(owner,'A1'),{canEditRoles:false,fullOwnerAuthority:false,grantedToUid:'testa1',updatedAt:serverTimestamp()}));
   await assertFails(setDoc(c2(a1),class2));await assertFails(setDoc(g2(a1),grant2));await assertFails(setDoc(branding(a1),brand));
   // A stale authority document after Admin UID replacement cannot authorize the new UID.
   await env.withSecurityRulesDisabled(async ctx=>setDoc(authority(ctx.firestore(),'A3'),{canEditRoles:true,fullOwnerAuthority:true,grantedToUid:'previous-account-uid',updatedAt:serverTimestamp()}));
   await assertFails(setDoc(c2(a3),class2));await assertFails(setDoc(g2(a3),grant2));await assertFails(setDoc(branding(a3),brand));
   console.log('PASS A1/A3 verified full Owner class publishing and themes; ordinary Admin, revoked, stale UID and Teacher denied; actual Owner alone can delegate.');
   // Class authorization is narrower than the union of global modules.
   const grant=d=>doc(d,'advanceClassGrants','T1'),cls=d=>doc(d,'advanceClassGrants','T1','classes','c0'),edit=(d,id)=>doc(d,'advanceClassGrants','T1','edits',id);
   const rev='a'.repeat(32);
   await assertSucceeds(setDoc(grant(owner),{uid:'teacher',enabled:true,sessionId:'s1',duty:'Teacher',scopes:['c0'],modules:['exams','friday'],revision:rev}));
   await assertSucceeds(setDoc(cls(owner),{revision:rev,sessionId:'s1',payload:'{}',acl:{classId:'play',students:['ST1'],subjects:{math:25},terms:[0],fridayDates:['2026-01-02'],attendanceDates:[],diaryDates:[],modules:['exams']}}));
   const change={revision:rev,sessionId:'s1',scope:'c0',classId:'play',module:'exams',student:'ST1',term:0,date:'',subject:'math',value:20,expected:null,status:'pending',createdAt:serverTimestamp()};
   await assertSucceeds(setDoc(edit(t,'b'.repeat(32)),change));
   await assertFails(setDoc(edit(t,'c'.repeat(32)),{...change,module:'friday',term:-1,subject:'',date:'2026-01-02',value:75}));
   await assertFails(setDoc(edit(t,'d'.repeat(32)),{...change,student:'ST9'}));
   if(fs.readFileSync('firestore-owner.rules','utf8').includes('syllabusSlots')){
     const slot='["jan","Math",0]';
     await assertSucceeds(updateDoc(grant(owner),{modules:['exams','friday','syllabus','calendar']}));
     await assertSucceeds(updateDoc(cls(owner),{acl:{classId:'play',students:['ST1'],subjects:{math:25},terms:[0],fridayDates:['2026-01-02'],attendanceDates:[],diaryDates:[],modules:['exams','syllabus','calendar'],syllabusSlots:[slot],calendarDates:['2026-01-02']}}));
     const syllabus={...change,module:'syllabus',student:'',term:-1,date:slot,subject:'classwork',value:'Read chapter',expected:''};
     await assertSucceeds(setDoc(edit(t,'e'.repeat(32)),syllabus));
     await assertFails(setDoc(edit(t,'f'.repeat(32)),{...syllabus,date:'wrong-slot'}));
     const calendar={...syllabus,module:'calendar',subject:'',date:'2026-01-02',value:'Class event'};
     await assertSucceeds(setDoc(edit(t,'1'.repeat(32)),calendar));await assertFails(setDoc(edit(t,'2'.repeat(32)),{...calendar,date:'2027-01-01'}));
   }
   const student=db('student');
   await assertSucceeds(setDoc(acc(owner,'ST1'),{id:'ST1',role:'Student',uid:'student',alias:'student@test.invalid',status:'active',profile:{id:'ST1',role:'Student',permissions:{}}}));
   await assertSucceeds(setDoc(ppanel(owner),{uid:'student',role:'Student',payload:'{"children":[{"id":"ST1"}]}'}));
   await assertSucceeds(getDoc(ppanel(student)));await assertFails(getDoc(ppanel(t)));await assertFails(getDoc(tpanel(student)));
   const visitor=env.authenticatedContext('visitor',{firebase:{sign_in_provider:'anonymous'}}).firestore();
   const outsider=env.authenticatedContext('outsider',{firebase:{sign_in_provider:'anonymous'}}).firestore();
   await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'advanceVisitorRequests','visitor-Admission'),{type:'Admission',name:'Visitor'}));
   const req=d=>doc(d,'advanceVisitorRequests','visitor-Admission'),msg=(d,id)=>doc(d,'advanceVisitorRequests','visitor-Admission','messages',id);
   await assertSucceeds(getDoc(req(visitor)));await assertFails(getDoc(req(outsider)));
   await assertSucceeds(setDoc(msg(visitor,'m1'),{sender:'visitor',text:'Hello',createdAt:serverTimestamp()}));
   await assertFails(setDoc(msg(visitor,'m2'),{sender:'school',text:'Impersonation',createdAt:serverTimestamp()}));
   await assertSucceeds(setDoc(msg(owner,'m2'),{sender:'school',text:'Reply',createdAt:serverTimestamp()}));
   await assertSucceeds(getDoc(msg(visitor,'m2')));await assertFails(getDoc(msg(outsider,'m2')));
 }
 if(fs.readFileSync('firestore-owner.rules','utf8').includes('match /advanceApplicantIntake/')){
 const {collection,getDocs,writeBatch}=require('firebase/firestore');
 const rid='V'+'A'.repeat(20),id='V'+'B'.repeat(20);
 const guest=env.unauthenticatedContext().firestore(),user=env.authenticatedContext('applicant',{firebase:{sign_in_provider:'password'}}).firestore(),other=env.authenticatedContext('outsider',{firebase:{sign_in_provider:'password'}}).firestore();
const intake=(d,i=rid)=>doc(d,'advanceApplicantIntake',i),app=d=>doc(d,'advanceApplicants',id),message=(d,i)=>doc(d,'advanceApplicants',id,'messages',i);
const data={type:'Teacher',name:'Fictional Applicant',email:'test@example.com',phone:'+923000000000',details:'Test qualification',status:'Requested',createdAt:serverTimestamp()};
await assertFails(setDoc(intake(guest,'V'+'C'.repeat(20)),{...data,attachment:'not allowed'}));
await assertSucceeds(setDoc(intake(guest),data));await assertFails(getDoc(intake(guest)));await assertFails(getDocs(collection(guest,'advanceApplicantIntake')));await assertFails(setDoc(intake(guest),data));await assertFails(getDoc(intake(user)));await assertSucceeds(getDoc(intake(owner)));
const record={requestId:rid,uid:'applicant',type:data.type,name:data.name,email:data.email,phone:data.phone,details:data.details,status:'ID issued',attachment:'',attachmentMime:'',schoolNote:'',updatedAt:serverTimestamp()};
await assertFails(setDoc(app(user),record));await assertFails(setDoc(app(owner),record));
const batch=writeBatch(owner);batch.set(app(owner),record);batch.update(intake(owner),{status:'ID issued',applicantId:id});await assertSucceeds(batch.commit());
await assertSucceeds(getDoc(app(user)));await assertFails(getDoc(app(other)));await assertFails(getDocs(collection(user,'advanceApplicants')));
await assertFails(updateDoc(app(user),{status:'Accepted',updatedAt:serverTimestamp()}));
await assertSucceeds(updateDoc(app(user),{status:'Draft',updatedAt:serverTimestamp()}));
await assertFails(updateDoc(app(user),{status:'Submitted',details:'No CV',updatedAt:serverTimestamp()}));
await assertFails(updateDoc(app(user),{status:'Submitted',details:'Test',uid:'stranger',attachment:'AAAA',attachmentMime:'application/pdf',updatedAt:serverTimestamp()}));
await assertSucceeds(updateDoc(app(user),{status:'Submitted',details:'Test final',attachment:'AAAA',attachmentMime:'application/pdf',updatedAt:serverTimestamp()}));
await assertFails(updateDoc(app(user),{details:'Unapproved edit',updatedAt:serverTimestamp()}));
await assertSucceeds(updateDoc(app(owner),{status:'More information required',schoolNote:'Add qualifications',updatedAt:serverTimestamp()}));
await assertSucceeds(updateDoc(app(user),{status:'Submitted',details:'Updated',attachment:'AAAA',attachmentMime:'application/pdf',updatedAt:serverTimestamp()}));
await assertFails(updateDoc(app(other),{status:'Accepted',updatedAt:serverTimestamp()}));
await assertSucceeds(updateDoc(app(owner),{status:'Accepted',schoolNote:'Test acceptance',updatedAt:serverTimestamp()}));
await assertSucceeds(setDoc(message(user,'1'),{sender:'applicant',text:'Hello',createdAt:serverTimestamp()}));
await assertFails(setDoc(message(user,'2'),{sender:'school',text:'Impersonation',createdAt:serverTimestamp()}));
await assertSucceeds(setDoc(message(owner,'2'),{sender:'school',text:'Reply',createdAt:serverTimestamp()}));
await assertSucceeds(getDoc(message(user,'2')));await assertFails(getDoc(message(other,'2')));
 console.log('PASS two-stage applicant intake, atomic ID issue, own-record only, final application and chat authorization');
 }

 if(fs.readFileSync('firestore-owner.rules','utf8').includes('match /advanceVisitorProfiles/')){
 const {collection,getDocs,writeBatch}=require('firebase/firestore'),id='tv1',alias='visitor-account-'+'a'.repeat(16)+'@demo-advance-spark.firebaseapp.com',newAlias='visitor-'+id+'-'+'b'.repeat(16)+'@demo-advance-spark.firebaseapp.com';
 const v=env.authenticatedContext('visitor-v2',{email:alias,firebase:{sign_in_provider:'password'}}).firestore(),reset=env.authenticatedContext('visitor-new',{email:newAlias,firebase:{sign_in_provider:'password'}}).firestore(),guest=env.unauthenticatedContext().firestore();
 const profile=d=>doc(d,'advanceVisitorProfiles',id),route=d=>doc(d,'advanceVisitorLogins',id),link=(d,uid)=>doc(d,'advanceVisitorUids',uid);
 const application=(d,kind='Teacher')=>doc(d,'advanceVisitorProfiles',id,'applications',kind),file=d=>doc(d,'advanceVisitorProfiles',id,'documents','cv1'),message=d=>doc(d,'advanceVisitorProfiles',id,'messages','m1');
 const data={uid:'visitor-v2',alias,name:'Fictional Applicant',phone:'03000000000',photo:'',resetRequired:false,blocked:false,reviewed:false,job:true,admission:false,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await assertFails(setDoc(profile(v),data));await assertFails(setDoc(route(guest),{alias}));
 const counter=d=>doc(d,'advanceVisitorCounters','Teacher');
 const registration=(d,next,phone='03000000000')=>{const batch=writeBatch(d);batch.set(profile(d),{...data,phone});batch.set(route(d),{alias});batch.set(link(d,'visitor-v2'),{id});batch.set(counter(d),{next,issuedId:id});return batch};
 await assertFails(registration(v,1,'0310000').commit());await assertFails(registration(v,2).commit());await assertSucceeds(registration(v,1).commit());await assertFails(updateDoc(counter(v),{next:2,issuedId:'tv2'}));
 // Independent Admission sequence and cross-account privacy.
 const avAlias='visitor-account-'+'c'.repeat(16)+'@demo-advance-spark.firebaseapp.com';
 const av=env.authenticatedContext('admission-v1',{email:avAlias,firebase:{sign_in_provider:'password'}}).firestore();
 const avp=doc(av,'advanceVisitorProfiles','pv1'),avc=doc(av,'advanceVisitorCounters','Parent');
 const avBatch=writeBatch(av);avBatch.set(avp,{...data,uid:'admission-v1',alias:avAlias,job:false,admission:true});avBatch.set(doc(av,'advanceVisitorLogins','pv1'),{alias:avAlias});avBatch.set(doc(av,'advanceVisitorUids','admission-v1'),{id:'pv1'});avBatch.set(avc,{next:1,issuedId:'pv1'});await assertSucceeds(avBatch.commit());
 await assertFails(getDoc(doc(v,'advanceVisitorProfiles','pv1')));await assertFails(getDoc(doc(av,'advanceVisitorProfiles','tv1')));

 await assertSucceeds(getDoc(route(guest)));await assertFails(getDocs(collection(guest,'advanceVisitorLogins')));await assertFails(getDoc(profile(guest)));await assertFails(getDoc(profile(t)));await assertSucceeds(getDoc(profile(v)));await assertSucceeds(getDoc(profile(owner)));await assertFails(getDocs(collection(v,'advanceVisitorProfiles')));
 await assertSucceeds(getDoc(doc(v,'advanceSalaryPolicy','current')));await assertFails(updateDoc(doc(v,'advanceSalaryPolicy','current'),{pointRate:200}));
 await assertFails(updateDoc(profile(v),{uid:'stolen',updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(file(v),{name:'cv.pdf',mime:'application/pdf',base64:'AAAA',size:3,createdAt:serverTimestamp()}));await assertFails(getDoc(file(t)));await assertSucceeds(getDoc(file(owner)));
 const app={type:'Teacher',status:'Submitted',payload:'{"stages":[]}',documents:[],schoolNote:'',updatedAt:serverTimestamp()};
 await assertFails(setDoc(application(v),app));await assertSucceeds(updateDoc(profile(v),{photo:'data:image/jpeg;base64,AAAA',updatedAt:serverTimestamp()}));await assertFails(updateDoc(profile(v),{photo:'',updatedAt:serverTimestamp()}));await assertSucceeds(setDoc(application(v),app));await assertFails(setDoc(application(v,'Admission'),{...app,type:'Admission'}));
 await assertFails(updateDoc(profile(v),{admission:true,updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(avp,{photo:'data:image/jpeg;base64,AAAA',updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(av,'advanceVisitorProfiles','pv1','applications','Teacher'),app));
 await assertSucceeds(setDoc(doc(av,'advanceVisitorProfiles','pv1','applications','Admission'),{...app,type:'Admission',payload:'{"children":[{"name":"Test"}]}'}));
 await assertFails(updateDoc(profile(v),{reviewed:true,updatedAt:serverTimestamp()}));await assertFails(updateDoc(profile(v),{blocked:true,updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(profile(owner),{reviewed:true,blocked:true,updatedAt:serverTimestamp()}));await assertSucceeds(getDoc(profile(v)));
 await assertFails(getDoc(application(v)));await assertFails(getDoc(file(v)));await assertFails(updateDoc(profile(v),{photo:'data:image/jpeg;base64,BBBB',updatedAt:serverTimestamp()}));
 await assertFails(setDoc(message(v),{sender:'applicant',text:'blocked',createdAt:serverTimestamp()}));await assertFails(getDoc(doc(v,'advanceSalaryPolicy','current')));
 await assertSucceeds(updateDoc(profile(owner),{blocked:false,updatedAt:serverTimestamp()}));await assertSucceeds(getDoc(application(v)));
 await assertFails(updateDoc(application(v),{status:'Accepted',updatedAt:serverTimestamp()}));await assertSucceeds(updateDoc(application(owner),{status:'More information required',schoolNote:'Upload new certificate',updatedAt:serverTimestamp()}));await assertSucceeds(updateDoc(application(v),{status:'Submitted',payload:'{"stages":[1]}',updatedAt:serverTimestamp()}));
 await assertFails(setDoc(message(v),{sender:'school',text:'Spoof',createdAt:serverTimestamp()}));await assertSucceeds(setDoc(message(v),{sender:'applicant',text:'Hello',createdAt:serverTimestamp()}));await assertSucceeds(getDoc(message(owner)));await assertFails(getDoc(message(t)));
 const takeover=writeBatch(owner);takeover.update(profile(owner),{uid:'visitor-new',alias:newAlias,resetRequired:true,updatedAt:serverTimestamp()});takeover.update(route(owner),{alias:newAlias});takeover.set(link(owner,'visitor-new'),{id});await assertSucceeds(takeover.commit());
 await assertFails(getDoc(profile(v)));await assertFails(getDoc(application(v)));await assertFails(getDoc(message(v)));await assertFails(getDoc(doc(v,'advanceSalaryPolicy','current')));
 await assertSucceeds(getDoc(profile(reset)));await assertFails(getDoc(application(reset)));await assertSucceeds(updateDoc(profile(reset),{resetRequired:false,updatedAt:serverTimestamp()}));await assertSucceeds(getDoc(application(reset)));await assertSucceeds(getDoc(file(reset)));await assertSucceeds(getDoc(message(reset)));
 await assertFails(updateDoc(application(reset),{status:'Appointed successful',updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(application(owner),{status:'Appointed successful',schoolNote:'EMP6 · T3',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(application(owner),{status:'Submitted',updatedAt:serverTimestamp()}));
 console.log('PASS separated TV/PV registration, staff-only block and review, private apps/files/chat, password reset revokes old credential');
 }
 console.log('PASS retired legacy Teacher workspace access, no private payroll access or Admin impersonation');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
