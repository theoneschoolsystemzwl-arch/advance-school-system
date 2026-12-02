'use strict';
async function testService(createPermissionService,policy){
 const store=new Map(),clone=x=>JSON.parse(JSON.stringify(x));let seq=0,checks=0;
 const db={collection:c=>({doc:(id='audit-'+(++seq))=>({path:c+'/'+id,id})}),runTransaction:async f=>{
   const staged=[];const tx={get:async r=>({exists:store.has(r.path),data:()=>clone(store.get(r.path))}),set:(r,v)=>staged.push([r.path,clone(v)]),create:(r,v)=>{if(store.has(r.path))throw Error('Duplicate');staged.push([r.path,clone(v)])}};
   const result=await f(tx);for(const [k,v] of staged)store.set(k,v);return result;
 }};
 const users={owner:{uid:'owner'},a:{uid:'a',email:'a@school.test'},b:{uid:'b',email:'b@school.test'},teacher:{uid:'teacher',email:'teacher@school.test'}};
 const auth={verifyIdToken:async t=>{if(!users[t])throw Error('Invalid token');return users[t]}};
 const add=(id,role,uid,alias)=>store.set('advanceSparkAccounts/'+id,{id,role,uid,alias,status:'active'});
 add('A1','Admin','a','a@school.test');add('A2','Admin','b','b@school.test');add('T1','Teacher','teacher','teacher@school.test');
 for(const [uid,id] of [['a','A1'],['b','A2']])store.set('advanceAdminBindings/'+uid,{id});
 const svc=createPermissionService({db,auth,ownerUid:'owner',serverTimestamp:()=>123});
 const ok=x=>{if(!x)throw Error('Failed check '+checks);checks++};
 const deny=async f=>{let failed=false;try{await f()}catch{failed=true}ok(failed)};
 const all=policy.defaults('Admin'),partial={...all,fees:'read'};
 await deny(()=>svc.setPermissions('a',{targetId:'A2',permissions:all,expectedRevision:0}));
 await deny(()=>svc.setManager('a',{targetId:'A2',enabled:true,roles:policy.roles}));
 await deny(()=>svc.setManager('bad',{targetId:'A1',enabled:true,roles:policy.roles}));
 ok((await svc.setManager('owner',{targetId:'A1',enabled:true,roles:policy.roles})).ok);
 ok((await svc.setPermissions('a',{targetId:'A2',permissions:partial,expectedRevision:0})).revision===1);
 ok((await svc.getPermissions('b',{targetId:'A2'})).permissions.fees==='read');
 await deny(()=>svc.setPermissions('a',{targetId:'A1',permissions:all,expectedRevision:0}));
 await deny(()=>svc.setPermissions('a',{targetId:'A2',permissions:all,expectedRevision:0}));
 ok((await svc.setPermissions('a',{targetId:'T1',permissions:policy.defaults('Teacher'),expectedRevision:0})).ok);
 await deny(()=>svc.getPermissions('b',{targetId:'T1'}));
 await svc.setManager('owner',{targetId:'A1',enabled:false,roles:[]});
 await deny(()=>svc.setPermissions('a',{targetId:'A2',permissions:all,expectedRevision:1}));
 ok((await svc.setPermissions('owner',{targetId:'A2',permissions:all,expectedRevision:1})).revision===2);
 ok((await svc.getPermissions('b',{targetId:'A2'})).permissions.fees==='write');
 ok([...store.keys()].filter(x=>x.startsWith('advancePermissionAuditV2/')).length===5);
 return checks;
}
module.exports={testService};
if(require.main===module)testService(require('./permission-service-v2.cjs').createPermissionService,require('./permission-policy-v2.cjs')).then(n=>console.log('Mock transaction checks passed:',n)).catch(e=>{console.error(e);process.exitCode=1});
