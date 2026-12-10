'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { employeeAliasPlan, canResolveEmployee } = require('./employee-login.cjs');

function fixture() {
  const projectId='demo-advance-spark', roleId='T1', employeeId='EMP2',
    alias='school-'+'a'.repeat(48)+'@'+projectId+'.firebaseapp.com';
  const registry={ids:{O1:'EMP1',T1:employeeId,A1:'EMP3'}};
  const account={id:roleId,role:'Teacher',uid:'teacher-uid',status:'active',alias};
  return { employeeId,roleId,registry,account,projectId };
}
test('public route does not reveal role, name or UID; binding is private',()=>{
 const x=fixture(), plan=employeeAliasPlan(x);
 assert.deepEqual(Object.keys(plan.publicRoute),['alias']);
 assert.deepEqual(plan.privateBinding,{roleId:x.roleId,alias:x.account.alias});
});
test('Owner, mismatched aliases, invalid role and duplicate EMP numbers are rejected',()=>{
 const x=fixture();
 for(const changed of [{employeeId:'EMP1'}, {roleId:'O1'}, {projectId:'different-project'},
   {registry:{ids:{T1:'EMP2',A1:'EMP2'}}}, {account:{...x.account,role:'Admin'}},
   {account:{...x.account,status:'deleted'}}]) assert.throws(()=>employeeAliasPlan({...x,...changed}),/review/);
});
test('active employee login is bound to the actual Firebase UID, role and email',()=>{
 const x=fixture(), p=employeeAliasPlan(x), request={...x,route:p.publicRoute,binding:p.privateBinding,user:{uid:x.account.uid,email:x.account.alias}};
 assert.equal(canResolveEmployee(request),true);
 assert.equal(canResolveEmployee({...request,user:{...request.user,uid:'another-uid'}}),false);
 assert.equal(canResolveEmployee({...request,account:{...request.account,status:'blocked'}}),false);
 assert.equal(canResolveEmployee({...request,account:{...request.account,alias:'different'}}),false);
 assert.equal(canResolveEmployee({...request,registry:{ids:{T1:'EMP3'}}}),false);
});
test('pending activation requires exact secret-derived email and expiry; no UID reuse',()=>{
 const x=fixture(), p=employeeAliasPlan(x), request={...x,route:p.publicRoute,binding:p.privateBinding,user:{uid:'new-uid',email:x.account.alias},now:1000,
 account:{...x.account,uid:'',status:'pending',expiresAt:1001}};
 assert.equal(canResolveEmployee(request),true);
 assert.equal(canResolveEmployee({...request,now:1001}),false);
 assert.equal(canResolveEmployee({...request,user:{...request.user,email:'guessed@example.test'}}),false);
 assert.equal(canResolveEmployee({...request,account:{...request.account,uid:'retired-uid'}}),false);
});
