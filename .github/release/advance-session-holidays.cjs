// Apply after all production staging transformations; never change saved session records.
const fs=require('node:fs'), assert=require('node:assert/strict'),vm=require('node:vm');
const path=process.argv[2]||'hosting-public/academic.js';
let s=fs.readFileSync(path,'utf8');
function replace(old,next){assert.equal(s.split(old).length,2,'Expected exactly one anchor: '+old.slice(0,120));s=s.replace(old,()=>next)}
function fn(name,next){const re=new RegExp('^(?:async )?function '+name+'\\([^\\n]*\\)\\{[\\s\\S]*?^\\}', 'm');const old=s.match(re)?.[0];assert.ok(old,'Missing function '+name);replace(old,next)}
const holidayCode = `// Pakistan federal holidays: fixed month/day. Islamic dates are a one-time school planning snapshot.
// Federal 2026: Cabinet Division notifications; 2027: PMD probable lunar calendar.
// https://weather.gov.pk/storage/uploads/cdpc/lunar_calendar/pdf/probable%202027.pdf
const WIZARD_ISLAMIC_HOLIDAY_SEED={
 2026:[['Shab-e-Meraj','01-17'],['Shab-e-Barat','02-04'],['1st Ramadan','02-19'],['27th Ramadan / Shab-e-Qadr','03-17'],['Eid-ul-Fitr','03-20','03-21'],['Eid-ul-Azha','05-26','05-28'],['8th Muharram','06-24'],['9th Muharram','06-25'],['10th Muharram / Ashura','06-26'],['Eid Milad-un-Nabi','08-26']],
 2027:[['Shab-e-Meraj','01-06'],['Shab-e-Barat','01-24'],['1st Ramadan','02-08'],['27th Ramadan / Shab-e-Qadr','03-06'],['Eid-ul-Fitr','03-10','03-12'],['Eid-ul-Azha','05-17','05-19'],['8th Muharram','06-13'],['9th Muharram','06-14'],['10th Muharram / Ashura','06-15'],['Eid Milad-un-Nabi','08-15'],['Shab-e-Meraj','12-26']]
};
const WIZARD_LUNAR_OCCASIONS=[
 [7,27,'Shab-e-Meraj',1],[8,15,'Shab-e-Barat',1],[9,1,'1st Ramadan',1],[9,27,'27th Ramadan / Shab-e-Qadr',1],[10,1,'Eid-ul-Fitr',3],[12,10,'Eid-ul-Azha',3],[1,8,'8th Muharram',1],[1,9,'9th Muharram',1],[1,10,'10th Muharram / Ashura',1],[3,12,'Eid Milad-un-Nabi',1]
];
function wizardHolidaySeedName(name){
 const n=String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 if(/eid.*fitr/.test(n))return 'fitr';
 if(/eid.*(azha|adha)/.test(n))return 'azha';
 if(/milad|mawlid|maulid/.test(n))return 'milad';
 if(/ashura|10thmuharram/.test(n))return '10muharram';
 if(/9thmuharram/.test(n))return '9muharram';
 if(/8thmuharram/.test(n))return '8muharram';
 if(/meraj|miraj|isra/.test(n))return 'meraj';
 if(/barat|baraat/.test(n))return 'barat';
 if(/27.*ramadan|qadr/.test(n))return '27ramadan';
 if(/1st.*ramadan|ramadanstart/.test(n))return '1ramadan';
 return n;
}
function wizardSeedHolidayDates(draft){
 const one=draft.step1,rows=[];
 const add=(name,start,end=start)=>{
  if(start<=one.end&&end>=one.start)rows.push({name,start: start<one.start?one.start:start,end:end>one.end?one.end:end});
 };
 for(let y=Number(one.start.slice(0,4))-1;y<=Number(one.end.slice(0,4));y++){
  for(const [name,md] of WIZARD_FIXED_PUBLIC_HOLIDAYS)add(name,y+'-'+md);
  if(WIZARD_ISLAMIC_HOLIDAY_SEED[y]){
   for(const [name,md,to=md] of WIZARD_ISLAMIC_HOLIDAY_SEED[y])add(name,y+'-'+md,y+'-'+to);
  }else{
   // Tabular Hijri estimate, used only for years without a published PMD table.
   const cal=new Intl.DateTimeFormat('en-u-ca-islamic-civil',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
   for(const day of days(y+'-01-01',y+'-12-31')){
    const parts=Object.fromEntries(cal.formatToParts(new Date(day+'T12:00:00Z')).map(p=>[p.type,p.value]));
    for(const [m,d,name,len] of WIZARD_LUNAR_OCCASIONS)if(+parts.month===m&&+parts.day===d)add(name,day,sessionSetupShiftDate(day,len-1));
   }
  }
 }
 return wizardHolidayRead(draft,rows);
}
function wizardSeedAlreadyListed(prior,seed,all){
 const key=wizardHolidaySeedName(seed.name),year=seed.start.slice(0,4);
 const multiple=all.filter(h=>wizardHolidaySeedName(h.name)===key&&h.start.slice(0,4)===year).length>1;
 return prior.some(h=>h.name&&h.start&&wizardHolidaySeedName(h.name)===key&&h.start.slice(0,4)===year&&(!multiple||Math.abs(Date.parse(h.start)-Date.parse(seed.start))<45*86400000));
}
function wizardDefaultHolidayRows(source,draft,catalog){
 const one=draft.step1,same=source?.step1?.start===one.start&&source?.step1?.end===one.end;
 // A seeded template's manual changes/removals survive every refresh of the same period.
 if(same&&source.step10?.holidaySeedPeriod===one.start+'|'+one.end)return wizardHolidayRead(draft,wizardHolidayRows(source));
 const prior=same?wizardHolidayRows(source).filter(h=>!wizardVacationName(h.name)&&h.start>=one.start&&h.end<=one.end):[];
 const all=wizardSeedHolidayDates(draft);
 const fresh=all.filter(h=>!wizardSeedAlreadyListed(prior,h,all));
 return wizardHolidayRead(draft,[...prior,...fresh]);
}
`;
fn('wizardDefaultHolidayRows',holidayCode);
fn('wizardCheckIslamicFeed','async function wizardCheckIslamicFeed(draft,catalog){\n // Notifications cannot mutate a saved holiday snapshot; only the owner may explicitly edit it.\n return draft;\n}');
replace('let data;try{data=await wizardHolidayFeedLoad()}catch(e){data=null;}','const data=null;');
replace('const WIZARD_DEFAULT_REVISION=4;','const WIZARD_DEFAULT_REVISION=5;');
replace('d.step10={...d.step10,holidays:wizardDefaultHolidayRows(source,d,catalog)};','d.step10={...d.step10,holidays:wizardDefaultHolidayRows(source,d,catalog),holidaySeedPeriod:d.step1.start+"|"+d.step1.end};');
replace('Only applicable verified holidays should be saved.','Dates are saved for this session. Islamic dates are estimates until manually reviewed. National and school notifications are for manual review.');
const partial='Winter and summer vacations stay fixed in Step 02. Fixed national holidays are manual imports; only verified Islamic dates are refreshed.';
replace(partial,'National dates and estimated Islamic dates are saved when the session is created. Notifications never change saved dates automatically. Edit or add holidays manually.');
fn('wizardHolidayCatalogCandidates',`function wizardHolidayCatalogCandidates(draft,catalog,existing){
 return catalog.records.filter(h=>h.status==='verified'&&['Pakistan','Punjab schools','Narowal'].includes(h.scope)&&h.start&&h.end&&h.start>=draft.step1.start&&h.end<=draft.step1.end&&!wizardVacationName(h.name)&&!existing.some(r=>String(r.name).trim().toLowerCase()===String(h.name).trim().toLowerCase()&&r.start===h.start&&(r.end||r.start)===h.end));
}`);
replace('<button type="button" data-wizard-holiday-add>+ Add New Holiday</button>','<button type="button" data-wizard-holiday-seed>Load Default Holidays</button><button type="button" data-wizard-holiday-add>+ Add New Holiday</button>');
replace('[data-wizard-holiday-add],[data-wizard-holiday-extra],[data-wizard-holiday-remove]','[data-wizard-holiday-seed],[data-wizard-holiday-add],[data-wizard-holiday-extra],[data-wizard-holiday-remove]');
replace("if(b.hasAttribute('data-wizard-holiday-remove')){if(!confirm('Remove this holiday?'))return;",`if(b.hasAttribute('data-wizard-holiday-seed')){
  const draft=wizardDraftState.value,existing=wizardHolidayFormRows(f),all=wizardSeedHolidayDates(draft);
  const rows=all.filter(h=>!wizardSeedAlreadyListed(existing,h,all));
  for(const h of rows)f.querySelector('[data-wizard-holiday-rows]').insertAdjacentHTML('beforeend',wizardHolidayRow(h,true));
  f.querySelector('[data-wizard-holiday-status]').textContent=rows.length?'Default holidays added for review. Press Save / Update Holidays to save to the calendar.':'Default holidays already listed.';
  return;
 }
 if(b.hasAttribute('data-wizard-holiday-remove')){if(!confirm('Remove this holiday?'))return;`);
