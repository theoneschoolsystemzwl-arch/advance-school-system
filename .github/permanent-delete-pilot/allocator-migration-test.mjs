import test from 'node:test';
import assert from 'node:assert/strict';
import {stageAllocatorMigration} from './allocator-migration.mjs';
const data={
 projectId:'toss-school-seventeen',
 workspace:{academic:{familyRegistry:{nextAccount:6,nextAdmission:2,parents:{AC1:{}},students:{ST1:{}}},sessions:[],archivedSessions:[{familyAccounts:{AC14:{}},familyEnrollments:{ST99:{}}}]},employeeDirectory:{records:{A2:{employeeId:'EMP5'}}}},
 registry:{ids:{O1:'EMP1',A2:'EMP5'},nextEmp:10,nextRole:{A:4,T:1,E:1}},
 visitorCounters:{Parent:{next:4,issuedId:'pv4'}},accountIds:['A1','AC3-F','T12'],visitorIds:['pv5','tv7'],extraHistoricalIds:['A16']
};
test('initial migration retains all historic tombstones and high-water marks, never releases gaps',()=>{
 const r=stageAllocatorMigration(data);
 assert.equal(r.pools.A.next,17);assert.equal(r.pools.EMP.next,10);
 assert.equal(r.pools.AC.next,15);assert.equal(r.pools.ST.next,100);
 assert.equal(r.pools.PV.next,6);assert.equal(r.pools.TV.next,8);
 assert.ok(Object.values(r.pools).every(x=>x.released.length===0));
 assert.ok(r.occupied.includes('A1'));
});
test('unknown historical ID, wrong school, bad counter and missing inventory block migration',()=>{
 for(const d of [{...data,extraHistoricalIds:['ambiguous-id']},{...data,projectId:'other'},{...data,visitorCounters:{Parent:{next:4,issuedId:'tv4'}}},{...data,registry:null}])assert.throws(()=>stageAllocatorMigration(d));
});
