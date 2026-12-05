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
