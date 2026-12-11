'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const plan=vm.runInNewContext(fs.readFileSync(__dirname+'/employee-role-workspace.js','utf8')+'\nemployeeRoleWorkspace');
const convert=v=>JSON.parse(JSON.stringify(v));
const original={T1:{id:'T1',employeeId:'EMP2',role:'Teacher',name:'Synthetic Staff',status:'Agreement saved',attendance:{'2026-01-01':{in:'08:00'}},agreementHistory:[{pay:100}],permissions:{'25':'write'},secret:'legacy record'},O1:{id:'O1',employeeId:'EMP1',role:'Owner'}};
const result={oldId:'T1',id:'A2',loginId:'EMP2',role:'Admin'};
test('designation reconciliation preserves all historic records and creates fresh role profile without inherited access',()=>{
 const before=JSON.stringify(original),next=convert(plan(original,result));
 assert.equal(JSON.stringify(original),before);assert.deepEqual(next.O1,original.O1);
 assert.equal(next.T1.identityRetired,true);assert.equal(next.T1.originalStatus,'Agreement saved');
 assert.deepEqual(next.T1.attendance,original.T1.attendance);assert.deepEqual(next.T1.agreementHistory,original.T1.agreementHistory);
 assert.equal(next.A2.employeeId,'EMP2');assert.equal(next.A2.role,'Admin');assert.equal(next.A2.name,'Synthetic Staff');assert.deepEqual(next.A2.permissions,{});assert.deepEqual(next.A2.attendance,{});assert.equal(next.A2.secret,undefined);
 const edited={...next,A2:{...next.A2,phone:'synthetic edit'}};
 assert.deepEqual(convert(plan(edited,result)),edited);
});
test('rejects Owner IDs, mismatched identities, conflicting target or conflicting retirement',()=>{
 assert.throws(()=>plan(original,{...result,loginId:'EMP1'}));
 assert.throws(()=>plan(original,{...result,loginId:'EMP4'}));
 assert.throws(()=>plan({...original,A2:{id:'A2',employeeId:'EMP3',role:'Admin'}},result));
 assert.throws(()=>plan({...original,T1:{...original.T1,identityRetired:true,retiredTo:'E1'}},result));
});
test('activation result is not exposed after workspace save failure; reconciliation retry is idempotent',async()=>{
 const reconcile=vm.runInNewContext(fs.readFileSync(__dirname+'/employee-role-workspace.js','utf8')+'\nreconcileEmployeeDesignation');
 let state=original;
 const issued={...result,password:'FIXTURE-NOT-A-REAL-CODE'};
 await assert.rejects(reconcile(()=>state,v=>state=v,issued,async()=>{throw Error('Cloud save conflict')}),/save conflict/);
 assert.equal(state.T1.identityRetired,true);assert.equal(state.A2.id,'A2');
 const recovered=await reconcile(()=>state,v=>state=v,issued,async()=>{});
 assert.equal(recovered.loginId,'EMP2');
});
