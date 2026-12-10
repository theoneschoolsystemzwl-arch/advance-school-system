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
# unlock only works for an authorized owner or fee-edit administrator, the exact account/month, once.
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
function ledgerCanUnlock(x){return ledgerCanPay(x)&&(owner()||auth?.role==='Admin');}
function ledgerMonthLock(x,p,row,month=ledgerPakistanMonth()){
 if(!ledgerCanPay(x)||!p||!row)return 'View only';
 if(row.monthKey>month)return 'Future month locked';
 if(ledgerCorrection===ledgerMonthKeyFor(x,p,row)&&ledgerCanUnlock(x)&&ledgerSavedMonth(p,row))return '';
 if(ledgerLeaveMonthOpen(x,p,row,month))return '';
 if(row.monthKey<month&&ledgerSavedMonth(p,row))return 'Previous month locked';
 return '';
}
function ledgerLockButton(x,p,row){const reason=ledgerMonthLock(x,p,row);return '<div class="advance-fee-lock"><strong>'+esc(reason)+'</strong>'+(ledgerCanUnlock(x)&&ledgerSavedMonth(p,row)&&row.monthKey<ledgerPakistanMonth()?'<button type="button" data-ledger-locked-save class="primary">Save · Locked</button>':'')+'</div>';}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-ledger-locked-save]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 if(ledgerSaving||ledgerPending)return;
 const x=current(),{p,row}=ledgerSelected(x);if(!ledgerCanUnlock(x)||!ledgerSavedMonth(p,row)||row.monthKey>=ledgerPakistanMonth())return;
 const key=ledgerMonthKeyFor(x,p,row),now=Date.now();
 ledgerLockTaps={key,count:ledgerLockTaps.key===key&&now-ledgerLockTaps.at<2500?ledgerLockTaps.count+1:1,at:now};
 if(ledgerLockTaps.count!==10)return;ledgerLockTaps.count=0;
 if(!confirm('Authorized correction: unlock this saved month once for correction? '+p.number+' · '+row.monthKey))return;
 ledgerCorrection=key;render();toast('Correction unlocked for this month only.');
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