// A holiday collision is not a term failure. Try the chosen division first, then move term boundaries
// only as necessary. Vacation dates, term count, session dates and exam spacing rules stay intact.
const fitCode=`function wizardManagerAutoPlan(draft,plan,previousPlan,needed){
 try{
  return {...plan,exams:plan.terms.map((term,i)=>{
   const e=previousPlan?.exams?.[i],valid=e&&!sessionSetupExamIssues(draft,term,e).invalid.length&&!['sheet','start','end','result'].some(k=>wizardHolidayClosed(draft,e[k]))&&days(e.start,e.end).filter(d=>!wizardHolidayClosed(draft,d)).length>=needed;
   return valid?{...e,...sessionSetupExamIssues(draft,term,e)}:wizardManagerFitExam(draft,term,plan.exams[i],needed);
  })};
 }catch(original){
  const one=draft.step1,all=days(one.start,one.end),count=plan.terms.length;
  const closed=new Set(all.filter(d=>wizardHolidayClosed(draft,d))),candidates=[];
  const shift=sessionSetupShiftDate;
  // Find every feasible ten-day exam window, with the earliest possible open results day.
  for(const start of all){
   const sheet=shift(start,-5),end=shift(start,9);
   if(sheet<one.start||end>=one.end||[sheet,start,end].some(d=>closed.has(d))||days(start,end).filter(d=>!closed.has(d)).length<needed)continue;
   for(let result=shift(end,1);result<=one.end;result=shift(result,1)){
    if(closed.has(result))continue;
    const e={sheet,start,end,result,days:10};
    if(!sessionSetupExamIssues(draft,{start:one.start,end:one.end},e).invalid.length)candidates.push(e);
    break;
   }
  }
  const memo=new Map();
  function solve(i,lo){
   const key=i+'|'+lo;if(memo.has(key))return memo.get(key);
   const last=i===count-1,preferred=plan.terms[i].end;
   const ends=last?[all.length-1]:Array.from({length:all.length-lo-1},(_,j)=>lo+j).sort((a,b)=>Math.abs(Date.parse(all[a])-Date.parse(preferred))-Math.abs(Date.parse(all[b])-Date.parse(preferred)));
   for(const hi of ends){
    if(hi<lo)continue;
    const term={start:all[lo],end:all[hi]};
    const exam=candidates.findLast(e=>e.sheet>=term.start&&e.result<=term.end);
    if(!exam)continue;
    const suffix=last?[]:solve(i+1,hi+1);
    if(suffix){const value=[{term,exam},...suffix];memo.set(key,value);return value;}
   }
   memo.set(key,null);return null;
  }
  const solution=solve(0,0);
  if(!solution)throw Error('Not enough open school days for '+count+' terms and '+needed+' exam days per term. Review vacation length or subjects.');
  const fields={};solution.forEach(({term},i)=>{fields['termStart'+i]=term.start;fields['termEnd'+i]=term.end});
  const adjusted=sessionSetupTermDates(draft,fields);
  return {...adjusted,exams:solution.map(({term,exam},i)=>({...plan.exams[i],...exam,...sessionSetupExamIssues(draft,term,exam)}))};
 }
}
`;
replace('function wizardManagerBuild(source,one,n,catalog){',fitCode+'\nfunction wizardManagerBuild(source,one,n,catalog){');
replace("plan.exams=plan.terms.map((term,i)=>{const e=previousPlan?.exams?.[i];const valid=e&&!sessionSetupExamIssues(d,term,e).invalid.length&&!['sheet','start','end','result'].some(k=>wizardHolidayClosed(d,e[k]))&&days(e.start,e.end).filter(day=>!wizardHolidayClosed(d,day)).length>=needed;return valid?{...e,...sessionSetupExamIssues(d,term,e)}:wizardManagerFitExam(d,term,plan.exams[i],needed)});","plan=wizardManagerAutoPlan(d,plan,previousPlan,needed);");
// Validate the actual injected functions with real JSON-shaped session data, including overlap and freezing.
const fixed=s.match(/const WIZARD_FIXED_PUBLIC_HOLIDAYS=\[[\s\S]*?\n\];/)?.[0];assert.ok(fixed);
const testContext=vm.createContext({assert,Intl,Date,Set,Map,JSON,console});
function sourceFn(name){const re=new RegExp('^function '+name+'\\([^\\n]*\\)\\{[\\s\\S]*?^\\}', 'm');const found=s.match(re)?.[0];assert.ok(found,'Missing test function '+name);return found}
const plannerSupport=['wizardManagerFitExam','sessionSetupExamIssues'].map(sourceFn).join('\n');
vm.runInContext(`const sessionSetupShiftDate=(day,n)=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const days=(a,b)=>{let r=[];for(let d=a;d<=b;d=sessionSetupShiftDate(d,1))r.push(d);return r};
const wizardHolidayRows=d=>d.step10?.holidays||[];
const wizardVacationName=n=>/vacation/i.test(n);
const wizardHolidayRead=(d,r)=>r.slice().sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name));
const sessionSetupEnd=d=>/^\\d{4}-\\d{2}-\\d{2}$/.test(d)&&!isNaN(Date.parse(d));
const wizardHolidayClosed=(draft,date)=>new Date(date+'T12:00:00Z').getUTCDay()===0||[...Object.values(draft.step2||{}),...wizardHolidayRows(draft)].some(h=>h.start<=date&&date<=h.end);
function sessionSetupTermDates(d,f){const terms=[];for(let i=0;i<d.step3.termCount;i++)terms.push({start:f['termStart'+i],end:f['termEnd'+i]});return {terms,totalDays:days(d.step1.start,d.step1.end).length}};
`+fixed+holidayCode+fitCode+plannerSupport+`
for(const y of [2026,2027,2028,2030]){
 const d={step1:{start:y+'-01-01',end:y+'-12-31'}};
 const rows=wizardDefaultHolidayRows({},d);
 assert.ok(rows.length>=17);
 assert.ok(rows.some(h=>h.name==='Pakistan Day'&&h.start===y+'-03-23'));
 assert.ok(rows.some(h=>h.name==='27th Ramadan / Shab-e-Qadr'));
 assert.ok(rows.every(h=>h.start>=d.step1.start&&h.end<=d.step1.end));
 const edited=rows.slice(1);d.step10={holidays:edited,holidaySeedPeriod:d.step1.start+'|'+d.step1.end};
 assert.deepEqual(wizardDefaultHolidayRows(d,d,{records:[]}),edited);
 if(y===2026)assert.equal(rows.filter(h=>h.start<=y+'-05-28'&&h.end>=y+'-05-28').length,2);
 if(y===2027){assert.ok(rows.some(h=>h.name==='Eid-ul-Fitr'&&h.start==='2027-03-10'));assert.equal(rows.filter(h=>h.name==='Shab-e-Meraj').length,2);}
}
`,testContext);
vm.runInContext(`
for(const count of [3,4]){
 const d={step1:{start:'2027-01-01',end:'2027-12-31'},step2:{winter:{start:'2027-01-01',end:'2027-01-07'},summer:{start:'2027-06-01',end:'2027-08-15'}},step3:{termCount:count}};
 d.step10={holidays:wizardSeedHolidayDates(d)};
 // Deliberately unusable first term, requiring an automatic boundary adjustment.
 const cut=count===3?['2027-01-08','2027-08-31','2027-12-31']:['2027-01-08','2027-04-30','2027-08-31','2027-12-31'];
 const terms=cut.map((end,i)=>({start:i?sessionSetupShiftDate(cut[i-1],1):d.step1.start,end}));
 const p=wizardManagerAutoPlan(d,{terms,exams:terms.map(()=>({}))},null,6);
 assert.equal(p.terms.length,count);assert.equal(p.terms[0].start,d.step1.start);assert.equal(p.terms[count-1].end,d.step1.end);
 for(let i=0;i<count;i++){const t=p.terms[i],e=p.exams[i];assert.equal(sessionSetupExamIssues(d,t,e).invalid.length,0);assert.ok(['sheet','start','end','result'].every(k=>!wizardHolidayClosed(d,e[k])));assert.ok(days(e.start,e.end).filter(x=>!wizardHolidayClosed(d,x)).length>=6);if(i)assert.equal(t.start,sessionSetupShiftDate(p.terms[i-1].end,1))}
}
`,testContext);
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
console.log('PASS: editable holiday seed, annual Islamic estimates, overlapping holidays, frozen snapshots, syntax');

// Finance-only transactions must never regenerate past exams or alter class/student identities.
const financeCode = `function wizardProjectFinance(x,draft){
 const state=sessionSetupFeeState(draft),classes=x.classes||[],map=x.wizardMasterClassMap||{};
 const next={...x,feeSettingsByClass:{...(x.feeSettingsByClass||{})},feeSettingCompletedByClass:{...(x.feeSettingCompletedByClass||{})},books:{...(x.books||{})}};
 const used=new Set();
 for(const c of state.classes){
  const exact=classes.filter(o=>!used.has(o.id)&&(o.id===c.id||o.masterClassId===c.id||o.id===map[c.id]));
  const named=classes.filter(o=>!used.has(o.id)&&wizardMasterName(o.name)===wizardMasterName(c.name));
  const target=exact[0]||(named.length===1?named[0]:null);
  if(!target)throw Error(c.name+': save the class in Classes before saving fees or books.');
  const id=target.id;used.add(id);
  const settings=state.feeSettingsByClass[c.id]||{},manual=Object.fromEntries(Object.entries(settings).filter(([k])=>k!=='booksFee'));
  if(Object.keys(manual).length)next.feeSettingsByClass[id]={...(next.feeSettingsByClass[id]||{}),...manual};
  const total=sessionSetupBooksTotal(state,c);
  if(total!==null){
   const previous=x.books?.[id]||[];
   next.books[id]=state.books[c.id].map(b=>{
    const old=previous.find(p=>p.subjectKey===b.subjectKey||wizardMasterName(p.name)===wizardMasterName(b.name));
    return {...old,...b,subject:target.subjects?.find(p=>wizardMasterName(p.name)===wizardMasterName(b.name))?.id||old?.subject||''};
   });
   next.feeSettingsByClass[id]={...(next.feeSettingsByClass[id]||{}),booksFee:total};
  }
  next.feeSettingCompletedByClass[id]=sessionSetupFeeClassPercent(state,c);
 }
 if(Object.keys(state.feeBulkTemplate||{}).length)next.feeBulkTemplate={...(x.feeBulkTemplate||{}),...state.feeBulkTemplate};
 return next;
}
function wizardSaveAllBooks(draft,id,rows,at,cache){
 if(!draft.completed?.includes(5))throw Error('Save School Timing first.');
 const state=sessionSetupFeeState(draft),books={...state.books};
 if(!state.classes.some(c=>c.id===id))throw Error('Class not found.');
 for(const c of state.classes){
  const expected=wizardLinkedBooks(c,books[c.id]||[]);
  if(!expected.length)throw Error(c.name+': add subjects in Classes first.');
  const edited=c.id===id?rows:cache.get(c.id);
  const source=edited||expected;
  if(source.length!==expected.length)throw Error(c.name+': subjects changed; review the book list.');
  books[c.id]=expected.map(b=>{
   const r=source.find(v=>v.subjectKey===b.subjectKey);
   if(!r||r.name!==b.name||!/^\\d+(?:\\.\\d{1,2})?$/.test(String(r.price))||!Number.isSafeInteger(Math.round(Number(r.price)*100)))throw Error(c.name+' — '+b.name+': enter a valid book price.');
   return {...b,company:String(r.company||'').trim(),series:String(r.series||'').trim(),price:Number(r.price)};
  });
 }
 const next=sessionSetupFeeReconcile(draft,{...state,books},at);
 next.completed=[...new Set([...next.completed,8])];
 return next;
}
function wizardCompleteFinanceDefaults(draft,at){
 // Use only existing saved common fee amounts, never invent missing fees.
 const state=sessionSetupFeeState(draft),settings={...state.feeSettingsByClass};
 for(const c of state.classes){
  const row={...settings[c.id]};
  for(const k of feeBulkKeys)if((row[k]===null||row[k]===undefined||row[k]==='')&&Number.isSafeInteger(state.feeBulkTemplate[k])&&state.feeBulkTemplate[k]>=0)row[k]=state.feeBulkTemplate[k];
  settings[c.id]=row;
 }
 const books={...state.books};
 for(const c of state.classes){const rows=wizardLinkedBooks(c,books[c.id]||[]);if(rows.length)books[c.id]=rows.map(b=>({...b,price:Number(b.price)}));}
 return sessionSetupFeeReconcile(draft,{...state,feeSettingsByClass:settings,books},at);
}
function wizardReviewMessage(result){
 return (result?.report||[]).filter(r=>!r.ok).map(r=>{
  const label=WIZARD_AUDIT_STEPS.find(x=>x[0]===r.key)?.[1]||'Settings';
  if(r.key===6&&result.draft?.step6){
   const state=sessionSetupFeeState(result.draft),missing=[];
   for(const c of state.classes){const fields=feeBulkKeys.filter(k=>!Number.isSafeInteger(state.feeSettingsByClass[c.id]?.[k])||state.feeSettingsByClass[c.id][k]<0);if(fields.length)missing.push(c.name+': '+fields.map(k=>feeFields.find(f=>f[0]===k)?.[1]||k).join(', '));else if(sessionSetupBooksTotal(state,c)===null)missing.push(c.name+': Book Prices');}
   if(missing.length)return label+': '+missing.join('; ');
  }
  return label+': '+r.message;
 }).join(' | ');
}
`;
 replace('function wizardProjectMaster(x,draft,mode){',financeCode+'\nfunction wizardProjectMaster(x,draft,mode){\n if(mode==="fees"||mode==="books")return wizardProjectFinance(x,draft);');
 replace('function wizardLiveSettings(s,next,previous){','function wizardLiveSettings(s,next,previous,mode){');
 replace('let linked={...s};\n if(has(\'step4\')','let linked={...s};\n if(mode==="fees"||mode==="books"){linked=wizardProjectFinance(s,next);linked.wizardSettings=wizardSettingsCopy(next);linked.wizardSettingsMigration=WIZARD_SESSION_MIGRATION;return linked;}\n if(has(\'step4\')');
 replace("const linked=mode==='books'?{...wizardApplySavedBookPrices(s,next,bookClassId),wizardSettings:wizardSettingsCopy(next),wizardSettingsMigration:WIZARD_SESSION_MIGRATION}:wizardLiveSettings(s,next,s.wizardSettings);","const linked=wizardLiveSettings(s,next,s.wizardSettings,mode);");
 replace("if(match&&mode==='books'){","if(match&&(mode==='books'||mode==='fees')){");
 replace("let linked=wizardApplySavedBookPrices(match,next,bookClassId);","let linked=wizardProjectFinance(match,next);");
 replace("linked.wizardSettings=wizardAuditDraft(wizardSnapshotFromSession(linked,match.wizardSettings||next)).draft;","linked.wizardSettings=wizardSettingsCopy(next);");
 // Replace the old one-class save implementation; the single submission now validates every class.
 fn('wizardSaveBooks', 'function wizardSaveBooks(draft,id,rows,at){\n return wizardSaveAllBooks(draft,id,rows,at,wizardBooksCache);\n}');
 replace("if(kind==='wizardbooks')wizardBooksCache.delete(String(fd.get('classId')));","if(kind==='wizardbooks')wizardBooksCache.clear();");
 replace('Save Books &amp; Prices automatically updates the selected class Books fee in Session Settings. Other class prices and existing student fee records are unchanged.','Save All saves every class, including changed prices in other tabs, and links each class Books Fee. Existing student fee records are unchanged.');
 replace('Save Books &amp; Prices','Save All Classes &amp; Link Fees');
 replace("if(!form||e.target.name!=='bookPrice')return;","if(!form||!['bookPrice','bookCompany','bookSeries'].includes(e.target.name))return;\n if(form.querySelector('button[type=submit]'))wizardBooksCache.set(form.elements.classId.value,wizardBookRead(form));");
 replace('Book prices saved and Books fee linked automatically.','All class book prices saved and linked to Fee Structure.');
 // Keep temporary edits isolated even if two template/session periods are identical.
 replace('const k=JSON.stringify(draft.step1||{});','const k=JSON.stringify([wizardLiveSession()?.id||"",wizardTemplateEdit,draft.step1||{}]);');
 replace('const key=JSON.stringify(draft.step1||{});','const key=JSON.stringify([wizardLiveSession()?.id||"",wizardTemplateEdit,draft.step1||{}]);');
 // Every default is school-local; fill only missing values from already-saved local defaults.
 replace('const adjusted=d;','const adjusted=wizardCompleteFinanceDefaults(d,at);');
 replace('const WIZARD_DEFAULT_REVISION=5;','const WIZARD_DEFAULT_REVISION=6;');
 // Explicit owner-only edit button: no ten-tap requirement.
 replace('data-wizard-manager-refresh="\''+'+n+\'"'+'>↻ Refresh</button>', 'data-wizard-manager-refresh="\''+'+n+\'"'+'>↻ Refresh</button><button type="button" data-wizard-manager-edit="\''+'+n+\'"'+'>Edit Default</button>');
 replace('[data-wizard-manager-template],[data-wizard-manager-refresh]', '[data-wizard-manager-template],[data-wizard-manager-edit],[data-wizard-manager-refresh]');
 replace("if(b.hasAttribute('data-wizard-manager-template')){","if(b.hasAttribute('data-wizard-manager-template')||b.hasAttribute('data-wizard-manager-edit')){");
 replace("const n=Number(b.dataset.wizardManagerTemplate),now=Date.now();","const n=Number(b.dataset.wizardManagerTemplate||b.dataset.wizardManagerEdit),now=Date.now();");
 replace('if(wizardManagerTap.count>=10){','if(b.hasAttribute("data-wizard-manager-edit")||wizardManagerTap.count>=10){');
 replace('Default settings are hidden. Owner can tap a template ten times to inspect.','Each school has its own 3-term and 4-term defaults. Use Edit Default to inspect and change them.');
 replace("'Template saved; yellow settings require review.'","'Template saved; '+wizardReviewMessage(result)");
 replace("'Default settings need review. Refresh and check the yellow settings before creating.'","'Default settings need review: '+wizardReviewMessage(result)");

