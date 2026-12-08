const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const root=process.argv[2],read=n=>fs.readFileSync(path.join(root,n),'utf8');
const role=read('role-accounts.js'),app=read('app.js'),boot=read('bootstrap.js'),staff=read('employee.js'),academic=read('academic.js');
const extract=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
let account,grant,roleName='Admin',verified=false,writes=[],calls=[];
const snap=v=>({exists:()=>v!==null,data:()=>v});
const c={window:{},BOOT:{cloud:true,adminProfile:{fullOwnerAuthority:false}},WORKSPACE:'owner',auth:{role:'Admin',id:'A1'},TextEncoder,crypto:{randomUUID:()=> '11111111-1111-1111-1111-111111111111'},mode:'admin',adminProfile:{id:'A1',role:'Admin',fullOwnerAuthority:false},database:()=>null};
const f={authentication:{currentUser:{uid:'admin-uid',email:'admin@test.invalid'}},db:{doc:(_,...keys)=>keys.join('/'),getDocFromServer:async key=>snap(key.includes('advanceRoleAuthority')?grant:account),runTransaction:async(_,fn)=>fn({get:async()=>snap(null),set:(key,v)=>writes.push([key,v])})}};
c.cloud=f;c.window.AdvanceClassScopeProjection=(s,cls,modules)=>({classId:cls.id,modules,editAcl:{}});
vm.createContext(c);
vm.runInContext(extract(app,'function owner(){','function advanceBirthdayAccess()'),c);
vm.runInContext(extract(boot,'function fullAdmin(a,u)','let authorityWatch=null;'),c);
vm.runInContext(extract(role,'const panelClassModules=','// Class writes are immutable')+';globalThis.publish=publishPanelGrant',c);
const perms=Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'write']));
(async()=>{
 account={role:'Admin',id:'A1',status:'active',uid:'admin-uid',alias:'admin@test.invalid',profile:{id:'A1',role:'Admin',permissions:perms}};
 for(const [g,expected] of [[null,false],[{fullOwnerAuthority:true,grantedToUid:'old-uid'},false],[{fullOwnerAuthority:false,grantedToUid:'admin-uid'},false],[{fullOwnerAuthority:true,grantedToUid:'admin-uid'},true]]){
  grant=g;assert.equal(await c.window.AdvanceRefreshOwnerAuthority(),expected);assert.equal(c.adminProfile.fullOwnerAuthority,expected);
 }
 c.BOOT.adminProfile.fullOwnerAuthority=true;
 assert.equal(c.advanceSchoolOwnerAuthority(),true);
 account={role:'Teacher',status:'active',uid:'teacher-uid'};
 const source={id:'S',classes:[{id:'Play'},{id:'Nursery'}]},r={id:'T2',role:'Teacher'};
 await c.publish(f,null,r,source,{Play:['diary','exams']},null);
 assert.equal(writes.at(-1)[1].uid,'teacher-uid');assert.equal(writes.at(-1)[1].scopes.length,1);
 assert.equal(JSON.parse(writes[0][1].payload).classId,'Play');
 c.BOOT.adminProfile.fullOwnerAuthority=false;await assert.rejects(c.publish(f,null,r,source,{Play:['exams']},null),/Full Owner Authority required/);
 c.auth.role='Teacher';c.BOOT.adminProfile.fullOwnerAuthority=true;await assert.rejects(c.publish(f,null,r,source,{Play:['exams']},null),/Full Owner Authority required/);
 assert.match(role,/if\(!advanceSchoolOwnerAuthority\(\)\)\{box.append/);
 assert.match(academic,/AdvanceClassScopeSource=function\(\)\{if\(!advanceSchoolOwnerAuthority\(\)\)/);
 assert.match(staff,/check.addEventListener\('change',\(\)=>void commitFullOwnerAuthority/);
 assert.match(staff,/confirmed.fullOwnerAuthority!==requested/);assert.match(app,/case 'admin-appearance'/);
 console.log('Full Owner A1 class permission, authentic server refresh, unchecked/teacher denial, and verified one-click grant passed');
})().catch(e=>{console.error(e);process.exit(1)});
