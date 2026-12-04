(()=>{'use strict';
const masterFeed='https://advance-school-system-zwl-2026.web.app/release-update.json';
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
// BEGIN ENCRYPTED BACKUP
const backupMax=120*1024*1024,backupIterations=600000;
const backupEncode=new TextEncoder(),backupDecode=new TextDecoder('utf-8',{fatal:true});
const backupHex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const backupUnhex=(v,n)=>{if(typeof v!=='string'||v.length!==n*2||!/^[0-9a-f]+$/.test(v))throw Error('Invalid backup header.');return Uint8Array.from(v.match(/../g),x=>parseInt(x,16))};
function backupPassword(password){if(typeof password!=='string'||password.length<12||password.length>256)throw Error('Use a backup passphrase of 12–256 characters (16+ recommended).')}
async function backupKey(password,salt){
 backupPassword(password);
 const base=await crypto.subtle.importKey('raw',backupEncode.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:backupIterations},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function sealSchoolBackup(record,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const header={format:'TOSS-ENCRYPTED-BACKUP',version:1,kdf:'PBKDF2-SHA256',iterations:backupIterations,cipher:'AES-256-GCM',salt:backupHex(salt),iv:backupHex(iv),projectId:record.projectId,ownerUid:record.ownerUid,revision:record.revision,createdAt:record.createdAt};
 const metadata=backupEncode.encode(JSON.stringify(header)),plain=backupEncode.encode(record.snapshot);
 if(plain.length>backupMax||metadata.length>4096)throw Error('Backup exceeds supported file size.');
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:metadata,tagLength:128},await backupKey(password,salt),plain);
 const size=new ArrayBuffer(4);new DataView(size).setUint32(0,metadata.length);
 return new Blob([size,metadata,cipher],{type:'application/octet-stream'});
}
async function openSchoolBackup(file,password,scope){
 if(!file||file.size<50||file.size>backupMax+4116)throw Error('Invalid backup file size.');
 const data=await file.arrayBuffer(),length=new DataView(data).getUint32(0);
 if(length<20||length>4096||data.byteLength<4+length+16)throw Error('Invalid backup file.');
 const metadata=new Uint8Array(data,4,length),header=JSON.parse(backupDecode.decode(metadata));
 if(!['TOSS-ENCRYPTED-BACKUP','ASS-ENCRYPTED-BACKUP'].includes(header.format)||header.version!==1||header.kdf!=='PBKDF2-SHA256'||header.iterations!==backupIterations||header.cipher!=='AES-256-GCM'||!Number.isSafeInteger(header.revision)||header.revision<1||typeof header.createdAt!=='string'||!Number.isFinite(Date.parse(header.createdAt)))throw Error('Unsupported backup format.');
 if(header.projectId!==scope.projectId||header.ownerUid!==scope.ownerUid)throw Error('This backup belongs to another school.');
 const salt=backupUnhex(header.salt,16),iv=backupUnhex(header.iv,12);
 let plain;
 try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:metadata,tagLength:128},await backupKey(password,salt),new Uint8Array(data,4+length))}catch{throw Error('Incorrect password or damaged backup. No data changed.')}
 const snapshot=backupDecode.decode(plain),parsed=JSON.parse(snapshot);
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||!parsed.school||typeof parsed.school!=='object'||Array.isArray(parsed.school))throw Error('Invalid school workspace.');
 return {...header,snapshot};
}
function backupDownload(blob,record,prefix){
 const url=URL.createObjectURL(blob),a=tag('a');a.href=url;a.download=prefix+'-'+record.projectId+'-'+record.createdAt.slice(0,10)+'-r'+record.revision+'.tossbackup';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function backupPanel(){
 const section=tag('section');section.className='panel section';section.dataset.backupRecovery='1';
 section.append(tag('h3',tr('Backup & recovery · Owner only','بیک اپ اور ریکوری · صرف اونر')));
 section.append(tag('p',tr('Encrypted school workspace backup, including saved admissions, fees, attendance and settings stored in this workspace. Firebase Auth logins and separate staff account documents are not backed up. Keep the file and passphrase separately; lost passphrases cannot be recovered.','محفوظ اسکول ورک اسپیس کا انکرپٹڈ بیک اپ، جس میں ورک اسپیس کے داخلے، فیس، حاضری اور سیٹنگز شامل ہیں۔ Firebase لاگ اِن اور الگ اسٹاف اکاؤنٹ کے ریکارڈ شامل نہیں۔ فائل اور پاس ورڈ الگ محفوظ کریں؛ گم شدہ پاس ورڈ واپس نہیں مل سکتا۔')));
 const api=window.AdvanceWorkspaceBackup,status=tag('p');status.setAttribute('role','status');
 const password=(label)=>{const wrap=tag('label',label),input=tag('input');input.type='password';input.autocomplete='new-password';input.minLength=12;input.maxLength=256;input.style.cssText='display:block;width:100%;box-sizing:border-box';wrap.append(input);return [wrap,input]};
 const [p1,pw]=password(tr('Backup passphrase (12+ characters)','بیک اپ پاس ورڈ (کم از کم 12 حروف)'));
 const [p2,repeat]=password(tr('Repeat backup passphrase','بیک اپ پاس ورڈ دوبارہ لکھیں'));
 const download=tag('button',tr('Download encrypted backup','محفوظ بیک اپ ڈاؤن لوڈ کریں'));download.type='button';
 const [p3,unlock]=password(tr('Backup file passphrase','بیک اپ فائل کا پاس ورڈ'));
 const file=tag('input');file.type='file';file.accept='.tossbackup,.assbackup,application/octet-stream';
 const review=tag('button',tr('Inspect backup (no changes)','بیک اپ کی جانچ (کوئی تبدیلی نہیں)'));review.type='button';
 const preview=tag('p'),safety=tag('button',tr('Download current safety backup','موجودہ ڈیٹا کا حفاظتی بیک اپ ڈاؤن لوڈ کریں'));safety.type='button';safety.disabled=true;
 const confirm=tag('input');confirm.placeholder='RESTORE';confirm.autocomplete='off';confirm.disabled=true;
 const ack=tag('input');ack.type='checkbox';ack.disabled=true;
 const ackLabel=tag('label',tr('I saved the safety backup and know restoring replaces current workspace records.','حفاظتی بیک اپ محفوظ کر لیا ہے؛ ریکوری موجودہ ورک اسپیس ریکارڈ تبدیل کرے گی۔'));ackLabel.prepend(ack);
 const restore=tag('button',tr('Restore reviewed backup','تصدیق شدہ بیک اپ بحال کریں'));restore.type='button';restore.disabled=true;restore.className='danger';
 let busy=false,candidate=null,safetyRevision=null;
 function refresh(){file.disabled=unlock.disabled=pw.disabled=repeat.disabled=busy;download.disabled=busy;review.disabled=busy;safety.disabled=busy||!candidate;ack.disabled=confirm.disabled=busy||!candidate||safetyRevision===null;restore.disabled=busy||!candidate||safetyRevision===null||!ack.checked||confirm.value!=='RESTORE'}
 function invalidate(){candidate=null;safetyRevision=null;ack.checked=false;confirm.value='';preview.textContent='';refresh()}
 function matchPassword(){backupPassword(pw.value);if(pw.value!==repeat.value)throw Error('Backup passphrases do not match.');return pw.value}
 async function task(fn){if(busy)return;busy=true;refresh();try{if(!api)throw Error('Owner backup unavailable. Reload online.');await fn()}catch(e){status.textContent=e.message||String(e)}finally{busy=false;refresh()}}
 download.onclick=()=>task(async()=>{const pass=matchPassword(),record=await api.capture(),blob=await sealSchoolBackup(record,pass);backupDownload(blob,record,'TOSS');pw.value=repeat.value='';status.textContent=tr('Download started. Keep the encrypted file and password safely.','ڈاؤن لوڈ شروع ہوا۔ انکرپٹڈ فائل اور پاس ورڈ محفوظ رکھیں۔')});
 file.onchange=()=>{invalidate();unlock.value=''};unlock.oninput=invalidate;
 review.onclick=()=>task(async()=>{invalidate();candidate=await openSchoolBackup(file.files?.[0],unlock.value,api.scope());unlock.value='';preview.textContent=tr('Verified backup · revision ','تصدیق شدہ بیک اپ · ریویژن ')+candidate.revision+' · '+candidate.createdAt;status.textContent=tr('No records changed. Create the current safety backup before recovery.','کوئی ریکارڈ تبدیل نہیں ہوا؛ ریکوری سے پہلے حفاظتی بیک اپ بنائیں۔')});
 safety.onclick=()=>task(async()=>{safetyRevision=null;ack.checked=false;confirm.value='';const pass=matchPassword(),record=await api.capture(),blob=await sealSchoolBackup(record,pass);backupDownload(blob,record,'TOSS-SAFETY');safetyRevision=record.revision;pw.value=repeat.value='';status.textContent=tr('Safety download started. Confirm it is saved, then type RESTORE.','حفاظتی ڈاؤن لوڈ شروع ہوا۔ فائل محفوظ ہونے کی تصدیق کرکے RESTORE لکھیں۔')});
 ack.onchange=confirm.oninput=refresh;
 restore.onclick=()=>task(async()=>{
  if(!candidate||safetyRevision===null||!ack.checked||confirm.value!=='RESTORE')throw Error('Recovery confirmation missing.');
  if(!window.confirm(tr('Replace the current saved workspace with this backup? This cannot be undone without your safety backup.','موجودہ محفوظ ورک اسپیس کو اس بیک اپ سے بدلیں؟ حفاظتی بیک اپ کے بغیر واپسی ممکن نہیں۔')))return;
  const overlay=tag('div',tr('Restoring verified backup… Please wait.','تصدیق شدہ بیک اپ بحال ہو رہا ہے… انتظار کریں۔'));overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#fff;color:#174d43;display:grid;place-items:center;padding:20px';document.body.append(overlay);
  try{await api.restore(candidate,safetyRevision);candidate=null;status.textContent=tr('Recovery saved. Reloading…','ریکوری محفوظ ہوئی۔ دوبارہ کھل رہا ہے…');location.reload()}catch(e){overlay.remove();safetyRevision=null;ack.checked=false;confirm.value='';throw e}
 });
 section.append(p1,p2,download,tag('h4',tr('Recover saved workspace','محفوظ ورک اسپیس بحال کریں')),file,p3,review,preview,safety,ackLabel,tag('p',tr('Type RESTORE to confirm replacement','ریکوری کی تصدیق کے لیے RESTORE لکھیں')),confirm,restore,status);
 return section;
}
// END ENCRYPTED BACKUP

function display(){
 const host=document.querySelector('#owner-settings');if(!host||typeof window.owner!=='function'||!window.owner())return;
 if(host.querySelector('[data-developer-release]'))return;
 const panel=tag('section');panel.dataset.developerRelease='1';panel.className='panel section';
 const isMaster=installed?.edition==='master';
 const title=tag('h3',isMaster?tr('TOSS · Developer settings & updates','TOSS · ڈیولپر سیٹنگ اور اپڈیٹس'):tr('School software · Settings & updates','اسکول سافٹ ویئر · سیٹنگ اور اپڈیٹس'));panel.append(title);
 const box=tag('div'),refresh=tag('button',tr('Check updates','اپڈیٹ چیک کریں'));refresh.type='button';panel.append(box,refresh,quotaPanel(),backupPanel());host.append(panel);
 function draw(){box.replaceChildren();
  if(!installed){box.append(tag('p',tr('Checking version…','ورژن چیک ہو رہا ہے…')));return}
  box.append(tag('h4',installed.edition==='master'?'TOSS MASTER':(installed.schoolName||'TOSS')));
  box.append(tag('p',tr('Installed version: ','موجودہ ورژن: ')+installed.softwareVersion),tag('p',tr('Release number: ','ریلیز نمبر: ')+installed.releaseNumber));
  if(available){
   box.append(tag('p',(isMaster?tr('TOSS Master version: ','TOSS ماسٹر ورژن: '):tr('Available software version: ','دستیاب سافٹ ویئر ورژن: '))+available.softwareVersion));
   const newer=available.releaseNumber>installed.releaseNumber;
   const paid=installed.edition!=='master'&&(available.requiredFeatures||[]).some(k=>!(installed.entitlements||[]).includes(k));
   box.append(tag('strong',newer?(paid?tr('New feature · developer approval required','نیا فیچر · ڈیولپر کی منظوری ضروری'):tr('Update available · managed by developer','اپڈیٹ دستیاب · ڈیولپر کے ذریعے')):tr('Up to date','تازہ ترین ورژن')));
   if(isMaster)box.append(tag('p',document.documentElement.lang==='ur'?(available.notesUr||available.title):available.title));
  }else box.append(tag('p',isMaster?tr('Master version could not be checked.','ماسٹر ورژن چیک نہیں ہو سکا۔'):tr('Update availability could not be checked.','اپڈیٹ کی دستیابی چیک نہیں ہو سکی۔')));
  if(installed.edition==='master'){
   const list=tag('div');for(const s of installed.schools||[]){const state={unprovisioned:tr('Not connected','ابھی منسلک نہیں'),pilot:tr('Pilot','آزمائشی'),active:tr('Active','فعال'),paused:tr('Paused','موقوف')}[s.state];list.append(tag('p',s.name+' — '+state));}box.append(list);
   box.append(tag('small',tr('School connections and paid feature approvals are managed in the secured release registry.','اسکول کنکشن اور ادا شدہ فیچرز کی منظوری محفوظ ریلیز رجسٹری سے ہوتی ہے۔')));
  }
  if(isMaster)box.append(tag('small',tr('Developer: Dr. Shiraz Anjum Sulahri','ڈیولپر: ڈاکٹر شیراز انجم سلہری')));
 }
 refresh.onclick=async()=>{refresh.disabled=true;try{await check();draw()}catch{box.textContent=tr('Version check failed. Retry online.','ورژن چیک نہیں ہوا۔ آن لائن دوبارہ کوشش کریں۔')}finally{refresh.disabled=false}};
 draw();if(!installed||Date.now()-lastCheck>60000)check().then(draw).catch(()=>{box.textContent=tr('Version check failed. Retry online.','ورژن چیک نہیں ہوا۔ آن لائن دوبارہ کوشش کریں۔')});
}
let queued=false;new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;display()})}}).observe(document.getElementById('root'),{subtree:true,childList:true});
display();
})();

