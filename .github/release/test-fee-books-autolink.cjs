const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=process.argv[2],read=n=>fs.readFileSync(path.join(root,n),'utf8'),a=read('academic.js'),app=read('app.js'),roles=read('role-accounts.js'),emp=read('employee.js');
const pick=(src,from,to)=>{const start=src.indexOf(from),end=src.indexOf(to,start+from.length);assert.ok(start>=0&&end>start,from);return src.slice(start,end)};
assert.match(a,/NAMES\[10\]='';/);assert.match(a,/const fees=\[12,13,14,15\]/);assert.match(a,/if\(n===11\)return '';/);
assert.match(a,/Save Books &amp; Prices/);assert.doesNotMatch(a,/wizardLinkAllBookTotals|Save Books &amp; Link All Classes|Save Books & Link All Classes/);
assert.match(a,/wizardCommitDraft\(next,kind==='wizardbooks'\?'books'/);assert.match(a,/wizardLiveAssign\(next,mode,bookClassId\)/);
assert.match(emp,/next\['11'\]=controls\.every/);
const ctx={today:()=> '2026-12-05',owner:()=>true,advanceFullAdmin:()=>false,window:{AdvanceSettingsLabels:['Session','Fee Structure']},NAMES:Array.from({length:26},(_,i)=>[5,6,7,9,11,15,16,17,18,19,20,25].includes(i)?'Tab '+(i+1):''),GROUPS:['Settings','Admission','Fees','Staff','Attendance','Exam'],advanceDisplayTab:n=>n};
vm.createContext(ctx);
vm.runInContext(pick(app,'function allowed(','function editor(')+pick(roles,'function advanceCanOpenShared(','async function openWorkspace('),ctx);
const run=s=>vm.runInContext(s,ctx),str=v=>JSON.stringify(v);
assert.equal(run('allowed(11)'),false);assert.equal(run('allowed(12)'),true);assert.ok(!run('advancePermissionRows().some(([k])=>k==="11")'));assert.ok(run('advancePermissionRows().some(([k,n])=>k==="1"&&n.includes("Fee Structure"))'));
assert.ok(run('advanceCanOpenShared({role:"Teacher",id:"T1",permissions:Object.fromEntries([...advancePermissionRows().map(([k])=>k),"11"].map(k=>[k,"write"]))})'));
const defs=[
a.match(/const feeBulkKeys=\[[^\n]+;/)[0],
'const SESSION_SETUP_FEE_CLASSES=["Play"];',
pick(a,'function sessionSetupFeeState(','function sessionSetupFeeScope('),
pick(a,'function sessionSetupBooksTotal(','function sessionSetupFeeSave('),
pick(a,'function wizardBookSubjectKey(','function wizardBookRow('),
pick(a,'function wizardSaveBooks(','document.addEventListener(\'input\''),
pick(a,'function wizardClassSubjects(','function wizardClassDetailRow('),
pick(a,'const WIZARD_CURRICULUM_V1=','function wizardArchiveClass('),
pick(a,'function wizardApplySavedBookPrices(','async function wizardCommitDraft('),
'function wizardSessionReadOnly(s){return !s||s.status==="Closed"||s.status==="Historical"||s.end<today()}'
];
vm.runInContext(defs.join('\n'),ctx);
run(`
const cl1={id:'c1',name:'One',subjects:[{id:'e',name:'English'},{id:'m',name:'Math'}]},cl2={id:'c2',name:'Two',subjects:[{id:'u',name:'Urdu'}]},cl3={id:'c3',name:'Three',subjects:[{id:'i',name:'Islamiat'}]};
const draft={step1:{start:'2026-01-01',end:'2026-12-31'},step3:{termCount:3},completed:[1,2,3,4,5],step6:{classes:[cl1,cl2,cl3],curriculumPresetVersion:1,books:{c2:[{subjectKey:'u',name:'Urdu',price:99}]},feeSettingsByClass:{c1:{monthlyFee:50000},c2:{booksFee:9900},c3:{booksFee:12345}},feeSettingCompletedByClass:{c2:42}}};
const rows=wizardLinkedBooks(cl1).map((b,i)=>({...b,price:i?'200.75':'100.25'}));
const next=wizardSaveBooks(draft,'c1',rows,'now');
const session={id:'s1',start:'2026-01-01',end:'2026-12-31',count:3,status:'Active',classes:[{id:'real1',masterClassId:'c1',name:'One',subjects:[{id:'se',name:'English'},{id:'sm',name:'Math'}]},{id:'real2',name:'Two',subjects:[]}],books:{real2:[{price:99}]},feeSettingsByClass:{real1:{monthlyFee:50000},real2:{booksFee:9900}},feeSettingCompletedByClass:{real2:42},sheets:{real1:{0:{se:{date:'2026-02-01',marks:100}}}},exams:[{start:'2026-02-01'}],feeLedgerPayments:[{amount:100}]};
const linked=wizardApplySavedBookPrices(session,next,'c1');
`);
assert.equal(run('next.step6.feeSettingsByClass.c1.booksFee'),30100);
assert.equal(run('next.step6.feeSettingsByClass.c1.monthlyFee'),50000);
assert.equal(run('next.step6.books.c3'),undefined);
assert.equal(run('next.step6.feeSettingsByClass.c3.booksFee'),12345);
assert.equal(run('next.step6.books.c2===draft.step6.books.c2'),true);
assert.equal(run('next.step6.feeSettingCompletedByClass.c2'),42);
assert.equal(run('next.completed.includes(8)'),false);
assert.equal(run('draft.step6.books.c1'),undefined);
assert.equal(run('linked.feeSettingsByClass.real1.booksFee'),30100);
assert.equal(run('linked.books.real1[0].subject'),'se');
assert.equal(run('linked.books.real1[1].subject'),'sm');
for(const k of ['classes','sheets','exams','feeLedgerPayments'])assert.equal(run('linked.'+k+'===session.'+k),true);
assert.equal(run('linked.books.real2===session.books.real2'),true);assert.equal(run('linked.feeSettingsByClass.real2===session.feeSettingsByClass.real2'),true);
assert.equal(run('wizardSaveBooks(draft,"c1",rows.map(b=>({...b,price:"0"})),"now").step6.feeSettingsByClass.c1.booksFee'),0);
assert.throws(()=>run('wizardSaveBooks(draft,"c1",rows.map(b=>({...b,price:"-1"})),"now")'),/valid price/);
assert.throws(()=>run('wizardApplySavedBookPrices({...session,status:"Closed"},next,"c1")'),/read-only/);
assert.throws(()=>run('wizardApplySavedBookPrices({...session,classes:[]},next,"c1")'),/Save Classes/);
console.log('PASS retired fee tab; teacher compatibility; one-save book totals, zero cents, per-class isolation, intact fee ledger and prior exam sheets.');
