'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const src=fs.readFileSync(process.env.TOSS_SPARK_STAGED_BOOTSTRAP||__dirname+'/stage/bootstrap.js','utf8');
const start=src.indexOf('function advanceStaffIdentityState('),end=src.indexOf('async function advanceStaffIdentity(');
const allocate=vm.runInNewContext(src.slice(start,end)+'\nadvanceStaffIdentityState');
test('retired role keys never allocate a new EMP and normal allocation preserves transfer metadata',()=>{
 const prior={ids:{O1:'EMP1',A2:'EMP2'},nextEmp:3,nextRole:{A:3,T:2,E:1},revision:4,retiredIds:{T1:'EMP2'},lastTransfer:{from:'T1',to:'A2',emp:'EMP2',revision:4}};
 const historic=[{id:'T1'},{id:'A2'}];
 const next=JSON.parse(JSON.stringify(allocate(prior,historic,['T1','A2'],'Teacher',null)));
 assert.equal(next.id,'T2');assert.equal(next.employeeId,'EMP3');
 assert.deepEqual(next.next.ids,{O1:'EMP1',A2:'EMP2',T2:'EMP3'});
 assert.deepEqual(next.next.retiredIds,prior.retiredIds);
 assert.deepEqual(next.next.lastTransfer,prior.lastTransfer);
 assert.throws(()=>allocate(prior,historic,['T1','A2'],null,'T1'),/Retired role/);
});
