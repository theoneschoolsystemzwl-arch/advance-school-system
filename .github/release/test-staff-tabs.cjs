const fs=require('fs'),vm=require('vm'),a=require('node:assert/strict'),path=require('path'),root=process.argv[2];
const app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ac=fs.readFileSync(path.join(root,'academic.js'),'utf8'),em=fs.readFileSync(path.join(root,'employee.js'),'utf8');
const nav=app.slice(app.indexOf('function advanceStaffParent('),app.indexOf("document.addEventListener('click',e=>",app.indexOf('function advanceStaffParent(')));
const ctx={group:3,academicContentOpen:true,tab:18,editor:()=>true,allowed:()=>true,esc:String};
vm.createContext(ctx);vm.runInContext(nav,ctx);
const html=n=>{ctx.tab=n;return vm.runInContext('advanceStaffSubnav()',ctx)};
for(const n of [18,28,29,42]){a.match(html(n),/Teacher Pay Generate/);a.match(html(n),/Teacher Attendance/);a.doesNotMatch(html(n),/Admin Pay|Employee Pay/)}
for(const n of [17,38,39]){a.match(html(n),/Admin Pay Generate/);a.doesNotMatch(html(n),/Teacher Pay|Employee Pay/)}
for(const n of [19,40,41]){a.match(html(n),/Employee Pay Generate/);a.doesNotMatch(html(n),/Teacher Pay|Admin Pay/)}
for(const n of [20,16,27,0])a.equal(html(n),'');
ctx.allowed=n=>n===42;ctx.editor=()=>false;a.doesNotMatch(html(18),/Agreement|Pay Generate/);a.match(html(18),/Teacher Attendance/);
ctx.group=4;a.equal(html(18),'');
a.match(app,/function advanceNumberedTab\(n\)\{if\(n===16\)return ''/);
a.match(em,/for\(const kind of \[role\]\)/);a.match(em,/choices.hidden=true/);a.match(em,/selectedFolder=role;selectedProfile=existing\|\|'';ensureDirectory\(\)/);
const calc=ac.slice(ac.indexOf('const staffPayAmount='),ac.indexOf('function staffPayFetch('));const c={S:{employeeDirectory:{records:{A1:{id:'A1',role:'Admin'},T1:{id:'T1',role:'Teacher'},E1:{id:'E1',role:'Employee'},A2:{id:'A2',role:'Admin',status:'Deleted'}}}}};vm.createContext(c);vm.runInContext(calc,c);
a.equal(vm.runInContext("staffPayAmount('123.45')",c),12345);
a.equal(vm.runInContext('staffPayCalculate(10000,500,300,5000).balance',c),5200);
a.throws(()=>vm.runInContext('staffPayCalculate(100,0,0,200)',c));
a.equal(vm.runInContext("staffPayRoster({end:'2026-12-31'},'Admin').map(r=>r.id).join(',')",c),'A1');
a.equal(vm.runInContext("staffPayRoster({end:'2026-12-31'},'Employee').map(r=>r.id).join(',')",c),'E1');
a.match(ac,/group=3;tab=42;academicContentOpen=true;ownerSettingsOpen=false;taMode='teacher'/);
a.match(fs.readFileSync(path.join(root,'bootstrap.js'),'utf8'),/advanceStaffPayroll/);
console.log('PASS role-local tabs, permission gates, role-locked agreements, teacher attendance, isolated staff payroll arithmetic and records');
