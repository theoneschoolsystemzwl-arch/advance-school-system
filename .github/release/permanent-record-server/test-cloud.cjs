'use strict';
const assert=require('node:assert/strict');
const {planCloudDocuments,resolveAuthIdentities,inspectHistoricalAuth,revokeAndDeleteAuth}=require('./cloud-plan.cjs');
const doc=(path,data={})=>({path,data});
const docs=[
 doc('advanceSparkAccounts/A1',{uid:'old-admin',alias:'synthetic1@example.invalid'}),
 doc('advanceSparkRoutes/A1',{alias:'synthetic1@example.invalid'}),
 doc('advanceRoleAuthority/A1'),doc('advanceAdminBindings/old-admin',{id:'A1'}),
 doc('advanceSparkAccounts/A10',{uid:'other-admin',alias:'synthetic10@example.invalid'}),
 doc('advanceSparkRoutes/A10',{alias:'synthetic10@example.invalid'}),
 doc('advanceClassGrants/A1/classes/c1',{roleId:'A1'}),
 doc('advanceStaffPayroll/2023/months/A1_2023-01',{staffId:'A1',month:'2023-01'}),
 doc('advanceStaffPayroll/2026/months/A10_2026-01',{staffId:'A10',month:'2026-01'}),
 doc('advanceAnnualIncentive/EMP2/months/2023-01'),doc('advanceEmploymentPrivate/EMP2/records/r1'),
 doc('advanceVisitorProfiles/tv1',{uid:'v1',alias:'visitor1@example.invalid'}),doc('advanceVisitorLogins/tv1',{alias:'visitor1@example.invalid'}),
 doc('advanceVisitorProfiles/tv1/messages/message1'),doc('advanceVisitorUids/v1',{id:'tv1'})
];
const state={linkedIds:['A1','EMP2'],authIds:['A1']};
const p=planCloudDocuments(docs,state,'owner');
assert.deepEqual(p.blockers,[]);assert(p.paths.includes('advanceStaffPayroll/2023/months/A1_2023-01'));assert(p.paths.includes('advanceAnnualIncentive/EMP2/months/2023-01'));assert(!p.paths.some(x=>x.includes('A10')));
assert.equal(p.identities.length,1);assert.equal(p.identities[0].uid,'old-admin');
const v=planCloudDocuments(docs,{linkedIds:['TV1'],authIds:['tv1']},'owner');
assert.deepEqual(v.blockers,[]);assert(v.paths.includes('advanceVisitorProfiles/tv1/messages/message1'));assert(v.paths.includes('advanceVisitorUids/v1'));
const duplicate=planCloudDocuments([...docs,doc('advanceSparkAccounts/T7',{uid:'old-admin',alias:'other@example.invalid'})],state,'owner');
assert(duplicate.blockers.some(x=>x.includes('assigned to another account')));
const unknown=planCloudDocuments([...docs,doc('advanceFamilyDashboards/AC5',{payload:JSON.stringify({kids:[{id:'ST1'}]})})],{linkedIds:['ST1'],authIds:['ST1']},'owner');
assert(unknown.blockers.some(s=>s.includes('advanceFamilyDashboards/AC5')));assert(!unknown.paths.includes('advanceFamilyDashboards/AC5'));
const mismatch=planCloudDocuments([...docs,doc('advanceStaffPayroll/2026/months/A10_2026-02',{staffId:'A1',month:'2026-02'})],state,'owner');assert(mismatch.blockers.some(x=>x.includes('mismatch')));
(async()=>{
 const users=new Map([['old-admin',{uid:'old-admin',email:'synthetic1@example.invalid'}],['other-admin',{uid:'other-admin',email:'synthetic10@example.invalid'}]]);
 const miss=()=>Object.assign(Error('not found'),{code:'auth/user-not-found'});
 const calls=[];
 const auth={
  getUser:async uid=>{if(!users.has(uid))throw miss();return users.get(uid)},
  getUserByEmail:async email=>{const u=[...users.values()].find(u=>u.email===email);if(!u)throw miss();return u},
  updateUser:async(uid,patch)=>{assert(users.has(uid));calls.push('disable:'+uid);users.set(uid,{...users.get(uid),...patch})},
  revokeRefreshTokens:async uid=>calls.push('revoke:'+uid),
  deleteUser:async uid=>{calls.push('delete:'+uid);users.delete(uid)}
 };
 const history=planCloudDocuments([...docs,doc('advanceAdminBindings/retired-admin',{id:'A1'}),doc('advanceTeacherBindings/retired-admin',{id:'T7'})],state,'owner');
 assert.deepEqual(history.historical,[{uid:'retired-admin',sources:['advanceAdminBindings/retired-admin']}]);
 assert(history.blockers.some(x=>x.includes('Conflicting historical UID binding')));
 users.set('retired-admin',{uid:'retired-admin',email:'retired@example.invalid'});
 assert.deepEqual(await inspectHistoricalAuth(auth,[...history.historical,{uid:'gone',sources:[]}],'owner'),{active:1,missing:1});
 await assert.rejects(inspectHistoricalAuth(auth,[{uid:'owner'}],'owner'));
 const proof=await resolveAuthIdentities(auth,p.identities,'owner');
 assert.deepEqual(proof,[{uid:'old-admin',alias:'synthetic1@example.invalid'}]);
 await assert.rejects(resolveAuthIdentities(auth,[{uid:'other-admin',alias:'synthetic1@example.invalid'}],'owner'));
 await assert.rejects(revokeAndDeleteAuth(auth,proof,new Set(['old-admin'])));
 await assert.rejects(revokeAndDeleteAuth(auth,[...proof,{uid:'owner',alias:'owner@example.invalid'}],new Set(['owner'])));
 await assert.rejects(revokeAndDeleteAuth(auth,[...proof,{uid:'other-admin',alias:'wrong@example.invalid'}],new Set(['owner'])));
 assert.deepEqual(calls,[]);assert(users.has('old-admin'));
 await revokeAndDeleteAuth(auth,proof,new Set(['owner','active-actor']));
 assert.deepEqual(calls,['disable:old-admin','revoke:old-admin','delete:old-admin']);assert(users.has('other-admin'));
 assert.deepEqual(await resolveAuthIdentities(auth,p.identities,'owner'),[]);
 console.log('PASS cloud ownership classification, payroll across years, visitor subtree, unresolved shared projection, verified Auth identity and protected accounts.');
})().catch(e=>{console.error(e);process.exitCode=1});
