from pathlib import Path
import sys
root=Path(sys.argv[1])

# Positive Paid Amount entries use a three-second debounce in Master and all supported schools.
p=root/'academic.js';s=p.read_text()
def autosave_replace(old,new):
    global s
    assert s.count(old)==1, ('fee autosave anchor',old[:120],s.count(old))
    s=s.replace(old,new,1)
autosave_replace('function ledgerPaymentForm(x,p,row){', r'''
// TOSS positive payment auto-save. toss-fee-autosave-3sec-v1 — One intent per attached form; never retry a failed save.
let ledgerAutoDraft=null;
function ledgerAutoEnabled(){
 try{const r=JSON.parse(document.getElementById('advance-installed-release')?.textContent||'{}');return (r.edition==='master'&&r.schoolId==='MASTER')||(r.edition==='school'&&/^S(?:0[1-9]|1[0-7])$/.test(r.schoolId))}catch{return false}
}
function ledgerAutoPositive(f){
 const raw=String(f.elements.namedItem('amount')?.value||'').trim();
 return /^\d+(?:\.\d{1,2})?$/.test(raw)&&Number(raw)>0&&Number.isSafeInteger(Math.round(Number(raw)*100));
}
function ledgerAutoClear(f,reset=false){
 if(ledgerAutoDraft?.form===f){clearTimeout(ledgerAutoDraft.timer);ledgerAutoDraft=null;}
 if(reset&&!ledgerSaving&&!ledgerPending){f.elements.namedItem('amount').value='0';}
 const out=f.querySelector('[data-ledger-auto-status]'),cancel=f.querySelector('[data-ledger-auto-cancel]');
 if(out)out.textContent='Enter a positive amount to save automatically after 3 seconds.';
 if(cancel)cancel.hidden=true;
}
function ledgerAutoArm(f){
 if(!ledgerAutoEnabled()||!f?.isConnected||ledgerSaving||ledgerPending)return;
 if(ledgerAutoDraft){clearTimeout(ledgerAutoDraft.timer);ledgerAutoDraft=null;}
 const amount=f.elements.namedItem('amount'),discount=f.elements.namedItem('discount'),out=f.querySelector('[data-ledger-auto-status]'),cancel=f.querySelector('[data-ledger-auto-cancel]'),adjust=f.querySelector('[data-ledger-adjust]');
 const positive=ledgerAutoPositive(f);
 if(adjust)adjust.hidden=positive;
 if(!positive){ledgerAutoClear(f);return;}
 const amountValue=amount.value,discountValue=discount?.value;
 const draft={form:f,amountValue,discountValue,timer:null};
 if(out)out.textContent='Auto-saving in 3 seconds… Edit or cancel to stop.';
 if(cancel)cancel.hidden=false;
 draft.timer=setTimeout(async()=>{
  if(ledgerAutoDraft!==draft)return;
  ledgerAutoDraft=null;
  if(!f.isConnected||!ledgerAutoEnabled()||ledgerSaving||ledgerPending||amount.value!==amountValue||discount?.value!==discountValue||!ledgerAutoPositive(f)||!f.checkValidity()){ledgerAutoClear(f);return;}
  if(out)out.textContent='Saving to Firebase…';if(cancel)cancel.hidden=true;
  amount.readOnly=true;if(discount)discount.readOnly=true;
  err(f,'');
  try{await ledgerSubmitPayment(f,true)}catch(error){err(f,error.message);toast(error.message);if(out)out.textContent='Save not confirmed. Do not enter the payment again until resolved.'}
  finally{amount.readOnly=false;if(discount)discount.readOnly=false}
 },3000);
 ledgerAutoDraft=draft;
}
document.addEventListener('input',e=>{
 const input=e.target,f=input?.form;
 if(!f?.matches?.('[data-ledger-payment]')||!ledgerAutoEnabled()||!['amount','discount'].includes(input.name))return;
 if(input.name==='amount'||ledgerAutoDraft?.form===f||ledgerAutoPositive(f))ledgerAutoArm(f);
 else{const adjustment=f.querySelector('[data-ledger-adjust]');if(adjustment)adjustment.hidden=false;}
},true);
document.addEventListener('click',e=>{
 const button=e.target?.closest?.('[data-ledger-auto-cancel]');if(!button)return;
 const f=button.form;if(!f||!ledgerAutoEnabled())return;e.preventDefault();e.stopImmediatePropagation();ledgerAutoClear(f,true);
},true);
function ledgerAutoShowReceipt(session,account,month){
 if(!ledgerAutoEnabled()||tab!==12||ledgerPending)return;
 const x=current(),{p,row}=ledgerSelected(x);
 if(x?.id!==session||p?.number!==account||row?.monthKey!==month)return;
 document.querySelector('.advance-receipt')?.scrollIntoView({block:'start',behavior:'smooth'});
}

function ledgerPaymentForm(x,p,row){''')
autosave_replace('<button type="submit" class="primary">Save</button></div><div class="error" role="alert"></div></form>', ''''+(ledgerAutoEnabled()?'<button type="submit" class="primary" data-ledger-adjust hidden>Apply adjustment</button><button type="button" data-ledger-auto-cancel hidden>Cancel</button>':'<button type="submit" class="primary">Save</button>')+'</div>'+(ledgerAutoEnabled()?'<small role="status" aria-live="polite" data-ledger-auto-status>Enter a positive amount to save automatically after 3 seconds.</small>':'')+'<div class="error" role="alert"></div></form>''')
autosave_replace('async function ledgerSubmitPayment(form){','async function ledgerSubmitPayment(form,automatic=false){')
autosave_replace("if(!confirm((amount<0?", "if(!(automatic&&ledgerAutoEnabled()&&amount>0)&&!confirm((amount<0?")
autosave_replace("ledgerPending=null;render();toast('Fee and discount saved · '+p.number);","ledgerPending=null;render();toast('Fee and discount saved · '+p.number);if(automatic)ledgerAutoShowReceipt(x.id,p.number,row.monthKey);")
autosave_replace("e.preventDefault();e.stopImmediatePropagation();const btn=f.querySelector('button[type=submit]');","e.preventDefault();e.stopImmediatePropagation();if(ledgerAutoEnabled()&&ledgerAutoPositive(f)){ledgerAutoArm(f);return;}const btn=f.querySelector('button[type=submit]');")
p.write_text(s)

# Hidden adjustment/cancel controls must stay hidden even when button styles use display.
p=root/'compact.css';p.write_text(p.read_text()+'\n.advance-fee-payment-inline [hidden]{display:none!important}\n')
