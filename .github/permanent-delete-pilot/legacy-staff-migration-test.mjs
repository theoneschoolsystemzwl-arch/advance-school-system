import test from 'node:test';import assert from 'node:assert/strict';import {planLegacyStaffMigration} from './legacy-staff-migration.mjs';
const projectId='toss-school-seventeen',workspace={employeeDirectory:{records:{A1:{role:'Admin',id:'A1'},T2:{role:'Teacher',employeeId:'EMP5'},E1:{role:'Employee'},O1:{role:'Owner'}}}};
const seed={projectId,workspace,historicalIds:['EMP20','A11','T8','E9'],accountIds:['A12']};
test('legacy missing EMP maps assigned above historical high water without changing role IDs',()=>{
 const r=planLegacyStaffMigration(seed);assert.equal(r.registry.ids.O1,'EMP1');assert.equal(r.registry.ids.T2,'EMP5');assert.equal(r.registry.ids.A1,'EMP21');assert.equal(r.registry.ids.E1,'EMP22');assert.equal(r.registry.nextEmp,23);assert.deepEqual(r.registry.nextRole,{A:13,T:9,E:10});assert.equal(r.newMappingCount,2);assert.equal(workspace.employeeDirectory.records.A1.employeeId,undefined);assert.equal(r.workspace.employeeDirectory.records.A1.id,'A1');
});
test('owner is mapped even if no Owner employment record exists, without inventing a record',()=>{
 const w=structuredClone(workspace);delete w.employeeDirectory.records.O1;const r=planLegacyStaffMigration({...seed,workspace:w});assert.equal(r.registry.ids.O1,'EMP1');assert.equal(r.workspace.employeeDirectory.records.O1,undefined);
});
test('conflicting role, employee ID or existing registry refuses migration',()=>{
 for(const w of [{employeeDirectory:{records:{A1:{role:'Teacher'}}}},{employeeDirectory:{records:{A1:{role:'Admin',employeeId:'EMP1'}}}},{employeeDirectory:{records:{A1:{role:'Admin',employeeId:'EMP2'},T2:{role:'Teacher',employeeId:'EMP2'}}}}])assert.throws(()=>planLegacyStaffMigration({...seed,workspace:w}));
 assert.throws(()=>planLegacyStaffMigration({...seed,existingRegistry:{ids:{}}}));
});
