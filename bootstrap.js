(()=>{'use strict';
const TICKET='advance-owner-unlock-once-v1',VAULT='advance-owner-encrypted-v1';
let key=null,mode='demo',initial=null,queue=Promise.resolve(),failed=false,pending=0;
const bytes=h=>Uint8Array.from(h.match(/../g)||[],v=>parseInt(v,16)),hex=b=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
async function seal(snapshot){const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(VAULT)},key,new TextEncoder().encode(snapshot));localStorage.setItem(VAULT,JSON.stringify({iv:hex(iv),data:hex(new Uint8Array(cipher))}))}
function persist(snapshot){if(mode!=='owner')throw Error('Wrong workspace');pending++;queue=queue.catch(()=>{}).then(()=>seal(snapshot)).then(()=>{failed=false}).catch(()=>{failed=true;let el=document.getElementById('toast');if(el){el.textContent='Owner save failed. Do not close this page; retry Save.';el.classList.add('show')}}).finally(()=>{pending--});return true}
async function flush(){await queue;if(failed)throw Error('Owner workspace save failed. Retry saving before leaving.')}
function script(src){return new Promise((resolve,reject)=>{let s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.append(s)})}
async function main(){let raw=sessionStorage.getItem(TICKET);sessionStorage.removeItem(TICKET);if(raw){try{if(!/^[a-f0-9]{64}$/.test(raw))throw Error('Invalid unlock ticket');key=await crypto.subtle.importKey('raw',bytes(raw),'AES-GCM',false,['encrypt','decrypt']);raw='';let stored=localStorage.getItem(VAULT);if(stored){let p=JSON.parse(stored),plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(p.iv),additionalData:new TextEncoder().encode(VAULT)},key,bytes(p.data));initial=JSON.parse(new TextDecoder().decode(plain))}mode='owner'}catch(e){document.getElementById('root').textContent='Owner workspace could not be unlocked. Existing encrypted data has not been changed.';return}}
window.__advanceBoot={mode,initial,persist,flush};
window.addEventListener('beforeunload',e=>{if(mode==='owner'&&(pending||failed)){e.preventDefault();e.returnValue=''}});
await script('/app.js?v=dual-workspace-1');await script('/academic.js?v=dual-workspace-1');
}
main().catch(()=>{document.getElementById('root').textContent='School application could not start. Refresh to retry.'});
})();