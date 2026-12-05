from pathlib import Path
def edit(file, changes):
 p=Path(file);s=p.read_text()
 for a,b in changes:
  assert s.count(a)==1,(file,a[:120],s.count(a))
  s=s.replace(a,b,1)
 p.write_text(s)

# Only explicitly public school branding fields are cached in this browser.
# The school profile itself is saved in the authenticated school workspace.
edit('app.js',[
 ("function banner(small=false){", """function advanceSchoolLogo(p){const src=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p?.logo||'')?p.logo:'';return src?'<img class="advance-school-logo" src="'+esc(src)+'" alt="School logo">':'<span class="advance-school-logo-placeholder" aria-label="School logo">🎓</span>';}
function advancePublicBranding(p){const out={};for(const k of ['name','owner','phone','address','logo','photo'])if(typeof p?.[k]==='string')out[k]=p[k];return out;}
function advanceRememberBranding(){if(!owner()||WORKSPACE!=='owner')return;try{localStorage.setItem('toss-public-branding-v1',JSON.stringify(advancePublicBranding(S.school)))}catch{}}
function banner(small=false){"""),
 ("<div class=\"advance-school-title\"><h1 dir=\"auto\">'+esc(p.name)+'</h1></div>", "<div class=\"advance-school-title\">'+advanceSchoolLogo(p)+'<h1 dir=\"auto\">'+esc(p.name)+'</h1></div>"),
 # admin banner uses S.school for branding, not the admin's personal profile
 ("<div class=\"advance-school-title\"><h1 dir=\"auto\">'+esc(S.school.name)+'</h1></div>", "<div class=\"advance-school-title\">'+advanceSchoolLogo(S.school)+'<h1 dir=\"auto\">'+esc(S.school.name)+'</h1></div>"),
 ("<div class=\"eyebrow\">ADVANCE · ZAFARWAL</div><h1 dir=\"auto\">'+esc(p.name)+'</h1>", "<div class=\"advance-public-brand-title\">'+advanceSchoolLogo(p)+'<h1 dir=\"auto\">'+esc(p.name)+'</h1></div>'+(p.address?'<p dir=\"auto\">'+esc(p.address)+'</p>':'')+'"),
 ("let S=defaults();if(WORKSPACE==='owner'&&BOOT.initial)S={...S,...BOOT.initial,school:{...S.school,...BOOT.initial.school}};", """let S=defaults();if(WORKSPACE==='owner'&&BOOT.initial)S={...S,...BOOT.initial,school:{...S.school,...BOOT.initial.school}};
else if(BOOT.publicBranding)S.school={...S.school,...advancePublicBranding(BOOT.publicBranding)};"""),
 ("field('name','School name','text',p.name,'required')+field('owner','Owner name'", """field('name','School name','text',p.name,'required')+field('address','Public school address','text',p.address||'')+'<label>School logo<span class="profile-photo-preview">'+advanceSchoolLogo(p)+'</span><input type="file" name="logo" accept="image/jpeg,image/png,image/webp"><small>PNG, JPG or WebP · optional · public school logo</small></label>'+field('owner','Owner name'"""),
 ("let photo=await imageFile(d.get('photo'));S.school={...S.school,name:v('name'),owner:v('owner'),", "let photo=await imageFile(d.get('photo')),logo=await imageFile(d.get('logo'));S.school={...S.school,name:v('name'),address:v('address'),logo:logo||S.school.logo||'',owner:v('owner'),"),
 ("if(WORKSPACE==='owner')await BOOT.flush();$('#dialog').close();render();toast('Saved successfully');", "if(WORKSPACE==='owner')await BOOT.flush();if(kind==='profile'||kind==='school-profile')advanceRememberBranding();$('#dialog').close();render();toast('Saved successfully');"),
 ("+((group<0&&!ownerSettingsOpen&&window.AdvanceDashboardSlides)?window.AdvanceDashboardSlides():'')", "+''"),
])

