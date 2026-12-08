const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=process.argv[2],s=fs.readFileSync(root+'/role-accounts.js','utf8'),a=fs.readFileSync(root+'/academic.js','utf8');
const ctx={};vm.createContext(ctx);vm.runInContext(s.slice(s.indexOf('const familyId='),s.indexOf('function readCode(')),ctx);
const expr=x=>vm.runInContext(x,ctx);
assert.equal(expr("parseLogin('ac1').loginId"),'AC1');
assert.equal(expr("parseLogin('AC999').id"),'AC999');
assert.equal(expr("suggestedLogin('AC1','Father Name')"),'AC1');
assert.equal(expr("suggestedLogin('T1','Teacher Name')"),'T1teacher');
assert.throws(()=>expr("parseLogin('AC1father')"));assert.throws(()=>expr("parseLogin('AC0')"));
assert.match(a,/loginId:z.account,loginStatus:'Not provisioned'/);
assert.match(a,/child.p.loginId=z.account/);
assert.match(a,/AdvanceRoles.family\(\{id:z.account/);
assert.match(a,/Family Login · Password/);
assert.doesNotMatch(a,/AdvanceRoles.family\(\[/);
assert.match(s,/for\(const ref of legacy\)tx.update\(ref,\{status:'blocked'/);
assert.match(s,/One ID and password for both parents and all children/);
console.log('PASS canonical family IDs, legacy retirement transaction, single admission credential and unchanged staff IDs');

// A visible direct control must be present on the parent list, individual profile and Edit Admission.
const helper=a.slice(a.indexOf('function familyPasswordButton('),a.indexOf('function parentList('));
const ui={advanceSchoolOwnerAuthority:()=>true,esc:x=>x,ac:(key,label,attrs,cls)=>[key,label,attrs,cls].join(' ')};vm.createContext(ui);vm.runInContext(helper,ui);
assert.match(vm.runInContext("familyPasswordButton('AC1')",ui),/ad-login-ids Family ID \/ Password data-id="AC1"/);
ui.advanceSchoolOwnerAuthority=()=>false;assert.doesNotMatch(vm.runInContext("familyPasswordButton('AC1')",ui),/ad-login-ids/);
assert.match(a,/m.status==='ACTIVE'\?familyPasswordButton\(p.number\)/);
assert.match(a,/profileTools\(a,kind,id\)\+[^\n]+familyPasswordButton\(a\)/);
assert.match(a,/af\('account','Account Number','text',a,'readonly'\)\+familyPasswordButton\(a\)/);
assert.match(s,/Generate Family Password/);console.log('PASS direct Family ID / Password control on all three parent entry points; authorization retained');
