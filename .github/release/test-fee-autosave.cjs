const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(process.argv[2]||'.','academic.js'),'utf8');
const section=source.slice(source.indexOf('// School 17 positive payment auto-save.'),source.indexOf('function ledgerPaymentForm(x,p,row){'));
assert.ok(section.includes('3000'));assert.ok(source.includes('if(!(automatic&&ledgerAutoEnabled()&&amount>0)&&!confirm'));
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
 meta={edition:'master'};input(c,'amount','5000');await fire();assert.equal(calls.length,1);
 meta={edition:'school',schoolId:'S16'};input(c,'amount','5000');await fire();assert.equal(calls.length,1);
 meta={edition:'school',schoolId:'S17'};input(c,'amount','200');input(c,'discount','10');assert.equal(timers.size,1);await fire();assert.equal(calls.length,2);
 console.log('PASS: S17 only, 3s debounce, latest input, cancel, negative/zero, detached form, pending save, discount edit');
})().catch(e=>{console.error(e);process.exitCode=1});