# Fee rules are enforced by both render and actual payment handler. A correction
# unlock only works for an authorized owner, the exact account/month, once.
edit('academic.js',[
 ("function ledgerCanPay(x){return ledgerCanView()&&allowed(12,'edit')&&x?.status==='Active'}", """function ledgerCanPay(x){return ledgerCanView()&&allowed(12,'edit')&&x?.status==='Active'}
let ledgerCorrection=null,ledgerLockTaps={key:'',count:0,at:0};
function ledgerPakistanMonth(now=new Date()){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit'}).formatToParts(now);return p.find(v=>v.type==='year').value+'-'+p.find(v=>v.type==='month').value;}
function ledgerSavedMonth(p,row){return !!p&&!!row&&(Object.hasOwn(p.feeLedgerMonths||{},row.monthKey)||Object.hasOwn(p.feeLedgerLocks||{},row.monthKey));}
function ledgerLeaveMonthOpen(x,p,row,month){
 if(!row||row.monthKey>month||!(row.balance>0))return false;
 const kids=Object.values(x.familyEnrollments||{}).filter(e=>e.account===p.number);
 if(!kids.length)return false;
 const left=kids.every(e=>e.leavingDate&&e.leavingDate.slice(0,7)<=month&&(!e.reactivationDate||e.reactivationDate<e.leavingDate||e.reactivationDate.slice(0,7)>month));
 const last=kids.map(e=>e.leavingDate||'').sort().at(-1);
 return left&&last?.slice(0,7)===row.monthKey;
}
function ledgerMonthKeyFor(x,p,row){return JSON.stringify([x?.id,p?.number,row?.monthKey]);}
function ledgerMonthLock(x,p,row,month=ledgerPakistanMonth()){
 if(!ledgerCanPay(x)||!p||!row)return 'View only';
 if(row.monthKey>month)return 'Future month locked';
 if(ledgerCorrection===ledgerMonthKeyFor(x,p,row)&&owner()&&ledgerSavedMonth(p,row))return '';
 if(ledgerLeaveMonthOpen(x,p,row,month))return '';
 if(row.monthKey<month&&ledgerSavedMonth(p,row))return 'Previous month locked';
 return ledgerSavedMonth(p,row)?'Saved · Locked':'';
}
function ledgerLockButton(x,p,row){const reason=ledgerMonthLock(x,p,row);return '<div class="advance-fee-lock"><strong>'+esc(reason)+'</strong>'+(owner()&&ledgerCanPay(x)&&ledgerSavedMonth(p,row)&&row.monthKey<=ledgerPakistanMonth()?'<button type="button" data-ledger-locked-save class="primary">Save · Locked</button>':'')+'</div>';}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-ledger-locked-save]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 if(!owner()||ledgerSaving||ledgerPending)return;
 const x=current(),{p,row}=ledgerSelected(x);if(!ledgerCanPay(x)||!ledgerSavedMonth(p,row)||row.monthKey>ledgerPakistanMonth())return;
 const key=ledgerMonthKeyFor(x,p,row),now=Date.now();
 ledgerLockTaps={key,count:ledgerLockTaps.key===key&&now-ledgerLockTaps.at<2500?ledgerLockTaps.count+1:1,at:now};
 if(ledgerLockTaps.count!==10)return;ledgerLockTaps.count=0;
 if(!confirm('Owner correction: unlock this saved month once for correction? '+p.number+' · '+row.monthKey))return;
 ledgerCorrection=key;render();toast('Owner correction unlocked for this month only.');
},true);"""),
 ("if(!ledgerCanPay(x)||ledgerPending)return ledgerSummaryBox('Discount',ledgerMoney(row.discount));", "if(ledgerMonthLock(x,p,row)||ledgerPending)return ledgerSummaryBox('Discount',ledgerMoney(row.discount));"),
 ("if(!ledgerCanPay(x))return '<p>View only · '+esc(x.status)+'</p>';return '<form id=\"advance-ledger-save\"", "if(ledgerMonthLock(x,p,row))return ledgerLockButton(x,p,row);return '<form id=\"advance-ledger-save\""),
 ("if(!ledgerCanPay(x)||tab!==12||!p||!row||d.get('session')!==x.id||d.get('account')!==p.number||d.get('month')!==row.monthKey)throw Error('Session, account or month changed.');", "if(!ledgerCanPay(x)||tab!==12||!p||!row||d.get('session')!==x.id||d.get('account')!==p.number||d.get('month')!==row.monthKey)throw Error('Session, account or month changed.');\n const locked=ledgerMonthLock(x,p,row);if(locked)throw Error(locked);"),
 ("const next=ledgerApplyDiscountAndPayment(row,discount,amount,ledgerHeads),oldMonths=p.feeLedgerMonths,oldPayments=p.feeLedgerPayments;", "const next=ledgerApplyDiscountAndPayment(row,discount,amount,ledgerHeads),oldMonths=p.feeLedgerMonths,oldPayments=p.feeLedgerPayments,oldLocks=p.feeLedgerLocks,oldAudit=p.feeLedgerLockAudit,correction=ledgerCorrection===ledgerMonthKeyFor(x,p,row);"),
 ("if(amount===0&&discount===previous){toast('No changes to save');return;}", "if(amount===0&&discount===previous&&ledgerSavedMonth(p,row)){ledgerCorrection=null;render();toast('No changes to save');return;}"),
 ("p.feeLedgerMonths={...(oldMonths||{}),[row.monthKey]:next};", """p.feeLedgerMonths={...(oldMonths||{}),[row.monthKey]:next};
  p.feeLedgerLocks={...(oldLocks||{}),[row.monthKey]:{at:new Date().toISOString(),by:auth?.id||'Owner'}};
  if(correction)p.feeLedgerLockAudit=[...(oldAudit||[]),{month:row.monthKey,at:new Date().toISOString(),by:auth?.id||'Owner',previousDiscount:previous,newDiscount:discount,paymentDelta:amount}];"""),
 ("queued=true;ledgerPending={session:x.id,account:p.number,month:row.monthKey};", "queued=true;ledgerCorrection=null;ledgerPending={session:x.id,account:p.number,month:row.monthKey};"),
 ("if(oldPayments===undefined)delete p.feeLedgerPayments;else p.feeLedgerPayments=oldPayments;", "if(oldPayments===undefined)delete p.feeLedgerPayments;else p.feeLedgerPayments=oldPayments;if(oldLocks===undefined)delete p.feeLedgerLocks;else p.feeLedgerLocks=oldLocks;if(oldAudit===undefined)delete p.feeLedgerLockAudit;else p.feeLedgerLockAudit=oldAudit;"),
 ("ledgerAccount=id;ledgerSearch='';ledgerMonthKey='';group=2;", "ledgerCorrection=null;ledgerAccount=id;ledgerSearch='';ledgerMonthKey='';group=2;"),
 ("ledgerMonthKey=id;render();return}", "ledgerCorrection=null;ledgerMonthKey=id;render();return}"),
])

