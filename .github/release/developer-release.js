(()=>{'use strict';
const masterFeed='https://advance-school-system-zwl-2026.web.app/release-version.json';
const tag=(n,t)=>{const e=document.createElement(n);if(t!=null)e.textContent=t;return e};
const tr=(en,ur)=>document.documentElement.lang==='ur'?ur:en;
let installed=null,available=null,lastCheck=0,working=false;try{installed=JSON.parse(document.getElementById('advance-installed-release').textContent)}catch{}
const valid=x=>x&&x.schema===1&&Number.isSafeInteger(x.releaseNumber)&&x.releaseNumber>0&&typeof x.softwareVersion==='string';
async function get(url){const r=await fetch(url+'?v='+Date.now(),{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('Version unavailable');const x=await r.json();if(!valid(x))throw Error('Invalid version');return x}
async function check(){if(working)return;working=true;try{if(!valid(installed))throw Error('Installed version unavailable');if(installed.edition!=='master'){try{available=await get(masterFeed)}catch{available=null}}else try{available=await get('/release-version.json')}catch{available=null}lastCheck=Date.now();}finally{working=false}}
// All limits here are Firestore Spark free allowances, not an assurance of billing.
const quotaFields=[
 ['reads','Document reads / day','روزانہ ریکارڈ پڑھنا',50000,''],
 ['writes','Document writes / day','روزانہ ریکارڈ محفوظ کرنا',20000,''],
 ['deletes','Document deletes / day','روزانہ ریکارڈ حذف کرنا',20000,''],
 ['storage','Stored data (GiB)','محفوظ ڈیٹا (GiB)',1,' GiB'],
 ['transfer','Outbound data / month (GiB)','ماہانہ ڈیٹا منتقلی (GiB)',10,' GiB']
];
const usageNumber=n=>n.toLocaleString(undefined,{maximumFractionDigits:3});
function quotaStatus(value,limit){
 if(value===null||value===undefined||value==='')return {label:'—',percent:null,color:'#667085'};
 const pct=value/limit*100;
 return {label:usageNumber(pct)+'%',percent:pct,color:pct>=90?'#ad2532':pct>=70?'#a65a00':'#17754c'};
}
function quotaPanel(){
 const section=tag('section');section.className='panel section';section.dataset.quotaMonitoring='1';
 section.append(tag('h3',tr('Firebase free quota monitor','Firebase مفت کوٹا مانیٹر')));
 const note=tag('p',tr('No additional database requests. The automatic counters cover only confirmed workspace document operations in this browser tab; they exclude other devices, modules, rule reads and billing adjustments.','اضافی ڈیٹا بیس ریکویسٹ نہیں۔ خودکار گنتی صرف اس براؤزر ٹیب کے ورک اسپیس آپریشنز کی ہے؛ دیگر ڈیوائسز، ماڈیولز، رولز اور بلنگ شامل نہیں۔'));section.append(note);
 const stats=tag('div'),refresh=tag('button',tr('Refresh tab counters','اس ٹیب کی گنتی تازہ کریں'));refresh.type='button';
 section.append(stats,refresh);
 const manual=tag('div'),links=tag('div');section.append(links,manual);
 function draw(){
  const u=window.AdvanceWorkspaceUsage?.();
  stats.replaceChildren();
  if(!u){stats.append(tag('p',tr('Counters unavailable; open official usage.','گنتی دستیاب نہیں؛ سرکاری استعمال دیکھیں۔')));return}
  stats.append(tag('strong',tr('This tab · Pacific date: ','صرف یہ ٹیب · پیسیفک تاریخ: ')+u.day));
  for(const [name,value,limit] of [[tr('Successful workspace reads','کامیاب ورک اسپیس ریڈز'),u.reads,50000],[tr('Confirmed workspace writes','تصدیق شدہ ورک اسپیس رائٹس'),u.writes,20000]]){
   const line=tag('p',name+': '+usageNumber(value)+' / '+usageNumber(limit));line.style.margin='4px 0';stats.append(line);
  }
  stats.append(tag('p',tr('Latest confirmed JSON size (not total database): ','تصدیق شدہ JSON کا حجم (پورا ڈیٹا بیس نہیں): ')+(u.bytes==null?'—':usageNumber(u.bytes/1048576)+' MiB')));
 }
 refresh.onclick=draw;draw();
 const u=window.AdvanceWorkspaceUsage?.(),project=u?.projectId;
 if(project&&/^[a-z0-9-]+$/.test(project)){
  const a=tag('a',tr('Open official Firebase project usage ↗','اصل Firebase پروجیکٹ کا استعمال کھولیں ↗'));a.href='https://console.firebase.google.com/project/'+encodeURIComponent(project)+'/firestore/usage';a.target='_blank';a.rel='noopener noreferrer';links.append(a);
 }
 const docs=tag('a',tr('Official free quota limits ↗','سرکاری مفت کوٹا حدیں ↗'));docs.href='https://firebase.google.com/docs/firestore/quotas';docs.target='_blank';docs.rel='noopener noreferrer';docs.style.display='block';links.append(docs);
 manual.append(tag('h4',tr('Project-wide usage · manual console readings','پورے پروجیکٹ کا استعمال · کنسول سے دستی اندراج')),tag('p',tr('Reading date (Pacific): ','اندراج کی پیسیفک تاریخ: ')+(u?.day||'—')));
 manual.append(tag('small',tr('Enter today’s actual readings from the console (storage and monthly transfer as displayed). Blank means unknown, not zero. Warnings at 70% and 90%. No automatic access to project-wide metrics.','کنسول سے آج کے اصل اعداد درج کریں (اسٹوریج اور ماہانہ منتقلی بھی)۔ خالی کا مطلب نامعلوم ہے، صفر نہیں۔ 70% اور 90% پر تنبیہ۔ پورے پروجیکٹ کے اعداد خودکار دستیاب نہیں۔')));
 const key='advance-quota-manual-v1:'+(project||'unknown'),fields=[],status=tag('p');
 let previous={};try{const stored=JSON.parse(sessionStorage.getItem(key)||'null');if(stored?.day===u?.day)previous=stored.values||{}}catch{}
 for(const [id,en,ur,limit,unit] of quotaFields){
  const row=tag('div');row.style.cssText='margin:8px 0;display:grid;grid-template-columns:minmax(0,1fr) minmax(90px,115px);gap:5px;align-items:center';
  const label=tag('label',tr(en,ur)+' / '+usageNumber(limit)+unit);
  const input=tag('input');input.type='number';input.min='0';input.step=unit?'any':'1';input.placeholder='—';input.style.cssText='width:100%;box-sizing:border-box';input.id='advance-quota-'+id;label.htmlFor=input.id;
  if(Number.isFinite(previous[id])&&previous[id]>=0)input.value=String(previous[id]);
  const meter=tag('div');meter.style.cssText='grid-column:1/-1;height:7px;border-radius:6px;background:#e2e8e5;overflow:hidden';
  const bar=tag('div');bar.style.height='100%';meter.append(bar);
  const percent=tag('small');percent.style.gridColumn='1/-1';
  function paint(){const value=input.value===''?null:Number(input.value);const q=quotaStatus(Number.isFinite(value)&&value>=0?value:null,limit);bar.style.width=Math.min(q.percent||0,100)+'%';bar.style.backgroundColor=q.color;percent.style.color=q.color;percent.textContent=q.label+(q.percent===null?'':q.percent>=100?tr(' · limit reached',' · حد پوری'):q.percent>=90?tr(' · critical',' · خطرہ'):q.percent>=70?tr(' · caution',' · احتیاط'):'')}
  input.oninput=paint;paint();fields.push({id,input,unit});row.append(label,input,meter,percent);manual.append(row);
 }
 const save=tag('button',tr('Save console readings in this tab','کنسول کے اعداد اس ٹیب میں محفوظ کریں'));save.type='button';
 save.onclick=()=>{
  const latest=window.AdvanceWorkspaceUsage?.();
  if(!latest||!project){status.textContent=tr('Project unavailable.','پروجیکٹ دستیاب نہیں۔');return}
  if(latest.day!==u?.day){status.textContent=tr('Pacific date changed. Reopen settings and enter current readings.','پیسیفک تاریخ بدل گئی۔ سیٹنگ دوبارہ کھول کر نئے اعداد درج کریں۔');return}
  const values={};for(const {id,input,unit} of fields){if(input.value==='')continue;const v=Number(input.value);if(!input.validity.valid||!Number.isFinite(v)||v<0||(!unit&&!Number.isSafeInteger(v))){status.textContent=tr('Enter valid non-negative numbers.','درست مثبت اعداد درج کریں۔');return}values[id]=v}
  try{sessionStorage.setItem(key,JSON.stringify({day:latest.day,values}));status.textContent=tr('Saved in this tab only.','صرف اس ٹیب میں محفوظ ہو گئے۔')}catch{status.textContent=tr('Storage unavailable; readings not saved.','اسٹوریج دستیاب نہیں؛ اعداد محفوظ نہیں ہوئے۔')}
 };
 manual.append(save,status);
 return section;
}
function display(){
 const host=document.querySelector('#owner-settings');if(!host||typeof window.owner!=='function'||!window.owner())return;
 if(host.querySelector('[data-developer-release]'))return;
 const panel=tag('section');panel.dataset.developerRelease='1';panel.className='panel section';
 const title=tag('h3',tr('Developer settings · Software updates','ڈیولپر سیٹنگ · سافٹ ویئر اپڈیٹ'));panel.append(title);
 const box=tag('div'),refresh=tag('button',tr('Check updates','اپڈیٹ چیک کریں'));refresh.type='button';panel.append(box,refresh,quotaPanel());host.append(panel);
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
   const list=tag('div');for(const s of installed.schools||[]){const state={unprovisioned:tr('Not connected','ابھی منسلک نہیں'),pilot:tr('Pilot','آزمائشی'),active:tr('Active','فعال'),paused:tr('Paused','موقوف')}[s.state];list.append(tag('p',s.name+' — '+state));}box.append(list);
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
