const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync(process.argv[2],'utf8');
const curriculum=s.match(/const WIZARD_CURRICULUM_V1=\[[^\n]+;/)[0];
const timing=s.match(/const SESSION_SETUP_TIMING_DEFAULTS=\{[^\n]+;/)[0];
const singleLine=name=>s.match(new RegExp('^function '+name+'\\([^\\n]*','m'))?.[0]||'';
const transferExtract=name=>{
 const i=s.indexOf('function '+name+'(');assert.ok(i>=0,name);
 const lines=s.slice(i).split('\n');if(lines[0].endsWith('}'))return lines[0];
 const end=lines.findIndex((l,i)=>i>0&&l==='}');assert.ok(end>0,name);return lines.slice(0,end+1).join('\n');
};
const masterBuildTest=vm.createContext({assert,Intl,Date,Set,Map,console});
const namesToTest=['sessionSetupEnd','sessionSetupStepOne','sessionSetupStepTwo','sessionSetupStepThree','sessionSetupDurationDays','sessionSetupTermDates','sessionSetupTermValues','sessionSetupShiftDate','sessionSetupExamIssues','sessionSetupExamDates','sessionSetupTimingDefaults','sessionSetupStepFive','sessionSetupFeeState','wizardApplyCurriculum','wizardLinkedBooks','wizardClassSubjects','sessionSetupBooksTotal','sessionSetupFeeCount','sessionSetupFeeClassPercent','sessionSetupFeeReconcile','wizardCompleteFinanceDefaults','wizardSubjects','wizardExamSlots','wizardSheetSaved','wizardGenerateSheet','wizardHolidayRead','wizardIslamicKey','wizardHolidaySeedName','wizardSeedHolidayDates','wizardSeedAlreadyListed','wizardDefaultHolidayRows','wizardManagerVacation','wizardReservedSessions','wizardAvailableSession','wizardConfirmAvailableRange','wizardManagerInputDefault','wizardManagerFitExam','wizardManagerAutoPlan','wizardManagerBuild','wizardAuditDraft'];
const smallNames=['wizardBookSubjectKey','wizardClasses','wizardHolidayRows','wizardVacationName','wizardHolidayClosed','wizardSheetSignature','wizardSheetConflicts'];
const seedConstants=s.match(/const WIZARD_FIXED_PUBLIC_HOLIDAYS=\[[\s\S]*?\n\];/)[0]+s.match(/const WIZARD_ISLAMIC_HOLIDAY_SEED=\{[\s\S]*?\n\};/)[0]+s.match(/const WIZARD_LUNAR_OCCASIONS=\[[\s\S]*?\n\];/)[0];
const timingFields=s.match(/const SESSION_SETUP_TIMING_FIELDS=[^\n]+/)[0];
vm.runInContext(`
const A={sessions:[],archivedSessions:[]};
const clone=x=>JSON.parse(JSON.stringify(x));
const today=()=> '2026-12-06';
const days=(a,b)=>{let r=[];for(let d=a;d<=b;d=sessionSetupShiftDate(d,1))r.push(d);return r};
const wizardEditingTemplate=()=>false,wizardLiveSession=()=>null;
const feeBulkKeys=['monthlyFee','transport','examFund','fridayTestFund','securityFee','uniformFee'];
const SESSION_SETUP_FEE_CLASSES=[];
`+curriculum+timing+timingFields+seedConstants+smallNames.map(singleLine).join('\n')+namesToTest.map(transferExtract).join('\n')+transferExtract('liveIslamicName').split('\nfunction liveIslamicEvents')[0]+transferExtract('permanentMasterTemplate')+`
const existing=[{name:'2025',start:'2025-01-01',end:'2025-12-31'},{name:'2027',start:'2027-01-01',end:'2027-12-31'}];
A.sessions=existing;
assert.equal(wizardManagerInputDefault().start,'2028-01-01');
assert.equal(wizardAvailableSession('2028','2028-02-01').end,'2029-01-31');
assert.equal(wizardAvailableSession('2024','2024-02-01').end,'2024-12-31');
assert.equal(wizardAvailableSession('2024','2024-04-01').end,'2024-12-31');
assert.throws(()=>wizardAvailableSession('2028','2027-02-01'),/Start date belongs to/);
A.archivedSessions=[{name:'2023',start:'2023-01-01',end:'2023-09-30'}];
assert.throws(()=>wizardAvailableSession('2023','2023-02-01'),/Start date belongs to/);
assert.equal(wizardAvailableSession('2023','2023-10-01').end,'2024-09-30');
assert.equal(sessionSetupStepOne('saved','2024-02-01','2024-12-31').end,'2024-12-31');
assert.throws(()=>wizardConfirmAvailableRange({name:'2024',start:'2024-02-01',end:'2025-01-31'}),/dates have changed/);
for(const one of [
 {name:'2024',start:'2024-01-01',end:'2024-12-31'},
 wizardAvailableSession('2024','2024-02-01'),
 wizardAvailableSession('2024','2024-04-01'),
 wizardAvailableSession('2028','2028-02-01'),
 {name:'2029',start:'2029-02-01',end:'2029-10-31'},
 {name:'2030',start:'2030-09-01',end:'2031-02-28'}
])for(const n of [3,4]){
 const year=one.name;
 const result=wizardManagerBuild(permanentMasterTemplate(n),one,n,null);
 assert.equal(result.draft.step1.end,one.end);
 assert.equal(result.draft.step4.terms.at(-1).end,one.end);
 assert.ok(result.report.every(r=>r.ok),year+' / '+n+': '+JSON.stringify(result.report.filter(r=>!r.ok)));
 assert.ok(result.draft.step10.holidays.every(h=>!liveIslamicName(h.name)));
 assert.equal(result.draft.step6.classes.length,11);
 assert.equal(Object.keys(result.draft.step9.sheets).length,11);
}
`,masterBuildTest);

const manager=transferExtract('wizardManagerPage');
assert.ok(!manager.includes("ac('permanent-session-delete'"));
assert.ok(transferExtract('permanentSessionOwnerPanel').includes("ac('permanent-session-delete'"));
console.log('PASS: flexible historical/future session ranges, archived conflicts, shortened 3/4-term templates and Owner-only deletion location');
