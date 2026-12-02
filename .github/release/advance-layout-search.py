from pathlib import Path
def edit(file, pairs):
    p=Path(file); s=p.read_text()
    for old,new in pairs:
        assert s.count(old)==1, (file,old[:180],s.count(old))
        s=s.replace(old,new,1)
    p.write_text(s)
edit('language.js',[
("document.documentElement.dir=ur?'rtl':'ltr'","document.documentElement.dir='ltr'"),
("Object.assign(dict,{\"Help About Setting\":\"ترتیبات کی ہیلپ\"});","Object.assign(dict,{\"Help About Setting\":\"ترتیبات کی ہیلپ\",\"Search Fees\":\"فیس تلاش کریں\",\"Search Teacher\":\"استاد تلاش کریں\",\"Search Visitors\":\"وزیٹر تلاش کریں\",\"Search ID, Name or Phone\":\"آئی ڈی، نام یا فون\",\"Search AC, Student or Phone\":\"اکاؤنٹ، طالب علم یا فون\"});")
])
edit('app.js',[
("(owner()&&globalFamilySearch&&(group===0||group===1)?globalFamilySearch():'')","(owner()&&globalFamilySearch&&(group===0||group===1)?globalFamilySearch():owner()&&group>=2&&group<=4?advanceModuleSearchForm(group):'')"),
("function advanceDisplayTab(n){","function advanceModuleSearchForm(g){const title=['','','Search Fees','Search Teacher','Search Visitors'][g],hint=g===2?'Search AC, Student or Phone':'Search ID, Name or Phone';return '<form class=\"family-global-search advance-specific-search\" data-advance-module-search=\"'+g+'\"><label>'+esc(title)+'<input type=\"search\" name=\"query\" dir=\"auto\" placeholder=\"'+esc(hint)+'\" aria-label=\"'+esc(title)+'\" required></label><button class=\"primary\" type=\"submit\">Search</button><div class=\"error\" role=\"alert\"></div></form>';} document.addEventListener('submit',async e=>{const f=e.target;if(!f?.matches?.('[data-advance-module-search]'))return;e.preventDefault();e.stopImmediatePropagation();const g=Number(f.dataset.advanceModuleSearch),q=String(new FormData(f).get('query')||'').trim(),err=f.querySelector('.error');if(!owner()||g!==group||!q)return;try{if(g===2){if(!window.AdvanceFeeHeaderSearch)throw Error('Fee search unavailable');window.AdvanceFeeHeaderSearch(q);}else{if(!window.AdvanceEmployee?.headerSearch)throw Error('Search unavailable');await window.AdvanceEmployee.headerSearch(g,q);}}catch(ex){if(err)err.textContent=ex.message||String(ex)}},true);function advanceDisplayTab(n){")
])
edit('academic.js',[
("function ledgerOpenParent(x,id){","window.AdvanceFeeHeaderSearch=function(q){if(!ledgerCanView())throw Error('Fee ledger access required');const x=current();if(!x)throw Error('Select a session first');const id=lookupAccount(q);if(id&&x.familyAccounts?.[id])return ledgerOpenParent(x,id);ledgerSearch=q;ledgerAccount='';ledgerMonthKey='';group=2;tab=12;academicContentOpen=true;render();};function ledgerOpenParent(x,id){")
])
edit('employee.js',[
("function directory(role){","let advanceStaffQuery='';function directory(role){"),
("const records=Object.values(data().records).filter(r=>r.role===role&&r.status!=='Deleted').sort(","const searchQuery=advanceStaffQuery;advanceStaffQuery='';const records=Object.values(data().records).filter(r=>r.role===role&&r.status!=='Deleted'&&(!searchQuery||[r.id,r.name,r.phone,r.email].some(v=>String(v||'').toLowerCase().includes(searchQuery)))).sort("),
("async function visitorList(){guard();","async function visitorList(query=''){guard();const matches=(r,id)=>!query||[id,r.name,r.phone,r.email,r.type].some(v=>String(v||'').toLowerCase().includes(query));"),
("for(const [id,r] of Object.entries(data().admissionRequests)){const p=E('section');","for(const [id,r] of Object.entries(data().admissionRequests)){if(!matches(r,id))continue;const p=E('section');"),
("msg.textContent=snap.size?snap.size+' request(s)':'No requests received';for(const doc of snap.docs){const r=doc.data(),row=E('section');","const matching=snap.docs.filter(doc=>matches(doc.data(),doc.id));msg.textContent=matching.length?matching.length+' request(s)':'No requests received';for(const doc of matching){const r=doc.data(),row=E('section');"),
("window.AdvanceEmployee={folder,directory,","window.AdvanceEmployee={headerSearch:async(g,q)=>{if(!owner())throw Error('Owner only');guard();q=q.trim().toLowerCase();if(g===3){if(!allowed(17))throw Error('Teacher folder access required');advanceStaffQuery=q;directory('Teacher');}else if(g===4){await visitorList(q);}},folder,directory,")
])
p=Path('language.css');s=p.read_text()
# Keep dimensions and positions; only change the typeface and text shaping.
s=s.replace('line-height:1.5;letter-spacing:0;word-break:normal;overflow-wrap:break-word','letter-spacing:0;word-break:normal;overflow-wrap:break-word')
s=s.replace('font-family:"Noto Nastaliq Urdu","Noto Naskh Arabic",serif;line-height:1.85;font-weight:600','font-family:"Noto Naskh Arabic","Noto Sans Arabic",Arial,sans-serif;font-weight:600')
s=s.replace('font-family:inherit;line-height:1.45;text-align:start','font-family:inherit;text-align:start')
s=s.replace('html[data-language="ur"] .ad-family .ad-parent{border-right:0;border-left:1px solid #c6dfd2}','')
s=s.replace('html[data-language="ur"] .top .actions{margin-left:0;margin-right:auto}','')
s=s.replace('html[data-language="ur"] .ac-table td,html[data-language="ur"] .ac-table th{text-align:right}','')
p.write_text(s)

