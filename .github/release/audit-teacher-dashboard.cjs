const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const role=fs.readFileSync('role-accounts.js','utf8'),boot=fs.readFileSync('bootstrap.js','utf8'),app=fs.readFileSync('app.js','utf8'),ac=fs.readFileSync('academic.js','utf8');
const keys=['1','6','7','8','10','11','12','16','17','18','19','20','21','26'];
const permissions=Object.fromEntries(keys.map(k=>[k,'write']));
const section=(s,start,end)=>{let i=s.indexOf(start),j=s.indexOf(end,i+start.length);a.ok(i>=0&&j>i);return s.slice(i,j)};
// Derive actual labels from the release source, not invented placeholder permissions.
const ctx={window:{AdvanceSettingsLabels:['Session']},NAMES:[],GROUPS:[],advanceDisplayTab:n=>n};
vm.runInNewContext(section(app,'const ROLES=','const BOOT=')+';this.NAMES=NAMES;this.GROUPS=GROUPS;',ctx);
for(const line of [
 section(ac,"const names=['Create a Session'",";").split(';')[0]+';names.forEach((n,i)=>NAMES[i]=n);',
 section(ac,'const admissionNames=',';').split(';')[0]+';admissionNames.forEach((n,i)=>NAMES[5+i]=n);',
 ...Array.from(ac.matchAll(/^NAMES\[\d+\]='[^']+';/gm),m=>m[0]),
 "GROUPS.push('Exam');NAMES[20]='Attendance';NAMES[25]='Exam';"
])vm.runInNewContext(line,ctx);
const rows=vm.runInNewContext(section(app,'function advancePermissionRows(','function editor(')+';advancePermissionRows(false).map(([k])=>k)',ctx);
a.deepEqual(Array.from(rows).sort(),keys.slice().sort());
ctx.advancePermissionRows=()=>rows.map(k=>[k,k]);
const can=vm.runInNewContext(section(role,'function advanceCanOpenShared(','async function openWorkspace(')+';advanceCanOpenShared',ctx);
const verify=vm.runInNewContext(section(boot,'const TEACHER_SHARED_KEYS=','async function adminContext(')+';fullAdmin',{});
const p={id:'T1',role:'Teacher',permissions},u={uid:'u',email:'teacher@test.invalid'},account={id:'T1',role:'Teacher',status:'active',uid:u.uid,alias:u.email,profile:p};
a.equal(can(p),true);a.equal(verify(account,u),true);
for(const key of keys)for(const grant of ['none','read',undefined]){
 const partial={...p,permissions:{...permissions,[key]:grant}};
 a.equal(can(partial),false);a.equal(verify({...account,profile:partial},u),false);
}
a.equal(can({...p,role:'Student'}),false);
a.equal(verify({...account,profile:{...p,id:'T2'}},u),false);
a.equal(verify({...account,status:'blocked'},u),false);
a.equal(verify(account,{uid:'x',email:u.email}),false);
a.ok(app.includes('role:BOOT.adminProfile.role'));
a.ok(app.includes('advanceFullTeacher()'));
a.ok(app.includes("if(!advanceDashboardAccess())break;"));
a.ok(ac.includes('advanceDashboardAccess()&&allowed(12)'));
a.ok(app.includes("function advanceOwnerPhotoAllowed(){return WORKSPACE==='owner'&&!!BOOT.cloud&&owner()"));
console.log('PASS actual current permission catalog, all grants route to shared dashboard, partial and revoked rights fail closed, Teacher identity preserved');
