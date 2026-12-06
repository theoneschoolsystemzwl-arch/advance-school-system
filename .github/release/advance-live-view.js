/* Preserve active drafts and object references used by academic modules. */
let advanceLiveWaiting=false,advanceLiveRendering=false,advanceLiveRetry=0;
function advanceLiveReconcile(target,source){
 if(Array.isArray(target)&&Array.isArray(source)){
  const key=['id','classId','number','ad','monthKey','date'].find(k=>[target,source].every(a=>a.every(v=>v&&typeof v==='object'&&['string','number'].includes(typeof v[k]))&&new Set(a.map(v=>String(v[k]))).size===a.length));
  const old=key?new Map(target.map(v=>[String(v[key]),v])):null;
  const next=source.map((v,i)=>{const previous=old?old.get(String(v[key])):target[i];return advanceLiveCompatible(previous,v)?advanceLiveReconcile(previous,v):v});
  target.splice(0,target.length,...next);return target;
 }
 for(const k of Object.keys(target))if(!Object.prototype.hasOwnProperty.call(source,k))delete target[k];
 for(const [k,v] of Object.entries(source)){
  const old=Object.prototype.hasOwnProperty.call(target,k)?target[k]:undefined;
  const next=advanceLiveCompatible(old,v)?advanceLiveReconcile(old,v):v;
  Object.defineProperty(target,k,{value:next,enumerable:true,writable:true,configurable:true});
 }return target;
}
function advanceLiveCompatible(a,b){return a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)}
function advanceLiveDraftOpen(){return advanceIdleDirty||!!document.querySelector('#dialog[open],#root [data-dirty],#root [data-session-step-dirty]')||!!document.activeElement?.matches?.('#root input:not([type=button]):not([type=submit]),#root textarea,#root select,[contenteditable=true]');}
function advanceLiveBanner(show){
 let el=document.getElementById('advance-live-notice');
 if(!show){el?.remove();return;}
 if(!el){el=document.createElement('aside');el.id='advance-live-notice';el.setAttribute('role','status');el.style.cssText='position:fixed;top:4px;left:12px;right:12px;z-index:1000;padding:7px 12px;border-radius:8px;background:#e6f9eb;color:#075128;border:1px solid #0a8540;font-size:12px;max-height:40vh;overflow:auto';document.body.append(el);}
 // Modal dialogs own the browser top layer; show the live preview inside the open form.
 const host=document.querySelector('#dialog[open]')||document.body;if(el.parentNode!==host)host.append(el);
 const rows=BOOT.liveChanges?.()||[],signature=JSON.stringify(rows);
 if(el.dataset.signature===signature)return;el.dataset.signature=signature;
 const open=el.querySelector('details')?.open;el.replaceChildren();
 const label=document.createElement('div');label.textContent='Live change received · Your open draft is protected.';el.append(label);
 if(rows.length){const details=document.createElement('details');details.open=!!open;const title=document.createElement('summary');title.textContent='Latest saved changes';details.append(title);for(const row of rows){const line=document.createElement('div');line.textContent=row.field+': '+row.value;details.append(line)}el.append(details);}

}
function advanceLiveBeforeRender(){
 if(!advanceLiveWaiting||advanceLiveRendering||advanceLiveDraftOpen())return false;
 let changed=false;
 const applied=BOOT.applyLive?.(JSON.stringify(S),next=>{advanceLiveReconcile(S,next);changed=true;});
 if(applied){advanceLiveWaiting=false;advanceLiveBanner(false);}
 return changed;
}
function advanceLiveTick(){
 clearTimeout(advanceLiveRetry);if(!advanceLiveWaiting)return;
 if(advanceLiveBeforeRender()){advanceLiveRendering=true;try{render()}finally{advanceLiveRendering=false}}
 if(advanceLiveWaiting){advanceLiveBanner(true);advanceLiveRetry=setTimeout(advanceLiveTick,1200)}
}
window.AdvanceStartLiveWorkspace=()=>{
 if(WORKSPACE!=='owner'||!BOOT.startLive)return;
 BOOT.startLive(()=>{advanceLiveWaiting=true;advanceLiveTick()});
};