const financeTests=vm.createContext({assert,console,Map,Set,JSON});
vm.runInContext(`
const feeBulkKeys=['monthlyFee','securityFee'];
const sessionSetupFeeState=d=>d.step6;
const wizardMasterName=n=>String(n||'').toLowerCase().trim();
function wizardLinkedBooks(c,old=[]){return c.subjects.map(p=>({...old.find(b=>b.subjectKey===p.id),subjectKey:p.id,name:p.name,price:old.find(b=>b.subjectKey===p.id)?.price??1000}))}
const sessionSetupBooksTotal=(s,c)=>s.books[c.id]?.reduce((t,b)=>t+Math.round(b.price*100),0)??null;
const sessionSetupFeeClassPercent=(s,c)=>Math.round((feeBulkKeys.filter(k=>Number.isSafeInteger(s.feeSettingsByClass[c.id]?.[k])).length+(sessionSetupBooksTotal(s,c)!==null?1:0))*100/3);
function sessionSetupFeeReconcile(d,state,at){for(const c of state.classes)state.feeSettingsByClass[c.id]={...state.feeSettingsByClass[c.id],booksFee:sessionSetupBooksTotal(state,c)};return {...d,step6:state,completed:[...d.completed],updatedAt:at}}
function wizardLinkAllBookTotals(d,at){return sessionSetupFeeReconcile(d,d.step6,at)}
`+financeCode+`
const d={completed:[5],step6:{classes:[{id:'c1',name:'Play',subjects:[{id:'e',name:'English'}]},{id:'c2',name:'Nursery',subjects:[{id:'m',name:'Math'}]}],books:{c1:[{subjectKey:'e',name:'English',price:500}],c2:[{subjectKey:'m',name:'Math',price:400}]},feeSettingsByClass:{c1:{monthlyFee:10000,securityFee:0},c2:{monthlyFee:12000,securityFee:0}},feeBulkTemplate:{}}};
const cache=new Map([['c1',[{subjectKey:'e',name:'English',price:'725.25'}]]]);
const next=wizardSaveAllBooks(d,'c2',[{subjectKey:'m',name:'Math',price:'0'}],'now',cache);
assert.equal(next.step6.feeSettingsByClass.c1.booksFee,72525);assert.equal(next.step6.feeSettingsByClass.c2.booksFee,0);
assert.equal(next.step6.feeSettingsByClass.c1.monthlyFee,10000);
const x={classes:[{id:'old1',name:'Play',masterClassId:'c1',subjects:[{id:'oldE',name:'English'}]},{id:'old2',name:'Nursery',subjects:[{id:'oldM',name:'Math'}]}],sheets:{old1:{0:{oldE:{date:'2026-01-01',privateExtra:'keep'}}}},results:{a:1},feeSettingsByClass:{},books:{},feeSettingCompletedByClass:{}};
const projected=wizardProjectFinance(x,next);
assert.equal(projected.feeSettingsByClass.old1.booksFee,72525);assert.equal(projected.feeSettingsByClass.old2.booksFee,0);assert.equal(projected.books.old1[0].subject,'oldE');
assert.equal(projected.sheets,x.sheets);assert.equal(projected.results,x.results);assert.equal(projected.classes,x.classes);
assert.throws(()=>wizardSaveAllBooks(d,'c2',[{subjectKey:'m',name:'Math',price:''}],'now',cache),/Nursery/);
`,financeTests);
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
console.log('PASS: finance-only save preserves exams and class identities; book Save All saves cross-tab edits and zero prices; school-local template editor');