# Reuse stored payment events; render complete histories only in the receipt output.
p=Path('academic.js');s=p.read_text()
a=s.index('function ledgerReceiptFor(x,selection)');b=s.index('function ledgerPaymentForm(',a)
s=s[:a]+"function ledgerReceiptHistory(p,row){\n if(!p||!row)return [];\n return (p.feeLedgerPayments||[]).filter(e=>e.monthKey===row.monthKey&&Number.isSafeInteger(e.amountCents)&&e.amountCents!==0).map(e=>({id:String(e.id||''),at:String(e.at||''),date:e.at&&!Number.isNaN(Date.parse(e.at))?new Date(e.at).toLocaleDateString('en-GB',{timeZone:'Asia/Karachi'}):String(e.receipt?.paymentDate||'—'),amount:e.amountCents,balance:Number.isSafeInteger(e.receipt?.balance)?e.receipt.balance:null,by:String(e.by||'—'),receipt:e.receipt||null})).sort((a,b)=>a.at.localeCompare(b.at));\n}\nfunction ledgerMonthlyReceiptNo(p,row,fallback=''){\n const first=(p?.feeLedgerPayments||[]).find(e=>e.monthKey===row?.monthKey&&Number.isSafeInteger(e.amountCents)&&e.amountCents!==0&&(e.receipt?.receiptNo||e.id));\n return first?.receipt?.receiptNo||first?.id||fallback;\n}\nfunction ledgerReceiptFor(x,selection){\n const {p,row}=selection||ledgerSelected(x);if(!p||!row||ledgerPending||!ledgerCanView())return null;\n const history=ledgerReceiptHistory(p,row),last=history.filter(e=>e.receipt).at(-1);\n if(!last)return null;\n const receipt={...last.receipt,receiptNo:ledgerMonthlyReceiptNo(p,row,last.receipt.receiptNo),history,paymentDate:history.at(-1).date};\n for(const k of ['balance','total','discount','previousDue'])if(Number.isSafeInteger(row[k]))receipt[k]=row[k];\n if(Number.isSafeInteger(row.totalPaid))receipt.paid=row.totalPaid+Number(row.advance||0);\n return receipt;\n}\nfunction ledgerReceiptNoteTop(charges){\n const count=Object.values(charges||{}).filter(v=>Math.abs(Number(v)||0)>0).length;\n return 523+(count?Math.min(count,8):1)*24+15+250;\n}\nfunction ledgerReceiptNoteCapacity(receipt){\n return Math.max(1,Math.floor((1185-ledgerReceiptNoteTop(receipt.charges)-74)/24)+1);\n}\nfunction ledgerReceiptNote(receipt){\n const history=receipt.history||[],limit=ledgerReceiptNoteCapacity(receipt),y=ledgerReceiptNoteTop(receipt.charges);\n const text=(x,yy,value,cls='body',anchor='start',fill='')=>'<text x=\"'+x+'\" y=\"'+yy+'\" class=\"'+cls+'\" text-anchor=\"'+anchor+'\"'+(fill?' style=\"fill:'+fill+'\"':'')+'>'+tossReceiptEsc(value)+'</text>';\n let out='<rect x=\"45\" y=\"'+y+'\" width=\"735\" height=\"'+(58+Math.min(history.length,limit)*24+12)+'\" rx=\"8\" fill=\"#fff\" stroke=\"#0b5b38\" stroke-width=\"2\"/>';\n out+=text(65,y+23,'NOTE · MONTHLY PAYMENT HISTORY','totalLabel')+text(760,y+23,'PKR','label','end');\n out+=text(65,y+48,'Date','label')+text(330,y+48,'Paid / Refund','label','end')+text(755,y+48,'Balance after payment','label','end');\n history.slice(0,limit).forEach((e,i)=>{const yy=y+74+i*24,refund=e.amount<0;out+=text(65,yy,e.date)+text(330,yy,(refund?'−':'+')+ledgerMoney(Math.abs(e.amount)),'amount','end',refund?'#a62c2c':'#14613f')+text(755,yy,e.balance===null?'—':ledgerMoney(e.balance),'amount','end');});\n if(history.length>limit)out+=text(755,1201,'Continued on next page','body','end');\n return out;\n}\nfunction ledgerReceiptSrc(receipt){return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(tossReceiptSvg(receipt))}\nfunction ledgerHistoryPages(receipt){\n const escXml=v=>String(v??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&apos;'})[c]);\n const history=(receipt.history||[]).slice(ledgerReceiptNoteCapacity(receipt)),pages=[],perPage=16;\n for(let i=0;i<history.length;i+=perPage){\n  const items=history.slice(i,i+perPage);\n  const txt=(x,y,v,size=20,anchor='start',weight='normal',color='#223047')=>'<text x=\"'+x+'\" y=\"'+y+'\" font-family=\"Arial,sans-serif\" font-size=\"'+size+'\" text-anchor=\"'+anchor+'\" font-weight=\"'+weight+'\" fill=\"'+color+'\">'+escXml(v)+'</text>';\n  let svg='<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"550\" height=\"840\" viewBox=\"0 0 550 840\"><rect width=\"550\" height=\"840\" fill=\"#fffdf8\"/><rect x=\"12\" y=\"12\" width=\"526\" height=\"816\" rx=\"8\" fill=\"none\" stroke=\"#ad8b47\" stroke-width=\"2\"/>';\n  svg+=txt(275,47,'FEE RECEIPT · NOTE CONTINUED',23,'middle','bold')+txt(275,77,receipt.schoolName,17,'middle')+txt(30,108,'Account: '+receipt.parent.accountNo+'   ·   '+receipt.month,18)+txt(30,135,'Last payment: '+receipt.paymentDate,18)+txt(30,162,'Receipt: '+receipt.receiptNo,16);\n  svg+='<rect x=\"25\" y=\"180\" width=\"500\" height=\"34\" rx=\"4\" fill=\"#e7eaf0\"/>'+txt(32,203,'Date',17,'start','bold')+txt(315,203,'Paid / Refund',17,'end','bold')+txt(516,203,'Balance (PKR)',17,'end','bold');\n  items.forEach((e,j)=>{const y=230+j*30,refund=e.amount<0;svg+=txt(32,y,e.date,17)+txt(315,y,(refund?'−':'+')+ledgerMoney(Math.abs(e.amount)),17,'end','bold',refund?'#a62c2c':'#14613f')+txt(516,y,e.balance===null?'—':ledgerMoney(e.balance),17,'end','bold')+'<path d=\"M25 '+(y+8)+'H525\" stroke=\"#ddd\"/>';});\n  svg+=txt(32,745,'Current balance:',19,'start','bold')+txt(516,745,ledgerMoney(receipt.balance),19,'end','bold')+txt(275,797,'Continuation '+(pages.length+1)+' / '+Math.ceil(history.length/perPage),17,'middle')+'</svg>';\n  pages.push('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));\n }\n return pages;\n}\nfunction ledgerReceiptImages(receipt){return [ledgerReceiptSrc(receipt),...ledgerHistoryPages(receipt)]}\nfunction ledgerReceiptPanel(x,selection){\n const receipt=ledgerReceiptFor(x,selection);\n return '<section class=\"panel advance-fee-ledger advance-receipt\"><h2>Fee Receipt Preview</h2>'+(receipt?'<p>Last payment: '+esc(receipt.paymentDate)+' · '+receipt.history.length+' recorded transactions</p><div class=\"row\">'+ac('ledger-print','Print','','primary')+ac('ledger-pdf','PDF / Save','','primary')+ac('ledger-whatsapp','WhatsApp Fee Receipt','','primary')+'</div>'+ledgerReceiptImages(receipt).map((src,i)=>'<img class=\"advance-receipt-image\" alt=\"'+(i?'Fee receipt note continued':'Monthly fee receipt with payment history')+'\" src=\"'+esc(src)+'\">').join(''):'<p>Submit and save a payment to generate a confirmed receipt.</p>')+'</section>';\n}\n"+s[b:]
a=s.index('function ledgerPrint(receipt)');b=s.index('function ledgerWhatsapp(',a)
s=s[:a]+"function ledgerPrint(receipt){\n const win=window.open('','_blank');if(!win)throw Error('Allow pop-ups to print the receipt.');win.opener=null;\n win.document.write('<!doctype html><html><head><title>Fee Payment Receipt</title><style>@page{size:5.5in 8.4in;margin:0}html,body{margin:0;padding:0;background:white}img{display:block;width:5.5in;height:8.4in;object-fit:contain;break-after:page}img:last-child{break-after:auto}</style></head><body>'+ledgerReceiptImages(receipt).map(src=>'<img alt=\"Fee receipt\" src=\"'+esc(src)+'\">').join('')+'</body></html>');win.document.close();\n Promise.all([...win.document.images].map(img=>img.decode())).then(()=>{win.focus();win.print()}).catch(()=>{win.focus();win.print()});\n}\nasync function ledgerPdf(receipt){\n const w=825,h=1260,c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),jpegs=[];\n for(const src of ledgerReceiptImages(receipt)){const img=new Image();img.src=src;await img.decode();ctx.fillStyle='#fffdf8';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);jpegs.push(Uint8Array.from(atob(c.toDataURL('image/jpeg',.94).split(',')[1]),x=>x.charCodeAt(0)))}\n const enc=new TextEncoder(),chunks=[],offset=[0];let size=0;const write=v=>{const b=typeof v==='string'?enc.encode(v):v;chunks.push(b);size+=b.length},obj=(n,fn)=>{offset[n]=size;write(n+' 0 obj\\n');fn();write('\\nendobj\\n')};\n write('%PDF-1.4\\n');obj(1,()=>write('<< /Type /Catalog /Pages 2 0 R >>'));obj(2,()=>write('<< /Type /Pages /Count '+jpegs.length+' /Kids ['+jpegs.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>'));\n jpegs.forEach((jpeg,i)=>{const n=3+i*3;obj(n,()=>write('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 396 604.8] /Resources << /XObject << /Im0 '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>'));obj(n+1,()=>{write('<< /Type /XObject /Subtype /Image /Width 825 /Height 1260 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\\nstream\\n');write(jpeg);write('\\nendstream')});const cmd='q 396 0 0 604.8 0 0 cm /Im0 Do Q\\n';obj(n+2,()=>write('<< /Length '+cmd.length+' >>\\nstream\\n'+cmd+'endstream'))});\n const count=3+jpegs.length*3,start=size;write('xref\\n0 '+count+'\\n0000000000 65535 f \\n');for(let n=1;n<count;n++)write(String(offset[n]).padStart(10,'0')+' 00000 n \\n');write('trailer\\n<< /Size '+count+' /Root 1 0 R >>\\nstartxref\\n'+start+'\\n%%EOF\\n');const url=URL.createObjectURL(new Blob(chunks,{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=receipt.receiptNo+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);\n}\n"+s[b:]
p.write_text(s)
edit('academic.js', [("'Balance: PKR '+ledgerMoney(receipt.balance),'Thank you.'", "'Balance: PKR '+ledgerMoney(receipt.balance),...((receipt.history||[]).map(e=>e.date+' · '+(e.amount<0?'Refund −':'Payment +')+ledgerMoney(Math.abs(e.amount))+' · Balance: '+(e.balance===null?'—':ledgerMoney(e.balance)))),'Thank you.'")])

