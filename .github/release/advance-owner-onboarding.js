(()=>{'use strict';
const tr=(en,ur)=>document.documentElement.lang==='ur'?ur:en;
const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
let release;try{release=JSON.parse(document.getElementById('advance-installed-release').textContent)}catch{return}
if(release.edition!=='master')return;
const key='toss-master-school-owner-drafts-v1';
const developerEmail='theoneschoolsystemzwl@gmail.com';
const versionReportUrl='https://raw.githubusercontent.com/theoneschoolsystemzwl-arch/advance-school-system/main/school-versions.json';
function schoolVersions(){
 const section=el('section');
 section.dataset.schoolVersions='1';
 section.append(el('h3',tr('School versions','سکولوں کے ورژن')));
 const table=el('table');table.style.width='100%';
 const header=el('tr');
 header.append(el('th',tr('School','سکول')),el('th',tr('Live version','لائیو ورژن')));
 table.createTHead().append(header);
 const body=table.createTBody(),cells=new Map();
 for(const school of release.schools||[]){
  const row=el('tr'),cell=el('td','…');
  const name=school.name.replace(/^TOSS-SCHOOL-([A-Z]+)$/,(_,word)=>'School '+word[0]+word.slice(1).toLowerCase());
  row.append(el('td',name),cell);body.append(row);cells.set(school.id,cell);
 }
 const time=el('small'),refresh=el('button',tr('Refresh versions','ورژن تازہ کریں'));
 refresh.type='button';section.append(table,time,refresh);
 async function update(){
  refresh.disabled=true;
  try{
   const response=await fetch(versionReportUrl+'?t='+Date.now(),{cache:'no-store',credentials:'omit'});
   if(!response.ok)throw Error();
   const report=await response.json(),checked=new Date(report.checkedAt);
   if(!report.versions||!Number.isFinite(checked.getTime()))throw Error();
   for(const [id,cell] of cells){
    const version=report.versions[id];
    cell.textContent=typeof version==='string'&&/^\d+(?:\.\d+)+$/.test(version)?'v'+version:tr('Unavailable','دستیاب نہیں');
   }
   time.textContent=tr('Last verified · ','آخری تصدیق · ')+checked.toLocaleString();
  }catch{
   if(!time.textContent){
    for(const cell of cells.values())cell.textContent='—';
   }
   time.textContent=tr('Report unavailable. Try again.','رپورٹ دستیاب نہیں۔ دوبارہ کوشش کریں۔');
  }finally{refresh.disabled=false}
 }
 refresh.onclick=update;update();return section;
}
function mount(){
 const host=document.getElementById('owner-settings');
 if(!host||host.querySelector('[data-toss-owner-onboarding]')||!window.owner?.()||!window.AdvancePasswordAvailable?.())return;
 const panel=el('section');panel.className='panel section';panel.dataset.tossOwnerOnboarding='1';
 panel.append(schoolVersions());
 panel.append(el('h3',tr('School Owner Setup · School One to Seventeen','اسکول اونر سیٹ اپ · اسکول ون تا سیونٹین')),el('p',tr('The permanent developer account remains separate. Prepare secondary owner invitations here. Drafts stay in this browser session; saving does not create an account.','مستقل ڈیولپر اکاؤنٹ الگ رہے گا۔ یہاں سیکنڈری اونر کی دعوت تیار کریں۔ ڈرافٹ صرف اس براؤزر سیشن میں ہے؛ اس سے اکاؤنٹ نہیں بنتا۔')));
 panel.append(el('p',tr('Permanent developer account: ','مستقل ڈیولپر اکاؤنٹ: ')+developerEmail));
 let drafts={};try{drafts=JSON.parse(sessionStorage.getItem(key)||'{}')}catch{}
 for(const school of release.schools||[]){
  const row=el('section');row.className='panel';row.append(el('strong',school.name),el('p',['unprovisioned','verification-required'].includes(school.state)?tr('Awaiting verified owner activation','اونر ایکٹیویشن کی تصدیق باقی ہے'):tr('Project connected · verify owner account before invitation','پروجیکٹ منسلک · دعوت سے پہلے اونر اکاؤنٹ چیک کریں')));
  const form=el('form');form.className='form';const label=el('label',tr('Secondary owner email','سیکنڈری اونر کی ای میل'));const email=el('input');email.type='email';email.autocomplete='off';email.maxLength=254;email.required=true;email.addEventListener('input',()=>email.setCustomValidity(''));email.value=typeof drafts[school.id]==='string'?drafts[school.id]:'';label.append(email);
  const save=el('button',tr('Save email draft','ای میل ڈرافٹ محفوظ کریں'));save.type='submit';const status=el('p');status.setAttribute('role','status');
  form.addEventListener('submit',e=>{e.preventDefault();if(!window.owner?.()||!window.AdvancePasswordAvailable?.())return;if(email.value.trim().toLowerCase()===developerEmail){email.setCustomValidity(tr('Use a different email for the secondary owner.','سیکنڈری اونر کے لیے الگ ای میل لکھیں۔'));email.reportValidity();return;}try{drafts[school.id]=email.value.trim();sessionStorage.setItem(key,JSON.stringify(drafts));status.textContent=tr('Draft saved. Registration is still pending.','ڈرافٹ محفوظ؛ رجسٹریشن ابھی باقی ہے۔')}catch{status.textContent=tr('Draft could not be saved.','ڈرافٹ محفوظ نہیں ہو سکا۔')}});
  const copy=el('button',tr('Copy owner setup request','اونر سیٹ اپ کی درخواست کاپی کریں'));copy.type='button';copy.onclick=async()=>{if(email.value.trim().toLowerCase()===developerEmail){email.setCustomValidity(tr('Use a different email for the secondary owner.','سیکنڈری اونر کے لیے الگ ای میل لکھیں۔'));email.reportValidity();return;}if(!email.reportValidity()||!window.owner?.()||!window.AdvancePasswordAvailable?.())return;try{await navigator.clipboard.writeText(school.name+'\nSecondary owner email: '+email.value.trim()+'\nRequested: Create separate secondary owner with a one-time password setup link; preserve the permanent developer account.');status.textContent=tr('Request copied; no password or account has been created.','درخواست کاپی؛ ابھی پاس ورڈ یا اکاؤنٹ نہیں بنا۔')}catch{status.textContent=tr('Clipboard unavailable.','کاپی دستیاب نہیں۔')}};
  form.append(label,save,copy,status);row.append(form);
  if(school.projectId&&/^[a-z][a-z0-9-]{4,29}$/.test(school.projectId)){const a=el('a',tr('Open Firebase Authentication ↗','Firebase Authentication کھولیں ↗'));a.href='https://console.firebase.google.com/project/'+school.projectId+'/authentication/users';a.target='_blank';a.rel='noopener noreferrer';row.append(a)}
  panel.append(row);
 }
 panel.append(el('p',tr('The developer identity must be verified in each project first. Secondary owner registration requires separate reviewed school permissions; use a single-use password setup link and never share a permanent password.','پہلے ہر پروجیکٹ میں ڈیولپر اکاؤنٹ کی تصدیق ضروری ہے۔ سیکنڈری اونر کی رجسٹریشن کے لیے الگ منظور شدہ اختیارات درکار ہیں۔ ایک بار استعمال ہونے والا پاس ورڈ سیٹ اپ لنک استعمال کریں۔')));
 host.append(panel);
}
let queued=false;const root=document.getElementById('root');if(root)new MutationObserver(()=>{if(!queued){queued=true;queueMicrotask(()=>{queued=false;mount()})}}).observe(root,{subtree:true,childList:true});mount();
})();
