import assert from 'node:assert/strict';
import {geminiIntent,geminiAgent,geminiProviderFetch,validateInput,validateResult,verify} from './worker.mjs';
import fs from 'node:fs';import vm from 'node:vm';
const sample={consent:true,language:'ur',text:'account REF_A جنوری میں AMT_A فیس جمع کرو'};
let sent;
const mock=async(url,opts)=>{sent={url,opts};return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({kind:'payment',message:'تصدیق درکار ہے',reference:'REF_A',month:1,amount_ref:'AMT_A'})}]}}]})};
const result=await geminiIntent(sample,'TEST-NOT-A-REAL-KEY',mock);
assert.match(sent.url,/gemini-3\.5-flash-lite/);assert.equal(JSON.parse(sent.opts.body).contents[0].parts[0].text,sample.text);assert.equal(result.kind,'payment');
assert.throws(()=>validateInput({...sample,consent:false}));assert.throws(()=>validateInput({...sample,text:'contact alice@example.com'}));assert.throws(()=>validateResult({kind:'payment',message:'ok',reference:'AC1',month:1,amount_ref:'AMT_A'}));assert.throws(()=>validateResult({kind:'payment',message:'ok',reference:'REF_A',month:13,amount_ref:'AMT_A'}));assert.equal(await verify('forged.token.here',{TOSS_OWNER_UID:'owner'}),false);await assert.rejects(geminiIntent(sample,'mock',async()=>new Response('',{status:429})),/Free quota exhausted/);
const ctx={setTimeout:(f)=>f(),document:{addEventListener(){}}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(new URL('../ai-s17-pilot/advance-free-ai.js',import.meta.url),'utf8')+fs.readFileSync(new URL('./browser.js',import.meta.url),'utf8'),ctx);
for(const command of ['اکاؤنٹ نمبر ون میں جنوری کی فیس 2500 جمع کرو','Open student one','Open account number one','AC1 January fee 2500']){
 const prep=ctx.tossGeminiPrepare(command);assert.match(prep.text,/REF_A/);assert(!prep.text.includes('2500'));if(command.includes('2500'))assert.equal(prep.amounts.AMT_A,2500);
}
const prep=ctx.tossGeminiPrepare('AC1 January fee 2500');const act=ctx.tossGeminiResolve(result,prep);assert.equal(act.id,'AC1');assert.equal(act.amount,2500);assert.throws(()=>ctx.tossGeminiResolve({...result,reference:'REF_B'},prep));assert.throws(()=>ctx.tossGeminiResolve({...result,amount_ref:'AMT_Z'},prep));assert.throws(()=>ctx.tossGeminiPrepare('हिंदी'));
console.log('PASS Gemini REST contract (mock), no paid fallback, auth invalid token, consent, placeholder redaction, validated local actions, Hindi blocked. No live model call or deployment.');
// Exercise native action ordering, save gating and safe cancellation with mock ledger.
const fixture={id:'s',familyAccounts:{AC1:{number:'AC1',status:'Active'}}};
const row={monthKey:'2026-01',monthLabel:'January 2026'};const form={isConnected:true,elements:{amount:{value:''}},scrollIntoView(){}};
let writes=0,steps=[],lock='',permitted=true,saveResult=true,confirmed=true,openCalls=[];
Object.assign(ctx,{owner:()=>true,tossAIAuthorized:()=>true,current:()=>fixture,ledgerCanPay:()=>permitted,ledgerCanView:()=>true,ledgerPending:null,ledgerSaving:false,advanceIdleDirty:false,advanceLedgerMonths:()=>[{key:'2026-01'}],advanceLedgerPreview:()=>({months:[row]}),document:{querySelector:s=>s==='[data-ledger-payment]'?form:null},tossAIAccountOpen:(_x,id)=>openCalls.push('account:'+id),ledgerOpenParent:(_x,id)=>openCalls.push('fees:'+id),render:()=>{},ledgerMonthLock:()=>lock,ledgerCorrection:null,ledgerMonthKeyFor:()=> 's/AC1/2026-01',ledgerCanUnlock:()=>true,ledgerSavedMonth:()=>true,ledgerPakistanMonth:()=> '2026-12',confirm:()=>confirmed,ledgerSubmitPayment:async f=>{assert.equal(f.elements.amount.value,'2500');assert.equal(ctx.ledgerMonthKey,'2026-01');writes++;return saveResult;}});
const pay={kind:'payment',id:'AC1',month:1,year:2026,amount:2500};
const run=()=>ctx.tossGeminiNative(fixture,pay,()=>{},v=>steps.push(v),v=>steps.push(v),async()=>{});
await run();assert.deepEqual(openCalls,['account:AC1','fees:AC1']);assert.equal(writes,1);assert(steps.some(s=>s.includes('saved successfully')));assert(steps[0].startsWith('1/4'));assert(steps[3].startsWith('4/4'));
permitted=false;await assert.rejects(run(),/permission/);assert.equal(writes,1);permitted=true;
lock='Future month locked';await run();assert.equal(writes,1);
lock='Previous month locked';confirmed=false;await run();assert.equal(writes,1);confirmed=true;
saveResult=false;await run();assert.equal(writes,2);assert.equal(ctx.ledgerCorrection,null);assert.equal(steps.at(-1),'Payment not saved.');
assert.throws(()=>ctx.tossGeminiResolve({...result,month:2},prep),/exact paid amount/);
assert.throws(()=>ctx.tossGeminiResolve({...result,month:1},ctx.tossGeminiPrepare('AC1 January due 2500')),/exact paid amount/);
const inline=fs.readFileSync(new URL('./browser.js',import.meta.url),'utf8');assert(inline.includes('data-toss-gemini-slot'));assert(!inline.includes('showDialog('));assert(inline.includes('MutationObserver'));
console.log('PASS inline UI no dialog, native account → fees → amount → confirmation sequence; month/amount validation, permissions, locks and cancellation. Mock ledger only; no live fee write.');