# A monthly receipt keeps the first issued number; unique payment event IDs remain unchanged.
edit('academic.js', [["receiptNo:event.id,paymentDate:","receiptNo:ledgerMonthlyReceiptNo(p,row,event.id),paymentDate:"],["receiptNo, paymentDate }) => {","receiptNo, paymentDate, history=[] }) => {"],["const rowY = 535;","const rowY = 523;"],["const rowH = 29;","const rowH = 24;"],["class=\"label\">Date</text><text x=\"410\"","class=\"label\">Last payment</text><text x=\"410\""],["  <rect x=\"45\" y=\"${startLine+270}\" width=\"735\" height=\"135\" rx=\"10\" fill=\"#fff\" stroke=\"#0b5b38\" stroke-width=\"2\"/>\n  <text x=\"70\" y=\"${startLine+302}\" class=\"label\">Payment Method</text><text x=\"230\" y=\"${startLine+302}\" class=\"value\">FEE LEDGER</text>\n  <text x=\"70\" y=\"${startLine+342}\" class=\"label\">Net Month Payments</text><text x=\"755\" y=\"${startLine+342}\" text-anchor=\"end\" class=\"total\">Rs. ${tossReceiptMoney(paid)}/-</text>\n  <text x=\"70\" y=\"${startLine+378}\" class=\"body\">Computer generated receipt — keep this receipt for your record.</text>","  ${ledgerReceiptNote({charges,history})}"]])


