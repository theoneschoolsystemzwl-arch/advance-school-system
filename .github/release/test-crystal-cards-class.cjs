const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=process.argv[2],role=fs.readFileSync(path.join(root,'role-accounts.js'),'utf8'),employee=fs.readFileSync(path.join(root,'employee.js'),'utf8'),css=fs.readFileSync(path.join(root,'compact.css'),'utf8');
const start=role.indexOf('const panelClassModules='),end=role.indexOf('// Class writes are immutable',start);
let written={};
const snap=value=>({exists:()=>!!value,data:()=>value});
const context={crypto:{randomUUID:()=> '01234567-0123-0123-0123-012345678901'},TextEncoder,window:{AdvanceClassScopeProjection:(src,c,modules)=>({classId:c.id,modules,editAcl:{}})}};
vm.createContext(context);vm.runInContext(role.slice(start,end)+';globalThis.publish=publishPanelGrant',context);
let existing=null;const f={db:{doc:(_,...keys)=>keys.join('/'),getDocFromServer:async()=>snap({role:'Teacher',status:'active',uid:'teacherUID'}),runTransaction:async(_,op)=>op({get:async()=>snap(existing),set:(k,v)=>written[k]=v})}};
(async()=>{
 const src={id:'S',classes:[{id:'A'},{id:'B'},{id:'C',active:false}]},r={id:'T1',role:'Teacher',assignedClasses:['A']};
 await context.publish(f,null,r,src,{B:['exams'],C:['diary'],D:['exams']},null);
 assert.equal(JSON.parse(written['advanceClassGrants/T1/classes/c0'].payload).classId,'B');assert.equal(written['advanceClassGrants/T1'].scopes.length,1);
 assert.equal(written['advanceClassGrants/T1'].modules.join(','),'exams');assert.equal(written['advanceClassGrants/T1'].uid,'teacherUID');
 existing={revision:'changed'};written={};await assert.rejects(context.publish(f,null,r,src,{B:['exams']},null),/Class permissions changed/);assert.equal(Object.keys(written).length,0);
 assert(!role.includes('Agreement no longer assigns this class'));assert(!role.includes('r.assignedClasses=Object.keys(selection)'));
 assert(!role.includes('r.assignedClasses.map'));assert(!employee.includes("check.name='assignedClass'"));assert(!employee.includes("fd.getAll('assignedClass')"));assert(employee.includes('Class permissions are managed only in Add Role'));
 assert(css.includes('One coordinated palette for every live member portal'));assert(css.includes('Original vector-style crystal cards'));assert(!css.includes('--toss-card-art:url('));
 console.log('Add Role is sole class permission authority; session/portal skin and no agreement class inputs verified');
})().catch(e=>{console.error(e);process.exit(1)});
