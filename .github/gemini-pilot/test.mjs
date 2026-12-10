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
// Read-only diagnostic: even a malicious or mistaken payment intent cannot call the native write path.
const fixture={};let nativeWrites=0;
ctx.owner=()=>true;ctx.tossAIAuthorized=()=>true;ctx.current=()=>fixture;ctx.tossAIExecuteAction=()=>{nativeWrites++};
assert.throws(()=>ctx.tossGeminiNative(fixture,{kind:'payment',id:'AC1',month:1,amount:2500},()=>{},()=>{}),/Read-only pilot/);
assert.equal(nativeWrites,0);
console.log('PASS diagnostic payment action blocked; no record mutation.');
