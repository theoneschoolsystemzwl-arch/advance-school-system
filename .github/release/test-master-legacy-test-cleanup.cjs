'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(process.argv[2],'utf8');
const extract=source.split('// BEGIN MASTER LEGACY TEST CLEANUP')[1]?.split('// END MASTER LEGACY TEST CLEANUP')[0];
assert.ok(extract,'actual generated cleanup marker missing');
const build=vm.runInNewContext(extract+'\n;buildMasterTestCleanup');
const ids={A1:'EMP2',A2:'EMP3',A3:'EMP4',T1:'EMP5',T2:'EMP6',O1:'EMP1'};
const records=Object.fromEntries(Object.entries(ids).map(([id,employeeId])=>[id,{id,employeeId,role:id==='O1'?'Owner':id[0]==='A'?'Admin':'Teacher',name:'Synthetic '+id}]));
const payload={school:{name:'Synthetic school',theme:'keep'},users:[],academic:{sessions:[]},employeeDirectory:{records,next:{Admin:4,Teacher:3},accepted:{}},publicPageConfig:{slides:['keep']}};
const rec={projectId:'advance-school-system-zwl-2026',revision:422,ownerUid:'synthetic-owner',snapshot:JSON.stringify(payload)};
const result=JSON.parse(build(rec).snapshot);
const expected=JSON.parse(rec.snapshot);for(const id of ['A1','A2','A3','T1','T2'])delete expected.employeeDirectory.records[id];
assert.deepEqual(result,expected);
assert.throws(()=>build({...rec,revision:423}));
assert.throws(()=>build({...rec,projectId:'school-17'}));
for(const tweak of [x=>x.employeeDirectory.records.A1.identityKey='new-incarnation',x=>x.employeeDirectory.records.O1.employeeId='EMP9',x=>x.users.push({id:'new'}),x=>x.academic.sessions.push({id:'real-session'}),x=>x.extra={A1:'related'},x=>delete x.employeeDirectory.records.A1]){
 const changed=JSON.parse(rec.snapshot);tweak(changed);assert.throws(()=>build({...rec,snapshot:JSON.stringify(changed)}));
}
console.log('Master revision-bound five-profile cleanup: exact targets, preserved settings and Owner, stale/wrong project and residual references rejected.');
