(()=>{'use strict';
const masterFeed='https://advance-school-system-zwl-2026.web.app/release-update.json';
const tag=(n,t)=>{const e=document.createElement(n);if(t!=null)e.textContent=t;return e};
const tr=(en,ur)=>document.documentElement.lang==='ur'?ur:en;
let installed=null,available=null,lastCheck=0,working=false;try{installed=JSON.parse(document.getElementById('advance-installed-release').textContent)}catch{}
const valid=x=>x&&x.schema===1&&Number.isSafeInteger(x.releaseNumber)&&x.releaseNumber>0&&typeof x.softwareVersion==='string';
async function get(url){const r=await fetch(url+'?v='+Date.now(),{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('Version unavailable');const x=await r.json();if(!valid(x))throw Error('Invalid version');return x}
async function check(){if(working)return;working=true;try{if(!valid(installed))throw Error('Installed version unavailable');if(installed.edition!=='master'){try{available=await get(masterFeed)}catch{available=null}}else try{available=await get('/release-version.json')}catch{available=null}lastCheck=Date.now();}finally{working=false}}
// The Master shell can stay open in an APK for hours. Never reload a form
// automatically, but surface a verified newer hosted release immediately.
let masterUpdateNotice=null,masterUpdateChecking=false;
async function masterUpdatePoll(){
 if(installed?.edition!=='master'||!valid(installed)||masterUpdateChecking||document.hidden)return;
 masterUpdateChecking=true;
 try{
  const next=await get('/release-version.json');
  if(next.edition!=='master'||next.releaseNumber<=installed.releaseNumber)return;
  if(!masterUpdateNotice){
   const box=tag('aside');box.id='advance-master-update-notice';box.setAttribute('role','status');
   box.style.cssText='position:fixed;bottom:max(12px,env(safe-area-inset-bottom));left:10px;right:10px;z-index:2147483000;max-width:520px;margin:auto;background:#103753;color:#fff;border:2px solid #58d5ff;border-radius:12px;padding:10px;box-shadow:0 4px 16px #0006;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
   const info=tag('span');info.style.cssText='font-size:13px;color:#fff;flex:1;min-width:155px';box.append(info);
   const update=tag('button',tr('Update now','ابھی اپڈیٹ کریں'));update.type='button';update.style.cssText='font-weight:700;border:0;padding:9px 12px;border-radius:8px;background:#d2f4ff;color:#183b4a';
   update.onclick=()=>{
    if(!confirm(tr('Install the latest version now? Make sure your open form has been saved.','نیا ورژن کھولیں؟ پہلے اپنا کھلا فارم محفوظ کر لیں۔')))return;
    const url=new URL(location.href);url.searchParams.set('release',box.dataset.release);url.searchParams.set('fresh',String(Date.now()));location.replace(url.href);
   };box.append(update);document.body.append(box);masterUpdateNotice=box;
  }
  masterUpdateNotice.dataset.release=String(next.releaseNumber);
  masterUpdateNotice.firstElementChild.textContent=tr('New TOSS Master v','نیا TOSS Master v')+next.softwareVersion+tr(' available. Save your form and update.',' دستیاب ہے۔ فارم محفوظ کرکے اپڈیٹ کریں۔');
 }catch{}finally{masterUpdateChecking=false}
}
if(installed?.edition==='master'&&typeof document.addEventListener==='function'&&typeof window.addEventListener==='function'&&typeof setInterval==='function'){
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void masterUpdatePoll()});
 window.addEventListener('focus',()=>void masterUpdatePoll());
 setInterval(()=>void masterUpdatePoll(),60000);void masterUpdatePoll();
}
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
function backupDownload(blob,record,prefix,link){
 if(link.href&&link.dataset.backupUrl)URL.revokeObjectURL(link.dataset.backupUrl);
 const url=URL.createObjectURL(blob);
 link.dataset.backupUrl=url;link.href=url;
 link.download=prefix+'-'+record.projectId+'-'+record.createdAt.slice(0,10)+'-r'+record.revision+'.tossbackup';
 link.hidden=false;
}
// BEGIN MASTER LEGACY TEST CLEANUP
// Narrow, revision-bound cleanup for the five owner-confirmed test profiles.
// No account/UID changes, no cross-school changes, and no writes until the
// existing encrypted safety-copy and explicit recovery confirmations pass.
function buildMasterTestCleanup(record){
 if(record?.projectId!=='advance-school-system-zwl-2026'||record.revision!==422)throw Error('This reviewed cleanup applies only to the original Master workspace revision 422. No data changed.');
 const base=JSON.parse(record.snapshot),records=base.employeeDirectory?.records, targets={A1:'EMP2',A2:'EMP3',A3:'EMP4',T1:'EMP5',T2:'EMP6'};
 if(!records||JSON.stringify(Object.keys(records).sort())!==JSON.stringify(['A1','A2','A3','O1','T1','T2'])||records.O1?.role!=='Owner'||records.O1?.employeeId!=='EMP1'||records.O1?.id!=='O1'||!Array.isArray(base.users)||base.users.length||!Array.isArray(base.academic?.sessions)||base.academic.sessions.length)throw Error('Workspace roster changed or is not the confirmed test roster. No data changed.');
 for(const [id,slot] of Object.entries(targets)){
  const r=records[id];if(r?.id!==id||r.employeeId!==slot||r.role!==(id[0]==='A'?'Admin':'Teacher')||r.identityKey)throw Error('Legacy employee identity changed. No data changed.');
 }
 const next=JSON.parse(record.snapshot);for(const id of Object.keys(targets))delete next.employeeDirectory.records[id];
 const selected=new Set([...Object.keys(targets),...Object.values(targets)]);
 function contains(value){if(typeof value==='string')return selected.has(value);if(!value||typeof value!=='object')return false;return Object.entries(value).some(([k,v])=>selected.has(k)||contains(v))}
 if(contains(next))throw Error('Other workspace identity references remain. No data changed.');
 return {...record,snapshot:JSON.stringify(next)};
}
// END MASTER LEGACY TEST CLEANUP
function backupPanel(){
 const section=tag('section');section.className='panel section';section.dataset.backupRecovery='1';
 section.append(tag('h3',tr('Backup & recovery · Owner only','بیک اپ اور ریکوری · صرف اونر')));
 section.append(tag('p',tr('Save your school records to an encrypted file, or restore a previous file. School logins and separate staff account documents are not included. Keep your backup password safe.','اپنے سکول کا ریکارڈ محفوظ فائل میں ڈاؤن لوڈ کریں یا پرانی فائل بحال کریں۔ لاگ اِن اور الگ اسٹاف اکاؤنٹ شامل نہیں۔ بیک اپ کا پاس ورڈ محفوظ رکھیں۔')));
 const status=tag('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const password=(label)=>{const wrap=tag('label',label),input=tag('input');input.type='password';input.autocomplete='new-password';input.minLength=12;input.maxLength=256;input.style.cssText='display:block;width:100%;box-sizing:border-box';wrap.append(input);return [wrap,input]};
 const [p1,pw]=password(tr('New backup password (12+ characters)','نیا بیک اپ پاس ورڈ (کم از کم 12 حروف)'));
 const [p2,repeat]=password(tr('Repeat backup password','بیک اپ پاس ورڈ دوبارہ لکھیں'));
 const download=tag('button',tr('1. Prepare backup','1۔ بیک اپ تیار کریں'));download.type='button';
 const link=tag('a',tr('2. Save backup file ↓','2۔ بیک اپ فائل محفوظ کریں ↓'));link.hidden=true;link.className='primary';link.style.cssText='padding:12px;text-align:center;border:1px solid currentColor;border-radius:8px';
 const create=tag('details');create.open=true;create.append(tag('summary',tr('Download backup','بیک اپ ڈاؤن لوڈ کریں')),p1,p2,download,link);
 const [p3,unlock]=password(tr('Password used for this backup file','اس بیک اپ فائل کا پاس ورڈ'));
 const file=tag('input');file.type='file';file.accept='.tossbackup,.assbackup,application/octet-stream';
 const review=tag('button',tr('1. Check selected file','1۔ منتخب فائل چیک کریں'));review.type='button';
 const preview=tag('p'),safety=tag('button',tr('Download current safety backup','موجودہ ڈیٹا کا حفاظتی بیک اپ ڈاؤن لوڈ کریں'));safety.type='button';safety.disabled=true;
 const safetyLink=tag('a',tr('2. Save safety backup file ↓','2۔ حفاظتی بیک اپ فائل محفوظ کریں ↓'));safetyLink.hidden=true;safetyLink.style.cssText=link.style.cssText;
 const confirm=tag('input');confirm.placeholder='RESTORE';confirm.autocomplete='off';confirm.disabled=true;
 const ack=tag('input');ack.type='checkbox';ack.disabled=true;
 const ackLabel=tag('label',tr('I saved the safety backup and know restoring replaces current workspace records.','حفاظتی بیک اپ محفوظ کر لیا ہے؛ ریکوری موجودہ ریکارڈ بدل دے گی۔'));ackLabel.prepend(ack);
 const restore=tag('button',tr('Restore reviewed backup','تصدیق شدہ بیک اپ بحال کریں'));restore.type='button';restore.disabled=true;restore.className='danger';
 const next=tag('div');next.hidden=true;next.append(safety,safetyLink,ackLabel,tag('p',tr('3. Type RESTORE to confirm','3۔ تصدیق کے لیے RESTORE لکھیں')),confirm,restore);
 const recovery=tag('details');recovery.append(tag('summary',tr('Restore backup','بیک اپ بحال کریں')),tag('p',tr('Choose the saved file and enter its password. No data changes until final confirmation.','محفوظ فائل منتخب کریں اور اس کا پاس ورڈ لکھیں۔ آخری تصدیق سے پہلے کوئی ریکارڈ نہیں بدلے گا۔')),file,p3,review,preview,next);
 let busy=false,candidate=null,safetyRevision=null,safetyPass='',safetyClicked=false,repairRevision=null;
 function refresh(){file.disabled=unlock.disabled=pw.disabled=repeat.disabled=busy;download.disabled=busy;review.disabled=busy;safety.disabled=busy||!candidate;next.hidden=!candidate;ack.disabled=confirm.disabled=busy||!candidate||safetyRevision===null||!safetyClicked;restore.disabled=busy||!candidate||safetyRevision===null||!safetyClicked||!ack.checked||confirm.value!=='RESTORE'}
 function clearLink(a){if(a.dataset.backupUrl)URL.revokeObjectURL(a.dataset.backupUrl);delete a.dataset.backupUrl;a.removeAttribute('href');a.hidden=true}
 function invalidate(){candidate=null;repairRevision=null;safetyPass='';safetyRevision=null;safetyClicked=false;ack.checked=false;confirm.value='';preview.textContent='';clearLink(safetyLink);refresh()}
 function matchPassword(){backupPassword(pw.value);if(pw.value!==repeat.value)throw Error('Backup passwords do not match.');return pw.value}
 async function task(fn){if(busy)return;busy=true;refresh();status.textContent=tr('Please wait…','انتظار کریں…');try{const api=window.AdvanceWorkspaceBackup;if(!api)throw Error('Owner backup unavailable. Reload online.');await fn(api)}catch(e){status.textContent=e.message||String(e)}finally{busy=false;refresh()}}
 download.onclick=()=>task(async api=>{const pass=matchPassword();clearLink(link);const record=await api.capture(),blob=await sealSchoolBackup(record,pass);backupDownload(blob,record,'TOSS',link);pw.value=repeat.value='';status.textContent=tr('Backup ready. Tap Save backup file to download it.','بیک اپ تیار ہے۔ فائل ڈاؤن لوڈ کرنے کے لیے Save backup file دبائیں۔')});
 file.onchange=()=>{invalidate();unlock.value=''};unlock.oninput=invalidate;
 review.onclick=()=>task(async api=>{const pass=unlock.value;invalidate();candidate=await openSchoolBackup(file.files?.[0],pass,api.scope());safetyPass=pass;unlock.value='';preview.textContent=tr('Verified backup · ','تصدیق شدہ بیک اپ · ')+candidate.createdAt;status.textContent=tr('File verified. Prepare a safety backup using the same backup password.','فائل درست ہے۔ اسی پاس ورڈ سے موجودہ ڈیٹا کا حفاظتی بیک اپ بنائیں۔')});
 safety.onclick=()=>task(async api=>{safetyRevision=null;safetyClicked=false;ack.checked=false;confirm.value='';clearLink(safetyLink);const record=await api.capture();if(repairRevision!==null&&record.revision!==repairRevision)throw Error('Workspace changed since cleanup review. No data changed.');const blob=await sealSchoolBackup(record,safetyPass);backupDownload(blob,record,'TOSS-SAFETY',safetyLink);safetyRevision=record.revision;status.textContent=tr('Tap Save safety backup file, then confirm.','حفاظتی فائل محفوظ کریں، پھر تصدیق کریں۔')});
 safetyLink.onclick=()=>{if(!busy&&safetyRevision!==null){safetyClicked=true;refresh()}};
 ack.onchange=confirm.oninput=refresh;
 restore.onclick=()=>task(async api=>{
  if(!candidate||safetyRevision===null||!safetyClicked||!ack.checked||confirm.value!=='RESTORE'||(repairRevision!==null&&repairRevision!==safetyRevision))throw Error('Recovery confirmation missing or cleanup revision changed.');
  if(!window.confirm(tr('Replace the current saved workspace with this backup?','موجودہ سکول ریکارڈ کو اس بیک اپ سے بدل دیں؟')))return;
  const overlay=tag('div',tr('Restoring verified backup… Please wait.','تصدیق شدہ بیک اپ بحال ہو رہا ہے… انتظار کریں۔'));overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#fff;color:#174d43;display:grid;place-items:center;padding:20px';document.body.append(overlay);
  try{await api.restore(candidate,safetyRevision);candidate=null;safetyPass='';status.textContent=tr('Recovery saved. Reloading…','ریکوری محفوظ ہوئی۔ دوبارہ کھل رہا ہے…');location.reload()}catch(e){overlay.remove();safetyRevision=null;safetyClicked=false;ack.checked=false;confirm.value='';throw e}
 });
 if(typeof installed!=='undefined'&&installed?.edition==='master'){
  const repair=tag('button',tr('Prepare five verified Master test profiles cleanup','ماسٹر کے پانچ پرانے ٹیسٹ پروفائلز صاف کرنے کی تیاری'));repair.type='button';
  create.append(tag('p',tr('One-time Master recovery: enter a new backup passphrase above, then prepare cleanup of A1, A2, A3, T1 and T2 (EMP2–EMP6). Owner EMP1 and other records are preserved.','صرف ماسٹر: اوپر بیک اپ پاس فریز لکھیں، پھر پانچ پرانے ٹیسٹ پروفائلز صاف کرنے کی تیاری کریں۔ مالک EMP1 اور دیگر ریکارڈ محفوظ رہیں گے۔')),repair);
  repair.onclick=()=>task(async api=>{
   if(typeof WORKSPACE==='undefined'||WORKSPACE!=='owner'||typeof auth==='undefined'||auth?.role!=='Owner')throw Error('Actual Owner only.');
   if(api.scope().projectId!=='advance-school-system-zwl-2026')throw Error('Master only.');
   const pass=matchPassword();invalidate();const record=await api.capture();candidate=buildMasterTestCleanup(record);repairRevision=record.revision;safetyPass=pass;pw.value=repeat.value='';
   recovery.open=true;preview.textContent=tr('Verified cleanup: EMP2–EMP6 only; EMP1 preserved.','تصدیق شدہ صفائی: صرف EMP2 تا EMP6؛ مالک محفوظ۔');
   status.textContent=tr('Review ready. Download current safety backup, then confirm recovery.','تصدیق تیار ہے۔ حفاظتی بیک اپ ڈاؤن لوڈ کرکے ریکوری کی تصدیق کریں۔');
  });
 }
 section.append(create,recovery,status);
 refresh();return section;
}
// END ENCRYPTED BACKUP

/* Master-only contract ledger. Does not pretend to revoke Firebase authentication. */
const tossSchoolWords=['One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen'];
const tossPlans={monthly:{label:'Monthly',months:1,grace:5},halfyear:{label:'Six months',months:6,grace:10},annual:{label:'Annual',months:12,grace:15},lifetime:{label:'Lifetime sale',months:0,grace:0}};
const tossIso=d=>d.toISOString().slice(0,10);
function tossToday(now=new Date()){const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);return ['year','month','day'].map(k=>f.find(v=>v.type===k).value).join('-');}
function tossAddDays(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return tossIso(d);}
function tossPeriodEnd(start,months){const d=new Date(start+'T12:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return tossAddDays(tossIso(d),-1);}
function tossContractStatus(r,today=tossToday()){
 if(!r?.start||!r?.plan||!r?.payments?.length)return {label:'Not activated',color:'gray'};
 if(today<r.start)return {label:'Scheduled',color:'amber'};
 if(r.plan==='lifetime')return {label:'Lifetime active',color:'green'};
 const end=r.payments.at(-1).end,grace=tossAddDays(end,tossPlans[r.plan].grace);
 return today<=end?{label:'Active',color:'green'}:today<=grace?{label:'Grace until '+grace,color:'amber'}:{label:'Expired',color:'red'};
}
function tossNextPeriod(r){const start=r.payments.length?tossAddDays(r.payments.at(-1).end,1):r.start;return {start,end:r.plan==='lifetime'?'':tossPeriodEnd(start,tossPlans[r.plan].months)};}
async function tossReadPresence(name){
 const project='toss-school-'+name.toLowerCase();
 try{const url='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/advancePublicSchool/presence';
 const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(5000)});
 if(r.status===404)return 'No activity yet';if(!r.ok)return 'Status unavailable';
 const stamp=Date.parse((await r.json()).fields?.seenAt?.timestampValue||'');
 return Number.isFinite(stamp)&&Date.now()-stamp<5*60*1000&&Date.now()-stamp>=-60000?'Online':'Not recently online';
 }catch{return 'Status unavailable';}
}
function tossActivationPanel(){
 const section=tag('section');section.className='panel section toss-activation-panel';section.append(tag('h3','17 School Activation & Payments'));
 const api=window.AdvanceDeveloperLicenseStore;
 if(!api){section.append(tag('p','Open Master Owner settings after signing in.'));return section;}
 let records;try{records=api.read()}catch(e){section.append(tag('p',e.message));return section;}
 const tabs=tag('div');tabs.className='toss-school-tabs';const body=tag('div'),note=tag('small','Private contract records · Online means an authorized owner or shared-workspace staff session was active within the last 5 minutes. Login enforcement requires a trusted server.');section.append(tabs,body,note);
 let chosen=null;const presence={};const idAt=i=>'S'+String(i+1).padStart(2,'0'),statusFor=id=>tossContractStatus(records[id]);
 function drawTabs(){
  tabs.replaceChildren();
  tossSchoolWords.forEach((name,i)=>{const id=idAt(i),s=statusFor(id),b=tag('button');b.type='button';b.className=chosen===id?'primary':'';b.setAttribute('aria-pressed',String(chosen===id));const dot=tag('i');dot.className='toss-contract-dot '+(presence[id]==='Online'?'green':'gray');const live=tag('small',presence[id]||'Checking…');live.className='toss-online-state '+(presence[id]==='Online'?'online':'');b.append(dot,tag('small',id),tag('strong',name),live);b.title=s.label;b.onclick=()=>{chosen=chosen===id?null:id;drawTabs();draw()};tabs.append(b)});
 }
 function draw(){
  body.replaceChildren();if(!chosen)return;
  const id=chosen,i=Number(id.slice(1))-1,name=tossSchoolWords[i],original=records[id]||{ownerEmail:'',schoolName:'School '+name,plan:'monthly',start:tossToday(),amount:2000,payments:[]};
  const r=JSON.parse(JSON.stringify(original));r.payments=Array.isArray(r.payments)?r.payments:[];
  const st=tossContractStatus(r),h=tag('h4',id+' · School '+name+' · '+st.label);body.append(h);
  const link=tag('a','Open school ↗');link.href='https://toss-school-'+name.toLowerCase()+'.web.app';link.target='_blank';link.rel='noopener noreferrer';body.append(link);
  const reach=tag('small',' · Version not checked');body.append(reach);const check=tag('button','Check installed version');check.type='button';check.onclick=async()=>{check.disabled=true;try{const x=await get(new URL('/release-version.json',link.href).href);if(x.schoolId!==id)throw Error('Wrong school');reach.textContent=' · Hosting reachable · V'+x.softwareVersion;}catch{reach.textContent=' · Hosting check unavailable'}finally{check.disabled=false}};body.append(check);
  const form=tag('form');form.className='form toss-activation-form';form.onsubmit=e=>e.preventDefault();body.append(form);
  const field=(label,type,value)=>{const w=tag('label',label),input=tag('input');input.type=type;input.value=value;w.append(input);form.append(w);return input;};
  const school=field('School name','text',r.schoolName||'School '+name),email=field('Customer owner email','email',r.ownerEmail||''),start=field('Contract starts','date',r.start),amount=field('Period charge (PKR)','number',r.amount??0);amount.min='0';amount.step='0.01';
  const label=tag('label','Activation plan'),plan=tag('select');for(const [k,v] of Object.entries(tossPlans)){const o=tag('option',v.label);o.value=k;plan.append(o)}plan.value=r.plan;label.append(plan);form.append(label);
  if(r.payments.length){start.disabled=true;plan.disabled=true;}
  const detail=tag('p'),ledger=tag('div'),msg=tag('p');msg.setAttribute('role','status');
  const info=()=>{amount.disabled=plan.value==='lifetime'&&r.payments.length>0;const m=tossPlans[plan.value];detail.textContent='Grace: '+m.grace+' days. '+(r.payments.length?'Paid through: '+(r.payments.at(-1).end||'Lifetime'):'No activation payment recorded.');};plan.onchange=info;info();
  const saveBtn=tag('button','Save school settings'),activate=tag('button',r.payments.length?'Activate next period':'Record payment & activate');saveBtn.type=activate.type='button';saveBtn.className='primary';activate.className='primary';
  if(r.plan==='lifetime'&&r.payments.length)activate.disabled=true;
  const values=()=>{if(!school.value.trim()||!email.value||!email.checkValidity()||!/^\d{4}-\d{2}-\d{2}$/.test(start.value)||!amount.checkValidity()||amount.value===''||!Number.isFinite(Number(amount.value)))throw Error('Enter the owner email, school name, start date and valid charge.');return {...r,schoolName:school.value.trim().slice(0,100),ownerEmail:email.value.trim().slice(0,254),start:start.value,plan:plan.value,amount:Number(amount.value)};};
  let busy=false;async function task(fn){if(busy)return;busy=true;saveBtn.disabled=activate.disabled=true;try{const next=await fn();if(!next)return;await api.save(id,next);records[id]=next;drawTabs();draw();}catch(e){msg.textContent=e.message||String(e)}finally{busy=false;saveBtn.disabled=false;activate.disabled=r.plan==='lifetime'&&r.payments.length>0}}
  saveBtn.onclick=()=>task(async()=>values());
  activate.onclick=()=>task(async()=>{const next=values(),period=tossNextPeriod(next);if(next.plan==='lifetime'&&next.payments.length)throw Error('Already lifetime active');if(!confirm('Record received PKR '+next.amount+' for '+id+' · '+period.start+' → '+(period.end||'Lifetime')+'?'))return null;next.payments=[...next.payments,{...period,amount:next.amount,recordedAt:new Date().toISOString()}];return next;});
  form.append(detail,saveBtn,activate,msg);
  if(r.payments.length){ledger.append(tag('h4','Payment history'));for(const p of r.payments){const row=tag('p',p.start+' — '+(p.end||'Lifetime')+' · PKR '+p.amount);ledger.append(row)}}body.append(ledger);
  const authLink=tag('a','Open Firebase owner account settings ↗');authLink.href='https://console.firebase.google.com/project/toss-school-'+name.toLowerCase()+'/authentication/users';authLink.target='_blank';authLink.rel='noopener noreferrer';body.append(authLink);
 }
 drawTabs();
 let reading=false;async function refreshPresence(){if(reading||!section.isConnected)return;reading=true;try{await Promise.all(tossSchoolWords.map(async(name,i)=>{presence[idAt(i)]=await tossReadPresence(name)}));drawTabs()}finally{reading=false}}
 setTimeout(refreshPresence,250);const timer=setInterval(()=>{if(!section.isConnected){clearInterval(timer);return}void refreshPresence()},60000);
 return section;
}

function display(){
 const host=document.querySelector('#owner-settings');if(!host||typeof window.owner!=='function'||!window.owner())return;
 if(host.querySelector('[data-developer-release]'))return;
 const panel=tag('section');panel.dataset.developerRelease='1';panel.className='panel section';
 const isMaster=installed?.edition==='master';
 const title=tag('h3',isMaster?tr('TOSS · Developer settings & updates','TOSS · ڈیولپر سیٹنگ اور اپڈیٹس'):tr('School software · Settings & updates','اسکول سافٹ ویئر · سیٹنگ اور اپڈیٹس'));panel.append(title);
 const box=tag('div'),refresh=tag('button',tr('Check updates','اپڈیٹ چیک کریں'));refresh.type='button';const system=tag('details');system.append(tag('summary',tr('Software version & system usage','سافٹ ویئر ورژن اور سسٹم کی معلومات')),box,refresh,quotaPanel());panel.append(backupPanel(),system);host.append(panel);
 function draw(){box.replaceChildren();
  if(!installed){box.append(tag('p',tr('Checking version…','ورژن چیک ہو رہا ہے…')));return}
  box.append(tag('h4',installed.edition==='master'?'TOSS MASTER':(installed.schoolName||'TOSS')));
  box.append(tag('p',tr('Installed version: ','موجودہ ورژن: ')+installed.softwareVersion),tag('p',tr('Release number: ','ریلیز نمبر: ')+installed.releaseNumber));
  if(available){
   box.append(tag('p',(isMaster?tr('TOSS Master version: ','TOSS ماسٹر ورژن: '):tr('Available software version: ','دستیاب سافٹ ویئر ورژن: '))+available.softwareVersion));
   const newer=available.releaseNumber>installed.releaseNumber&&!available.masterOnly;
   const paid=installed.edition!=='master'&&(available.requiredFeatures||[]).some(k=>!(installed.entitlements||[]).includes(k));
   box.append(tag('strong',newer?(paid?tr('New feature · developer approval required','نیا فیچر · ڈیولپر کی منظوری ضروری'):tr('Update available · managed by developer','اپڈیٹ دستیاب · ڈیولپر کے ذریعے')):tr('Up to date','تازہ ترین ورژن')));
   if(isMaster)box.append(tag('p',document.documentElement.lang==='ur'?(available.notesUr||available.title):available.title));
  }else box.append(tag('p',isMaster?tr('Master version could not be checked.','ماسٹر ورژن چیک نہیں ہو سکا۔'):tr('Update availability could not be checked.','اپڈیٹ کی دستیابی چیک نہیں ہو سکی۔')));
  if(installed.edition==='master'){
   if(!panel.querySelector('.toss-activation-panel'))panel.append(tossActivationPanel());
  }
  if(isMaster)box.append(tag('small',tr('Developer: Dr. Shiraz Anjum Sulahri','ڈیولپر: ڈاکٹر شیراز انجم سلہری')));
 }
 refresh.onclick=async()=>{refresh.disabled=true;try{await check();draw()}catch{box.textContent=tr('Version check failed. Retry online.','ورژن چیک نہیں ہوا۔ آن لائن دوبارہ کوشش کریں۔')}finally{refresh.disabled=false}};
 draw();if(!installed||Date.now()-lastCheck>60000)check().then(draw).catch(()=>{box.textContent=tr('Version check failed. Retry online.','ورژن چیک نہیں ہوا۔ آن لائن دوبارہ کوشش کریں۔')});
}
let queued=false;new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;display()})}}).observe(document.getElementById('root'),{subtree:true,childList:true});
display();
})();

