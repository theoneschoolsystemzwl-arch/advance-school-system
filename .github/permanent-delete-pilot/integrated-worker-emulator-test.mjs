import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {createEmulatorDeletionAdapter} from './emulator-deletion-adapter.mjs';
import {createWorker} from './worker.mjs';
import {createFenceStore} from './fence-store.mjs';
const projectId=process.env.TOSS_EMULATOR_PROJECT||'advance-school-system-zwl-2026',ownerUid='synthetic-toss-owner';
if(!['advance-school-system-zwl-2026','toss-school-seventeen'].includes(projectId))throw Error('Only synthetic local test projects.');
const local=v=>/^(127\.0\.0\.1|localhost):\d+$/.test(v||'');
if(!local(process.env.FIRESTORE_EMULATOR_HOST)||!local(process.env.FIREBASE_AUTH_EMULATOR_HOST))throw Error('Loopback emulators required.');
const app=initializeApp({projectId}),db=getFirestore(app),auth=getAuth(app),password='SyntheticPassword42!',oldUid='synthetic-a1-old',alias='synthetic-a1@'+projectId+'.firebaseapp.com';
try{
 await auth.createUser({uid:ownerUid,email:'synthetic-owner@example.test',password});
 await auth.createUser({uid:oldUid,email:alias,password});
 const r=await fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'synthetic-owner@example.test',password,returnSecureToken:true})});
 assert.ok(r.ok);const token=(await r.json()).idToken;
 const root=db.doc('advanceOwnerWorkspace/'+ownerUid);
 const state={school:{name:'Synthetic'},employeeDirectory:{records:{O1:{role:'Owner',employeeId:'EMP1'},A1:{role:'Admin',employeeId:'EMP2'},A10:{role:'Admin',employeeId:'EMP20'}}},academic:{familyRegistry:{parents:{},students:{}},sessions:[{id:'2023',teacherMembership:{A1:{id:'A1'},A10:{id:'A10'}}}],archivedSessions:[]}};
 await root.set({snapshot:JSON.stringify(state),revision:1});
 const chunk=root.collection('chunks').doc('g'+'a'.repeat(32)+'-0');await chunk.set({content:'old A1 synthetic data'});
 const obsolete=[];
 for(let i=0;i<24;i++){const ref=root.collection('chunks').doc('g'+i.toString(16).padStart(32,'0')+'-0');await ref.set({content:'obsolete A1 snapshot '+i});obsolete.push(ref);}

 await db.doc('advanceSparkAccounts/A1').set({id:'A1',uid:oldUid,alias,status:'active'});
 await db.doc('advanceSparkRoutes/A1').set({alias});
 await db.doc('advanceSparkAccounts/A10').set({id:'A10',name:'Unrelated synthetic'});
 await db.doc('advanceStaffPayroll/2023/months/A1_2023-01').set({sessionId:'2023',staffId:'A1',month:'2023-01'});
 await db.doc('advanceStaffRegistry/identity').set({ids:{O1:'EMP1',A1:'EMP2',A10:'EMP20'},revision:1,nextEmp:21,nextRole:{A:11,T:1,E:1}});
 await db.doc('advancePermanentDeleteControl/state').set({projectId,locked:false,migrationReady:true,epoch:1});
 await db.doc('advancePermanentDeleteEpoch/state').set({projectId,locked:false,epoch:1});
 await db.doc('advancePermanentDeleteSerials/A').set({projectId,next:11,released:[]});
 await db.doc('advancePermanentDeleteSerials/EMP').set({projectId,next:21,released:[]});
 const adapter=createEmulatorDeletionAdapter({db,auth,projectId,ownerUid,timestamp:()=>FieldValue.serverTimestamp()});
 const worker=createWorker(adapter,{executionEnabled:true}),request={projectId,role:'Admin',id:'A1',cascadeChildren:false};
 const preview=await worker.inspect(request,token);assert.deepEqual(preview.blockers,[]);
 const result=await worker.execute({...request,confirmation:'DELETE A1',fingerprint:preview.fingerprint},token);
 assert.equal(result.status,'verified-deleted');
 assert.ok(!(await db.doc('advanceSparkAccounts/A1').get()).exists);
 assert.ok(!(await db.doc('advanceSparkRoutes/A1').get()).exists);
 assert.ok(!(await db.doc('advanceStaffPayroll/2023/months/A1_2023-01').get()).exists);
 assert.ok(!(await chunk.get()).exists);
 for(const ref of obsolete)assert.ok(!(await ref.get()).exists);
 assert.ok((await db.doc('advanceSparkAccounts/A10').get()).exists);
 assert.deepEqual((await db.doc('advanceStaffRegistry/identity').get()).data().ids,{O1:'EMP1',A10:'EMP20'});
 assert.equal((await db.doc('advancePermanentDeleteControl/state').get()).data().epoch,2);
 assert.equal((await db.doc('advancePermanentDeleteEpoch/state').get()).data().epoch,2);
 await assert.rejects(auth.getUser(oldUid),e=>e.code==='auth/user-not-found');
 const reserve=await createFenceStore({db,projectId,ownerUid,atomicStamp:true}).reserve('A',[]);
 assert.equal(reserve,'A1');
 const fresh=await auth.createUser({email:alias,password:'DifferentSynthetic42!'});
 assert.notEqual(fresh.uid,oldUid);
 // Additional role scenarios on the same disposable school, with complete
 // synthetic fixtures and distinct generations.
 async function seedRole(id,role,uid){
  const email='synthetic-'+id.toLowerCase()+'@'+projectId+'.firebaseapp.com';
  const u=await auth.createUser({uid,email,password});
  await db.doc('advanceSparkAccounts/'+id).set({id,uid:u.uid,alias:email,status:'active'});
  await db.doc('advanceSparkRoutes/'+id).set({alias:email});
  return u.uid;
 }
 async function replaceWorkspace(next){
  const current=await root.get();await root.set({snapshot:JSON.stringify(next),revision:current.data().revision+1});
 }
 async function executeSynthetic(role,id,cascadeChildren=false){
  const req={projectId,role,id,cascadeChildren},p=await worker.inspect(req,token);
  assert.deepEqual(p.blockers,[],role+' '+id+' preview blockers');
  const result=await worker.execute({...req,confirmation:'DELETE '+id,fingerprint:p.fingerprint},token);
  assert.equal(result.status,'verified-deleted');
 }
 const now=JSON.parse((await root.get()).data().snapshot);
 now.employeeDirectory.records.T1={role:'Teacher',employeeId:'EMP3'};
 now.employeeDirectory.records.E1={role:'Employee',employeeId:'EMP4'};
 now.employeeDirectory.records.E2={role:'Employee',employeeId:'EMP5'};
 now.academic.familyRegistry.parents={AC1:{name:'Synthetic Parent'},AC2:{name:'Unrelated parent'}};
 now.academic.familyRegistry.students={ST1:{account:'AC1'},ST2:{account:'AC1'},ST3:{account:'AC2'},ST4:{account:'AC2'}};
 for(const year of [2023,2026]){
  const session={
   id:String(year),
   familyAccounts:{AC1:{feeLedgerMonths:{January:{paid:100}}},AC2:{feeLedgerMonths:{January:{paid:500}}}},
   familyEnrollments:{ST1:{account:'AC1'},ST2:{account:'AC1'},ST3:{account:'AC2'},ST4:{account:'AC2'}},
   yearResults:{ST1:{exam:5},ST2:{exam:6},ST4:{exam:10}},
   fridayExamResults:{[year+'-01-09']:{ST1:8,ST2:9,ST4:10}},
   tossAttendance:{student:{ST1:{present:1},ST2:{present:1},ST4:{present:2}}}
  };
  if(year===2023)now.academic.archivedSessions=[{...now.academic.sessions[0],...session}];
  else now.academic.sessions=[session];
 }
 await replaceWorkspace(now);
 const currentRegistry=db.doc('advanceStaffRegistry/identity');
 await currentRegistry.update({'ids.T1':'EMP3','ids.E1':'EMP4','ids.E2':'EMP5',nextRole:{A:11,T:2,E:3},revision:3});
 for(const [prefix,next] of [['T',2],['E',3],['AC',3],['ST',5],['TV',2],['PV',2],['AV',2],['V',2]])
  await db.doc('advancePermanentDeleteSerials/'+prefix).set({projectId,next,released:[]});
 for(const [id,role] of [['T1','Teacher'],['E1','Employee'],['E2','Employee'],['AC1-F','Parent'],['AC1-M','Parent'],['ST1','Student'],['ST2','Student'],['ST3','Student']])
  await seedRole(id,role,'synthetic-'+id.toLowerCase());
 await executeSynthetic('Teacher','T1');
 await executeSynthetic('Employee','EMP4');
 await executeSynthetic('Worker','E2');
 await executeSynthetic('Student','ST3');
 const parentRequest={projectId,role:'Parent',id:'AC1',cascadeChildren:true};
 const signIn=(email,password)=>fetch('http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
 const priorParentEmail='synthetic-ac1-f@'+projectId+'.firebaseapp.com';
 const priorParent=await signIn(priorParentEmail,password);
 assert.ok(priorParent.ok);
 const parentToken=(await priorParent.json()).idToken;
 await assert.rejects(worker.inspect(parentRequest,parentToken),/Actual project Owner authentication required/);
 await assert.rejects(worker.inspect({...parentRequest,cascadeChildren:false},token),/Explicit child-deletion confirmation/);
 const parentPreview=await worker.inspect(parentRequest,token);
 assert.deepEqual(parentPreview.blockers,[]);
 assert.equal(parentPreview.childCount,2);
 assert.equal(parentPreview.affectedSessions,2);
 await assert.rejects(worker.execute({...parentRequest,confirmation:'DELETE AC1',fingerprint:parentPreview.fingerprint},parentToken),/Actual project Owner authentication required/);
 const parentResult=await worker.execute({...parentRequest,confirmation:'DELETE AC1',fingerprint:parentPreview.fingerprint},token);
 assert.equal(parentResult.status,'verified-deleted');
 const remain=JSON.parse((await root.get()).data().snapshot);
 assert.ok(remain.academic.familyRegistry.parents.AC2);assert.ok(remain.academic.familyRegistry.students.ST4);
 assert.ok(!remain.academic.familyRegistry.parents.AC1);assert.ok(!remain.academic.familyRegistry.students.ST1);
 assert.ok(!remain.academic.familyRegistry.students.ST2);
 for(const session of [...remain.academic.sessions,...remain.academic.archivedSessions]){
  assert.equal(session.familyAccounts.AC1,undefined);
  assert.equal(session.familyAccounts.AC2.feeLedgerMonths.January.paid,500);
  for(const map of [session.familyEnrollments,session.yearResults,Object.values(session.fridayExamResults)[0],session.tossAttendance.student]){
   assert.equal(map.ST1,undefined);
   assert.equal(map.ST2,undefined);
   assert.ok(map.ST4);
  }
 }
 for(const id of ['AC1-F','AC1-M','ST1','ST2']){
  await assert.rejects(auth.getUser('synthetic-'+id.toLowerCase()),e=>e.code==='auth/user-not-found');
  assert.ok(!(await db.doc('advanceSparkAccounts/'+id).get()).exists);
  assert.ok(!(await db.doc('advanceSparkRoutes/'+id).get()).exists);
 }
 const familySerials=await createFenceStore({db,projectId,ownerUid,atomicStamp:true}).reserveMany({
  reservationId:randomUUID(),
  prefixes:['AC','ST','ST'],
  occupied:['AC2','ST4']
 });
 assert.deepEqual(familySerials.ids,['AC1','ST1','ST2']);
 const replacementPassword='DifferentSynthetic42!';
 for(const id of ['AC1-F','ST1','ST2']){
  const oldUid='synthetic-'+id.toLowerCase();
  const email=oldUid+'@'+projectId+'.firebaseapp.com';
  const fresh=await auth.createUser({email,password:replacementPassword});
  assert.notEqual(fresh.uid,oldUid);
  assert.equal((await signIn(email,password)).ok,false);
  const freshLogin=await signIn(email,replacementPassword);
  assert.ok(freshLogin.ok);
  assert.equal((await auth.verifyIdToken((await freshLogin.json()).idToken,true)).uid,fresh.uid);
  await db.doc('advanceSparkAccounts/'+id).set({id,uid:fresh.uid,alias:email,status:'active'});
 }
 remain.academic.familyRegistry.parents.AC1={name:'Replacement family'};
 for(const id of ['ST1','ST2'])remain.academic.familyRegistry.students[id]={account:'AC1',name:'Replacement student'};
 await replaceWorkspace(remain);
 console.log('PASS: Master synthetic AC1 and both children were purged across 2023 and 2026 with attendance, Friday tests, fees, exams, Auth and routes. AC1, ST1 and ST2 reissued together; fresh login UIDs created under the same aliases.');

 for(const id of ['TV1','PV1','AV1','V1']){
  const uid='synthetic-'+id.toLowerCase(),email=uid+'@'+projectId+'.firebaseapp.com';
  await auth.createUser({uid,email,password});
  await db.doc('advanceVisitorProfiles/'+id.toLowerCase()).set({id:id.toLowerCase(),uid,alias:email});
  await db.doc('advanceVisitorLogins/'+id.toLowerCase()).set({alias:email});
  await db.doc('advanceVisitorUids/'+uid).set({id:id.toLowerCase()});
  await executeSynthetic(id.startsWith('TV')?'Visitor Teacher':id.startsWith('V')?'Visitor':'Visitor Parent',id);
  await assert.rejects(auth.getUser(uid),e=>e.code==='auth/user-not-found');
 }
 console.log('PASS: integrated teacher, employee, worker, individual student, parent cascade, TV/PV/AV/V visitor deletion across synthetic role identities.');
 console.log('PASS: integrated real local Firebase worker from Owner preview through verified purge, old UID and obsolete workspace removal, unrelated A10 preserved, serial A1 reused with new UID.');
}finally{await deleteApp(app)}
