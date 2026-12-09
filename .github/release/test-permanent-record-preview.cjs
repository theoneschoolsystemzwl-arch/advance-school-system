'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {inventory,normalize}=require('./advance-permanent-record-preview.js');
const state={academic:{familyRegistry:{parents:{AC1:{name:'Family A'},AC10:{name:'Family B'}},students:{ST1:{name:'Child 1',account:'AC1'},ST2:{name:'Child 2',account:'AC1'},ST10:{account:'AC10'}}},sessions:[{id:'2026',familyAccounts:{AC1:{number:'AC1'},AC10:{number:'AC10'}},familyEnrollments:{ST1:{account:'AC1'},ST10:{account:'AC10'}}}],archivedSessions:[{id:'2023',familyEnrollments:{ST3:{account:'AC1'},ST99:{account:'AC10'}},attendance:{ST1:{present:true}}}]},employeeDirectory:{records:{A1:{name:'Admin A',employeeId:'EMP2'},T1:{name:'Teacher T',employeeId:'EMP3'},E1:{name:'Worker',employeeId:'EMP4'}}},users:[{id:'A1',name:'Admin A'},{id:'A10',name:'Other'}],notes:'AC1 A1 ST1 not an identity field'};
const before=JSON.stringify(state);
const p=inventory(state,'ac1');assert.deepEqual(p.linkedIds,['AC1','ST1','ST2','ST3']);assert.deepEqual(p.affected.map(s=>s.id),['2026','2023']);
assert.deepEqual(p.authIds,['AC1','AC1-F','AC1-M','ST1','ST2','ST3']);
assert.ok(p.occurrences.length>3);assert(!p.occurrences.some(r=>r.path.includes('AC10')||r.path.includes('ST10')||r.path.includes('notes')));
assert.deepEqual(inventory(state,'ST1').linkedIds,['ST1']);assert(!inventory(state,'ST1').authIds.includes('AC1'));
for(const [id,expected] of [['A1',['A1','EMP2']],['EMP3',['EMP3','T1']],['E1',['E1','EMP4']],['TV1',['TV1']],['PV1',['PV1']],['AV1',['AV1']]]) assert.deepEqual(inventory(state,id).linkedIds,expected);
for(const id of ['EMP1','O1','AC0','ST1/unsafe','A1 A2','TV01'])assert.throws(()=>normalize(id));
assert.throws(()=>inventory(state,'A2',{A2:'EMP1'}));assert.equal(JSON.stringify(state),before);
assert.equal(p.complete,false);
if(process.argv[2])for(const name of ['advance-permanent-record-preview.js','advance-permanent-record-panel.js','app.js']){
 const r=require('child_process').spawnSync(process.execPath,['--check',path.join(process.argv[2],name)]);assert.equal(r.status,0,r.stderr.toString());
}
console.log('PASS exact ID preview, all session history, family cascade discovery, sibling isolation, staff mapping, primary Owner protection and no writes.');
