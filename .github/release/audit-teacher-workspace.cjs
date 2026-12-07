const fs=require('node:fs'),assert=require('node:assert/strict');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,updateDoc,serverTimestamp}=require('firebase/firestore');
const OWNER='tP8gZ1zpK4bXmF7b51UaO0U4utB2';
const keys=['1','6','7','8','10','11','12','16','17','18','19','20','21','26'];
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
 await assertSucceeds(getDoc(ws(t)));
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
 await assertSucceeds(updateDoc(ws(t),{snapshot:'{"fee":1}',revision:2,updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(chunk(t),{content:'{}',createdAt:serverTimestamp()}));
 await assertSucceeds(getDoc(chunk(t)));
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
 await assertSucceeds(getDoc(ws(t)));
 await assertSucceeds(updateDoc(acc(owner,'T1'),{status:'blocked'}));await assertFails(getDoc(ws(t)));
 console.log('PASS all explicit operational Teacher grants, write and chunk access, every individual revocation, no Admin/role authority or impersonation');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
