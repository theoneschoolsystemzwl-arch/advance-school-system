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
