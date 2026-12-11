'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(process.env.TOSS_MANUAL_BOOTSTRAP,'utf8'),a=source.indexOf('function advanceStaffIdentityState('),b=source.indexOf('async function advanceStaffIdentity(');
const allocate=vm.runInNewContext(source.slice(a,b)+'\nadvanceStaffIdentityState');
const state=v=>JSON.parse(JSON.stringify(v));
test('owner may skip to EMP5 then auto allocate EMP2 without using EMP1 or occupied history',()=>{
 const fresh={ids:{O1:'EMP1'},nextEmp:2,nextRole:{A:1,T:1,E:1},revision:1};
 const five=state(allocate(fresh,[],[],'Employee',null,'EMP5'));
 assert.equal(five.employeeId,'EMP5');assert.deepEqual(five.next.manualEmpVacancies,['EMP2','EMP3','EMP4']);
 const two=state(allocate(five.next,[],[],'Employee',null));
 assert.equal(two.employeeId,'EMP2');assert.deepEqual(two.next.manualEmpVacancies,['EMP3','EMP4']);
 assert.throws(()=>allocate(two.next,[],[],'Employee',null,'EMP1'),/occupied/);
 assert.throws(()=>allocate(two.next,[],[],'Employee',null,'EMP5'),/occupied/);
 assert.throws(()=>allocate({ids:{O1:'EMP1'},nextEmp:8,nextRole:{A:1,T:1,E:1}},[],[],'Employee',null,'EMP4'),/Historical/);
 const reserved={...two.next,freeEmp:{EMP7:'T5'},retiredIds:{T5:'EMP7'}};
 assert.throws(()=>allocate(reserved,[],[],'Employee',null,'EMP7'),/occupied/);
});
