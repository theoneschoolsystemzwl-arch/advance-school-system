const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,serverTimestamp}=require('firebase/firestore');
(async()=>{
 const e=await initializeTestEnvironment({projectId:'demo-advance-spark',firestore:{rules:fs.readFileSync('firestore-owner.rules','utf8')}});
 try{
  await e.clearFirestore();
  const t=e.authenticatedContext('teacher',{email:'teacher@test.invalid'}).firestore();
  const rev='a'.repeat(32),ref=(d,...p)=>doc(d,...p),g=d=>ref(d,'advanceClassGrants','T2'),cls=(d,k)=>ref(d,'advanceClassGrants','T2','classes',k);
  const grant={uid:'teacher',enabled:true,sessionId:'s1',duty:'Teacher',scopes:['c0','c1'],modules:['exams','diary'],revision:rev};
  const acl={classId:'play',students:['ST1'],subjects:{math:25},terms:[0],fridayDates:[],attendanceDates:[],diaryDates:['2026-01-02'],modules:['exams','diary'],readOnly:['exams','diary']};
  await e.withSecurityRulesDisabled(async context=>{
   const d=context.firestore();
   await setDoc(ref(d,'advanceSparkAccounts','T2'),{id:'T2',role:'Teacher',uid:'teacher',alias:'teacher@test.invalid',status:'active',profile:{id:'T2',role:'Teacher',name:'Teacher Two',permissions:{}}});
   await setDoc(g(d),grant);
   await setDoc(cls(d,'c0'),{revision:rev,sessionId:'s1',payload:'{}',acl});
   await setDoc(cls(d,'c1'),{revision:rev,sessionId:'s1',payload:'{}',acl:{...acl,classId:'eight',students:['ST2'],readOnly:[]}});
  });
  await assertSucceeds(getDoc(cls(t,'c0')));await assertSucceeds(getDoc(cls(t,'c1')));
  const edit=(d,id)=>ref(d,'advanceClassGrants','T2','edits',id.repeat(32));
  const marks={revision:rev,sessionId:'s1',scope:'c0',classId:'play',module:'exams',student:'ST1',term:0,date:'',subject:'math',value:20,expected:null,status:'pending',createdAt:serverTimestamp()};
  await assertFails(setDoc(edit(t,'b'),marks));
  await assertSucceeds(setDoc(edit(t,'c'),{...marks,scope:'c1',classId:'eight',student:'ST2'}));
  const binding=(d,id)=>ref(d,'advanceDiaryTeacherBindings','teacher','sessions','s1','classes',id);
  await assertSucceeds(setDoc(binding(t,'play'),{id:'T2',scope:'c0',revision:rev}));
  await assertSucceeds(setDoc(binding(t,'eight'),{id:'T2',scope:'c1',revision:rev}));
  const day=(d,id)=>ref(d,'advanceStudentDiaries','s1','classes',id,'days','2026-01-02');
  const diary={sessionId:'s1',classId:'play',sessionName:'2026',className:'Play',date:'2026-01-02',teacherId:'T2',teacherName:'Teacher Two',school:'Example',rows:[{id:'math',name:'Math',work:'Page 2',home:'Practice'}],version:'v1',image:'data:image/jpeg;base64,AAAA',updatedAt:serverTimestamp()};
  await assertSucceeds(getDoc(day(t,'play')));await assertFails(setDoc(day(t,'play'),diary));
  await assertSucceeds(setDoc(day(t,'eight'),{...diary,classId:'eight',className:'Eight'}));
  console.log('PASS actual Firestore read-only class rejects direct grade and Diary writes while another class remains editable');
 }finally{await e.cleanup()}
})().catch(err=>{console.error(err);process.exit(1)});