const schoolRows=[{kind:'parent',id:'AC25',account:'AC25',title:'AC25 · Parent Example',detail:'Parent · ACTIVE',fields:['AC25','Parent Example','Mother Example']},{kind:'student',id:'ST1',account:'AC25',title:'ST1 · Student Example',detail:'Student · ACTIVE',fields:['ST1','AC25','Student Example','Parent Example','Mother Example']},{kind:'staff',id:'T1',title:'T1 · Teacher Example',detail:'Teacher · Active',fields:['T1','Teacher Example']},{kind:'staff',id:'A1',title:'A1 · Admin Example',detail:'Admin · Active',fields:['A1','Admin Example']}];
for(const command of ['اکاؤنٹ نمبر پچیس کھول کے اس کی دس ہزار فیس لگاؤ جولائی میں','اکاؤنٹ نمبر 25 کی دس ہزار فیس جولائی میں لگاؤ','Open account 25 and add ten thousand fee in July']){
 const action=ctx.tossSchoolLocalPlan(command,schoolRows);assert.equal(action.kind,'payment');assert.equal(action.id,'AC25');assert.equal(action.month,7);assert.equal(action.amount,10000);
}
assert.notEqual(ctx.tossSchoolLocalPlan('Do not pay AC25 July fee 10000',schoolRows).kind,'payment');
assert.notEqual(ctx.tossSchoolLocalPlan('AC25 July fee 10000',schoolRows).kind,'payment');
assert.equal(ctx.tossSchoolLocalPlan('Open ST1',schoolRows).record.id,'ST1');
assert.equal(ctx.tossSchoolLocalPlan('Open ST 1',schoolRows).record.id,'ST1');
assert.equal(ctx.tossSchoolLocalPlan('Open Student Example',schoolRows).record.id,'ST1');
assert.match(ctx.tossSchoolLocalPlan('Show father of student ST1',schoolRows).text,/Parent Example/);
assert.equal(ctx.tossSchoolLocalPlan('Open teacher T1 attendance July',schoolRows).record.id,'T1');
assert.equal(ctx.tossSchoolLocalPlan('Open teacher T1 attendance July',schoolRows).month,7);
assert.equal(ctx.tossSchoolLocalPlan('Open admin pay',schoolRows).section,'admin pay record');
assert.equal(ctx.tossSchoolLocalPlan('Open teacher pay generate',schoolRows).section,'teacher pay generate');
assert.equal(ctx.tossSchoolLocalPlan('Open Friday test',schoolRows).section,'friday test');
assert.equal(ctx.tossSchoolLocalPlan('Open fees AC25',schoolRows).section,'fees');
console.log('PASS exact reported Urdu and English AC25 July PKR 10000 payment intent; negative/query payment safeguard, local ID/name/relationship and staff/attendance/pay/exam routing. No cloud record transmission or live write.');
for(const command of ['اکاؤنٹ نمبر پچیس کی دسمبر کی فیس پیڈ کر دو','Pay AC25 December fee','Mark AC25 December fee as paid']){
 const a=ctx.tossSchoolLocalPlan(command,schoolRows);assert.equal(a.kind,'payment',command);assert.equal(a.id,'AC25');assert.equal(a.month,12);assert.equal(a.fullPayment,true);
}
for(const command of ['اکاؤنٹ نمبر دو کھولو','Open account number two']){
 const a=ctx.tossSchoolLocalPlan(command,schoolRows);assert.equal(a.kind,'account');assert.equal(a.id,'AC2');
}
const feb=ctx.tossSchoolLocalPlan('اکاؤنٹ نمبر دو کی فروری دکھاؤ',schoolRows);assert.equal(feb.section,'fees');assert.equal(feb.record.id,'AC2');assert.equal(feb.month,2);
const dec=ctx.tossSchoolLocalPlan('دسمبر دکھاؤ',schoolRows,[],{account:'AC2'});assert.equal(dec.record.id,'AC2');assert.equal(dec.month,12);
assert.notEqual(ctx.tossSchoolLocalPlan('Do not pay AC25 December fee',schoolRows).kind,'payment');
assert.notEqual(ctx.tossSchoolLocalPlan('Pay AC25 December fee twenty',schoolRows).fullPayment,true);
assert.notEqual(ctx.tossSchoolLocalPlan('Pay AC25 December and January fee',schoolRows).kind,'payment');
assert.equal(ctx.tossSchoolLocalPlan('AC25 December fee paid?',schoolRows)?.kind==='payment',false);
lock='';saveResult=true;row.balance=250000;row.previousDue=50000;
const full={kind:'payment',id:'AC1',month:1,year:2026,fullPayment:true};
const fullRun=()=>ctx.tossGeminiNative(fixture,full,()=>{},v=>steps.push(v),v=>steps.push(v),async()=>{});
const oldWrites=writes;confirmed=true;await fullRun();assert.equal(writes,oldWrites+1);assert.equal(ctx.tossSchoolFocusAccount(fixture,'fees'),'AC1');assert.equal(ctx.tossSchoolFocusMonth(fixture),'2026-01');
confirmed=false;await fullRun();assert.equal(writes,oldWrites+1);confirmed=true;row.balance=0;await fullRun();assert.equal(writes,oldWrites+1);assert.match(steps.at(-1),/Already paid/);
console.log('PASS exact AC2 single-account focus and follow-up month, AC25 full December payment parsing, exact real balance, cancellation and paid-zero idempotency (mock).');

