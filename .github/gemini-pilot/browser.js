/* Gemini owner-only S17 inline assistant. The real model supplies intents, native TOSS applies them locally. */
const TOSS_GEMINI_ENDPOINT='__CONFIGURED_GEMINI_BACKEND__';
function tossGeminiPrepare(raw){
 if(!tossAIScriptAllowed(raw))throw Error(TOSS_AI_LANGUAGE_MESSAGE);
 let text=tossAIText(raw),refs={},amounts={},refIndex=0,amountIndex=0;
 const words=Object.keys(tossAINumberWords).sort((a,b)=>b.length-a.length).join('|');
 const id=new RegExp('(?:account(?:\\s*(?:number|no\\.?|#))?|ac\\s*#?|student(?:\\s*(?:number|no\\.?|#))?|st\\s*#?|اکاؤنٹ(?:\\s*نمبر)?|اکاونٹ(?:\\s*نمبر)?|طالب علم(?:\\s*نمبر)?|حساب(?:\\s*رقم)?|طالب(?:\\s*رقم)?)\\s*(\\d{1,7}|(?:'+words+')(?:\\s+(?:'+words+'))?)'+'(?=\\s|$|[.؟!,])','giu');
 text=text.replace(id,(all,number)=>{const n=tossAINumberPhrase(number.toLowerCase());if(!Number.isInteger(n)||n<=0||refIndex>=10)throw Error('Invalid account/student number');const kind=/^(st|student|طالب)/iu.test(all)?'ST':'AC',tag='REF_'+String.fromCharCode(65+refIndex++);refs[tag]=kind+n;return (kind==='ST'?'student ':'account ')+tag});
 // Abstract explicit monetary values before the cloud request. Preserve calendar month names.
 text=text.replace(/\b\d[\d,]*(?:\.\d{1,2})?\b/g,value=>{const n=Number(value.replace(/,/g,''));if(!Number.isFinite(n)||amountIndex>=10)throw Error('Invalid number');const tag='AMT_'+String.fromCharCode(65+amountIndex++);amounts[tag]=n;return tag});
 const numberWords=new RegExp('(' + words + ')(?:\\s+(?:'+words+'|hundred|thousand|سو|ہزار|مائة|مئة|ألف|and|اور|و))+','giu');
 text=text.replace(numberWords,(all)=>{if(!/hundred|thousand|سو|ہزار|مائة|مئة|ألف/iu.test(all))return all;const n=tossAINumberPhrase(all.toLowerCase());if(!Number.isFinite(n)||amountIndex>=10)return all;const tag='AMT_'+String.fromCharCode(65+amountIndex++);amounts[tag]=n;return tag});
 if(/@|https?:\/\/|\b(?:\d[\s-]?){7,}\b/u.test(text))throw Error('Personal details are not allowed in Gemini Free.');
 return {text,refs,amounts,raw:tossAIText(raw)};
}
function tossGeminiResolve(data,prepared){
 if(!data||typeof data.message!=='string'||!tossAIScriptAllowed(data.message))throw Error('AI response could not be verified.');
 if(['account','student','payment'].includes(data.kind)){
  const id=prepared.refs[data.reference];if(!id)throw Error('AI did not identify an available reference.');
  if(data.kind==='account'&&/^AC\d+$/.test(id))return {kind:'account',id};
  if(data.kind==='student'&&/^ST\d+$/.test(id))return {kind:'student',id};
  if(data.kind==='payment'&&/^AC\d+$/.test(id)){
   const amount=prepared.amounts[data.amount_ref];if(!Number.isFinite(amount)||amount<=0||amount>10000000||!Number.isInteger(data.month)||data.month<1||data.month>12)throw Error('Payment details incomplete.');
   // The model proposes an action; money is validated against the original local command.
   // Require exactly one explicit account, amount and month, and reject mismatched model output.
   const explicit=tossAIAction(prepared.raw);
   if(explicit?.kind!=='payment'||explicit.id!==id||explicit.month!==data.month||explicit.amount!==amount)throw Error('Please specify one account, month and exact paid amount. Fee rates are not changed by this command.');
   return {kind:'payment',id,month:data.month,year:explicit.year,amount};
  }
  throw Error('Reference type does not match action.');
 }
 if(data.kind==='navigate'&&['dashboard','session','admissions','parents','students','fees','staff','attendance','exams','syllabus','diary'].includes(data.section))return {kind:'navigate',section:data.section};
 if(data.kind==='draft'){if(typeof data.draft!=='string'||!tossAIScriptAllowed(data.draft))throw Error('Draft contains unsupported text.');return {kind:'draft',draft:data.draft}}
 if(data.kind==='reply')return {kind:'reply'};
 throw Error('Unsupported AI action.');
}
async function tossGeminiRequest(body){
 if(!/^https:\/\/[a-z0-9.-]+\.workers\.dev\/intent$/i.test(TOSS_GEMINI_ENDPOINT))throw Error('Free Gemini backend is not connected.');
 if(!owner()||!tossAIAuthorized()||!BOOT.geminiOwnerToken)throw Error('School-17 owner sign-in required.');
 const token=await BOOT.geminiOwnerToken();
 const response=await fetch(TOSS_GEMINI_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(35000)});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Gemini unavailable.');return result;
}
// Focus is private, session-scoped navigation context, never shared with Gemini.
let tossSchoolFocus=null;
function tossSchoolSetFocus(x,id,month='',mode='parents'){
 if(!x.familyAccounts?.[id])throw Error('Account not found in this session.');
 tossSchoolFocus={session:x.id,account:id,month,mode};
}
function tossSchoolFocusAccount(x,mode){
 return tossSchoolFocus?.session===x?.id&&tossSchoolFocus.mode===mode&&owner()&&tossAIAuthorized()&&x.familyAccounts?.[tossSchoolFocus.account]?tossSchoolFocus.account:null;
}
function tossSchoolFocusMonth(x){return tossSchoolFocusAccount(x,'fees')?tossSchoolFocus.month:''}
function tossSchoolClearFocus(){tossSchoolFocus=null}
function tossSchoolExactPlan(raw,focus){
 let t=tossAINormalizeCommand(raw).replace(/[.؟!,]+$/u,'').trim();
 let prepared;try{prepared=tossGeminiPrepare(t)}catch{return null}
 let ids=Object.values(prepared.refs),monthNumbers=tossAIMonthNames.map((names,i)=>names.some(n=>(' '+t+' ').includes(' '+n+' '))?i+1:null).filter(Boolean);
 const months=monthNumbers.length===1?monthNumbers[0]:null;
 const read=/\b(open|show|view|display|find)\b|کھول|دکھا|دیکھ|افتح|عرض/u.test(t);
 const paid=/\b(?:pay|settle)\b|\bmark\b.*\bpaid\b|پیڈ کر|ادا کر|جمع کر|ادفع/u.test(t);
 const fee=/\bfees?\b|فیس|فيس|رسوم/u.test(t);
 // Strict follow-up grammar: never attach an unrelated person or a broad request to the last account.
 if(!ids.length&&focus?.account&&months){
  let rest=t;for(const n of tossAIMonthNames[months-1])rest=rest.replace(new RegExp('(^|\\s)'+n+'(?=\\s|$)','gu'),' ').trim();
  if(/^(?:(?:show|open|view|display|fee|fees|pay|paid|settle|please|the|in|for|full|دکھاؤ|دکھائیں|کھولو|کھولیں|فیس|کی|کو|میں|پیڈ|ادا|جمع|کر|کرو|دو|دیں|پوری|مکمل|کردو|کریں)\s*)+$/u.test(rest)||!rest){
   return tossSchoolExactPlan(focus.account+' '+t,null);
  }
 }
 if(ids.length!==1||!/^AC\d+$/.test(ids[0]))return null;
 const id=ids[0],record={kind:'parent',id,account:id};
 // Don't treat questions, negations or mixed intents as permission to record a payment.
 const negative=/\b(?:not|never|no|don't|refund|discount|cancel|delete|unpaid|change|charge|rate|balance|only)\b|نہ|مت|واپس|منسوخ|رعایت|معاف|تبدیل|صرف|کیا|کتنی|کتنا/u.test(t)||/[?؟]/u.test(raw);
 if(paid&&!negative&&months&&!read){
  const explicit=tossAIAction(raw);
  if(explicit?.kind==='payment')return explicit;
  // A full-payment command is accepted only if every remaining word is an allowed payment word.
  let rest=tossAINormalizeCommand(prepared.text).replace(/\baccount ref_[a-z]\b/g,' ');
  for(const n of tossAIMonthNames[months-1])rest=rest.replace(new RegExp('(^|\\s)'+n+'(?=\\s|$)','gu'),' ');
  if(!Object.keys(prepared.amounts).length&&/^(?:(?:pay|paid|mark|as|settle|fee|fees|the|in|for|full|all|please|فیس|فيس|کی|کے|کا|کو|میں|پیڈ|ادا|جمع|کر|کرو|دو|دیں|دے|پوری|مکمل|تمام|کردو|کریں)\s*)+$/u.test(rest.trim()))return {kind:'payment',id,month:months,year:null,fullPayment:true};
 }
 if(read&&!paid&&!/\b(add|deposit|collect|record|enter|receive|delete|edit|update|attendance|salary|teacher|student|father|mother)\b|لگا|ایڈ|جمع|درج|حاضری|تنخواہ|استاد|ٹیچر|بچہ|طالب|والد|حذف|تبدیل/u.test(t)){
  if(monthNumbers.length>1)return {kind:'local-reply',text:'Please specify just one month.'};
  if(months||fee)return {kind:'local-section',section:'fees',record,month:months};
  // Account open only: no ledger and no school-wide list.
  let rest=tossAINormalizeCommand(prepared.text).replace(/\baccount ref_[a-z]\b/g,' ').trim();
  if(/^(?:(?:open|show|view|display|find|please|the|کھولو|کھول|کھولیں|دکھاؤ|دکھائیں|دیکھیں|دیکھو|کو|ذرا)\s*)+$/u.test(rest))return {kind:'account',id};
 }
 return null;
}
async function tossGeminiNative(x,action,close,reply,progress=()=>{},pause=()=>new Promise(r=>setTimeout(r,450))){
 if(!owner()||!tossAIAuthorized()||current()!==x)throw Error('Session changed. Reopen AI.');
 if(action.kind==='payment'){
  if(!ledgerCanPay(x))throw Error('Fee edit permission required.');
  const p=x.familyAccounts?.[action.id];if(!p)throw Error('Account not found in the selected session.');
  const matches=advanceLedgerMonths(x).filter(m=>Number(m.key.slice(5,7))===action.month&&(!action.year||Number(m.key.slice(0,4))===action.year));
  if(matches.length!==1)throw Error('Specify the correct session and month.');
  const month=matches[0].key,preview=advanceLedgerPreview(x,p.number),row=preview?.months.find(r=>r.monthKey===month);
  if(!row)throw Error('No fee record for this month.');
  if(ledgerPending||ledgerSaving)throw Error('Previous payment save pending; do not submit again.');
  if((advanceIdleDirty||document.querySelector('[data-dirty="1"]'))&&!confirm('Discard unsaved changes before opening fee account?'))return;
  progress('1/4 · Opening '+action.id);tossSchoolSetFocus(x,action.id);tossAIAccountOpen(x,action.id);await pause();
  if(!owner()||current()!==x||!ledgerCanPay(x)||ledgerPending||ledgerSaving)throw Error('Session or permission changed; stopped.');
  progress('2/4 · Opening fees · '+row.monthLabel);ownerSettingsOpen=false;tossSchoolSetFocus(x,p.number,month,'fees');ledgerOpenParent(x,p.number);ledgerMonthKey=month;render();await pause();
  if(action.fullPayment){
   const fresh=advanceLedgerPreview(x,p.number)?.months.find(r=>r.monthKey===month);
   if(!fresh||!Number.isSafeInteger(fresh.balance)||fresh.balance<0||fresh.balance!==row.balance)throw Error('Balance changed; ask again.');
   if(!fresh.balance){reply(p.number+' · '+row.monthLabel+' · Already paid; no payment added.');return;}
   const amount=fresh.balance/100;if(amount>10000000)throw Error('Amount exceeds payment limit.');
   const prior=Math.max(0,(fresh.previousDue||0)-(fresh.previousPaid||0));
   if(!confirm('Pay full balance? '+p.number+' · '+row.monthLabel+' · PKR '+amount+(prior?' (includes previous balance PKR '+prior/100+')':'')+'. Confirm only if actually received.')){reply('Payment cancelled.');return;}
   action={...action,amount};
  }
  const lock=ledgerMonthLock(x,p,row);
  if(lock){if(lock==='Previous month locked'&&ledgerCanUnlock(x)&&ledgerSavedMonth(p,row)&&row.monthKey<ledgerPakistanMonth()){
   if(!confirm('Authorized correction: unlock '+p.number+' · '+row.monthLabel+' for this one payment?')){reply('Locked month unchanged.');return;}
   ledgerCorrection=ledgerMonthKeyFor(x,p,row);render();
  }else{reply(p.number+' · '+row.monthLabel+' · '+lock);return;}}
  const form=document.querySelector('[data-ledger-payment]');if(!form||!form.elements.amount)throw Error('Payment form unavailable.');
  try{
   progress('3/4 · Entering paid amount PKR '+action.amount);form.elements.amount.value=String(action.amount);form.scrollIntoView?.({block:'center'});await pause();
   if(!owner()||current()!==x||!ledgerCanPay(x)||!form.isConnected||Number(form.elements.amount.value)!==action.amount||ledgerPending||ledgerSaving)throw Error('Payment changed or page moved. No payment submitted.');
   if(action.fullPayment&&advanceLedgerPreview(x,p.number)?.months.find(r=>r.monthKey===month)?.balance!==row.balance)throw Error('Balance changed; no payment submitted.');
   progress('4/4 · Confirm amount, account and month to Save.');
   // The native workflow validates account/month, confirms, reconciles, records receipt and waits for cloud save.
   const saved=await ledgerSubmitPayment(form);
   reply(saved===true?p.number+' · '+row.monthLabel+' · PKR '+action.amount+' saved successfully.':'Payment not saved.');
  }finally{if(!ledgerPending&&ledgerCorrection===ledgerMonthKeyFor(x,p,row)){ledgerCorrection=null;render()}}
  return;
 }
 if(action.kind==='account'){if((advanceIdleDirty||document.querySelector('[data-dirty="1"]'))&&!confirm('Discard unsaved changes?'))return;tossSchoolSetFocus(x,action.id);tossAIAccountOpen(x,action.id);reply(action.id+' کھول دیا۔');return;}
 tossSchoolClearFocus();
 if((advanceIdleDirty||document.querySelector('[data-dirty="1"]'))&&!confirm('Discard unsaved changes?'))return;
 if(action.kind==='student'){
  const e=x.familyEnrollments?.[action.id],record=registry.students?.[action.id];if(!e||!record)throw Error('Student does not exist in the selected session.');
  if(!allowed(e.status==='Leave'?10:8))throw Error('Student view permission required.');
  close();group=1;masterSearchOpen({kind:'student',id:action.id,account:e.account,left:e.status==='Leave'});reply('Student '+action.id+' opened.');return;
 }
 if(action.kind==='navigate'){
  const dest={dashboard:[-1,0],session:[0,0],admissions:[1,6],parents:[1,7],students:[1,8],fees:[2,12],staff:[3,0],attendance:[4,21],exams:[5,26],syllabus:[5,26],diary:[5,26]}[action.section];
  if(!dest)throw Error('Unavailable section.');const [g,n]=dest;
  if(n&&!allowed(n)||g>=0&&!Array.from({length:5},(_,i)=>g*5+i+1).some(i=>allowed(i))&&g!==5)throw Error('Section access denied.');
  // Diary's specific workspace is not connected; no false navigation or publication.
  if(action.section==='diary')throw Error('Diary workspace not connected yet.');
  close();ownerSettingsOpen=false;group=g;tab=n;academicContentOpen=!!n;if(action.section==='syllabus'){advanceExamMode='syllabus';advanceExamStage=1;}render();reply(action.section+' opened.');return;
 }
}
async function tossGeminiWav(blob){
 const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Audio conversion not supported on this phone.');
 const ac=new Audio();try{const decoded=await ac.decodeAudioData(await blob.arrayBuffer()),rate=16000,length=Math.min(Math.floor(decoded.duration*rate),rate*12),pcm=new Int16Array(length),ch=decoded.getChannelData(0);
 for(let i=0;i<length;i++){const value=ch[Math.min(ch.length-1,Math.floor(i*decoded.sampleRate/rate))];pcm[i]=Math.round(Math.max(-1,Math.min(1,value))*32767)}
 const bytes=new ArrayBuffer(44+length*2),v=new DataView(bytes),put=(pos,s)=>[...s].forEach((c,i)=>v.setUint8(pos+i,c.charCodeAt(0)));
 put(0,'RIFF');v.setUint32(4,36+length*2,true);put(8,'WAVE');put(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,length*2,true);for(let i=0;i<length;i++)v.setInt16(44+i*2,pcm[i],true);
 return tossGeminiBase64(new Uint8Array(bytes));
 }finally{await ac.close()}
}
function tossGeminiBase64(bytes){let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out)}
// Local school action catalogue. Private records never leave the school browser.
const tossSchoolRoutes={
 dashboard:[-1,0],session:[0,0],admissions:[1,6],parents:[1,7],students:[1,8],left:[1,10],fees:[2,12],
 staff:[3,0],admins:[3,17],teachers:[3,18],employees:[3,19],visitors:[3,20],attendance:[4,21],
 'teacher attendance':[3,42],'teacher pay generate':[3,28],'teacher pay record':[3,29],
 'admin pay generate':[3,38],'admin pay record':[3,39],'employee pay generate':[3,40],'employee pay record':[3,41],
 'pay generate':[3,44],'pay record':[3,45],'owner pay generate':[3,46],'owner pay record':[3,47],
 exams:[5,26],syllabus:[5,26],diary:[5,26],'friday test':[5,26],'class result':[5,26],'friday class result':[5,26],'test paper':[5,26]
};
function tossSchoolLocalPlan(raw,rows=[],staff=[],focus=null){
 const exact=tossSchoolExactPlan(raw,focus);if(exact)return exact;
 const t=tossAINormalizeCommand(raw);if(!t)return null;
 const open=/\b(open|show|view|find|search|display|list|check|go to)\b|کھول|دکھا|دیکھ|تلاش|بتا|افتح|عرض|ابحث/u.test(t),
 payVerb=/\b(add|pay|paid|deposit|collect|record|enter|receive)\b|جمع|لگا|ادا|پیڈ|ایڈ|درج|دفع|سداد|أضف/u.test(t),
 noWrite=/\b(don't|do not|not|never|cancel|reverse|refund|delete|due|discount|charge|rate|structure)\b|نہ|مت|منسوخ|واپس|حذف|بقایا|رعایت|معاف|مقرر|تبدیل|کیا|کتنا|کتنی/u.test(t)||/[?؟]/u.test(raw);
 let action=tossAIAction(raw);
 // Only exact explicit positive local payment commands use the native fee path; the owner still confirms the exact ledger entry.
 if(action?.kind==='payment'&&payVerb&&!noWrite)return action;
 if(action?.kind==='clarify'&&payVerb)return action;
 const teacher=/\b(?:teachers?|t\s*\d+)\b|ٹیچر|استاد|اساتذہ|معلم/u.test(t),admin=/\b(?:admins?|administrators?|a\s*\d+)\b|ایڈمن|ایڈمنسٹریٹر|مدیر/u.test(t),
 employee=/\b(?:employees?|workers?|emp\s*\d+|e\s*\d+)\b|ملازم|ورکر|موظف/u.test(t),ownerWord=/\b(?:owner|o\s*\d+)\b|مالک/u.test(t),
 student=/\b(?:students?|child|children|st\s*\d+)\b|بچہ|بچے|بچوں|طالب علم|طالب|طلبہ/u.test(t),
 parent=/\b(?:parents?|father|mother|family|account|ac\s*\d+)\b|والد|والدہ|پیرنٹ|اکاؤنٹ|اکاونٹ|خاندان|أب|أم/u.test(t),
 attendance=/\battendance|present|absent\b|حاضری|حاضر|غیر حاضر|حضور|غياب/u.test(t),
 payroll=/\bpay|payroll|salary|salaries|wages\b|تنخواہ|پے|سیلری|راتب|رواتب/u.test(t),
 generate=/\bgenerate|create|prepare|make\b|بناؤ|بنائیں|جنریٹ|تیار|إنشاء/u.test(t);
 // Staff and family names are resolved against the permission-filtered native search index, never against the internet.
 // Resolve ordinary spoken IDs (e.g. student number one / ٹیچر نمبر دو) as well as ST1/T2.
 const wordList=Object.keys(tossAINumberWords).sort((a,b)=>b.length-a.length).join('|');
 let searchText=t;
 for(const [patterns,prefix] of [['student|طالب علم|طالب','ST'],['teacher|ٹیچر|استاد|معلم','T'],['admin|ایڈمن|مدیر','A'],['employee|ملازم|موظف','EMP'],['account|اکاؤنٹ|اکاونٹ|حساب','AC']]){
  const rx=new RegExp('(?:^|\\s)(?:'+patterns+')(?:\\s+(?:number|no|نمبر|رقم))?\\s+(\\d+|'+wordList+')(?=$|\\s|[.؟!,])','giu');
  searchText=searchText.replace(rx,(all,n)=>{const v=tossAINumberPhrase(n);return Number.isSafeInteger(v)&&v>0?' '+prefix.toLowerCase()+v:all;});
 }
 const rawRows=[...rows];
 for(const r of staff){if(r.status==='Deleted'||!r.id)continue;const old=rawRows.find(a=>a.kind==='staff'&&a.id===r.id);if(old){if(r.employeeId)old.fields=[...old.fields,r.employeeId];continue;}if(r.role==='Owner')rawRows.push({kind:'staff',id:r.id,key:r.id,title:r.id+' · '+(r.name||''),detail:r.role,fields:[r.id,r.name,r.employeeId]});}
 const made=[];for(const r of rawRows){
  const fields=r.kind==='student'?[r.id,r.fields?.[2]]:r.kind==='parent'?[r.id,r.fields?.[1],r.fields?.[2]]:[r.id,r.fields?.[1],...(r.fields||[]).filter(v=>/^EMP\d+$/i.test(String(v)))];
  for(const f of fields){const name=tossAINormalizeCommand(f||'');if(!name)continue;const id=/^(?:ac|st|emp|t|a|e|o)\d+$/i.test(name),escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
   if((id?new RegExp('(^|[^a-z0-9])'+escaped.replace(/(\D+)(\d+)/,'$1\\s*$2')+'(?=$|[^a-z0-9])','i').test(searchText):name.length>=3&&(' '+t+' ').includes(' '+name+' ')))made.push({r,score:id?1000:name.length});
  }
 }
 const type=teacher||admin||employee||ownerWord?'staff':student?'student':parent?'parent':null;
 const narrowed=type?made.filter(v=>v.r.kind===type):made;
 const matches=narrowed.length?narrowed:made;const max=matches.reduce((m,v)=>Math.max(m,v.score),0);
 const unique=[...new Map(matches.filter(v=>v.score===max).map(v=>[v.r.kind+'|'+v.r.id,v.r])).values()];
 const role=teacher?'Teacher':admin?'Admin':employee?'Employee':ownerWord?'Owner':unique.length===1&&unique[0].kind==='staff'?String(unique[0].detail||'').split(' · ')[0]:'';
 if(unique.length>1&&(open||attendance||payroll||parent||student))return {kind:'local-reply',text:'More than one matching record. Say the exact ID: '+unique.slice(0,6).map(r=>r.id+' '+r.title).join(' · ')};
 const record=unique.length===1?unique[0]:null;
 const monthNumbers=tossAIMonthNames.map((names,i)=>names.some(n=>(' '+t+' ').includes(' '+n+' '))?i+1:null).filter(Boolean);
 const month=monthNumbers.length===1?monthNumbers[0]:null;
 if(/\bfees?\b|فیس|رسوم/u.test(t)&&record&&['parent','student'].includes(record.kind)){
  const account=record.kind==='parent'?record.id:record.account;
  if(payVerb&&!noWrite){const local=tossAIAction(account+' '+raw);if(local?.kind==='payment')return local;return {kind:'local-reply',text:'Say the account ID, one month and exact paid amount to record the payment.'};}
  return {kind:'local-section',section:'fees',record,month};
 }
 if(attendance){if((teacher||student)&&/\b(?:st|t)\s*\d+\b/u.test(t)&&!record)return {kind:'local-reply',text:'That ID is not found in this session.'};if(record?.kind==='staff'||teacher)return {kind:'local-section',section:'teacher attendance',record,month};return {kind:'local-section',section:'attendance',record:record?.kind==='student'?record:null,month};}
 if(payroll&&!/\bfees?\b|فیس/u.test(t)){const base=role==='Teacher'?'teacher pay':role==='Admin'?'admin pay':role==='Employee'?'employee pay':role==='Owner'?'owner pay':'pay';return {kind:'local-section',section:base+(generate?' generate':' record'),record,month};}
 if(/\b(how many|count|total number|number of)\b|کتنے|کتنی|تعداد|كم عدد/u.test(t)){const kind=teacher||admin||employee?'staff':student?'student':parent?'parent':null;if(kind){const filtered=rawRows.filter(r=>r.kind===kind&&(!role||String(r.detail||'').startsWith(role)));return {kind:'local-reply',text:(role||kind)+': '+filtered.length+' records in the selected session.'};}}
 if(record&&parent&&record.kind==='student'){
  const family=rawRows.find(r=>r.kind==='parent'&&r.id===record.account);
  if(family&&/\b(father|mother)\b|والد|والدہ|أب|أم/u.test(t)){
   const mother=/\bmother\b|والدہ|أم/u.test(t),name=family.fields?.[mother?2:1];
   if(name)return {kind:'local-reply',text:(mother?'Mother':'Father')+': '+name+' · '+family.id};
  }
  return {kind:'local-record',record:family||record};
 }
 if(record?.kind==='parent'&&/\b(father|mother)\b|والد|والدہ|أب|أم/u.test(t)){
  const mother=/\bmother\b|والدہ|أم/u.test(t),name=record.fields?.[mother?2:1];
  if(name)return {kind:'local-reply',text:(mother?'Mother':'Father')+': '+name+' · '+record.id};
 }
 if(record&&(open||student||parent||teacher||admin||employee))return {kind:'local-record',record};
 if((teacher||admin||employee||student||parent)&&/\b(all|every|names?|list|directory)\b|تمام|ہر |نام|لسٹ/u.test(t)){
  return {kind:'local-section',section:teacher?'teachers':admin?'admins':employee?'employees':student?'students':'parents'};
 }
 if(action?.kind==='account')return action;
 if(action?.kind==='payment')return {kind:'local-reply',text:'For a payment, explicitly say collect/add paid fees, account, month and amount. No payment was saved.'};
 if(action?.kind==='clarify')return action;
 if(open||/\b(module|section|directory|record|report)\b|ریکارڈ|لسٹ/u.test(t)){
  if(/\bfriday test class result\b|فرائیڈے ٹیسٹ کلاس رزلٹ/u.test(t))return {kind:'local-section',section:'friday class result'};
  if(/\bfriday test\b|فرائیڈے ٹیسٹ/u.test(t))return {kind:'local-section',section:'friday test'};
  if(/\bclass result\b|کلاس رزلٹ/u.test(t))return {kind:'local-section',section:'class result'};
  if(/\btest paper\b|ٹیسٹ پیپر/u.test(t))return {kind:'local-section',section:'test paper'};
  if(/\b(?:ac|st|t|a|emp)\s*\d+\b/i.test(searchText)&&!record)return {kind:'local-reply',text:'That exact ID is not found in this session.'};
  if(teacher)return {kind:'local-section',section:'teachers'};if(admin)return {kind:'local-section',section:'admins'};if(employee)return {kind:'local-section',section:'employees'};if(student)return {kind:'local-section',section:'students'};if(parent)return {kind:'local-section',section:'parents'};
  for(const [re,section] of [[/\bfees?\b|فیس/u,'fees'],[/\badmission|admissions\b|داخلہ/u,'admissions'],[/\bstaff\b|سٹاف|اسٹاف/u,'staff'],[/\bvisitors?\b|وزیٹر/u,'visitors'],[/\bsyllabus\b|سلیبس|نصاب/u,'syllabus'],[/\bexams?|results?\b|امتحان|رزلٹ|نتیجہ/u,'exams'],[/\bsession\b|سیشن/u,'session'],[/\bdashboard\b|ڈیش بورڈ/u,'dashboard']])if(re.test(t))return {kind:'local-section',section};
  return {kind:'local-reply',text:'No unique local record found. Say the exact name or ID (AC, ST, T, A, EMP).'};
 }
 if(student||parent||teacher||admin||employee||ownerWord)return {kind:'local-reply',text:'Please specify which record to open, using its exact name or ID. No private information sent to Gemini.'};
 return null;
}
async function tossSchoolRunLocal(x,action,reply,progress){
 if(!owner()||!tossAIAuthorized()||current()!==x)throw Error('Session or permission changed.');
 if(action.kind==='local-reply'||action.kind==='clarify'){reply(action.text||action.message);return;}
 if(action.kind==='local-record'){
  const r=action.record;if(!r||!['parent','student','staff'].includes(r.kind))throw Error('No unique record.');
  if(r.kind==='parent')return tossGeminiNative(x,{kind:'account',id:r.id},()=>{},reply,progress);
  if(r.kind==='student')return tossGeminiNative(x,{kind:'student',id:r.id},()=>{},reply,progress);
  if((advanceIdleDirty||document.querySelector('[data-dirty="1"]'))&&!confirm('Discard unsaved changes?'))return;
  masterSearchOpen(r);reply(r.id+' profile opened.');return;
 }
 if(action.kind==='local-section'){
  const section=action.section,dest=tossSchoolRoutes[section];if(!dest)throw Error('Section unavailable.');
  if(section==='diary')throw Error('Diary workspace is not connected yet.');
  const [g,n]=dest;if(n&&!allowed(n))throw Error('Section access denied.');
  if((advanceIdleDirty||document.querySelector('[data-dirty="1"]'))&&!confirm('Discard unsaved changes?'))return;
  ownerSettingsOpen=false;group=g;tab=n;academicContentOpen=!!n;
  const r=action.record,month=action.month?advanceLedgerMonths(x).filter(m=>Number(m.key.slice(5,7))===action.month):[];
  if(action.month&&month.length!==1)throw Error('Selected month is not unique in this session.');
  const monthKey=month[0]?.key;
  if(section==='fees'&&r){
   if(!x.familyAccounts?.[r.account||r.id])throw Error('Account not found in selected session.');
   if(!ledgerCanView())throw Error('Fee view access denied.');
   tossSchoolSetFocus(x,r.account||r.id,monthKey||'','fees');ledgerOpenParent(x,r.account||r.id);if(monthKey){ledgerMonthKey=monthKey;render();}reply('Fee ledger opened · '+(r.account||r.id));return;
  }
  tossSchoolClearFocus();
  const modes={'friday test':'friday','class result':'class-result','friday class result':'friday-class-result','test paper':'exam-paper',exams:'term',syllabus:'syllabus'};
  if(modes[section]&&typeof advanceExamMode!=='undefined'){advanceExamMode=modes[section];advanceExamStage=1;}
  if(section==='teacher attendance'){if(typeof taMode!=='undefined'){taMode='teacher';if(r?.kind==='staff'){taSession=x.id;taTeacher=r.id;if(monthKey)taMonth=monthKey;}}}
  if(section==='attendance'&&typeof taMode!=='undefined'){taMode='student';if(r?.kind==='student'){const e=x.familyEnrollments?.[r.id];if(e){taSession=x.id;taClass=e.classId;taSection=e.sectionId||'A';if(monthKey)taMonth=monthKey;}}}
  if(section==='syllabus'){advanceExamMode='syllabus';advanceExamStage=1;}
  if(r?.kind==='staff'&&n&&typeof unifiedPayView!=='undefined'&&[28,29,38,39,40,41,44,45,46,47].includes(n)){
   tab=section.endsWith('record')?45:44;if(!allowed(tab))throw Error('Payroll access denied.');unifiedPayView.session=x.id;unifiedPayView.id=r.id;unifiedPayView.mode='Employee';if(monthKey)unifiedPayView.month=monthKey;else if(!unifiedPayView.month)unifiedPayView.month=typeof today==='function'?today().slice(0,7):'';
  }else if(r?.kind==='staff'&&[28,29].includes(n)&&typeof paySelection!=='undefined'){paySelection={session:x.id,teacher:r.id,month:monthKey||''};}
  else if(r?.kind==='staff'&&[38,39,40,41].includes(n)&&typeof staffPayState!=='undefined'){staffPayState={key:x.id+'|'+(n<40?'Admin':'Employee'),id:r.id,month:monthKey||(typeof today==='function'?today().slice(0,7):'')};}
  render();reply(section+' opened'+(r?' · '+r.id:'')+'. Changes require the native form and Save.');return;
 }
 return tossGeminiNative(x,action,()=>{},reply,progress);
}

let tossGeminiInline=null;
function tossGeminiOpen(){
 const slot=document.querySelector('[data-toss-gemini-slot]');
 if(!slot||!owner()||!tossAIAuthorized()||!current()){if(tossGeminiInline){tossGeminiInline.dispose();tossGeminiInline=null;}return;}
 const session=current().id;if(tossSchoolFocus?.session!==session)tossSchoolClearFocus();
 if(tossGeminiInline?.session!==session){tossGeminiInline?.dispose();tossGeminiInline=tossGeminiMakeInline(session);}
 if(tossGeminiInline.host.parentNode!==slot)slot.replaceChildren(tossGeminiInline.host);
 tossGeminiInline.host.querySelector('[data-g-all]').hidden=!tossSchoolFocus;
}
function tossGeminiMakeInline(session){
 const host=document.createElement('section');host.id='toss-gemini';host.className='toss-gemini-inline';host.setAttribute('aria-label','Gemini AI Free');
 host.innerHTML='<div class="gemini-line"><strong title="Gemini AI Free">✦ AI</strong><button type="button" data-g-mic aria-label="Microphone" title="Microphone">🎙</button><input data-g-command dir="auto" aria-label="AI command" placeholder="بولیں یا لکھیں / Ask AI"><button type="button" data-g-send aria-label="Send command" title="Send">➤</button><button type="button" data-g-speaker aria-pressed="true" aria-label="Speaker" title="Speaker">🔊</button><button type="button" data-g-attach aria-label="Attach public book image" title="Attach book image">📎</button><select data-g-lang aria-label="Language"><option value="ur">اردو</option><option value="en">EN</option><option value="ar">AR</option></select><input data-g-image type="file" accept="image/png,image/jpeg,image/webp" hidden></div><div class="gemini-info"><label><input data-g-consent type="checkbox"> Google Gemini اجازت / consent</label><button type="button" data-g-all hidden>Show all</button><span data-g-status role="status" aria-live="polite">صرف غیر نجی معلومات / No private details</span></div><div data-g-chat aria-live="polite" hidden></div>';
 const q=k=>host.querySelector('[data-g-'+k+']'),status=s=>q('status').textContent=s,close=()=>{};
 let speaker=true,busy=false,rec=null,stream=null,timer=null,disposed=false;
 const guard=()=>{if(disposed||!owner()||!tossAIAuthorized()||current()?.id!==session)throw Error('Session or permission changed.');return current()};
 const say=s=>{if(!speaker||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;try{const u=new SpeechSynthesisUtterance(s);u.lang={ur:'ur-PK',en:'en-US',ar:'ar-SA'}[q('lang').value];speechSynthesis.cancel();speechSynthesis.speak(u)}catch{}};
 const reply=s=>{if(disposed)return;status(s);say(s)};
 const consent=()=>{guard();if(!q('consent').checked)throw Error('Tick Google Gemini consent. Do not send private student names, details, documents or audio. On-screen school data stays local.')};
 const setBusy=v=>{busy=v;q('send').disabled=v;q('mic').disabled=v&&rec?.state!=='recording';q('attach').disabled=v;q('lang').disabled=v;};
 q('all').onclick=()=>{tossSchoolClearFocus();render();};
 q('speaker').onclick=()=>{speaker=!speaker;q('speaker').setAttribute('aria-pressed',String(speaker));q('speaker').textContent=speaker?'🔊':'🔇';if(!speaker)window.speechSynthesis?.cancel()};
 q('attach').onclick=()=>q('image').click();
 q('image').onchange=()=>{if(q('image').files[0])status('Public book image attached. Enter a syllabus request and Send.')};
 async function send(){
  if(busy||rec?.state==='recording')return;setBusy(true);
  try{
   consent();const x=guard(),raw=q('command').value;
   if(!tossAIScriptAllowed(raw))throw Error(TOSS_AI_LANGUAGE_MESSAGE);
   // Use the local authorized school tools for school actions. The model is still used for voice and general educational questions.
   if(!q('image').files[0]){
    const rows=typeof masterSearchRows==='function'?masterSearchRows():[];
    const staff=typeof S!=='undefined'?Object.values(S.employeeDirectory?.records||{}):[];
    const local=tossSchoolLocalPlan(raw,rows.map(r=>({...r,fields:[...(r.fields||[])]})),staff,tossSchoolFocus?.session===x.id?tossSchoolFocus:null);
    if(local){status('Opening school action…');await tossSchoolRunLocal(x,local,reply,status);guard();return;}
   }
   const prepared=tossGeminiPrepare(raw);let body={consent:true,language:q('lang').value,text:prepared.text};
   const image=q('image').files[0];if(image){if(image.size>1000000)throw Error('Choose a public textbook image under 1 MB.');body.image={mimeType:image.type,data:tossGeminiBase64(new Uint8Array(await image.arrayBuffer()))};}
   status('Gemini is thinking…');const data=await tossGeminiRequest(body);guard();if(current()!==x)throw Error('Session changed. Ask again.');
   const action=tossGeminiResolve(data,prepared);q('image').value='';
   if(action.kind==='reply'){reply(data.message);return;}
   if(action.kind==='draft'){q('chat').hidden=false;q('chat').textContent=action.draft;reply('Draft ready · review before copying into syllabus or diary.');return;}
   // Native fee confirmation remains mandatory. Read-only navigation executes immediately.
   await tossGeminiNative(x,action,close,reply,status);guard();
  }catch(e){status(e.message||'Gemini error');}finally{setBusy(false)}
 }
 q('send').onclick=send;q('command').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();send()}});
 q('mic').onclick=async()=>{if(rec?.state==='recording'){rec.stop();return}if(busy)return;try{
  consent();if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Microphone unavailable on this device. Type a command.');
  stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});guard();
  const chunks=[];rec=new MediaRecorder(stream);rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onstop=async()=>{clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());if(disposed)return;setBusy(true);q('mic').textContent='🎙';try{status('Gemini is transcribing…');const data=await tossGeminiRequest({consent:true,language:q('lang').value,text:'',audio:{mimeType:'audio/wav',data:await tossGeminiWav(new Blob(chunks,{type:rec.mimeType}))}});guard();if(!tossAIScriptAllowed(data.message))throw Error(TOSS_AI_LANGUAGE_MESSAGE);q('command').value=data.message;status('Heard: '+data.message);setBusy(false);await send();}catch(e){status(e.message)}finally{setBusy(false)}};
  rec.start();q('mic').textContent='■';status('Recording… tap stop when finished (12s max)');timer=setTimeout(()=>{if(rec?.state==='recording')rec.stop()},12000);
 }catch(e){stream?.getTracks().forEach(t=>t.stop());status(e.message)}};
 return {host,session,dispose(){disposed=true;clearTimeout(timer);if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop());window.speechSynthesis?.cancel();host.remove();}};
}
// The school renders the dashboard/workspace repeatedly. Reattach the existing controller, preserving the status and input.
document.addEventListener('click',e=>{
 if(tossSchoolFocus&&e.target.closest?.('[data-action="group"],[data-action="tab"],[data-master-pick],[data-action="ac-ledger-parent"],[data-action="ac-ledger-month"]'))tossSchoolClearFocus();
},true);
if(typeof MutationObserver!=='undefined'){
 const mount=()=>tossGeminiOpen();const root=document.querySelector('#root');
 if(root){new MutationObserver(mount).observe(root,{childList:true,subtree:true});mount();}
 else document.addEventListener('DOMContentLoaded',()=>{const r=document.querySelector('#root');if(r)new MutationObserver(mount).observe(r,{childList:true,subtree:true});mount()},{once:true});
}
