'use strict';
const assert=require('node:assert/strict');
const {createDeletionCoordinator}=require('./deletion-coordinator.cjs');
const {createHash}=require('node:crypto');
const {PATH}=require('./maintenance-fence.cjs');
const {COLLECTION}=require('./record-reservations.cjs');
const projectId='school-synthetic',ownerUid='owner-synthetic',root='advanceOwnerWorkspace/'+ownerUid;
function academicYear(id){
 return {
  id,
  familyAccounts:{AC1:{feeLedgerPayments:[{amount:500}]},AC10:{feeLedgerPayments:[{amount:250}]}},
  familyEnrollments:{ST1:{account:'AC1'},ST2:{account:'AC1'},ST10:{account:'AC10'}},
  yearResults:{ST1:[51],ST2:[52],ST10:[60]},
  fridayExamResults:{[id+'-01-06']:{ST1:[15],ST2:[16],ST10:[20]}},
  tossAttendance:{student:{ST1:{present:3},ST2:{present:4},ST10:{present:5}}}
 };
}
const initial={academic:{
 familyRegistry:{
  parents:{AC1:{name:'Delete'},AC10:{name:'Keep'}},
  students:{ST1:{account:'AC1'},ST2:{account:'AC1'},ST10:{account:'AC10'}}
 },
 sessions:[academicYear('2026')],
 archivedSessions:[academicYear('2023')]
}};
const snapshot=JSON.stringify(initial),workspaceHash=createHash('sha256').update(snapshot).digest('hex');
function harness(){
 const rows=new Map([[root,{data:{snapshot,revision:1}}],[PATH,{data:{projectId,ownerUid,phase:'idle',epoch:0,operation:null}}],['advanceSparkAccounts/AC1',{data:{uid:'family1',alias:'family1@example.invalid'},version:{seconds:10,nanoseconds:0}}],['advanceSparkAccounts/AC10',{data:{uid:'family10',alias:'family10@example.invalid'},version:{seconds:10,nanoseconds:0}}],[root+'/chunks/g'+'f'.repeat(32)+'-0',{data:{content:'obsolete'}}]]);
 const users=new Map([['family1',{uid:'family1',email:'family1@example.invalid'}],['family10',{uid:'family10',email:'family10@example.invalid'}]]),operations=new Map();
 const read=p=>({exists:rows.has(p),data:()=>structuredClone(rows.get(p)?.data),updateTime:rows.get(p)?.version});
 const direct=(prefix,depth)=>[...new Set([...rows.keys()].filter(p=>p.startsWith(prefix+'/')).map(p=>p.split('/').slice(0,depth).join('/')))];
 const col=p=>({listDocuments:async()=>direct(p,p.split('/').length+1).map(ref)});
 const ref=path=>({path,id:path.split('/').at(-1),get:async()=>read(path),collection:name=>col(path+'/'+name),listCollections:async()=>direct(path,path.split('/').length+1).map(col)});
 const db={projectId,doc:ref,runTransaction:async fn=>{
  const writes=[];let written=false;
  const run=await fn({get:async r=>{assert(!written);return read(r.path)},set:(r,d)=>{written=true;writes.push([r.path,d])},create:(r,d)=>{written=true;assert(!rows.has(r.path));writes.push([r.path,d])},update:(r,d)=>{written=true;writes.push([r.path,{...rows.get(r.path).data,...d}])},delete:r=>{written=true;writes.push([r.path,null])}});
  for(const [p,d] of writes){if(d===null)rows.delete(p);else rows.set(p,{data:d})}return run;
 }};
 const auth={getUser:async uid=>{if(!users.has(uid))throw Object.assign(Error('missing'),{code:'auth/user-not-found'});return users.get(uid)},updateUser:async(uid,d)=>Object.assign(users.get(uid),d),revokeRefreshTokens:async()=>{},deleteUser:async uid=>users.delete(uid)};
 let enabled=false,verification=true;
 const plan=async(school,id)=>({projectId:school,ownerUid,id,linkedIds:['AC1','ST1','ST2'],uids:['family1'],revision:1,workspaceHash,workspaceChanged:true,authIdentities:[{uid:'family1',alias:'family1@example.invalid'}],cloudRecords:[{path:'advanceSparkAccounts/AC1',version:'10:0'}],storageObjects:[],complete:true,exists:true,blockers:[],counts:{sessions:2}});
 const server=createDeletionCoordinator({db,auth,projectId,ownerUid,authorize:async token=>({projectId,uid:token==='owner'?ownerUid:'other-user',id:token==='owner'?'O1':'A2',role:token==='admin'?'Admin':'Owner'}),plan,certifyDeployment:async()=>enabled,verifyAbsent:async()=>({auth:!users.has('family1'),records:!rows.has('advanceSparkAccounts/AC1'),chunks:!rows.has(root+'/chunks/g'+'f'.repeat(32)+'-0'),storage:verification,generation:true}),deleteStorage:async()=>{},serverTimestamp:()=>1,journal:{put:async(id,p)=>operations.set(id,p),remove:async id=>operations.delete(id)},secret:'test-secret-'.repeat(4)});
 return {server,rows,users,operations,enable:()=>enabled=true,denyVerification:()=>verification=false};
}
(async()=>{
 const h=harness();assert.equal((await h.server.preview('owner','AC1')).ready,false);h.enable();
 let p=await h.server.preview('owner','AC1');assert(p.ready);
 await assert.rejects(h.server.execute('owner',{confirmation:p.confirmation,typedId:'AC10'}),/exact ID/);
 for(const token of ['other','admin']){
  await assert.rejects(h.server.preview(token,'AC1'),/Verified Owner authority required/);
  await assert.rejects(h.server.execute(token,{confirmation:p.confirmation,typedId:'AC1'}),/Verified Owner authority required/);
 }
 assert.equal(h.rows.get(PATH).data.phase,'idle');
 assert(h.users.has('family1'));
 assert.equal(h.operations.size,0);
 const result=await h.server.execute('owner',{confirmation:p.confirmation,typedId:'AC1'});
 assert.deepEqual(result,{status:'complete',id:'AC1',released:['AC1','ST1','ST2']});
 assert(h.users.has('family10'));assert(!h.users.has('family1'));assert(h.rows.has('advanceSparkAccounts/AC10'));
 const final=JSON.parse(h.rows.get(root).data.snapshot);
 assert.deepEqual(Object.keys(final.academic.familyRegistry.parents),['AC10']);
 assert.deepEqual(Object.keys(final.academic.familyRegistry.students),['ST10']);
 for(const year of [...final.academic.sessions,...final.academic.archivedSessions]){
  assert.deepEqual(year.familyAccounts,{AC10:{feeLedgerPayments:[{amount:250}]}});
  assert.deepEqual(year.familyEnrollments,{ST10:{account:'AC10'}});
  assert.deepEqual(year.yearResults,{ST10:[60]});
  assert.deepEqual(year.fridayExamResults,{[year.id+'-01-06']:{ST10:[20]}});
  assert.deepEqual(year.tossAttendance.student,{ST10:{present:5}});
 }
 assert.equal(h.rows.get(COLLECTION+'/ST2').data.status,'free');
 assert.equal(h.rows.get(COLLECTION+'/AC1').data.status,'free');assert.equal(h.rows.get(COLLECTION+'/ST1').data.status,'free');assert.equal(h.rows.get(PATH).data.phase,'idle');assert.equal(h.operations.size,0);
 const broken=harness();broken.enable();broken.denyVerification();p=await broken.server.preview('owner','AC1');
 await assert.rejects(broken.server.execute('owner',{confirmation:p.confirmation,typedId:'AC1'}),/Cleanup incomplete/);
 assert.equal(broken.rows.get(PATH).data.phase,'recovery');assert.equal(broken.rows.get(COLLECTION+'/AC1').data.status,'reserved');assert.equal(broken.rows.get(COLLECTION+'/ST2').data.status,'reserved');assert.equal(broken.operations.size,1);
 console.log('PASS integrated Owner confirmation, exclusive lock, historical workspace, Auth deletion, cloud deletion, chunk purge, proof-bound number release, and failed operation recovery reservation.');
})().catch(e=>{console.error(e);process.exitCode=1});
