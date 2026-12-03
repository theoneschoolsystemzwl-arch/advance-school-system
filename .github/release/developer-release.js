(()=>{'use strict';
const masterFeed='https://advance-school-system-zwl-2026.web.app/release-version.json';
const tag=(n,t)=>{const e=document.createElement(n);if(t!=null)e.textContent=t;return e};
const tr=(en,ur)=>document.documentElement.lang==='ur'?ur:en;
let installed=null,available=null,lastCheck=0,working=false;try{installed=JSON.parse(document.getElementById('advance-installed-release').textContent)}catch{}
const valid=x=>x&&x.schema===1&&Number.isSafeInteger(x.releaseNumber)&&x.releaseNumber>0&&typeof x.softwareVersion==='string';
async function get(url){const r=await fetch(url+'?v='+Date.now(),{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('Version unavailable');const x=await r.json();if(!valid(x))throw Error('Invalid version');return x}
async function check(){if(working)return;working=true;try{if(!valid(installed))throw Error('Installed version unavailable');if(installed.edition!=='master'){try{available=await get(masterFeed)}catch{available=null}}else try{available=await get('/release-version.json')}catch{available=null}lastCheck=Date.now();}finally{working=false}}
function display(){
 const host=document.querySelector('#owner-settings');if(!host||typeof window.owner!=='function'||!window.owner())return;
 if(host.querySelector('[data-developer-release]'))return;
 const panel=tag('section');panel.dataset.developerRelease='1';panel.className='panel section';
 const title=tag('h3',tr('Developer settings · Software updates','ڈیولپر سیٹنگ · سافٹ ویئر اپڈیٹ'));panel.append(title);
 const box=tag('div'),refresh=tag('button',tr('Check updates','اپڈیٹ چیک کریں'));refresh.type='button';panel.append(box,refresh);host.append(panel);
 function draw(){box.replaceChildren();
  if(!installed){box.append(tag('p',tr('Checking version…','ورژن چیک ہو رہا ہے…')));return}
  box.append(tag('p',tr('Installed version: ','موجودہ ورژن: ')+installed.softwareVersion),tag('p',tr('Release number: ','ریلیز نمبر: ')+installed.releaseNumber));
  if(available){
   box.append(tag('p',tr('Latest master version: ','تازہ ماسٹر ورژن: ')+available.softwareVersion));
   const newer=available.releaseNumber>installed.releaseNumber;
   const paid=installed.edition!=='master'&&(available.requiredFeatures||[]).some(k=>!(installed.entitlements||[]).includes(k));
   box.append(tag('strong',newer?(paid?tr('New feature · developer approval required','نیا فیچر · ڈیولپر کی منظوری ضروری'):tr('Update available · managed by developer','اپڈیٹ دستیاب · ڈیولپر کے ذریعے')):tr('Up to date','تازہ ترین ورژن')));
   box.append(tag('p',document.documentElement.lang==='ur'?(available.notesUr||available.title):available.title));
  }else box.append(tag('p',tr('Master version could not be checked.','ماسٹر ورژن چیک نہیں ہو سکا۔')));
  if(installed.edition==='master'){
   const list=tag('div');for(const s of installed.schools||[]){const state={unprovisioned:tr('Not connected','ابھی منسلک نہیں'),pilot:tr('Pilot','آزمائشی'),active:tr('Active','فعال'),paused:tr('Paused','موقوف')}[s.state];list.append(tag('p',s.id+' · '+s.name+' — '+state));}box.append(list);
   box.append(tag('small',tr('School connections and paid feature approvals are managed in the secured release registry.','اسکول کنکشن اور ادا شدہ فیچرز کی منظوری محفوظ ریلیز رجسٹری سے ہوتی ہے۔')));
  }
  box.append(tag('small',tr('Developer: Dr Shiraz Anjum Sulari','ڈیولپر: ڈاکٹر شیراز انجم سولاری')));
 }
 refresh.onclick=async()=>{refresh.disabled=true;try{await check();draw()}catch{box.textContent=tr('Version check failed. Retry online.','ورژن چیک نہیں ہوا۔ آن لائن دوبارہ کوشش کریں۔')}finally{refresh.disabled=false}};
 draw();if(!installed||Date.now()-lastCheck>60000)check().then(draw).catch(()=>{box.textContent=tr('Version check failed. Retry online.','ورژن چیک نہیں ہوا۔ آن لائن دوبارہ کوشش کریں۔')});
}
let queued=false;new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;display()})}}).observe(document.getElementById('root'),{subtree:true,childList:true});
display();
})();
