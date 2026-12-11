const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(process.argv[2]||'.','academic.js'),'utf8');
const section=source.slice(source.indexOf('// TOSS positive payment auto-save.'),source.indexOf('function ledgerPaymentForm(x,p,row){'));
assert.equal(source.split('toss-fee-autosave-3sec-v1').length,2);assert.ok(section.includes('toss-fee-autosave-3sec-v1'));assert.ok(section.includes('3000'));assert.ok(source.includes('if(!(automatic&&ledgerAutoEnabled()&&amount>0)&&!confirm'));
assert.ok(source.includes('await BOOT.flush();saveNotice.remove();ledgerPending=null;render();toast('));
const listeners={},timers=new Map(),calls=[];let seq=0,meta={edition:'school',schoolId:'S17'};
const document={getElementById:()=>({textContent:JSON.stringify(meta)}),addEventListener:(name,fn)=>listeners[name]=fn,querySelector:()=>null};
const context={document,ledgerSaving:false,ledgerPending:null,err(){},toast(){},setTimeout(fn,delay){assert.equal(delay,3000);timers.set(++seq,fn);return seq},clearTimeout(id){timers.delete(id)},async ledgerSubmitPayment(f,auto){calls.push({amount:f.elements.namedItem('amount').value,auto});}};
vm.createContext(context);vm.runInContext(section,context);
function form(value='0'){
 const fields={amount:{name:'amount',value},discount:{name:'discount',value:'0'}},status={textContent:''},cancel={hidden:true},adjust={hidden:true};
 const f={isConnected:true,elements:{namedItem:n=>fields[n]},matches:()=>true,checkValidity:()=>true,querySelector:s=>({'[data-ledger-auto-status]':status,'[data-ledger-auto-cancel]':cancel,'[data-ledger-adjust]':adjust}[s])};
 Object.values(fields).forEach(x=>x.form=f);return{f,fields,status,cancel,adjust};
}
const input=(q,key,value)=>{q.fields[key].value=value;listeners.input({target:q.fields[key]})};
async function fire(){const list=[...timers.values()];timers.clear();for(const task of list)await task();}
(async()=>{
 let a=form();input(a,'amount','5');input(a,'amount','500');input(a,'amount','5000');assert.equal(timers.size,1);assert.equal(calls.length,0);await fire();assert.deepEqual(calls,[{amount:'5000',auto:true}]);
 let b=form();input(b,'amount','100');vm.runInContext('ledgerAutoClear',context)(b.f,true);await fire();assert.equal(calls.length,1);assert.equal(b.fields.amount.value,'0');
 input(b,'amount','0');input(b,'amount','-100');await fire();assert.equal(calls.length,1);assert.equal(b.adjust.hidden,false);
 input(b,'amount','100');b.f.isConnected=false;await fire();assert.equal(calls.length,1);
 let c=form();input(c,'amount','200');context.ledgerPending={};await fire();assert.equal(calls.length,1);context.ledgerPending=null;
 meta={edition:'master',schoolId:'MASTER'};input(c,'amount','5000');await fire();assert.equal(calls.length,2);
 for(let i=1;i<=17;i++){meta={edition:'school',schoolId:'S'+String(i).padStart(2,'0')};input(c,'amount','5000');await fire();assert.equal(calls.length,2+i);}
 for(const wrong of [{edition:'school',schoolId:'S18'},{edition:'master',schoolId:'S01'},{}]){meta=wrong;input(c,'amount','5000');await fire();assert.equal(calls.length,19);}
 meta={edition:'school',schoolId:'S17'};input(c,'amount','200');input(c,'discount','10');assert.equal(timers.size,1);await fire();assert.equal(calls.length,20);
 console.log('PASS: Master and S01–S17 only, 3s debounce, latest input, cancel, negative/zero, detached form, pending save, discount edit');
})().catch(e=>{console.error(e);process.exitCode=1});

const submitSource=source.slice(source.indexOf('async function ledgerSubmitPayment(form,automatic=false){'), source.indexOf('async function ledgerRetryPayment('));
async function paymentCase(fail){
 const p={number:'AC15'},x={id:'2026'},row={monthKey:'2026-12',monthLabel:'Dec 2026',discount:0,balance:23600000};
 let renders=0,shown=0,confirmCount=0,flush=0,queued=0;
 const f={append(){},data:{session:x.id,account:p.number,month:row.monthKey,amount:'10000',discount:'0'}};
 const c={ledgerSaving:false,ledgerPending:null,ledgerCorrection:null,ledgerMonthKeyFor:(x,p,row)=>x.id+'|'+p.number+'|'+row.monthKey,ledgerSavedMonth:()=>false,ledgerHeads:[],auth:{id:'O1'},tab:12,crypto:{randomUUID:()=> '00000000-1234-1234-1234-123456789abc'},FormData:class {constructor(f){this.f=f}get(k){return this.f.data[k]}},document:{createElement:()=>({setAttribute(){},remove(){}})},current:()=>x,ledgerSelected:()=>({p,row}),ledgerCanPay:()=>true,ledgerMonthLock:()=>null,cents:v=>Math.round(Number(v)*100),ledgerApplyDiscountAndPayment:(r,d,a)=>({discount:d,balance:r.balance-d-a}),advanceLedgerPreview:()=>({months:[{monthKey:row.monthKey,...p.feeLedgerMonths[row.monthKey]}]}),ledgerMakeReceipt:(x,p,q,r,e)=>({balance:r.balance,receiptNo:e.id}),sync:()=>{queued++;return true},BOOT:{flush:async()=>{flush++;if(fail)throw Error('resource-exhausted')}},ledgerAutoEnabled:()=>true,ledgerAutoShowReceipt:()=>{shown++},render:()=>{renders++},toast(){},confirm:()=>{confirmCount++;return true},ledgerMoney:String};
 vm.createContext(c);vm.runInContext(submitSource,c);
 if(fail){await assert.rejects(c.ledgerSubmitPayment(f,true),/resource-exhausted/);assert.ok(c.ledgerPending);assert.equal(shown,0);await assert.rejects(c.ledgerSubmitPayment(f,true),/pending/);assert.equal(queued,1);}
 else{await c.ledgerSubmitPayment(f,true);assert.equal(c.ledgerPending,null);assert.equal(shown,1);assert.equal(p.feeLedgerMonths[row.monthKey].balance,22600000);}
 assert.equal(confirmCount,0);assert.equal(flush,1);assert.equal(p.feeLedgerPayments.length,1);
}
(async()=>{await paymentCase(false);await paymentCase(true);console.log('PASS: actual ledger submission mock, confirmed receipt and failed-save duplicate guard')})().catch(e=>{console.error(e);process.exitCode=1});