edit('bootstrap.js',[
 ("async function main(){const splashMinimum", """function advanceCachedBranding(){try{const b=JSON.parse(localStorage.getItem('toss-public-branding-v1')||'null');return b&&typeof b==='object'?b:null}catch{return null}}
function advancePaintStartup(p){
 if(!p)return;const put=(id,value)=>{const e=document.getElementById(id);if(e)e.textContent=String(value||'')};
 put('startup-school-name',p.name);put('startup-owner-name',p.owner);put('startup-school-phone',p.phone);put('startup-school-address',p.address);
 for(const [id,key] of [['startup-school-logo','logo'],['startup-owner-photo','photo']]){const e=document.getElementById(id),v=p[key];if(e&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v||'')){e.src=v;e.hidden=false;}}
}
async function main(){advancePaintStartup(advanceCachedBranding());const splashMinimum"""),
 ("window.__advanceBoot={mode,initial,adminProfile,persist,flush,cloud:!!cloud,logout:window.AdvanceFirebase.logout};", """if(initial?.school&&mode==='owner')advancePaintStartup(initial.school);
window.__advanceBoot={mode,initial,adminProfile,persist,flush,cloud:!!cloud,publicBranding:advanceCachedBranding(),logout:window.AdvanceFirebase.logout};"""),
])
# Restrict new startup layout to the existing splash markup, keep retry and developer contacts.
p=Path('index.html');s=p.read_text()
start=s.index('<main id="developer-startup"');end=s.index('</main>',start)+len('</main>')
s=s[:start]+'''<main id="developer-startup" aria-label="School startup" dir="ltr"><section class="startup-school-intro"><div class="startup-school-heading"><img id="startup-school-logo" alt="School logo" hidden><div><h1 id="startup-school-name">The One School System</h1><p id="startup-school-address"></p><p id="startup-school-phone"></p></div></div><div class="startup-owner"><img id="startup-owner-photo" alt="School owner" hidden><div><small>School Owner</small><strong id="startup-owner-name"></strong></div></div></section><div class="startup-progress"><div id="developer-status" role="status">Opening school application…</div><button type="button" onclick="location.reload()">Restart / دوبارہ کوشش</button></div><footer class="startup-developer"><img src="/developer-portrait.webp" alt="Developer portrait"><div><small>Software Developer</small><strong>Dr. Shiraz Anjum Sulahri</strong><a href="tel:+923078267787">03078267787</a><a href="mailto:sulahri7787@gmail.com">sulahri7787@gmail.com</a></div></footer></main>'''+s[end:]
p.write_text(s)