const initialTool={functionCall:{name:'open_fees',args:{reference:'REF_A',month:12}},thoughtSignature:'opaque-test-signature'};
let req;
const agentMock=async(_url,opts)=>{req=JSON.parse(opts.body);return Response.json({candidates:[{content:{parts:[initialTool]}}]})};
const modelResult=await geminiAgent({consent:true,language:'ur',text:'account REF_A دسمبر کی فیس کھولو',steps:[]},'mock',agentMock);
assert.equal(modelResult.agent,'gemini-tools-v1');assert.equal(modelResult.parts[0].functionCall.name,'open_fees');assert(Array.isArray(req.tools[0].functionDeclarations));assert(!req.generationConfig.responseSchema);
await geminiAgent({consent:true,language:'ur',text:'account REF_A دسمبر کی فیس پیڈ',steps:[{parts:[initialTool],status:'ok'}]},'mock',agentMock);
assert.equal(req.contents[1].parts[0].thoughtSignature,'opaque-test-signature');assert.equal(req.contents[2].parts[0].functionResponse.response.status,'ok');
await assert.rejects(geminiAgent({consent:true,language:'ur',text:'a@private.test',steps:[]},'mock',agentMock));
const localP=ctx.tossAgentPrepare('Show Mother Example',fixture,schoolRows);assert(!localP.text.includes('Mother Example'));assert.equal(Object.values(localP.refs)[0].id,'AC25');
const p2=ctx.tossAgentPrepare('اکاؤنٹ نمبر پچیس کی دسمبر کی فیس پیڈ کر دو',fixture,schoolRows);assert.equal(p2.refs.REF_A.id,'AC25');
row.balance=250000;confirmed=true;const countBefore=writes;let requestCount=0;const output=[];
await ctx.tossAgentRun(fixture,'Please settle AC1 January invoice completely',schoolRows,'en',s=>output.push(s),()=>{},()=>fixture,async body=>{
 requestCount++;if(requestCount===1)return {parts:[{functionCall:{name:'open_fees',args:{reference:'REF_A',month:1}}}]};
 if(requestCount===2){assert.equal(body.steps[0].status,'ok');return {parts:[{functionCall:{name:'record_payment',args:{reference:'REF_A',month:1,mode:'full'}}}]};}
 assert.equal(body.steps[1].status,'saved');return {message:'Done'};
});
assert.equal(requestCount,3);assert.equal(writes,countBefore+1);assert.match(output.at(-1),/saved successfully/);
console.log('PASS real API function call contract, thought-signature round trip, masked local names, multi-turn agent tool execution and verified native save result (mock only).');

let attempts=0;const waits=[];
const recovered=await geminiProviderFetch(async()=>new Response('',{status:++attempts<3?503:200}),'https://example.invalid',{},async ms=>waits.push(ms));
assert.equal(recovered.status,200);assert.equal(attempts,3);assert.deepEqual(waits,[600,1200]);
attempts=0;const quota=await geminiProviderFetch(async()=>{attempts++;return new Response('',{status:429})},'https://example.invalid',{},async()=>{throw Error('must not retry quota')});
assert.equal(quota.status,429);assert.equal(attempts,1);
console.log('PASS 503 overload recovery, bounded retries, never retry free quota errors.');
