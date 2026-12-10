import assert from 'node:assert/strict';
import {geminiIntent,validateInput,validateResult,verify} from './worker.mjs';
import fs from 'node:fs';import vm from 'node:vm';
const sample={consent:true,language:'ur',text:'account REF_A جنوری میں AMT_A فیس جمع کرو'};
let sent;
const mock=async(url,opts)=>{sent={url,opts};return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({kind:'payment',message:'تصدیق درکار ہے',reference:'REF_A',month:1,amount_ref:'AMT_A'})}]}}]})};
const result=await geminiIntent(sample,'TEST-NOT-A-REAL-KEY',mock);
assert.match(sent.url,/gemini-3\.5-flash-lite/);assert.equal(JSON.parse(sent.opts.body).contents[0].parts[0].text,sample.text);assert.equal(result.kind,'payment');
assert.throws(()=>validateInput({...sample,consent:false}));assert.throws(()=>validateInput({...sample,text:'contact alice@example.com'}));assert.throws(()=>validateResult({kind:'payment',message:'ok',reference:'AC1',month:1,amount_ref:'AMT_A'}));assert.throws(()=>validateResult({kind:'payment',message:'ok',reference:'REF_A',month:13,amount_ref:'AMT_A'}));assert.equal(await verify('forged.token.here',{TOSS_OWNER_UID:'owner'}),false);await assert.rejects(geminiIntent(sample,'mock',async()=>new Response('',{status:429})),/Free quota exhausted/);
const ctx={document:{addEventListener(){}}};vm.createContext(ctx);vm.runInContext(fs.readFileSync(new URL('../ai-s17-pilot/advance-free-ai.js',import.meta.url),'utf8')+fs.readFileSync(new URL('./browser.js',import.meta.url),'utf8'),ctx);
for(const command of ['اکاؤنٹ نمبر ون میں جنوری کی فیس 2500 جمع کرو','Open student one','Open account number one','AC1 January fee 2500']){
 const prep=ctx.tossGeminiPrepare(command);assert.match(prep.text,/REF_A/);assert(!prep.text.includes('2500'));if(command.includes('2500'))assert.equal(prep.amounts.AMT_A,2500);
}
const prep=ctx.tossGeminiPrepare('AC1 January fee 2500');const act=ctx.tossGeminiResolve(result,prep);assert.equal(act.id,'AC1');assert.equal(act.amount,2500);assert.throws(()=>ctx.tossGeminiResolve({...result,reference:'REF_B'},prep));assert.throws(()=>ctx.tossGeminiResolve({...result,amount_ref:'AMT_Z'},prep));assert.throws(()=>ctx.tossGeminiPrepare('हिंदी'));
console.log('PASS Gemini REST contract (mock), no paid fallback, auth invalid token, consent, placeholder redaction, validated local actions, Hindi blocked. No live model call or deployment.');
// Exercise native action ordering, save gating and safe cancellation with mock ledger.
const fixture={id:'s',familyAccounts:{AC1:{number:'AC1',status:'Active'}}};
const row={monthKey:'2026-01',monthLabel:'January 2026'};const form={isConnected:true,elements:{amount:{value:''}},scrollIntoView(){}};
let writes=0,steps=[],lock='',permitted=true,saveResult=true,confirmed=true,openCalls=[];
Object.assign(ctx,{owner:()=>true,tossAIAuthorized:()=>true,current:()=>fixture,ledgerCanPay:()=>permitted,ledgerPending:null,ledgerSaving:false,advanceIdleDirty:false,advanceLedgerMonths:()=>[{key:'2026-01'}],advanceLedgerPreview:()=>({months:[row]}),document:{querySelector:s=>s==='[data-ledger-payment]'?form:null},tossAIAccountOpen:(_x,id)=>openCalls.push('account:'+id),ledgerOpenParent:(_x,id)=>openCalls.push('fees:'+id),render:()=>{},ledgerMonthLock:()=>lock,ledgerCorrection:null,ledgerMonthKeyFor:()=> 's/AC1/2026-01',ledgerCanUnlock:()=>true,ledgerSavedMonth:()=>true,ledgerPakistanMonth:()=> '2026-12',confirm:()=>confirmed,ledgerSubmitPayment:async f=>{assert.equal(f.elements.amount.value,'2500');assert.equal(ctx.ledgerMonthKey,'2026-01');writes++;return saveResult;}});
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