edit('app.js',[
 ("function advanceSchoolLogo(p){", """async function advanceLogoFile(file){
 if(!file||!file.size)return '';
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>3*1024*1024)throw Error('Choose PNG, JPG or WebP up to 3 MB.');
 const image=await createImageBitmap(file);try{const canvas=document.createElement('canvas'),scale=Math.min(1,320/Math.max(image.width,image.height));canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/png');}finally{image.close();}
}
function advanceSchoolLogo(p){"""),
 ("logo=await imageFile(d.get('logo'))", "logo=await advanceLogoFile(d.get('logo'))"),
 ("let ownerSettingsOpen=false, academicContentOpen=false;", """let ownerSettingsOpen=false, academicContentOpen=false;
window.AdvanceDeveloperLicenseStore={
 read(){if(!owner()||WORKSPACE!=='owner'||JSON.parse(document.getElementById('advance-installed-release')?.textContent||'{}').edition!=='master')throw Error('Master owner required');return JSON.parse(JSON.stringify(S.developerSchoolLicenses||{}));},
 async save(id,value){this.read();if(!/^S(?:0[1-9]|1[0-7])$/.test(id))throw Error('Invalid school slot');const old=S.developerSchoolLicenses;S.developerSchoolLicenses={...(old||{}),[id]:JSON.parse(JSON.stringify(value))};if(!save()){S.developerSchoolLicenses=old;throw Error('Could not queue school settings.')}await BOOT.flush();}
};"""),
])
edit('bootstrap.js',[
 ("if(initial?.school&&mode==='owner')advancePaintStartup(initial.school);", """if(initial?.school&&mode==='owner'){advancePaintStartup(initial.school);try{const publicBrand={};for(const k of ['name','owner','phone','address','logo','photo'])if(typeof initial.school[k]==='string')publicBrand[k]=initial.school[k];localStorage.setItem('toss-public-branding-v1',JSON.stringify(publicBrand));}catch{}}"""),
])