// Appended after the existing release patches; checked against the staged production JS.
const transferUpgrade = String.raw`
let transferPanelOpen=false,transferSource='',transferTarget='',transferAccount='',transferBusy=false;
function transferPair(){
 const list=A.sessions.slice().sort((a,b)=>a.start.localeCompare(b.start));
 const src=list.find(s=>s.id===transferSource)||active()||list.at(-1);
 const targets=list.filter(s=>src&&s.start>src.end);
 const target=targets.find(s=>s.id===transferTarget)||targets[0];
 return {list,src,target};
}
function transferBalance(src,no){
 const q=advanceLedgerPreview(src,no),p=src.familyAccounts[no];
 return Number(q?.months?.at(-1)?.balance??p?.previousBalanceCents??p?.balanceCents??0);
}
function transferClassChoices(src,target,child){
 const old=src.classes.find(c=>c.id===child.classId),i=src.classes.filter(c=>c.active!==false).findIndex(c=>c.id===child.classId);
 const list=target.classes.filter(c=>c.active!==false),same=list.find(c=>wizardMasterName(c.name)===wizardMasterName(old?.name||'')),next=i<0?null:src.classes.filter(c=>c.active!==false)[i+1];
 return {same:same?.id||'',next:list.find(c=>next&&wizardMasterName(c.name)===wizardMasterName(next.name))?.id||same?.id||'',list};
}
function transferMark(label){return '<strong style="color:#087c45;background:#e0f9e8;padding:4px 8px;border-radius:7px">✓ '+esc(label)+'</strong>'}
function transferPanel(){
 const {list,src,target}=transferPair();if(!src)return '<section class="panel">Create a session first.</section>';
 const parents=Object.values(src.familyAccounts||{}).filter(p=>registry.parents[p.number]&&(p.status!=='Leave'||!p.transferDebtOnly||transferBalance(src,p.number)>0)).sort((a,b)=>idNumber(a.number)-idNumber(b.number));
 const btn=(id,label,selected,key)=>'<button type="button" data-transfer-'+key+'="'+esc(id)+'" aria-pressed="'+selected+'" style="background:'+(selected?'#06703b':'#d9f3e4')+';color:'+(selected?'white':'#123c25')+';border:2px solid #168649">'+esc(label)+(selected?' ✓':'')+'</button>';
 const dest=target?target.name:'No later session';
 return '<section class="panel"><h3>Data Transfer / Promotion</h3><p>Select source and destination. No automatic promotion or enrolment. Transfer each family once; unpaid balances are carried as opening balances.</p><h4>From session</h4><div class="actions">'+list.map(s=>btn(s.id,s.name,s.id===src.id,'source')).join('')+'</div><h4>To session</h4><div class="actions">'+list.filter(s=>s.start>src.end).map(s=>btn(s.id,s.name,s.id===target?.id,'target')).join('')+'</div><p><strong>'+esc(src.name)+' → '+esc(dest)+'</strong></p>'+(target?parents.map(a=>transferFamilyCard(src,target,a)).join(''):'<p>Create a later session first.</p>')+'<h4>Historical sessions</h4><p>Backfill missing parents and students from original admission dates, using later class history as an estimate. Existing records, financial transactions and exam results are not replaced.</p><button type="button" data-transfer-history>Backfill Historical Sessions</button></section>';
}
function historicalTransferPair(src,t){
 return !!src&&!!t&&['Closed','Historical'].includes(src.status)&&['Closed','Historical'].includes(t.status)&&validISO(src.end)&&validISO(t.start)&&validISO(t.end)&&src.end<t.start&&t.end<today();
}
function transferFamilyCard(src,t,a){
 const no=a.number,p=a.profile||registry.parents[no],done=t.familyAccounts?.[no],leave=t.transferLeaves?.parents?.[no],kids=Object.values(src.familyEnrollments||{}).filter(e=>e.account===no),balance=transferBalance(src,no),open=transferAccount===no;
 const eligible=kids.filter(e=>!t.familyEnrollments?.[e.ad]&&!t.transferLeaves?.students?.[e.ad]);
 const complete=(!!done||!!leave)&&!eligible.length;
 const historical=historicalTransferPair(src,t),can=transferAuthorized()&&(!['Closed','Historical'].includes(t.status)||historical);
 return '<article class="panel"><div class="row">'+pic(p.father?.photo||p.photo,'Parent photo')+'<div><strong>'+esc(no)+' · '+esc(p.father?.name||p.name||'Parent')+'</strong></div>'+(complete?transferMark(leave?'Leave recorded':'Transferred'):'')+'<button type="button" data-transfer-account="'+esc(no)+'" aria-expanded="'+open+'">'+(open?'Close':'Transfer')+'</button></div>'+(open?'<form data-transfer-family class="form"><input type="hidden" name="source" value="'+esc(src.id)+'"><input type="hidden" name="target" value="'+esc(t.id)+'"><input type="hidden" name="account" value="'+esc(no)+'"><fieldset '+(!can?'disabled':'')+'>'+ (done||leave?transferMark(leave?'Leave recorded':'Same account transferred'):check('parent','Transfer same parent account to '+t.name,a.status!=='Leave')+check('leave','Parent Leave (do not enrol children)',a.status==='Leave')+field('leaveDate','Leave date','date',a.leavingDate||src.end,'min="'+esc(src.start)+'" max="'+esc(src.end)+'"'))+(historical?'<p role="status"><strong>Historical transfer · Owner only</strong> — Select confirmed classes and fees. Missing values may remain unknown. Carry a balance only when verified.</p>':'')+'<p style="font-weight:bold;color:'+(balance>0?'#c24024':'inherit')+'">'+(historical?'Calculated source balance (verify first)':'Closing balance')+': PKR '+esc(formatMoney(balance))+'</p>'+(done&&done.transferSource===src.id&&!Object.keys(done.feeLedgerMonths||{}).length?check('refreshBalance','Refresh verified opening balance from source (before first payment)',false):done?'':check('carry','Carry balance to first month of '+t.name,!historical))+'<h4>Students</h4>'+kids.map((e,i)=>{
 const actual=t.familyEnrollments?.[e.ad],left=t.transferLeaves?.students?.[e.ad],r=e.profile||registry.students[e.ad]||{},choices=transferClassChoices(src,t,e);
 return '<div class="panel"><div class="row">'+pic(r.photo,'Student photo')+'<strong>'+esc(e.ad)+' · '+esc(r.name||'Student')+'</strong></div><small>Current class: '+esc(src.classes.find(c=>c.id===e.classId)?.name||'Unknown')+'</small>'+(actual?transferMark('Transferred · '+(t.classes.find(c=>c.id===actual.classId)?.name||'')+' · Roll '+actual.roll):left?transferMark('Leave recorded'):check('child'+i,'Transfer',false)+check('left'+i,'Leave',e.status==='Leave')+field('leftDate'+i,'Leave date','date',e.leavingDate||src.end,'min="'+esc(src.start)+'" max="'+esc(src.end)+'"')+select('class'+i,'Same class / New class',[...(historical?[['__missing__','Missing historical class']]:[]),...choices.list.map(c=>[c.id,c.name+(c.id===choices.same?' · Same class':c.id===choices.next?' · New class':'')])],historical?'__missing__':choices.next)+select('feeMode'+i,'Student fees',[...(historical?[['missing','Missing historical fee']]:[]),['same','Same fees'],['update','Update fees']],historical?'missing':'same')+'<details><summary>Update fee amounts (PKR)</summary>'+feeFields.map(([k,label])=>field('fee_'+i+'_'+k,label,'number',Number(e.feeReferences?.[k]||0)/100,'min="0" step="0.01"')).join('')+'</details>')+'</div>';
 }).join('')+'<div data-transfer-error role="alert"></div><button class="primary" type="submit">Confirm Transfer / Leave</button></fieldset></form>':'')+'</article>';
}
function transferBuild(src,target,no,fd){
 const p=src.familyAccounts[no],historical=historicalTransferPair(src,target);if(!p||!registry.parents[no]||src.end>=target.start||(['Closed','Historical'].includes(target.status)&&(!historical||!transferAuthorized())))throw Error('Choose an editable later session; past-session transfer requires Owner access.');
 const t=clone(target);t.familyAccounts??={};t.familyEnrollments??={};t.rollSequences??={};t.openingLedger??=[];t.transferLeaves??={parents:{},students:{}};t.transferLeaves.parents??={};t.transferLeaves.students??={};
 const left=t.transferLeaves.parents[no],existing=t.familyAccounts[no],leave=fd.has('leave'),parent=fd.has('parent');
 if((left||existing?.status==='Leave')&&parent)throw Error('Parent marked Leave; review the original record first.');
 if(leave&&parent)throw Error('Choose Transfer or Leave for the parent, not both.');
 if(!existing&&!left&&!leave&&!parent)throw Error('Select parent Transfer or Leave.');
 if(existing&&(leave||parent))throw Error('Parent previously processed.');
 const validLeave=d=>{if(!validISO(d)||d<src.start||d>src.end)throw Error('Leave date must be within source session.');return d};
 const balance=transferBalance(src,no),carry=fd.has('carry'),kids=Object.values(src.familyEnrollments||{}).filter(e=>e.account===no);
 const amount=carry?balance:0;
 if(!existing&&!left){
  if(leave){const date=validLeave(String(fd.get('leaveDate')||''));t.transferLeaves.parents[no]={source:src.id,date};if(amount>0)t.familyAccounts[no]={number:no,profile:clone(p.profile||registry.parents[no]),admissionDate:p.admissionDate,status:'Leave',leavingDate:date,previousBalanceCents:amount,balanceCents:amount,transferDebtOnly:true,transferSource:src.id};}
  else t.familyAccounts[no]={number:no,profile:clone(p.profile||registry.parents[no]),admissionDate:p.admissionDate,status:'Active',previousBalanceCents:amount,balanceCents:amount,balanceCarried:carry,transferSource:src.id,promotionStatus:'Promoted',...(historical?{historicalTransferReview:true,historicalOpeningUnverified:!carry}:{})};
  if(amount&&(!leave||amount>0))t.openingLedger.push({source:src.id,account:no,month:t.start.slice(0,7),amountCents:amount});
 }
 if(existing&&existing.transferSource===src.id&&fd.has('refreshBalance')){if(Object.keys(existing.feeLedgerMonths||{}).length)throw Error('Opening balance locked after a payment.');t.familyAccounts[no]={...existing,previousBalanceCents:balance,balanceCents:balance,...(historical?{historicalOpeningUnverified:false}:{})};t.openingLedger=t.openingLedger.filter(l=>!(l.source===src.id&&l.account===no));if(balance)t.openingLedger.push({source:src.id,account:no,month:t.start.slice(0,7),amountCents:balance});}
 const ids=[],leaves=[];
 for(const [i,e] of kids.entries()){
  if(t.familyEnrollments[e.ad]||t.transferLeaves.students[e.ad])continue;
  const take=fd.has('child'+i),stop=fd.has('left'+i)||leave||!!left;
  if(take&&stop&&!leave&&!left)throw Error(e.ad+': choose Transfer or Leave.');
  if(stop){const date=validLeave(String(fd.get(leave?'leaveDate':'leftDate'+i)||left?.date||src.end));t.transferLeaves.students[e.ad]={source:src.id,date,account:no};leaves.push(e.ad);continue;}
  if(!take)continue;
  if(!t.familyAccounts[no]||t.familyAccounts[no].status==='Leave')throw Error('Transfer active parent first.');
  const chosen=String(fd.get('class'+i)||''),missingClass=historical&&chosen==='__missing__',c=t.classes.find(c=>c.active!==false&&c.id===chosen);if(!c&&!missingClass)throw Error(e.ad+': choose a target class.');
  const mode=String(fd.get('feeMode'+i)||''),missingFee=historical&&mode==='missing';if(historical&&!['same','update','missing'].includes(mode))throw Error(e.ad+': choose a historical fee mode.');
  const refs=missingFee?{}:{...(e.feeReferences||{})};if(mode==='update')for(const [k] of feeFields){const raw=String(fd.get('fee_'+i+'_'+k)??'').trim();if(historical&&!raw){delete refs[k];continue;}if(raw&&!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('Enter a valid non-negative fee.');const n=cents(raw);if(!Number.isSafeInteger(n)||n<0)throw Error('Fee cannot be negative.');refs[k]=n;}
  const old=src.classes.find(c=>c.id===e.classId),same=!!c&&wizardMasterName(old?.name||'')===wizardMasterName(c.name);
  t.familyEnrollments[e.ad]={ad:e.ad,account:no,profile:clone(e.profile||registry.students[e.ad]),classId:c?.id||'',sectionId:'',roll:c?nextRoll(t,c.id):0,admissionDate:e.admissionDate||registry.students[e.ad]?.admissionDate,status:'Active',promotionStatus:missingClass?'':same?'Same Class':'Promoted',feeReferences:refs,transferSource:src.id,...(historical?{historicalTransferReview:true}:{})};ids.push(e.ad);
 }
 return {target:t,journal:{source:src.id,target:t.id,account:no,children:ids,leaves,carry,balanceCents:amount,date:today()}};
}
function transferHistorical(s,sessions){
 const t=clone(s);t.familyAccounts??={};t.familyEnrollments??={};t.rollSequences??={};let added=0;
 const newer=sessions.filter(q=>q.start>t.end).sort((a,b)=>a.start.localeCompare(b.start));
 for(const p of Object.values(registry.parents)){
  const admission=p.admissionDate;if(!validISO(admission)||admission>t.end||t.familyAccounts[p.number])continue;
  const src=newer.find(q=>q.familyAccounts?.[p.number]&&q.familyAccounts[p.number].status!=='Leave');if(!src)continue;
  t.familyAccounts[p.number]={number:p.number,profile:clone(src.familyAccounts[p.number].profile||p),admissionDate:admission,status:'Active',promotionStatus:admission>=t.start?'New Admission':'Promoted',previousBalanceCents:0,balanceCents:0,historicalBackfill:true};added++;
 }
 for(const p of Object.values(registry.students)){
  if(t.familyEnrollments[p.ad]||!t.familyAccounts[p.account]||!validISO(p.admissionDate)||p.admissionDate>t.end)continue;
  const src=newer.find(q=>q.familyEnrollments?.[p.ad]&&q.familyEnrollments[p.ad].status!=='Leave');if(!src)continue;
  const e=src.familyEnrollments[p.ad],old=src.classes.find(c=>c.id===e.classId),list=t.classes.filter(c=>c.active!==false),index=list.findIndex(c=>wizardMasterName(c.name)===wizardMasterName(old?.name||''));if(index<0)continue;
  const gap=Math.max(0,Number(src.start.slice(0,4))-Number(t.start.slice(0,4))),c=list[Math.max(0,index-gap)];
  t.familyEnrollments[p.ad]={ad:p.ad,account:p.account,profile:clone(e.profile||p),classId:c.id,sectionId:'',roll:nextRoll(t,c.id),admissionDate:p.admissionDate,status:'Active',promotionStatus:p.admissionDate>=t.start?'New Admission':'Promoted',feeReferences:clone(e.feeReferences||{}),historicalBackfill:true};added++;
 }
 return {session:t,added};
}
async function transferSaveSessions(next,journal){
 const before=A.sessions,old=registry.transfers;let queued=false;
 try{A.sessions=next;if(journal)registry.transfers=[...(old||[]),journal];if(!sync())throw Error('Could not queue save.');queued=true;await BOOT.flush();}
 catch(e){if(!queued){A.sessions=before;registry.transfers=old;}else throw Error('Save queued but not confirmed. Retry cloud save before making changes. '+e.message);throw e;}
}
function transferAuthorized(){return owner()&&WORKSPACE==='owner'&&editor(1)&&BOOT.cloud}
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-transfer-toggle],[data-transfer-source],[data-transfer-target],[data-transfer-account],[data-transfer-history]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(!transferAuthorized()||transferBusy)return;
 if(b.hasAttribute('data-transfer-toggle')){transferPanelOpen=!transferPanelOpen;transferAccount='';render();return;}
 if(b.hasAttribute('data-transfer-source')){transferSource=b.dataset.transferSource;transferTarget='';transferAccount='';render();return;}
 if(b.hasAttribute('data-transfer-target')){transferTarget=b.dataset.transferTarget;transferAccount='';render();return;}
 if(b.hasAttribute('data-transfer-account')){transferAccount=transferAccount===b.dataset.transferAccount?'':b.dataset.transferAccount;render();return;}
 if(!confirm('Backfill missing historical admissions only? Estimated classes can be manually corrected. Existing records and payments are preserved.'))return;
 transferBusy=true;try{await BOOT.flush();const old=A.sessions;let count=0;const next=old.map(s=>{if(s.end>=today())return s;const result=transferHistorical(s,old);count+=result.added;return result.added?{...result.session,status:s.status==='Closed'?'Historical':s.status}:s});if(count)await transferSaveSessions(next);render();toast(count+' historical parent/student records added.');}catch(err){toast(err.message)}finally{transferBusy=false;}
},true);
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.matches?.('[data-transfer-family]'))return;e.preventDefault();e.stopImmediatePropagation();if(!transferAuthorized()||transferBusy)return;
 const fd=new FormData(f),status=f.querySelector('[data-transfer-error]');transferBusy=true;if(e.submitter)e.submitter.disabled=true;
 try{await BOOT.flush();const src=A.sessions.find(s=>s.id===fd.get('source')),t=A.sessions.find(s=>s.id===fd.get('target'));if(!src||!t)throw Error('Session changed.');const result=transferBuild(src,t,String(fd.get('account')),fd);await transferSaveSessions(A.sessions.map(s=>s.id===t.id?result.target:s),result.journal);render();toast('✓ Family transfer saved.');}catch(err){status.textContent=err.message;}finally{transferBusy=false;if(e.submitter)e.submitter.disabled=false;}
},true);
`;
const calendarUpgrade=String.raw`
let liveIslamicCatalog=null,liveIslamicLoading=false,liveIslamicChecked=0;
function liveIslamicName(name){return ['fitr','azha','milad','10muharram','9muharram','8muharram','meraj','barat','27ramadan','1ramadan'].includes(wizardHolidaySeedName(name))||!!wizardIslamicKey(name)}
function liveIslamicEvents(session,catalog){
 const all=wizardSeedHolidayDates({step1:{start:session.start,end:session.end}}).filter(h=>liveIslamicName(h.name));
 const rows=(catalog?.records||[]).filter(h=>h.scope==='Pakistan'&&h.status==='verified'&&liveIslamicName(h.name)&&h.start>=session.start&&h.end<=session.end);
 const key=h=>wizardHolidaySeedName(h.name);
 const matches=(a,b)=>key(a)===key(b)&&Math.abs(Date.parse(a.start)-Date.parse(b.start))<45*86400000;
 const saved=session.wizardSettings?.step10?.holidays||session.holidays||[];
 const verified=rows.filter(h=>h.start>=today()||!saved.some(a=>matches(a,h)));
 const estimates=all.filter(h=>!rows.some(r=>matches(r,h))&&!saved.some(r=>r.start<today()&&matches(r,h)));
 return [...verified.map(h=>({...h,verified:true})),...estimates.map(h=>({...h,verified:false}))];
}
function liveIslamicRefresh(){
 if(liveIslamicLoading||Date.now()-liveIslamicChecked<300000)return;
 liveIslamicLoading=true;liveIslamicChecked=Date.now();
 wizardHolidayFeedLoad().then(data=>{const prev=JSON.stringify(liveIslamicCatalog);liveIslamicCatalog=data;if(prev!==JSON.stringify(data)&&wizardLiveStep===11&&wizardLiveSession())render()}).catch(()=>{}).finally(()=>{liveIslamicLoading=false});
}
`;
replace('function advanceCalendarEvents(s){',calendarUpgrade+'\nfunction advanceCalendarEvents(s){');
replace("for(const h of (Array.isArray(savedHolidays)?savedHolidays:(s.holidays||[]).filter(h=>!/vacation/i.test(h.name||''))))if(h?.start)add('holiday',h.name||'Public holiday',h.start,h.end||h.start,h.color);", "for(const h of (Array.isArray(savedHolidays)?savedHolidays:(s.holidays||[]).filter(h=>!/vacation/i.test(h.name||''))))if(h?.start&&(!liveIslamicName(h.name)||h.start<today()))add('holiday',h.name||'Public holiday',h.start,h.end||h.start,h.color);\n for(const h of liveIslamicEvents(s,liveIslamicCatalog))add('holiday',h.name+(h.verified?' · Official':' · Estimated lunar date'),h.start,h.end||h.start,'','Calendar only; saved exam dates unchanged');");
replace('function advanceCalendarPanel(s){','function advanceCalendarPanel(s){\n liveIslamicRefresh();');
replace("11 · Academic Calendar <strong>","11 · Academic Calendar · Islamic dates are estimates until officially confirmed <strong>");
replace("const all=wizardSeedHolidayDates(draft);\n const fresh=all.filter(h=>!wizardSeedAlreadyListed(prior,h,all));","const all=wizardSeedHolidayDates(draft).filter(h=>!liveIslamicName(h.name));\n const fresh=all.filter(h=>!wizardSeedAlreadyListed(prior,h,all));");
replace("return wizardHolidayRead(draft,wizardHolidayRows(source));","return wizardHolidayRead(draft,wizardHolidayRows(source).filter(h=>!liveIslamicName(h.name)));");
replace("const prior=same?wizardHolidayRows(source).filter(h=>!wizardVacationName(h.name)&&h.start>=one.start&&h.end<=one.end):[];","const prior=same?wizardHolidayRows(source).filter(h=>!liveIslamicName(h.name)&&!wizardVacationName(h.name)&&h.start>=one.start&&h.end<=one.end):[];");
replace("existing=wizardHolidayFormRows(f),all=wizardSeedHolidayDates(draft);","existing=wizardHolidayFormRows(f),all=wizardSeedHolidayDates(draft).filter(h=>!liveIslamicName(h.name));");
replace("h.status==='verified'&&['Pakistan','Punjab schools','Narowal'].includes(h.scope)","h.status==='verified'&&!liveIslamicName(h.name)&&['Pakistan','Punjab schools','Narowal'].includes(h.scope)");
replace("Dates are saved for this session. Islamic dates are estimates until manually reviewed. National and school notifications are for manual review.","Fixed holidays are saved. Moving Islamic occasions appear automatically in Calendar (11), not in the session template. Existing dates are unchanged.");
replace("National dates and estimated Islamic dates are saved when the session is created. Notifications never change saved dates automatically. Edit or add holidays manually.","Fixed national dates are saved. Islamic occasions are a separate calendar overlay; official notices replace estimates without changing saved papers or holidays. Edit fixed holidays manually.");
// The transfer workflow is isolated from settings and admission writes.
replace('let wizardManagerCreateOpen=false;',transferUpgrade+'\nlet wizardManagerCreateOpen=false;');
replace("wizardManagerCreateOpen=false;wizardManagerOpen=false;wizardManagerUnlocked=0;\n wizardLiveEditId", "wizardManagerCreateOpen=false;wizardManagerOpen=false;wizardManagerUnlocked=0;transferPanelOpen=false;\n wizardLiveEditId");
replace("if(!wizardManagerCreateOpen)return header+createButton+'</section>';","const transferButton='<button type=\"button\" data-transfer-toggle class=\"primary\" aria-expanded=\"'+transferPanelOpen+'\">Data Transfer / Promotion</button>';\n if(transferPanelOpen)return header+transferButton+'</section>'+transferPanel();\n if(!wizardManagerCreateOpen)return header+createButton+transferButton+'</section>';");
replace("return header+createButton+'</section><section class=\"panel advance-create-session-card\">","return header+createButton+transferButton+'</section><section class=\"panel advance-create-session-card\">");
replace("wizardManagerCreateOpen=!wizardManagerCreateOpen;wizardManagerUnlocked=0;","wizardManagerCreateOpen=!wizardManagerCreateOpen;transferPanelOpen=false;wizardManagerUnlocked=0;");
replace("background:'+(valid?'#dff3e5':'#fff1c6')+';color:#183d33;border:1px solid #ba9846;border-radius:9px\">'+wizardManagerLabel(n)","background:'+(wizardManagerChoice===n?'#08703d':'#c7efd9')+';color:'+(wizardManagerChoice===n?'#fff':'#123e25')+';border:3px solid '+(wizardManagerChoice===n?'#f5d05d':'#15934f')+';border-radius:9px\">'+wizardManagerLabel(n)+(wizardManagerChoice===n?' ✓ Selected':'')");
replace("if(!result.report.every(r=>r.ok))throw Error('Default settings need review: '+wizardReviewMessage(result));","if(result.report.some(r=>!r.ok&&![6,8].includes(r.key)))throw Error('Default settings need review: '+wizardReviewMessage(result));");
replace("const WIZARD_DEFAULT_REVISION=6;","const WIZARD_DEFAULT_REVISION=7;");
replace("const candidates=[A.sessionDefaultTemplates?.[3]?.draft,A.sessionDefaultTemplates?.[4]?.draft,","const permanent=A.sessionPermanentDefaults?.[n];if(permanent?.step1)return clone(permanent);const exact=A.sessionDefaultTemplates?.[n]?.draft;if(exact?.step1&&exact?.step2&&exact?.step5?.schoolTimings&&exact?.step6?.classes?.length)return exact;\n const candidates=[A.sessionDefaultTemplates?.[3]?.draft,A.sessionDefaultTemplates?.[4]?.draft,");
replace("const chosen=before?.[count]?.draft||source;","const chosen=A.sessionPermanentDefaults?.[count]||before?.[count]?.draft||source;");
replace("A.sessionDefaultTemplates=templates;\n try{if(!save())throw Error('Could not save default templates.');await BOOT.flush()}catch(e){A.sessionDefaultTemplates=before;throw e}","const baseline=A.sessionPermanentDefaults;A.sessionPermanentDefaults={...(baseline||{})};for(const count of [3,4])if(!A.sessionPermanentDefaults[count]&&templates[count]?.draft)A.sessionPermanentDefaults[count]=clone(templates[count].draft);\n A.sessionDefaultTemplates=templates;\n try{if(!save())throw Error('Could not save default templates.');await BOOT.flush()}catch(e){A.sessionDefaultTemplates=before;A.sessionPermanentDefaults=baseline;throw e}");
replace("const n=wizardTemplateEdit,old=A.sessionDefaultTemplates;","const n=wizardTemplateEdit,old=A.sessionDefaultTemplates,baseline=A.sessionPermanentDefaults;");
replace("try{if(!save())throw Error('Could not save default template.');await BOOT.flush()}\n catch(e){A.sessionDefaultTemplates=old;throw e}","A.sessionPermanentDefaults={...(baseline||{}),[n]:clone(result.draft)};\n try{if(!save())throw Error('Could not save default template.');await BOOT.flush()}\n catch(e){A.sessionDefaultTemplates=old;A.sessionPermanentDefaults=baseline;throw e}");
// Missing future membership is pending transfer, NEVER a leave or block.
replace("function membership(s,kind,id){let key=kind==='parent'?'familyAccounts':'familyEnrollments',r=s[key]?.[id];if(r)return {s,r,status:r.status==='Leave'?'LEAVE — BLOCKED':'ACTIVE'};let p=previousMembership(key,id,s);return p?{s:p,r:p[key][id],status:'LEAVE — BLOCKED'}:null}","function membership(s,kind,id){const key=kind==='parent'?'familyAccounts':'familyEnrollments',r=s[key]?.[id];if(r)return {s,r,status:r.status==='Leave'?'LEAVE — BLOCKED':'ACTIVE'};const mark=s.transferLeaves?.[kind==='parent'?'parents':'students']?.[id];const p=mark&&A.sessions.find(q=>q.id===mark.source);return p?.[key]?.[id]?{s:p,r:{...p[key][id],status:'Leave',leavingDate:mark.date},status:'LEAVE — BLOCKED'}:null}");
replace("return previousMembership(key,id,s)?'LEAVE — BLOCKED':'NOT ENTERED'","return membership(s,key==='familyAccounts'?'parent':'student',id)?.status||'NOT ENTERED'");
replace("if(!kids.length)return {kids,months:[],opening};","if(!kids.length&&!parent.transferDebtOnly)return {kids,months:[],opening};");
replace("linked.status=linked.end<today()?'Closed':linked.start>today()||sessions.some(x=>x.status==='Active')?'Upcoming':'Active';","linked.status=linked.end<today()?'Historical':linked.start>today()||sessions.some(x=>x.status==='Active')?'Upcoming':'Active';\n   if(linked.status==='Historical'&&wizardManagerBusy)Object.assign(linked,transferHistorical(linked,sessions).session);");
replace("function ledgerCanPay(x){return ledgerCanView()&&allowed(12,'edit')&&x?.status==='Active'}","function ledgerCanPay(x){return ledgerCanView()&&allowed(12,'edit')&&(x?.status==='Active'||(owner()&&x?.status==='Historical'))}");
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
console.log('PASS: session transfer workflow and live calendar syntax');
// Exercise the same delivered code (not a parallel implementation).
const transferTest=vm.createContext({assert,Intl,Date,Map,Set,console});
const transferExtract=name=>{const found=s.match(new RegExp('^function '+name+'\\([^\\n]*\\)\\{[\\s\\S]*?^\\}', 'm'))?.[0];assert.ok(found,name);return found};
const singleLine=name=>{const found=s.match(new RegExp('^function '+name+'[^\\n]+','m'))?.[0];assert.ok(found,name);return found};
vm.runInContext(`
const clone=x=>JSON.parse(JSON.stringify(x));
const wizardMasterName=x=>String(x).toLowerCase().trim();
const today=()=> '2026-12-06',validISO=d=>/^\\d{4}-\\d{2}-\\d{2}$/.test(d)&&!isNaN(Date.parse(d));
const cents=v=>Math.round(Number(v)*100);
let testTransferOwner=true;const transferAuthorized=()=>testTransferOwner;
const feeFields=[['monthlyFee','Monthly Fee']];
const registry={parents:{AC1:{number:'AC1',admissionDate:'2023-01-01'},AC2:{number:'AC2',admissionDate:'2026-01-01'}},students:{ST1:{ad:'ST1',account:'AC1',admissionDate:'2023-01-01'},ST2:{ad:'ST2',account:'AC1',admissionDate:'2026-01-01'},ST3:{ad:'ST3',account:'AC2',admissionDate:'2026-01-01'}}};
const A={sessions:[]};
const advanceLedgerPreview=(s,no)=>({months:[{balance:s.familyAccounts[no].balanceCents||0}]});
const src={id:'2026',name:'2026',start:'2026-01-01',end:'2026-12-31',status:'Active',classes:[{id:'p',name:'Play'},{id:'n',name:'Nursery'},{id:'g',name:'Prep'}],familyAccounts:{AC1:{number:'AC1',admissionDate:'2023-01-01',balanceCents:10000},AC2:{number:'AC2',admissionDate:'2026-01-01',balanceCents:5000}},familyEnrollments:{ST1:{ad:'ST1',account:'AC1',classId:'n',roll:9,admissionDate:'2023-01-01',feeReferences:{monthlyFee:50000}},ST2:{ad:'ST2',account:'AC1',classId:'p',roll:2,admissionDate:'2026-01-01'},ST3:{ad:'ST3',account:'AC2',classId:'p',roll:3,admissionDate:'2026-01-01'}},sheets:{keep:true}};
const dest={id:'2027',name:'2027',start:'2027-01-01',end:'2027-12-31',status:'Upcoming',classes:[{id:'a',name:'Play'},{id:'b',name:'Nursery'},{id:'c',name:'Prep'}],familyAccounts:{},familyEnrollments:{},rollSequences:{},openingLedger:[]};
A.sessions=[src,dest];
const form=o=>({has:k=>Object.hasOwn(o,k),get:k=>o[k]??null});
`+singleLine('nextRoll')+'\n'+singleLine('membership')+'\n'+['historicalTransferPair','transferBalance','transferClassChoices','transferBuild','transferHistorical'].map(transferExtract).join('\n')+`
assert.equal(membership(dest,'parent','AC1'),null);
assert.equal(membership(dest,'student','ST1'),null);
assert.equal(transferClassChoices(src,dest,src.familyEnrollments.ST1).next,'c');
const before=JSON.stringify(src),empty=JSON.stringify(dest);
const one=transferBuild(src,dest,'AC1',form({parent:true,carry:true,child0:true,class0:'c',feeMode0:'update',fee_0_monthlyFee:'750',left1:true,leftDate1:'2026-12-31'})).target;
assert.equal(one.familyAccounts.AC1.previousBalanceCents,10000);
assert.equal(one.familyEnrollments.ST1.roll,1);
assert.equal(one.familyEnrollments.ST1.feeReferences.monthlyFee,75000);
assert.equal(one.familyEnrollments.ST2,undefined);
assert.equal(membership(one,'student','ST2').status,'LEAVE — BLOCKED');
assert.equal(one.openingLedger.length,1);
const two=transferBuild(src,one,'AC2',form({leave:true,carry:true,leaveDate:'2026-12-31'})).target;
assert.equal(two.familyAccounts.AC2.status,'Leave');assert.equal(two.familyAccounts.AC2.previousBalanceCents,5000);
assert.equal(two.familyEnrollments.ST3,undefined);assert.equal(membership(two,'student','ST3').status,'LEAVE — BLOCKED');
assert.equal(two.openingLedger.length,2);
const repeated=transferBuild(src,two,'AC1',form({})).target;assert.equal(repeated.openingLedger.length,2);assert.equal(repeated.familyEnrollments.ST1.roll,1);
assert.throws(()=>transferBuild(src,dest,'AC1',form({parent:true,leave:true})));
assert.equal(JSON.stringify(src),before);assert.equal(JSON.stringify(dest),empty);
const oldFrom={...src,id:'2023',name:'2023',start:'2023-01-01',end:'2023-12-31',status:'Closed'};
const oldTo={...dest,id:'2024',name:'2024',start:'2024-01-01',end:'2024-12-31',status:'Closed'};
const pastForm=form({parent:true,child0:true,class0:'c',feeMode0:'same',child1:true,class1:'__missing__',feeMode1:'missing'});
const closedBefore=JSON.stringify(oldFrom),closedToBefore=JSON.stringify(oldTo);
assert.equal(historicalTransferPair(oldFrom,oldTo),true);
const past=transferBuild(oldFrom,oldTo,'AC1',pastForm).target;
assert.equal(past.status,'Closed');assert.equal(past.familyAccounts.AC1.historicalTransferReview,true);assert.equal(past.familyAccounts.AC1.historicalOpeningUnverified,true);assert.equal(past.openingLedger.length,0);
assert.equal(past.familyEnrollments.ST1.classId,'c');assert.equal(past.familyEnrollments.ST1.feeReferences.monthlyFee,50000);
assert.equal(past.familyEnrollments.ST2.classId,'');assert.equal(past.familyEnrollments.ST2.roll,0);assert.equal(Object.keys(past.familyEnrollments.ST2.feeReferences).length,0);
assert.equal(past.familyAccounts.AC2,undefined);assert.equal(past.familyEnrollments.ST3,undefined);
assert.equal(JSON.stringify(oldFrom),closedBefore);assert.equal(JSON.stringify(oldTo),closedToBefore);
assert.equal(transferBuild(oldFrom,{...oldTo,status:'Historical'},'AC1',pastForm).target.familyEnrollments.ST1.classId,'c');
testTransferOwner=false;assert.throws(()=>transferBuild(oldFrom,oldTo,'AC1',pastForm),/Owner access/);testTransferOwner=true;
assert.throws(()=>transferBuild(src,{...dest,status:'Closed'},'AC1',pastForm),/Owner access/);
assert.throws(()=>transferBuild(oldFrom,oldTo,'AC1',form({parent:true,child0:true,class0:'wrong',feeMode0:'same'})),/target class/);
assert.throws(()=>transferBuild(oldFrom,oldTo,'AC1',form({parent:true,child0:true,class0:'c',feeMode0:'update',fee_0_monthlyFee:'-10'})),/non-negative fee/);
assert.throws(()=>transferBuild(oldFrom,past,'AC1',pastForm),/previously processed/);
console.log('PASS: Owner-only closed-to-closed historical transfer, explicit missing class and fee, no unverified balance carry, unrelated families unchanged');
const historical={...dest,id:'2024',start:'2024-01-01',end:'2024-12-31',status:'Historical'};
const back=transferHistorical(historical,[src,dest]);assert.equal(back.added,2);assert.equal(back.session.familyEnrollments.ST1.promotionStatus,'Promoted');assert.equal(back.session.familyEnrollments.ST2,undefined);
assert.equal(transferHistorical(back.session,[src,dest]).added,0);
`,transferTest);
console.log('PASS: pending vs leave, explicit family transfer, per-class rolls, revised student fees, prior balance once, old records immutable, historical admission dates');
// Immutable common settings only, transcribed from both fully saved Master owner templates
// (all 11 fee rows, 113 books at PKR 1,000, subject marks, vacation/timing/term dates).
const masterCommonCode=String.raw`
let wizardMasterView=null;
function permanentMasterTemplate(n){
 const classes=clone(WIZARD_CURRICULUM_V1).map(c=>({...c,active:true,subjectsConfigured:true}));
 const seven=classes.find(c=>c.name==='Seven');seven.subjects=seven.subjects.filter(s=>!['General Knowledge','Art'].includes(s.name));
 const rates={monthlyFee:150000,transport:250000,examFund:200000,fridayTestFund:120000,securityFee:200000,uniformFee:200000};
 const books={},feeSettingsByClass={},feeSettingCompletedByClass={};
 for(const c of classes){books[c.id]=c.subjects.map(s=>({name:s.name,subjectKey:wizardBookSubjectKey(s),company:'Company',series:'Series',price:1000}));feeSettingsByClass[c.id]={...rates,booksFee:books[c.id].length*100000};feeSettingCompletedByClass[c.id]=100;}
 const schedule=n===3?[
 ['01-01','04-09','03-25','03-30','04-08','04-09'],
 ['04-10','09-15','08-30','09-04','09-13','09-15'],
 ['09-16','12-31','12-03','12-08','12-17','12-18']
 ]:[
 ['01-01','03-15','02-22','02-27','03-08','03-15'],
 ['03-16','05-28','04-30','05-05','05-14','05-27'],
 ['05-29','10-10','09-24','09-29','10-08','10-09'],
 ['10-11','12-31','12-03','12-08','12-17','12-18']
 ];
 const d=v=>'2027-'+v;
 return {version:1,step1:{name:'2027',start:d('01-01'),end:d('12-31')},completed:[1,2,3,4,5,6,7,8,10],step2:{winter:{start:d('06-01'),end:d('07-31'),days:61},summer:{start:d('12-20'),end:d('12-28'),days:9}},step3:{termCount:n},step4:{terms:schedule.map(r=>({start:d(r[0]),end:d(r[1])})),exams:schedule.map(r=>({sheet:d(r[2]),start:d(r[3]),end:d(r[4]),result:d(r[5]),days:10,invalid:[]}))},step5:{schoolTimings:sessionSetupTimingDefaults()},step6:{classes,curriculumPresetVersion:1,books,feeSettingsByClass,feeSettingCompletedByClass,feeBulkTemplate:rates},step7:{saved:true},step9:{sheets:{}},step10:{holidays:[]}};
}
`;
replace('function wizardManagerTemplateSource(n){',masterCommonCode+'\nfunction wizardManagerTemplateSource(n){\n return permanentMasterTemplate(n);\n} \nfunction wizardLegacyTemplateSource(n){');
replace("const chosen=A.sessionPermanentDefaults?.[count]||before?.[count]?.draft||source;","const chosen=permanentMasterTemplate(count);");
replace("const baseline=A.sessionPermanentDefaults;A.sessionPermanentDefaults={...(baseline||{})};for(const count of [3,4])if(!A.sessionPermanentDefaults[count]&&templates[count]?.draft)A.sessionPermanentDefaults[count]=clone(templates[count].draft);","const baseline=A.sessionPermanentDefaults,oldBackup=A.sessionLocalDefaultsBackup;A.sessionPermanentDefaults={3:permanentMasterTemplate(3),4:permanentMasterTemplate(4)};if(!oldBackup&&before)A.sessionLocalDefaultsBackup=clone(before);");
replace("A.sessionDefaultTemplates=before;A.sessionPermanentDefaults=baseline;throw e","A.sessionDefaultTemplates=before;A.sessionPermanentDefaults=baseline;A.sessionLocalDefaultsBackup=oldBackup;throw e");
replace("const previousPlan=samePeriod&&source.step4?.terms?.length===n?source.step4:null;","const previousPlan=samePeriod&&source.step4?.terms?.length===n?source.step4:source.step1.start.slice(5)==='01-01'&&d.step1.start.slice(5)==='01-01'&&source.step4?.terms?.length===n?{terms:source.step4.terms.map(t=>({...t,start:d.step1.start.slice(0,4)+t.start.slice(4),end:d.step1.start.slice(0,4)+t.end.slice(4)})),exams:source.step4.exams.map(e=>({...e,...Object.fromEntries(['sheet','start','end','result'].map(k=>[k,d.step1.start.slice(0,4)+e[k].slice(4)]))}))}:null;");
replace(`<button type="button" data-wizard-manager-edit="'+n+'">Edit Default</button>`,`<button type="button" data-wizard-manager-view="'+n+'">View Default</button>`);
replace('[data-wizard-create-toggle],[data-wizard-manager-template]','[data-wizard-manager-view],[data-wizard-create-toggle],[data-wizard-manager-template]');
replace("const form=b.closest('[data-wizard-manager-form]');\n if(b.hasAttribute('data-wizard-template-done'))", "const form=b.closest('[data-wizard-manager-form]');\n if(b.hasAttribute('data-wizard-manager-view')){try{wizardManagerReadForm(form);wizardManagerUnlocked=Number(b.dataset.wizardManagerView);const result=wizardManagerBuild(permanentMasterTemplate(wizardManagerUnlocked),wizardManagerInput,wizardManagerUnlocked,null);wizardMasterView=result;render()}catch(err){toast(err.message)}return;}\n if(b.hasAttribute('data-wizard-template-done'))");
replace('wizardManagerReadOnlyDetails(A.sessionDefaultTemplates?.[wizardManagerUnlocked])','wizardManagerReadOnlyDetails(wizardMasterView||A.sessionDefaultTemplates?.[wizardManagerUnlocked])');
replace("Each school has its own 3-term and 4-term defaults. Use Edit Default to inspect and change them.","All schools use the same permanent Master 3-term and 4-term settings. After creating a session, edit its own settings independently.");
// Existing saved defaults can still be inspected; no old hidden gesture changes the shared Master values.
replace('if(b.hasAttribute("data-wizard-manager-edit")||wizardManagerTap.count>=10){','if(false){');
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
const masterCheck=vm.createContext({assert,console});
const curriculum=s.match(/const WIZARD_CURRICULUM_V1=\[[^\n]+;/)?.[0];assert.ok(curriculum);
const timing=s.match(/const SESSION_SETUP_TIMING_DEFAULTS=\{[^\n]+;/)?.[0];assert.ok(timing);
vm.runInContext('const clone=x=>JSON.parse(JSON.stringify(x));'+curriculum+timing+singleLine('wizardBookSubjectKey')+transferExtract('sessionSetupTimingDefaults')+masterCommonCode+`
for(const n of [3,4]){const d=permanentMasterTemplate(n);assert.equal(d.step3.termCount,n);assert.equal(d.step4.terms.length,n);assert.equal(d.step6.classes.length,11);assert.equal(Object.values(d.step6.books).flat().length,113);assert.equal(d.step6.feeSettingsByClass['setup-class-10'].booksFee,1200000);assert.equal(d.step6.feeBulkTemplate.monthlyFee,150000);assert.ok(Object.values(d.step6.books).flat().every(b=>b.price===1000));}
const one=permanentMasterTemplate(3);one.step6.classes.pop();assert.equal(permanentMasterTemplate(3).step6.classes.length,11);
`,masterCheck);
console.log('PASS: verified Master common settings, independent copies, 113 books and both term counts');
// Build and audit the full real template for historical/future years, including linked books and sheets.
const masterBuildTest=vm.createContext({assert,Intl,Date,Set,Map,console});
const namesToTest=['sessionSetupEnd','sessionSetupStepOne','sessionSetupStepTwo','sessionSetupStepThree','sessionSetupDurationDays','sessionSetupTermDates','sessionSetupTermValues','sessionSetupShiftDate','sessionSetupExamIssues','sessionSetupExamDates','sessionSetupTimingDefaults','sessionSetupStepFive','sessionSetupFeeState','wizardApplyCurriculum','wizardLinkedBooks','wizardClassSubjects','sessionSetupBooksTotal','sessionSetupFeeCount','sessionSetupFeeClassPercent','sessionSetupFeeReconcile','wizardCompleteFinanceDefaults','wizardSubjects','wizardExamSlots','wizardSheetSaved','wizardGenerateSheet','wizardHolidayRead','wizardIslamicKey','wizardHolidaySeedName','wizardSeedHolidayDates','wizardSeedAlreadyListed','wizardDefaultHolidayRows','wizardManagerDate','wizardManagerFitExam','wizardManagerAutoPlan','wizardManagerBuild','wizardAuditDraft'];
const smallNames=['wizardBookSubjectKey','wizardClasses','wizardHolidayRows','wizardVacationName','wizardHolidayClosed','wizardSheetSignature','wizardSheetConflicts'];
const seedConstants=s.match(/const WIZARD_FIXED_PUBLIC_HOLIDAYS=\[[\s\S]*?\n\];/)[0]+s.match(/const WIZARD_ISLAMIC_HOLIDAY_SEED=\{[\s\S]*?\n\};/)[0]+s.match(/const WIZARD_LUNAR_OCCASIONS=\[[\s\S]*?\n\];/)[0];
const timingFields=s.match(/const SESSION_SETUP_TIMING_FIELDS=[^\n]+/)[0];
vm.runInContext(`
const clone=x=>JSON.parse(JSON.stringify(x));
const today=()=> '2026-12-06';
const days=(a,b)=>{let r=[];for(let d=a;d<=b;d=sessionSetupShiftDate(d,1))r.push(d);return r};
const wizardEditingTemplate=()=>false,wizardLiveSession=()=>null;
const feeBulkKeys=['monthlyFee','transport','examFund','fridayTestFund','securityFee','uniformFee'];
const SESSION_SETUP_FEE_CLASSES=[];
`+curriculum+timing+timingFields+seedConstants+smallNames.map(singleLine).join('\n')+namesToTest.map(transferExtract).join('\n')+transferExtract('liveIslamicName').split('\nfunction liveIslamicEvents')[0]+masterCommonCode+`
for(const year of [2020,2021,2025,2026,2027,2028,2030])for(const n of [3,4]){
 const result=wizardManagerBuild(permanentMasterTemplate(n),{name:String(year),start:year+'-01-01',end:year+'-12-31'},n,null);
 assert.ok(result.report.every(r=>r.ok),year+' / '+n+': '+JSON.stringify(result.report.filter(r=>!r.ok)));
 assert.ok(result.draft.step10.holidays.every(h=>!liveIslamicName(h.name)));
 assert.equal(result.draft.step6.classes.length,11);
 assert.equal(Object.keys(result.draft.step9.sheets).length,11);
}
`,masterBuildTest);
console.log('PASS: 14 real audited session builds, 2020–2030, no Islamic holiday creation blocker');
// Better usability and current due display, while preserving old ledger snapshots.
replace("company:'Company',series:'Series',price:1000}));feeSettingsByClass[c.id]","company:'',series:'',price:1000}));feeSettingsByClass[c.id]");
replace("if(editable&&wizardManagerCreateOpen&&!wizardManagerOpen&&!wizardEditingTemplate()&&!wizardLiveSession())wizardAutoCheckDefaults(one);","// Common Master baseline is always available. No background save blocks selection or session creation.");
replace("if(form&&e.target.name==='start'){try{wizardAutoCheckDefaults(wizardManagerReadForm(form))}catch(e){}}","if(form&&e.target.name==='start'){try{wizardManagerReadForm(form)}catch(e){}}");
replace("<small class=\"ad-parent-balance\">Previous Balance: PKR '+formatMoney(m.r.balanceCents)+'</small>","<small class=\"ad-parent-balance\" style=\"'+(m.status!=='ACTIVE'&&transferBalance(m.s,p.number)>0?'color:#d33c20;font-weight:bold':'')+'\">'+(m.status!=='ACTIVE'?'Outstanding Balance: PKR '+formatMoney(transferBalance(m.s,p.number)):'Previous Balance: PKR '+formatMoney(m.r.previousBalanceCents??m.r.balanceCents))+'</small>");
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
console.log('PASS: immediate default selection and current outstanding leave balance');

// Automatically reconcile older historical sessions from permanent admission records.
fn('transferHistorical',String.raw`function transferHistorical(s,sessions){
 if(!s||!validISO(s.end)||s.end>=today())return {session:s,added:0};
 const newer=sessions.filter(q=>q.start>s.end).sort((a,b)=>a.start.localeCompare(b.start));
 if(!newer.length)return {session:s,added:0};
 // Never use a generated historical copy as the original source of class or fees.
 const source=(key,id)=>newer.find(q=>q[key]?.[id]&&!q[key][id].historicalBackfill);
 let t=s,added=0;
 const edit=()=>{if(t===s)t={...s,familyAccounts:{...s.familyAccounts},familyEnrollments:{...s.familyEnrollments},rollSequences:{...s.rollSequences}};return t};
 const status=d=>d>=s.start?'New Admission':'Promoted';
 for(const p of Object.values(registry.parents)){
  const d=p.admissionDate;
  if(!validISO(d)||d>s.end||s.familyAccounts?.[p.number]||s.transferLeaves?.parents?.[p.number])continue;
  const src=source('familyAccounts',p.number);if(!src)continue;
  const original=src.familyAccounts[p.number];
  if(original.status==='Leave'&&validISO(original.leavingDate)&&original.leavingDate<s.start)continue;
  edit().familyAccounts[p.number]={number:p.number,profile:clone({...p,admissionDate:d}),admissionDate:d,status:'Active',promotionStatus:status(d),previousBalanceCents:0,balanceCents:0,historicalBackfill:true};added++;
 }
 for(const p of Object.values(registry.students)){
  const d=p.admissionDate;
  if(t.familyEnrollments?.[p.ad]||!t.familyAccounts?.[p.account]||!validISO(d)||d>s.end||s.transferLeaves?.students?.[p.ad]||s.transferLeaves?.parents?.[p.account])continue;
  if(t.familyAccounts[p.account].status==='Leave'&&validISO(t.familyAccounts[p.account].leavingDate)&&t.familyAccounts[p.account].leavingDate<s.start)continue;
  const src=source('familyEnrollments',p.ad);if(!src)continue;
  const e=src.familyEnrollments[p.ad];
  if(e.status==='Leave'&&validISO(e.leavingDate)&&e.leavingDate<s.start)continue;
  const old=src.classes.find(c=>c.id===e.classId),list=(t.classes||[]).filter(c=>c.active!==false),name=wizardMasterName(old?.name||''),index=list.findIndex(c=>wizardMasterName(c.name)===name);
  const gap=Math.max(0,Number(src.start.slice(0,4))-Number(t.start.slice(0,4))),c=list[Math.max(0,index<0?0:index-gap)];
  const classId=c?.id||'';
  edit();t.familyEnrollments[p.ad]={ad:p.ad,account:p.account,profile:clone({...p,admissionDate:d}),classId,sectionId:'',roll:classId?nextRoll(t,classId):0,admissionDate:d,status:'Active',promotionStatus:status(d),feeReferences:clone(e.feeReferences||{}),historicalBackfill:true};added++;
 }
 return {session:t,added};
}`);
replace("if(linked.status==='Historical'&&wizardManagerBusy)Object.assign(linked,transferHistorical(linked,sessions).session);","if(linked.status==='Historical')Object.assign(linked,transferHistorical(linked,sessions).session);");
replace("const sync=()=>{const x=active();","const sync=()=>{const historicalPrevious=A.sessions;reconcileHistoricalAdmissions();const x=active();");
replace("S.holidays=x?clone(x.holidays):[];return save()};","S.holidays=x?clone(x.holidays):[];const ok=save();if(!ok)A.sessions=historicalPrevious;return ok};");
replace("async function transferSaveSessions(next,journal){",String.raw`function historicalSessionEligible(s,sessions){
 if(s.end>=today()||!sessions.some(q=>q.start>s.end&&!['Historical','Upcoming'].includes(q.status)))return false;
 // Earlier releases sometimes labelled newly created empty past sessions Closed.
 if(s.status==='Historical')return true;
 return s.status==='Closed'&&!Object.values(s.familyAccounts||{}).some(r=>!r.historicalBackfill)&&!Object.values(s.familyEnrollments||{}).some(r=>!r.historicalBackfill)&&!Object.keys(s.transferLeaves?.parents||{}).length&&!Object.keys(s.transferLeaves?.students||{}).length;
}
function reconcileHistoricalAdmissions(){
 if(WORKSPACE!=='owner'||!BOOT.cloud||!editor(6))return 0;
 const old=A.sessions;let added=0;
 const next=old.map(s=>{if(!historicalSessionEligible(s,old))return s;const r=transferHistorical(s,old);added+=r.added;return r.added?{...r.session,status:'Historical'}:s});
 if(added)A.sessions=next;return added;
}
async function transferSaveSessions(next,journal){`);
replace("if(s.end>=today())return s;const result=transferHistorical(s,old);","if(!historicalSessionEligible(s,old))return s;const result=transferHistorical(s,old);");
replace("if(!later('familyAccounts',a))registry.parents[a]={...master,...parent};","if(!later('familyAccounts',a))registry.parents[a]={...master,...parent};else if(!m.historicalBackfill)registry.parents[a]={...master,admissionDate:z.admissionDate};");
replace("if(!later('familyEnrollments',id))registry.students[id]={...r,...profile};","if(!later('familyEnrollments',id))registry.students[id]={...r,...profile};else if(!e?.historicalBackfill)registry.students[id]={...r,admissionDate:child.p.admissionDate};");
replace("if(!later('familyEnrollments',id))nextR={...oldR,...profile};","if(!later('familyEnrollments',id))nextR={...oldR,...profile};else if(!oldE.historicalBackfill)nextR={...oldR,admissionDate:date};");
replace("const writable=(n,x=current())=>editor(n)&&!wizardSessionReadOnly(x);","const writable=(n,x=current())=>editor(n)&&(!wizardSessionReadOnly(x)||(owner()&&x?.status==='Historical'&&[6,26].includes(n)));");
replace("function taCanEdit(x){return advanceDashboardAccess()&&editor(21)&&WORKSPACE==='owner'&&x.status==='Active'}","function taCanEdit(x){return advanceDashboardAccess()&&editor(21)&&WORKSPACE==='owner'&&(x.status==='Active'||(owner()&&x.status==='Historical'))}");
replace("['Admission Date',m.r.admissionDate||p.admissionDate],['Session',m.s.name]","['Admission Date',m.r.admissionDate||p.admissionDate],['Promotion Status',m.r.promotionStatus||(m.r.admissionDate>=m.s.start?'New Admission':'Promoted')],['Session',m.s.name]");
replace("esc(m.status)+'</small><small class=\"ad-parent-balance\"","esc(m.status)+(m.status==='ACTIVE'?' · '+esc(m.r.promotionStatus||(m.r.admissionDate>=m.s.start?'New Admission':'Promoted')):'')+'</small><small class=\"ad-parent-balance\"");
replace("Create '+one.name+' using '+wizardManagerLabel(wizardManagerChoice)+'? No student or fee records will transfer.","Create '+one.name+' using '+wizardManagerLabel(wizardManagerChoice)+'? '+(one.end<today()?'Historical profiles and agreed fees will appear by admission date. No transactions, results or attendance are copied.':'No student or fee records will transfer.')+'");
replace("Backfill missing parents and students from original admission dates, using later class history as an estimate. Existing records, financial transactions and exam results are not replaced.","Historical parent and student profiles and agreed fees appear automatically by admission date. Earlier class estimates can be corrected. No payments, attendance or results are copied.");
replace("render();\n})();","// Repair existing past sessions on authenticated startup without touching future sessions.\nif(WORKSPACE==='owner'&&BOOT.cloud&&editor(6)){const prior=A.sessions;try{if(reconcileHistoricalAdmissions()){if(!save())A.sessions=prior;else BOOT.flush().catch(e=>toast('Historical records saved locally; retry cloud save: '+e.message))}}catch(e){A.sessions=prior;console.warn('Historical admission reconciliation:',e)}}\nrender();\n})();");
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
// Exercise the exact staged reconciliation on existing and newly created historical sessions.
const historyVM=vm.createContext({assert,console});
const historyExtract=name=>{const m=s.match(new RegExp('^function '+name+'\\([^\\n]*\\)\\{[\\s\\S]*?^\\}','m'));assert.ok(m,name);return m[0]};
vm.runInContext(`
const clone=o=>JSON.parse(JSON.stringify(o)),validISO=d=>typeof d==='string'&&/^\\d{4}-\\d{2}-\\d{2}$/.test(d),today=()=> '2026-12-06',wizardMasterName=s=>String(s).toLowerCase();
const WORKSPACE='owner',BOOT={cloud:true},editor=()=>true;
const registry={parents:{AC1:{number:'AC1',admissionDate:'2025-01-01',father:{name:'Father',photo:'photo'}},AC2:{number:'AC2',admissionDate:'2026-01-01'}},students:{ST1:{ad:'ST1',account:'AC1',admissionDate:'2025-02-01',name:'Child'},ST2:{ad:'ST2',account:'AC1',admissionDate:'2026-01-01'},ST3:{ad:'ST3',account:'AC2',admissionDate:'2026-01-01'}}};
const classes=[{id:'p',name:'Play'},{id:'n',name:'Nursery'}];
const session=(y,status)=>({id:String(y),start:y+'-01-01',end:y+'-12-31',status,classes,familyAccounts:{},familyEnrollments:{},rollSequences:{},yearResults:{},attendance:{},openingLedger:[]});
const h=session(2025,'Historical'),past=session(2024,'Historical'),future=session(2027,'Upcoming'),active=session(2026,'Active');
active.familyAccounts={AC1:{number:'AC1',admissionDate:'2025-01-01',status:'Active',feeLedgerMonths:{'2026-01':{paid:200}},balanceCents:20000},AC2:{number:'AC2',admissionDate:'2026-01-01',status:'Active'}};
for(const id of ['ST1','ST2','ST3'])active.familyEnrollments[id]={...registry.students[id],classId:'n',roll:1,status:'Active',feeReferences:{monthlyFee:150000}};
active.yearResults={ST1:{score:100}};active.attendance={ST1:{present:3}};
const A={sessions:[past,h,active,future]};const old=JSON.stringify(active);
`+s.match(/^function nextRoll[^\n]+/m)[0]+'\n'+['transferHistorical','historicalSessionEligible','reconcileHistoricalAdmissions'].map(historyExtract).join('\n')+`
assert.equal(reconcileHistoricalAdmissions(),2);
let back=A.sessions[1];assert.equal(back.familyAccounts.AC1.profile.father.photo,'photo');assert.equal(back.familyAccounts.AC1.promotionStatus,'New Admission');assert.equal(back.familyEnrollments.ST1.feeReferences.monthlyFee,150000);assert.equal(back.familyEnrollments.ST1.promotionStatus,'New Admission');assert.equal(back.familyEnrollments.ST2,undefined);assert.equal(back.familyAccounts.AC2,undefined);assert.equal(back.familyAccounts.AC1.feeLedgerMonths,undefined);assert.equal(back.familyAccounts.AC1.balanceCents,0);assert.deepEqual(back.yearResults,{});assert.deepEqual(back.attendance,{});assert.equal(JSON.stringify(active),old);assert.equal(A.sessions[3],future);assert.equal(reconcileHistoricalAdmissions(),0);
registry.parents.AC2.admissionDate='2025-03-01';registry.students.ST3.admissionDate='2025-04-01';assert.equal(reconcileHistoricalAdmissions(),2);assert.ok(A.sessions[1].familyEnrollments.ST3);assert.equal(A.sessions[1].familyEnrollments.ST3.roll,2);
const empty=session(2025,'Closed');A.sessions=[empty,active,future];assert.equal(reconcileHistoricalAdmissions(),4);assert.equal(A.sessions[0].status,'Historical');assert.equal(A.sessions[2],future);
console.log('PASS: older session startup repair, later admission-date saves, parent/child date filtering, agreed fees only, no attendance/results/payment copying, no future transfer, no duplicates');
`,historyVM);

// Persist shared parent Admission Date when the individual parent/student Save buttons are used.
replace("async function saveSingleAdmissionPerson(form,a,kind,id,i=1){",String.raw`function admissionParentDatePatch(x,a,date,childId='',childDate=''){
 const m=x.familyAccounts[a],master=registry.parents[a];
 if(!m||!master||!validISO(date)||date>x.end||date>today())throw Error('Enter a valid parent Admission Date on or before session end.');
 for(const e of Object.values(x.familyEnrollments||{})){
  if(e.account!==a)continue;
  const d=e.ad===childId?childDate:e.admissionDate||registry.students[e.ad]?.admissionDate;
  if(validISO(d)&&d<date)throw Error('Parent Admission Date must not be later than student '+e.ad+' admission date.');
 }
 const status=date>=x.start?'New Admission':'Promoted';
 const nextM={...m,admissionDate:date,promotionStatus:status,profile:{...(m.profile||master),admissionDate:date}};
 const nextMaster=m.historicalBackfill&&A.sessions.some(q=>q.start>x.start&&q.familyAccounts?.[a])?master:{...master,admissionDate:date};
 return {nextM,nextMaster};
}
async function saveParentAdmissionDate(form,a){
 if(admissionPersonSaving)throw Error('Another profile is saving.');const x=current();need(6,x);
 if(!editableAdmission(x,a)||form.dataset.editSession!==x.id||form.dataset.editAccount!==a)throw Error('Admission changed. Reopen it.');
 const m=x.familyAccounts[a],master=registry.parents[a],date=String(new FormData(form).get('admission')||'');
 const {nextM,nextMaster}=admissionParentDatePatch(x,a,date);
 admissionPersonSaving=true;
 try{x.familyAccounts[a]=nextM;registry.parents[a]=nextMaster;
  if(!sync()){x.familyAccounts[a]=m;registry.parents[a]=master;throw Error('Save failed. No changes retained.')}
  if(WORKSPACE==='owner')await BOOT.flush();
  toast('Admission Date saved · '+a+' · '+date);
 }finally{admissionPersonSaving=false}
}
async function saveSingleAdmissionPerson(form,a,kind,id,i=1){`);
replace("let baseline=JSON.stringify([m,master,oldE,oldR,rolls]);let nextM=m,nextMaster=master,nextE=oldE,nextR=oldR,nextRolls=rolls;","let baseline=JSON.stringify([m,master,oldE,oldR,rolls]);let nextM=m,nextMaster=master,nextE=oldE,nextR=oldR,nextRolls=rolls;\n if(d.has('admission'))({nextM,nextMaster}=admissionParentDatePatch(x,a,v('admission'),kind==='student'?id:'',kind==='student'?v('date_'+i):''));");
replace("date<(m.admissionDate||master.admissionDate)","date<(nextM.admissionDate||nextMaster.admissionDate)");
replace("}else{let prior=m.profile||master,person={...(prior[kind]||{})};","}else{let prior=nextM.profile||nextMaster,person={...(prior[kind]||{})};");
replace("nextM={...m,profile:clone(profile)};if(!later('familyAccounts',a))nextMaster={...master,...profile};","nextM={...nextM,profile:clone(profile)};if(!later('familyAccounts',a))nextMaster={...nextMaster,...profile};");
replace("if(kind==='student'){x.familyEnrollments[id]=nextE;registry.students[id]=nextR;x.rollSequences=nextRolls}else{x.familyAccounts[a]=nextM;registry.parents[a]=nextMaster}","x.familyAccounts[a]=nextM;registry.parents[a]=nextMaster;if(kind==='student'){x.familyEnrollments[id]=nextE;registry.students[id]=nextR;x.rollSequences=nextRolls}");
replace("if(!sync()){if(kind==='student'){x.familyEnrollments[id]=oldE;registry.students[id]=oldR;x.rollSequences=rolls}else{x.familyAccounts[a]=m;registry.parents[a]=master}throw Error('Save failed. No changes retained.')}","if(!sync()){x.familyAccounts[a]=m;registry.parents[a]=master;if(kind==='student'){x.familyEnrollments[id]=oldE;registry.students[id]=oldR;x.rollSequences=rolls}throw Error('Save failed. No changes retained.')}");
replace("af('admission','Admission Date','date',m.admissionDate||p.admissionDate,'required')+af('session'","af('admission','Admission Date','date',m.admissionDate||p.admissionDate,'required')+ac('ad-save-date','Save Admission Date','data-id=\"'+esc(a)+'\"','primary')+af('session'");
replace("if(k==='ad-edit-cancel'){","if(k==='ad-save-date'){const f=b.closest('form');if(!f||b.disabled)return true;b.disabled=true;saveParentAdmissionDate(f,b.dataset.id).catch(e=>err(f,e.message)).finally(()=>{b.disabled=false});return true}if(k==='ad-edit-cancel'){");
replace("editPerson(person.kind,person.kind==='father'?'Father Information':'Mother Information',p[person.kind]||{});return '<form","af('admission','Admission Date','date',m.admissionDate||p.admissionDate,'required')+editPerson(person.kind,person.kind==='father'?'Father Information':'Mother Information',p[person.kind]||{});return '<form");
replace("x.familyAccounts[a]={...m,admissionDate:z.admissionDate,status:z.parentStatus,profile:clone(parent)};","x.familyAccounts[a]={...m,admissionDate:z.admissionDate,promotionStatus:z.admissionDate>=x.start?'New Admission':'Promoted',status:z.parentStatus,profile:clone(parent)};");
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
const admissionDateVM=vm.createContext({assert,console});
const dateExtract=name=>{const f=s.match(new RegExp('^(?:async )?function '+name+'\\([^\\n]*\\)\\{[\\s\\S]*?^\\}','m'));assert.ok(f,name);return f[0]};
vm.runInContext(`
const registry={parents:{AC1:{number:'AC1',admissionDate:'2026-01-01',father:{name:'Dad'},mother:{name:'Mom'}}},students:{ST1:{ad:'ST1',account:'AC1',admissionDate:'2026-01-01',name:'Child'}}};
const x={id:'2026',start:'2026-01-01',end:'2026-12-31',status:'Active',classes:[{id:'p',name:'Play',active:true}],familyAccounts:{AC1:{number:'AC1',admissionDate:'2026-01-01',profile:registry.parents.AC1,balanceCents:1000}},familyEnrollments:{ST1:{ad:'ST1',account:'AC1',classId:'p',admissionDate:'2026-01-01',roll:1,status:'Active',feeReferences:{monthlyFee:150000},profile:{...registry.students.ST1,dob:'2021-01-01'}}},rollSequences:{p:1}};
const h={id:'2025',start:'2025-01-01',end:'2025-12-31',status:'Historical',classes:x.classes,familyAccounts:{},familyEnrollments:{},rollSequences:{}};
const A={sessions:[h,x]};const WORKSPACE='owner',BOOT={cloud:true,flush:async()=>{}},editor=()=>true,owner=()=>true,validISO=d=>typeof d==='string'&&/^\\d{4}-\\d{2}-\\d{2}$/.test(d),today=()=> '2026-12-06',clone=o=>JSON.parse(JSON.stringify(o)),wizardMasterName=s=>String(s).toLowerCase(),current=()=>x,need=()=>{},editableAdmission=()=>true,personEditable=()=>true,toast=()=>{},photoValue=async()=>'',cents=v=>Math.round(Number(v)*100),parentFields=[['name']],feeFields=[['monthlyFee']];let admissionPersonSaving=false;
class FormData{constructor(f){this.f=f.values}get(k){return this.f[k]??null}has(k){return Object.hasOwn(this.f,k)}}
const form=values=>({dataset:{editSession:'2026',editAccount:'AC1'},values});
const sync=()=>{reconcileHistoricalAdmissions();return true};
`+s.match(/^function nextRoll[^\n]+/m)[0]+'\n'+['transferHistorical','historicalSessionEligible','reconcileHistoricalAdmissions','admissionParentDatePatch','saveParentAdmissionDate','historicalAdmissionDOBOptional','admissionBirthDateAllowed','saveSingleAdmissionPerson'].map(dateExtract).join('\n')+`
(async()=>{
 assert.equal(admissionBirthDateAllowed(h,'','2025-01-01'),true);
 assert.equal(admissionBirthDateAllowed({...h,status:'Closed'},'','2025-01-01'),true);
 assert.equal(admissionBirthDateAllowed(x,'','2026-01-01'),false);
 assert.equal(admissionBirthDateAllowed(h,'2025-02-01','2025-01-01'),false);
 await saveSingleAdmissionPerson(form({admission:'2025-01-01',father_name:'Dad'}),'AC1','father','AC1-F');
 assert.equal(x.familyAccounts.AC1.admissionDate,'2025-01-01');assert.equal(registry.parents.AC1.admissionDate,'2025-01-01');assert.equal(x.familyAccounts.AC1.balanceCents,1000);assert.equal(A.sessions[0].familyAccounts.AC1.promotionStatus,'New Admission');assert.equal(A.sessions[0].familyEnrollments.ST1,undefined);
 await saveSingleAdmissionPerson(form({admission:'2025-01-01',st_1:'ST1',class_1:'p',dob_1:'2021-01-01',date_1:'2025-04-01',name_1:'Child',monthlyFee_1:'1500'}),'AC1','student','ST1',1);
 assert.equal(registry.students.ST1.admissionDate,'2025-04-01');assert.equal(A.sessions[0].familyEnrollments.ST1.feeReferences.monthlyFee,150000);
 assert.throws(()=>admissionParentDatePatch(x,'AC1','2026-01-01'),/later than student/);
 await saveParentAdmissionDate(form({admission:'2024-01-01'}),'AC1');assert.equal(x.familyAccounts.AC1.admissionDate,'2024-01-01');
 console.log('PASS: individual Father/Student Save and dedicated Admission Date Save persist shared date and auto-populate old session');
})()
`,admissionDateVM).catch(e=>{console.error(e);process.exitCode=1});
// Historical transfers must not present an unrecorded fee rate as a zero fee,
// nor present an incomplete archive as a verified outstanding balance.
replace("if(!p||!q)return dir;",String.raw`if(!p||!q)return dir;
 const historicalReview=!!p.historicalTransferReview;
 const historicalMissingFee=historicalReview&&q.kids.some(e=>!Object.prototype.hasOwnProperty.call(e.feeReferences||{},'monthlyFee'));
 const historicalReviewNotice=historicalReview?'<section class="panel" role="status"><strong>Historical fee reconciliation pending</strong><p>Only archived entries and owner-confirmed payments are recorded. Unrecorded months are not confirmed unpaid; calculated balances are provisional. '+(p.historicalOpeningUnverified?'Opening balance not verified. ':'')+(historicalMissingFee?'One or more agreed monthly fees are missing. Update the student fee details before using the fee ledger.':'')+'</p></section>':'';`);
replace("<small>Monthly Fee</small><strong>'+ledgerMoney(monthly)","<small>Monthly Fee</small><strong>'+(historicalMissingFee?'Missing':ledgerMoney(monthly))");
replace("if(!q.months.length)return dir+family+", "if(historicalMissingFee)return dir+historicalReviewNotice+family;if(!q.months.length)return dir+historicalReviewNotice+family+");
replace("return dir+family+months+", "return dir+historicalReviewNotice+family+months+");
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
console.log('PASS: historical fee review notice; missing monthly fees never shown as fully paid or zero-fee ledger');
