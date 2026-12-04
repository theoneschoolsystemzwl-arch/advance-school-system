const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const app=fs.readFileSync('app.js','utf8'),academic=fs.readFileSync('academic.js','utf8');
const esc=v=>String(v??'');
const sessions=[
 {id:'a',name:'2026',status:'Active',start:'2026-01-01',end:'2026-12-31'},
 {id:'b',name:'2027',status:'Upcoming',start:'2027-01-01',end:'2027-12-31'},
 {id:'c',name:'2025',status:'Closed',start:'2025-01-01',end:'2025-12-31'},
 {id:'d',name:'2024',status:'Closed',start:'2024-01-01',end:'2024-12-31'}
];
let check=0,editable=true,renders=0,reset=0;
const ctx=vm.createContext({esc,group:-1,tab:0,academicContentOpen:false,ownerSettingsOpen:false,allowed:()=>true,editor:()=>editable,owner:()=>editable,WORKSPACE:'owner',window:{AdvanceResetSessionLanding:()=>reset++},render:()=>renders++,b:{dataset:{i:'0'}},wizardManagerCreateOpen:false,wizardManagerOpen:false,wizardManagerUnlocked:0,wizardManagerChoice:3,wizardManagerInput:null,
 A:{sessions},today:()=> '2026-12-04',active:()=>sessions[0],wizardSessionStatus:s=>s.status,wizardManagerInputDefault:()=>({name:'2027',start:'2027-01-01',end:'2027-12-31'}),wizardEditingTemplate:()=>false,wizardLiveSession:()=>null,wizardAutoCheckDefaults:()=>check++,metrics:o=>'<div class="ac-metrics">'+JSON.stringify(o)+'</div>',wizardSessionProtected:()=>true,WIZARD_DEFAULT_REVISION:4,wizardManagerLabel:n=>n+' Term',field:(name,label)=>'<input name="'+name+'" aria-label="'+label+'">'});
const ab=app.indexOf('function advanceModuleAccessLabel('),ae=app.indexOf('function advanceNumberedLabel(',ab);
vm.runInContext(app.slice(ab,ae),ctx);
for(let g=0;g<6;g++){assert.equal(ctx.advanceModuleAccessLabel(g),'Edit access');}
editable=false;assert.equal(ctx.advanceModuleAccessLabel(1),'View only');editable=true;
const gb=app.indexOf("case 'group':{"),ge=app.indexOf("case 'tab':",gb);
vm.runInContext('switch("group"){'+app.slice(gb,ge)+'}',ctx);
assert.equal(ctx.group,0);assert.equal(ctx.tab,0);assert.equal(ctx.academicContentOpen,false);assert.equal(reset,1);
const mb=academic.indexOf('function wizardManagerPage(){'),me=academic.indexOf('function wizardManagerReadForm(',mb);
vm.runInContext(academic.slice(mb,me),ctx);
let h=ctx.wizardManagerPage();assert.equal((h.match(/data-session-status=/g)||[]).length,4);assert.match(h,/data-session-status="Active"/);assert.match(h,/data-session-status="Upcoming"/);assert.equal((h.match(/data-session-status="Closed"/g)||[]).length,2);
assert.match(h,/data-wizard-create-toggle aria-expanded="false"/);assert.ok(!h.includes('data-wizard-manager-form'));assert.equal(check,0);
ctx.wizardManagerCreateOpen=true;h=ctx.wizardManagerPage();assert.match(h,/data-wizard-create-toggle aria-expanded="true"/);assert.match(h,/data-wizard-manager-form/);assert.equal(check,1);
editable=false;h=ctx.wizardManagerPage();assert.ok(!h.includes('data-wizard-create-toggle'));assert.ok(!h.includes('data-wizard-manager-form'));assert.equal((h.match(/data-session-status=/g)||[]).length,4);
assert.ok(academic.includes("window.AdvanceSettingsLabels=['Session',"));
assert.ok(app.includes("GROUPS=['Session','Admission'"));
console.log('Session landing: 4 saved sessions, all status types, no form until requested, read-only gates, all group access labels.');
