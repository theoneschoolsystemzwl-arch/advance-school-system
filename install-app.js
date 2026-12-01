(()=>{'use strict';let promptEvent=null;const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;const update=()=>document.querySelectorAll('[data-action=install-app]').forEach(b=>{b.hidden=installed()});window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;update()});window.addEventListener('appinstalled',()=>{promptEvent=null;update()});document.addEventListener('click',async e=>{const b=e.target.closest('[data-action=install-app]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(installed())return;if(promptEvent){const p=promptEvent;promptEvent=null;try{await p.prompt();await p.userChoice}catch{}return}alert(document.documentElement.lang==='ur'?'کروم میں اوپر تین نقطوں والے مینو سے ایپ انسٹال کریں یا ہوم اسکرین پر شامل کریں۔':'In Chrome, open the three-dot menu and choose Install app or Add to Home screen.');},true);new MutationObserver(update).observe(document.body,{childList:true,subtree:true});update();if('serviceWorker' in navigator)navigator.serviceWorker.register('/service-worker.js').catch(()=>{});})();

;(()=>{
'use strict';
const meta=document.querySelector('meta[name="advance-release"]');
const current=meta?.content;

let next=null,busy=false,checking=false;
const dirty=new WeakSet();
document.addEventListener('input',e=>{const form=e.target.closest?.('form');if(form)dirty.add(form)},true);
document.addEventListener('change',e=>{const form=e.target.closest?.('form');if(form)dirty.add(form)},true);
document.addEventListener('reset',e=>dirty.delete(e.target),true);
const bar=document.createElement('aside');
bar.setAttribute('role','status');
bar.style.cssText='position:sticky;top:0;z-index:9999;background:#fff4d8;color:#193d32;border-bottom:2px solid #c49a43;padding:9px 12px;display:none;align-items:center;justify-content:space-between;gap:10px;font:600 14px system-ui;flex-wrap:wrap';
const label=document.createElement('span'),button=document.createElement('button'),msg=document.createElement('small');
button.type='button';
button.style.cssText='background:#005747;color:white;border:1px solid #c49a43;border-radius:8px;padding:8px 15px;font:inherit;cursor:pointer';
msg.style.cssText='flex-basis:100%;font-weight:400';
bar.append(label,button,msg);document.body.prepend(bar);
function ur(){return document.documentElement.lang==='ur'}
function show(){label.textContent=ur()?'نئی اپڈیٹ دستیاب ہے':'Update available';button.textContent=ur()?'ری فریش / ری سیٹ':'Refresh / Reset';bar.style.display='flex';}
async function check(){
 if(checking||busy||!navigator.onLine)return;
 checking=true;
 try{
  const response=await fetch('/release-version.json?t='+Date.now(),{cache:'no-store',credentials:'same-origin'});
  if(!response.ok)return;
  const version=await response.json();
  if(typeof version.version==='string'&&/^[a-f0-9]{40}$/.test(version.version)&&version.version!==current){next=version.version;show();}
  else if(version.version===current){next=null;bar.style.display='none';}
 }catch{}finally{checking=false;}
}
button.addEventListener('click',async()=>{
 if(busy)return;
 const dirtyForm=Array.from(document.forms).some(form=>dirty.has(form)&&form.getClientRects().length);
 if(dirtyForm||document.querySelector('dialog[open]')){msg.textContent=ur()?'پہلے کھلا فارم محفوظ یا بند کریں۔':'Save or close the open form before refreshing.';return;}
 busy=true;button.disabled=true;msg.textContent=ur()?'محفوظ شدہ ڈیٹا چیک ہو رہا ہے…':'Checking saved data…';
 try{
  if(typeof window.AdvanceUpdateReady!=='function')throw Error('Application still loading');
  await window.AdvanceUpdateReady();
  if(Array.from(document.forms).some(form=>dirty.has(form)&&form.getClientRects().length)||document.querySelector('dialog[open]'))throw Error('Open form');
  const url=new URL(location.href);url.searchParams.set('release',next||current||'latest');url.searchParams.set('_refresh',Date.now().toString());
  location.replace(url.href);
 }catch(e){msg.textContent=ur()?'ری فریش نہیں کیا گیا۔ پہلے ڈیٹا محفوظ کریں۔':'Refresh cancelled. Finish saving your data and retry.';busy=false;button.disabled=false;}
});
window.addEventListener('online',check);window.addEventListener('focus',check);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
setInterval(()=>{if(!document.hidden)check()},15000);
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-action=restart]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();button.click()},true);
check();
})();