# Staff module: keep existing record stores and access controls; use independent numbered pages.
edit('app.js',[
("GROUPS=['Settings','Admission','Fees','Teacher','Visitors']", "GROUPS=['Settings','Admission','Fees','Staff','Visitors']"),
("NAMES[15]='Employee Agreement';NAMES[16]='Employee Folder';", "NAMES[15]='Add Employee';NAMES[16]='Admin';NAMES[17]='Teacher';NAMES[18]='Employee';NAMES[19]='Visitor';"),
("tab===17&&academicContentOpen&&allowed(17)", "tab>=17&&tab<=20&&academicContentOpen&&allowed(tab)"),
("if(n===17)return allowed(17)?", "if(n>=17&&n<=20)return allowed(n)?"),
("button('employee-folder','Employee Agreement','primary')", "button('employee-folder','Add Employee','primary')"),
("if(n===17)window.AdvanceEmployee?.resetDirectory()", "if(n>=17&&n<=20)window.AdvanceEmployee?.resetDirectory()"),
("case 'employee-directory':if(owner()){ownerSettingsOpen=false;group=3;tab=17;academicContentOpen=true;render();window.AdvanceEmployee?.directory(b.dataset.role)}break;", "case 'employee-directory':if(owner()){ownerSettingsOpen=false;const role=b.dataset.role;if(role==='Parent'||role==='Student'){group=1;tab=role==='Parent'?7:8;academicContentOpen=true;render()}else{window.AdvanceEmployee?.directory(role)}}break;"),
("'Search Teacher','Search Visitors'", "'Search Staff','Search Visitors'")
])
edit('employee.js',[
("function mountShell(host){host.replaceChildren();const nav=E('div');nav.className='employee-folder-tabs';for(const role of categories){const b=B(role==='Parent'?'Parents':role,()=>directory(role));b.dataset.folder=role;nav.append(b)}host.append(nav);const body=E('div');body.id='employee-body';host.append(body)}", "const staffTabs=['Admin','Teacher','Employee','Visitor'];function mountShell(host){host.replaceChildren();const body=E('div');body.id='employee-body';host.append(body)}"),
("function mountDirectory(){const host=document.querySelector('#employee-directory-page');if(!host)return;guard();mountShell(host);if(selectedProfile&&data().records[selectedProfile])profileView(selectedProfile);else if(selectedFolder)directory(selectedFolder);else host.querySelector('#employee-body').append(E('p','Select a folder to view records.'))}", "function mountDirectory(){const host=document.querySelector('#employee-directory-page');if(!host)return;guard();mountShell(host);const role=staffTabs[tab-17];if(!role||!allowed(tab))return;if(selectedProfile&&data().records[selectedProfile]?.role===role)profileView(selectedProfile);else directory(role)}"),
("function ensureDirectory(){if(tab!==17||!academicContentOpen){const d=document.querySelector('#dialog');if(d.open)d.close();ownerSettingsOpen=false;group=3;tab=17;academicContentOpen=true;render()}}", "function ensureDirectory(){const target=17+staffTabs.indexOf(selectedFolder);if(target<17||!allowed(target))throw Error('Staff directory access required');if(tab!==target||group!==3||!academicContentOpen){const d=document.querySelector('#dialog');if(d.open)d.close();ownerSettingsOpen=false;group=3;tab=target;academicContentOpen=true;render();return true}return false}"),
("function folder(){guard();agreement('Admin')}", "function folder(){guard();agreement('Employee')}"),
("if(!categories.includes(role))return;selectedFolder=role;selectedProfile='';ensureDirectory();markFolder(role);", "if(!staffTabs.includes(role))return;selectedFolder=role;selectedProfile='';if(ensureDirectory())return;markFolder(role);"),
("const box=panel((role==='Parent'?'Parents':role)+' Folder');", "const box=panel(role);"),
("if(g===3){if(!allowed(17))throw Error('Teacher folder access required');advanceStaffQuery=q;directory('Teacher');}", "if(g===3){const active=staffTabs[tab-17];if(active==='Visitor'){if(!allowed(20))throw Error('Visitor access required');await visitorList(q);return}const role=active||staffTabs.slice(0,3).find(role=>allowed(17+staffTabs.indexOf(role))&&Object.values(data().records).some(r=>r.role===role&&r.status!=='Deleted'&&[r.id,r.name,r.phone,r.email].some(v=>String(v||'').toLowerCase().includes(q))))||staffTabs.slice(0,3).find(role=>allowed(17+staffTabs.indexOf(role)));if(!role||!allowed(17+staffTabs.indexOf(role)))throw Error('Staff directory access required');advanceStaffQuery=q;directory(role);}")
])
edit('language.js',[
("const originals=new WeakMap()", "Object.assign(dict,{'Staff':'عملہ','Search Staff':'عملہ تلاش کریں','Add Employee':'ملازم شامل کریں','21 · Add Employee':'21 · ملازم شامل کریں','22 · Admin':'22 · ایڈمن','23 · Teacher':'23 · استاد','24 · Employee':'24 · ملازم','25 · Visitor':'25 · وزیٹر'});const originals=new WeakMap()")
])


# Sixth main module: append to existing navigation, without altering existing labels.
p=Path('app.js');s=p.read_text()
anchor='function advanceDisplayTab(n){'
assert s.count(anchor)==1
s=s.replace(anchor,"if(!GROUPS.includes('Exam'))GROUPS.push('Exam');NAMES[25]='Exam';"+anchor,1)
assert s.count("['⚙','✚','₨','♙','◉'][i]")==1
s=s.replace("['⚙','✚','₨','♙','◉'][i]","['⚙','✚','₨','♙','◉','▤'][i]",1)
# Session navigation already replaces the initial tabs expression.
anchor=":group<0?'':Array.from"
assert s.count(anchor)==1
s=s.replace(anchor,":group<0||group===5?'':Array.from",1)
p.write_text(s)
p=Path('language.js');s=p.read_text();anchor='const originals=new WeakMap()'
assert s.count(anchor)==1
p.write_text(s.replace(anchor,'Object.assign(dict,{"Exam":"امتحانات"});'+anchor,1))
