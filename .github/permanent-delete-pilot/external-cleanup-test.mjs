import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyExternalRecord} from './external-cleanup.mjs';
import {containsReference} from './firebase-inspector.mjs';
const scope={ids:['A1','EMP2'],uids:['old-uid'],aliases:['old@example.test'],ownerUid:'owner-uid'};
const run=(path,data={},s=scope)=>classifyExternalRecord({path,data,updateTime:'1:2'},s,containsReference);
test('exact identity and old UID, unrelated A10 preserved',()=>{
 assert.equal(run('advanceSparkAccounts/A1',{id:'A1',uid:'old-uid'}).action,'delete');
 assert.equal(run('advanceSparkAccounts/A10',{id:'A10'}).action,'keep');
 assert.equal(run('advanceSparkAccounts/A1',{id:'A10'}).action,'block');
 assert.equal(run('advanceSparkAccounts/A1',{uid:'new-uid'}).action,'block');
 assert.equal(run('advanceAdminBindings/old-uid',{id:'A1'}).action,'delete');
 assert.equal(run('advanceAdminBindings/old-uid',{id:'A10'}).action,'block');
 assert.equal(run('advanceAdminBindings/new-uid',{id:'A1'}).action,'block');
});
test('staff registry keeps Owner, next counters and unrelated employee',()=>{
 const a=run('advanceStaffRegistry/identity',{ids:{O1:'EMP1',A1:'EMP2',A10:'EMP20'},revision:7,nextEmp:21});
 assert.equal(a.action,'patch');assert.deepEqual(a.patch,{ids:{O1:'EMP1',A10:'EMP20'},revision:8});
 assert.equal(run('advanceStaffRegistry/identity',{ids:{O1:'EMP1',A1:'EMP20'},revision:7}).action,'block');
 assert.throws(()=>run('advanceSparkAccounts/A1',{}, {...scope,ids:['O1']}));
});
test('pay history exact scope, mismatched records block',()=>{
 for(const s of ['2023','2026'])assert.equal(run('advanceStaffPayroll/'+s+'/months/A1_2023-01',{sessionId:s,staffId:'A1',month:'2023-01'}).action,'delete');
 assert.equal(run('advanceStaffPayroll/2023/months/A10_2023-01',{sessionId:'2023',staffId:'A1',month:'2023-01'}).action,'block');
 assert.equal(run('advanceEmploymentPrivate/A1/records/agreement',{employeeId:'A1',recordKey:'agreement'}).action,'delete');
 assert.equal(run('advanceSalaryAssessments/A1/evidence/a',{}).action,'delete');
});
test('shared diary, other family conversation and unknown references blocked',()=>{
 assert.equal(run('advanceStudentDiaries/2026/classes/Play/days/day',{teacherId:'A1'}).action,'block');
 assert.equal(run('advanceFamilyMessages/AC10/messages/m',{senderId:'A1'}).action,'block');
 assert.equal(run('futureCollection/record',{payload:'{"id":"A1"}'}).action,'block');
});
test('student deletion does not delete family login, visitor counters preserved',()=>{
 const st={ids:['ST1'],uids:[],ownerUid:'owner-uid'};
 assert.equal(run('advanceFamilyDashboards/AC1',{child:'ST1'},st).action,'block');
 assert.equal(run('advanceSparkAccounts/AC1',{id:'AC1'},st).action,'keep');
 const v={...scope,ids:['PV1']};
 assert.equal(run('advanceVisitorProfiles/pv1/documents/file',{},v).action,'delete');
 assert.equal(run('advanceVisitorCounters/parent',{issuedId:'pv1'},v).action,'block');
 assert.equal(run('advanceVisitorProfiles/pv10/documents/file',{},v).action,'keep');
});

test('preview queue and allocation receipts are scoped old-identity metadata, not unknown roots',()=>{
 const s={ids:['A1','EMP2'],uids:['old-uid'],aliases:[],ownerUid:'owner',projectId:'toss-school-seventeen'};
 const id='12345678-1234-1234-1234-123456789abc';
 const check=(path,data)=>classifyExternalRecord({path,data,updateTime:'1:1'},s,containsReference).action;
 assert.equal(check('advancePermanentDeleteRequests/'+id,{id:'A1',ownerUid:'owner',projectId:s.projectId,status:'preview-running'}),'delete');
 assert.equal(check('advancePermanentDeleteRequests/'+id,{id:'A10',ownerUid:'owner',projectId:s.projectId,status:'preview-ready'}),'keep');
 assert.equal(check('advancePermanentDeleteRequests/'+id,{id:'A1',ownerUid:'other',projectId:s.projectId,status:'preview-running'}),'block');
 assert.equal(check('advancePermanentDeleteReservations/'+id,{ids:['A1','EMP2'],epoch:1,projectId:s.projectId}),'delete');
 assert.equal(check('advancePermanentDeleteWriteStamps/old-uid',{epoch:1}),'delete');
 assert.equal(check('advancePermanentDeleteOperations/'+id,{ids:['A1'],projectId:s.projectId,status:'quarantined'}),'block');
});
