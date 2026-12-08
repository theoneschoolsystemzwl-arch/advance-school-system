const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.argv[2],read=f=>fs.readFileSync(path.join(root,f),'utf8');
const app=read('app.js'),emp=read('employee.js'),boot=read('bootstrap.js'),roles=read('role-accounts.js'),academic=read('academic.js');
const pick=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const c={window:{},auth:{role:'Admin',id:'A2'},BOOT:{cloud:true,adminProfile:{fullOwnerAuthority:false}},WORKSPACE:'owner',data:()=>({records:{}}),editor:()=>true,unifiedStaffTab:()=>17};
vm.createContext(c);
vm.runInContext(pick(app,'function owner(){','function advanceBirthdayAccess()'),c);
vm.runInContext(pick(emp,'function unifiedStaffStartRole(){','function unifiedStaffCanEdit(role)')+emp.match(/function unifiedStaffCanEdit\(role\)\{[^\n]+/)[0],c);
for(const [role,grant,expect] of [['Owner',false,true],['Admin',true,true],['Admin',false,false],['Teacher',true,false],['Parent',true,false]]) {
 c.auth={role,id:'A2'};c.BOOT.adminProfile.fullOwnerAuthority=grant;
 assert.equal(c.advanceSchoolOwnerAuthority(),expect);
 assert.equal(c.unifiedStaffCanEdit('Owner'),expect);
}
assert.match(emp,/const canEdit=\(\)=>advanceSchoolOwnerAuthority\(\)&&!loading&&!failed/);
assert.match(emp,/if\(!advanceSchoolOwnerAuthority\(\)\)return null;/);
assert.match(boot,/async function advanceOwnerPayCheck\(f\)\{if\(!await window.AdvanceRefreshOwnerAuthority\(\)\)/);
assert.match(boot,/if\(role==='Owner'&&!await window.AdvanceRefreshOwnerAuthority\(\)\)/);
assert.match(roles,/if\(diaryFamilySyncBusy\|\|!advanceSchoolOwnerAuthority\(\)/);
assert.match(roles,/if\(!advanceSchoolOwnerAuthority\(\)\|\|memberPanelBusy/);
assert.match(roles,/if\(!owner\(\)\|\|roleOf\(id\)!=='Admin'\)throw Error\('Only the actual Owner can grant Admin authority'\)/);
assert.match(academic,/const authorized=advanceSchoolOwnerAuthority\(\)\|\|!!active\?\.confirmed/);
console.log('PASS Owner/verified Admin parity, ordinary Admin and non-Admin denial, grant control remains with actual Owner');
