/* The contact belongs to this origin's school. No network calls or private student data. */
(() => {
  'use strict';
  const link=document.getElementById('toss-owner-whatsapp');
  if(!link)return;
  const key='toss-public-branding-v1';
  function number(raw){
    if(typeof raw!=='string'||!/^\s*\+?[0-9 ()-]+\s*$/.test(raw))return '';
    let n=raw.replace(/[^\d]/g,'');
    if(n.startsWith('00'))n=n.slice(2);
    else if(/^03\d{9}$/.test(n))n='92'+n.slice(1);
    else if(!raw.trim().startsWith('+')&&!/^923\d{9}$/.test(n))return '';
    if(!/^[1-9]\d{7,14}$/.test(n)||/(\d)\1{7,}$/.test(n))return '';
    return n;
  }
  function phone(){
    let cached=null;
    try{cached=JSON.parse(localStorage.getItem(key)||'null')}catch{}
    const boot=window.__advanceBoot;
    // An explicitly cleared or invalid public phone does not restore a stale number.
    const profile=[cached,boot?.publicBranding,boot?.initial?.school].find(p=>p&&typeof p.phone==='string');
    return number(profile?.phone);
  }
  let last=null;
  function refresh(){
    const n=document.querySelector('#root .advance-public-brand-title')?phone():'';
    if(last===n)return;
    last=n;
    link.hidden=!n;
    if(!n){link.removeAttribute('href');return;}
    link.href='https://wa.me/'+n;
    link.setAttribute('aria-label','WhatsApp the school owner');
  }
  refresh();
  const root=document.getElementById('root');
  if(root)new MutationObserver(refresh).observe(root,{childList:true,subtree:true});
  for(const ev of ['pageshow','storage','load'])window.addEventListener(ev,refresh);
  document.addEventListener('visibilitychange',refresh);
  // The owner profile may be refreshed asynchronously or saved in this same tab.
  setInterval(()=>{if(document.visibilityState!=='hidden')refresh()},1500);
})();
