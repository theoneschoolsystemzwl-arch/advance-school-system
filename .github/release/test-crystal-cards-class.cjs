const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=process.argv[2],role=fs.readFileSync(path.join(root,'role-accounts.js'),'utf8'),employee=fs.readFileSync(path.join(root,'employee.js'),'utf8'),css=fs.readFileSync(path.join(root,'compact.css'),'utf8');
const start=role.indexOf('const panelClassModules='),end=role.indexOf('async function publishPanelGrant',start);
const c={};vm.createContext(c);vm.runInContext(role.slice(start,end)+';globalThis.helpers={agreementClasses,agreementSelection,agreementCanPublish}',c);
const {agreementClasses,agreementSelection,agreementCanPublish}=c.helpers;
const source={id:'S',classes:[{id:'A'},{id:'B'},{id:'C',active:false}]},r={id:'T1',role:'Teacher',assignedClasses:['B','C','D'],classAssignmentSessionId:'S'};
assert.deepStrictEqual(Array.from(agreementClasses(r,source),c=>c.id),['B']);
assert.equal(agreementClasses({...r,appointmentDuty:'Coordinator'},source).length,0);
assert.equal(agreementClasses({...r,employmentStatus:'Leave'},source).length,0);
assert.equal(agreementClasses({...r,classAssignmentSessionId:'past'},source).length,0);
assert(agreementCanPublish(r,null));assert(!agreementCanPublish(r,{enabled:false,revision:'x'}));assert(agreementCanPublish({...r,classAssignmentRevision:'x'},{enabled:false,revision:'x'}));assert(!agreementCanPublish({...r,classAssignmentRevision:'x'},{enabled:true,revision:'x'}));
(async()=>{
 let selection=await agreementSelection({},null,r,source,null);assert.deepStrictEqual(Object.keys(selection),['B']);assert.equal(selection.B.length,6);
 selection=await agreementSelection({},null,{...r,classPanelSessionId:'S',classPanelSelection:{B:['exams'],A:['diary']}},source,null);assert.equal(selection.B.join(','),'exams');assert(!('A' in selection));
 assert(role.includes('for(const c of agreementClasses(r,source))'));assert(!role.includes('r.assignedClasses=Object.keys(selection)'));assert(role.includes('next.classAssignmentRevision=revision'));assert(employee.includes('entry.classAssignmentSessionId=teacherSession.id'));
 assert(css.includes('Original vector-style crystal cards'));assert(!css.includes('--toss-card-art:url('));
 console.log('Agreement class filters, session isolation, revocation revision and card style checks passed');
})().catch(e=>{console.error(e);process.exit(1)});
