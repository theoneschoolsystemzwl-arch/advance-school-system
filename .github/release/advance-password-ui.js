(()=>{'use strict';
const tr=(en,ur)=>document.documentElement.lang==='ur'?ur:en;
const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
let active=null;
function open(change){
 if(typeof change!=='function'||active?.isConnected)return;
 const dialog=el('dialog');dialog.style.cssText='max-width:min(94vw,420px);width:94vw;padding:18px;border:2px solid #c79b37;border-radius:14px;background:#fff;color:#173b32;box-sizing:border-box';
 const title=el('h3',tr('Change my password','اپنا پاس ورڈ تبدیل کریں'));dialog.append(title);
 const form=el('form');form.className='form';dialog.append(form);
 const fields=[['Current password','موجودہ پاس ورڈ','current-password'],['New password (8 or more characters)','نیا پاس ورڈ (کم از کم 8 حروف)','new-password'],['Confirm new password','نئے پاس ورڈ کی تصدیق','new-password']].map(([en,ur,auto])=>{
  const label=el('label',tr(en,ur));const input=el('input');input.type='password';input.autocomplete=auto;input.required=true;input.maxLength=128;input.dir='ltr';if(auto==='new-password')input.minLength=8;label.append(input);form.append(label);return input;
 });
 const status=el('p');status.setAttribute('role','status');const save=el('button',tr('Save new password','نیا پاس ورڈ محفوظ کریں'));save.type='submit';save.className='primary';const close=el('button',tr('Close','بند کریں'));close.type='button';close.onclick=()=>dialog.close();form.append(status,save,close);
 function clear(){for(const f of fields)f.value=''}
 dialog.addEventListener('close',()=>{clear();dialog.remove();if(active===dialog)active=null},{once:true});
 form.addEventListener('submit',async e=>{e.preventDefault();const [old,next,confirm]=fields.map(f=>f.value);
 if(next.length<8||next!==confirm||old===next){status.textContent=tr('Choose a different new password of at least 8 characters and confirm it.','مختلف نیا پاس ورڈ کم از کم 8 حروف کا لکھیں اور تصدیق کریں۔');return}
 save.disabled=close.disabled=true;try{await change(old,next);clear();status.textContent=tr('Password changed successfully. Use the new password at your next login.','پاس ورڈ کامیابی سے تبدیل ہو گیا۔ اگلی لاگ اِن میں نیا پاس ورڈ استعمال کریں۔');save.hidden=true;}
 catch(err){clear();const code=err?.code||'';status.textContent=code==='auth/weak-password'?tr('Choose a stronger password.','زیادہ مضبوط پاس ورڈ منتخب کریں۔'):code==='auth/network-request-failed'?tr('Network error. Reconnect and retry.','انٹرنیٹ دوبارہ جوڑ کر کوشش کریں۔'):tr('Password could not be changed. Check your current password and active account, then retry.','پاس ورڈ تبدیل نہیں ہو سکا۔ موجودہ پاس ورڈ اور اکاؤنٹ چیک کریں۔')}
 finally{save.disabled=close.disabled=false}});
 active=dialog;document.body.append(dialog);dialog.showModal();
}
window.AdvancePasswordDialog=open;
function button(){const b=el('button',tr('Change Password','پاس ورڈ تبدیل کریں'));b.type='button';b.dataset.advanceSelfPassword='1';b.addEventListener('click',()=>open((old,next)=>window.AdvanceChangeOwnPassword(old,next)));return b}
function mount(){
 if(!window.AdvancePasswordAvailable?.())return;
 for(const host of document.querySelectorAll('#root header.top .actions,#root #owner-settings')){
  if(!host.querySelector('[data-advance-self-password]'))host.append(button());
 }
}
const root=document.getElementById('root');let queued=false;if(root)new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;mount()})}}).observe(root,{childList:true,subtree:true});mount();
})();