# Positive Paid Amount entries use a three-second debounce in School 17 only.
p=Path('academic.js');s=p.read_text()
def autosave_replace(old,new):
    global s
    assert s.count(old)==1, ('school17 fee autosave anchor',old[:120],s.count(old))
    s=s.replace(old,new,1)
autosave_replace('function ledgerPaymentForm(x,p,row){', r'''
// School 17 positive payment auto-save. One intent per attached form; never retry a failed save.
let ledgerAutoDraft=null;
function ledgerAutoEnabled(){
 try{const r=JSON.parse(document.getElementById('advance-installed-release')?.textContent||'{}');return r.edition==='school'&&r.schoolId==='S17'}catch{return false}
}
function ledgerAutoPositive(f){
 const raw=String(f.elements.namedItem('amount')?.value||'').trim();
 return /^\d+(?:\.\d{1,2})?$/.test(raw)&&Number(raw)>0&&Number.isSafeInteger(Math.round(Number(raw)*100));
}
function ledgerAutoClear(f,reset=false){
 if(ledgerAutoDraft?.form===f){clearTimeout(ledgerAutoDraft.timer);ledgerAutoDraft=null;}
 if(reset&&!ledgerSaving&&!ledgerPending){f.elements.namedItem('amount').value='0';}
 const out=f.querySelector('[data-ledger-auto-status]'),cancel=f.querySelector('[data-ledger-auto-cancel]');
 if(out)out.textContent='Enter a positive amount to save automatically after 3 seconds.';
 if(cancel)cancel.hidden=true;
}
function ledgerAutoArm(f){
 if(!ledgerAutoEnabled()||!f?.isConnected||ledgerSaving||ledgerPending)return;
 if(ledgerAutoDraft){clearTimeout(ledgerAutoDraft.timer);ledgerAutoDraft=null;}
 const amount=f.elements.namedItem('amount'),discount=f.elements.namedItem('discount'),out=f.querySelector('[data-ledger-auto-status]'),cancel=f.querySelector('[data-ledger-auto-cancel]'),adjust=f.querySelector('[data-ledger-adjust]');
 const positive=ledgerAutoPositive(f);
 if(adjust)adjust.hidden=positive;
 if(!positive){ledgerAutoClear(f);return;}
 const amountValue=amount.value,discountValue=discount?.value;
 const draft={form:f,amountValue,discountValue,timer:null};
 if(out)out.textContent='Auto-saving in 3 seconds… Edit or cancel to stop.';
 if(cancel)cancel.hidden=false;
 draft.timer=setTimeout(async()=>{
  if(ledgerAutoDraft!==draft)return;
  ledgerAutoDraft=null;
  if(!f.isConnected||!ledgerAutoEnabled()||ledgerSaving||ledgerPending||amount.value!==amountValue||discount?.value!==discountValue||!ledgerAutoPositive(f)||!f.checkValidity()){ledgerAutoClear(f);return;}
  if(out)out.textContent='Saving to Firebase…';if(cancel)cancel.hidden=true;
  amount.readOnly=true;if(discount)discount.readOnly=true;
  err(f,'');
  try{await ledgerSubmitPayment(f,true)}catch(error){err(f,error.message);toast(error.message);if(out)out.textContent='Save not confirmed. Do not enter the payment again until resolved.'}
  finally{amount.readOnly=false;if(discount)discount.readOnly=false}
 },3000);
 ledgerAutoDraft=draft;
}
document.addEventListener('input',e=>{
 const input=e.target,f=input?.form;
 if(!f?.matches?.('[data-ledger-payment]')||!ledgerAutoEnabled()||!['amount','discount'].includes(input.name))return;
 if(input.name==='amount'||ledgerAutoDraft?.form===f||ledgerAutoPositive(f))ledgerAutoArm(f);
 else{const adjustment=f.querySelector('[data-ledger-adjust]');if(adjustment)adjustment.hidden=false;}
},true);
document.addEventListener('click',e=>{
 const button=e.target?.closest?.('[data-ledger-auto-cancel]');if(!button)return;
 const f=button.form;if(!f||!ledgerAutoEnabled())return;e.preventDefault();e.stopImmediatePropagation();ledgerAutoClear(f,true);
},true);
function ledgerAutoShowReceipt(session,account,month){
 if(!ledgerAutoEnabled()||tab!==12||ledgerPending)return;
 const x=current(),{p,row}=ledgerSelected(x);
 if(x?.id!==session||p?.number!==account||row?.monthKey!==month)return;
 document.querySelector('.advance-receipt')?.scrollIntoView({block:'start',behavior:'smooth'});
}

function ledgerPaymentForm(x,p,row){''')
autosave_replace('<button type="submit" class="primary">Save</button></div><div class="error" role="alert"></div></form>', ''''+(ledgerAutoEnabled()?'<button type="submit" class="primary" data-ledger-adjust hidden>Apply adjustment</button><button type="button" data-ledger-auto-cancel hidden>Cancel</button>':'<button type="submit" class="primary">Save</button>')+'</div>'+(ledgerAutoEnabled()?'<small role="status" aria-live="polite" data-ledger-auto-status>Enter a positive amount to save automatically after 3 seconds.</small>':'')+'<div class="error" role="alert"></div></form>''')
autosave_replace('async function ledgerSubmitPayment(form){','async function ledgerSubmitPayment(form,automatic=false){')
autosave_replace("if(!confirm((amount<0?", "if(!(automatic&&ledgerAutoEnabled()&&amount>0)&&!confirm((amount<0?")
autosave_replace("ledgerPending=null;render();toast('Fee and discount saved · '+p.number);","ledgerPending=null;render();toast('Fee and discount saved · '+p.number);if(automatic)ledgerAutoShowReceipt(x.id,p.number,row.monthKey);")
autosave_replace("e.preventDefault();e.stopImmediatePropagation();const btn=f.querySelector('button[type=submit]');","e.preventDefault();e.stopImmediatePropagation();if(ledgerAutoEnabled()&&ledgerAutoPositive(f)){ledgerAutoArm(f);return;}const btn=f.querySelector('button[type=submit]');")
p.write_text(s)

# Hidden adjustment/cancel controls must stay hidden even when button styles use display.
p=Path('compact.css');p.write_text(p.read_text()+'\n.advance-fee-payment-inline [hidden]{display:none!important}\n')
