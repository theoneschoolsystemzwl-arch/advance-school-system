"""Final build patch against reviewed release 177. Fail if anchors drift."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
def change(p,old,new):
    n=p.count(old)
    if n!=1: raise SystemExit(f'Expected one anchor, got {n}: {old[:120]}')
    return p.replace(old,new,1)
def edit(name,fn):
    f=root/name
    f.write_text(fn(f.read_text()))
def visitor(p):
    p=change(p,"top.className='panel av-profile'","top.className='panel av-profile toss-visitor-header'")
    p=change(p,"nav.className='applicant-nav av-dashboard-tabs';const body=E('section');box.append(nav,body)","nav.className='applicant-nav av-dashboard-tabs';const body=E('section');body.className='toss-visitor-content';box.append(nav,body)")
    p=change(p,"nav.append(avButton('Submit Application',open),B('About School',school),B('Messages',()=>{body.replaceChildren();return avChat(body,f,db,id,false)}),B(p.photo?'Change picture':'Add picture',photo),B('Change password',change));",
    """const docs=async()=>{body.replaceChildren(E('h3','My documents'),E('p','Private files associated with your application.'));const snapshot=await f.db.getDocFromServer(avForm(f,db,id,kind));const files=snapshot.exists()?snapshot.data().documents||[]:[];if(!files.length)body.append(E('p','No documents saved yet.'));await avDocuments(body,f,db,id,files);body.append(avButton('Open application / update documents',open))};
 nav.append(avButton('Application · submit / revise',open),avButton('My documents',docs),B('About School',school),B('Messages',()=>{body.replaceChildren();return avChat(body,f,db,id,false)}),B(p.photo?'Change picture':'Add picture',photo),B('Change password',change));""")
    p=change(p,"area.append(E('p',(r.sender==='school'?'School':'Applicant')+': '+r.text))","const bubble=E('p',(r.sender==='school'?'School':'Applicant')+': '+r.text);bubble.className='toss-chat-bubble '+(r.sender==='school'?'toss-chat-school':'toss-chat-member');area.append(bubble)")
    return p
def admission(p):
    p=change(p,"function editPerson(k,title,p){","function editPerson(k,title,p,actions='',before=''){")
    start=p.index("function editPerson("); end=p.index("function editChild(",start); segment=p[start:end]
    segment=change(segment,"esc(title)+'</h3><div class=\"ad-grid\">'+parentFields.map","esc(title)+'</h3>'+before+'<div class=\"ad-grid\">'+parentFields.map")
    p=p[:start]+segment+p[end:]
    p=change(p,"pic(p.photo,'Current Photo'))+'</div></section>'}\nfunction editChild","pic(p.photo,'Current Photo'))+'</div>'+actions+'</section>'}\nfunction editChild")
    p=change(p,"function editChild(x,e,i){","function editChild(x,e,i,actions=''){")
    p=change(p,"String(e.feeReferences[n]/100))).join('')+'</div></section></section>'}","String(e.feeReferences[n]/100))).join('')+'</div></section>'+actions+'</section>'}")
    p=change(p,"+ac('ad-save-date','Save Admission Date','data-id=\"'+esc(a)+'\"','primary')","")
    p=change(p,"+'</div></section>'+'<div class=\"ad-person-actions\">'+individualSaveButton(a,'father',a+'-F')+'</div>'+editPerson('father','Father Information',p.father||{name:p.name})+'<div class=\"ad-person-actions\">'+individualSaveButton(a,'mother',a+'-M')+'</div>'+editPerson('mother','Mother Information',p.mother)+'<div id=\"ad-children\">'+kids.map((e,i)=>'<div class=\"ad-person-actions\">'+individualSaveButton(a,'student',e.ad,i+1)+'</div>'+editChild(x,e,i+1)).join('')",
    """+'</div>'+recordSave(ac('ad-save-date','Save Parent Account '+a,'data-id="'+esc(a)+'"','primary'))+'</section>'+editPerson('father','Father Information',p.father||{name:p.name},recordSave(individualSaveButton(a,'father',a+'-F')))+editPerson('mother','Mother Information',p.mother,recordSave(individualSaveButton(a,'mother',a+'-M')))+'<div id="ad-children">'+kids.map((e,i)=>editChild(x,e,i+1,recordSave(individualSaveButton(a,'student',e.ad,i+1)))).join('')""")
    p=change(p,"'<button class=\"primary\" type=\"submit\">Save Changes</button>'","'<button class=\"primary\" type=\"submit\" data-new-student-save formnovalidate hidden>Save New Students</button>'")
    p=change(p,"function individualSaveButton(a,kind,id,i=0){return ac('ad-save-person','Save '+(kind==='student'?'Student':kind==='father'?'Father':'Mother'),","function recordSave(html){return '<div class=\"ad-person-actions toss-record-save\">'+html+'</div>'}\nfunction individualSaveButton(a,kind,id,i=0){return ac('ad-save-person','Save '+(kind==='student'?'Student':kind==='father'?'Father':'Mother')+' · '+id,")
    p=change(p,"body=person.kind==='student'?editChild(x,x.familyEnrollments[person.id],1):af('admission','Admission Date','date',m.admissionDate||p.admissionDate,'required')+editPerson(person.kind,person.kind==='father'?'Father Information':'Mother Information',p[person.kind]||{});",
    """actions=recordSave(individualSaveButton(a,person.kind,person.id,1)+ac('ad-cancel-person','Cancel Edit')),body=person.kind==='student'?editChild(x,x.familyEnrollments[person.id],1,actions):editPerson(person.kind,person.kind==='father'?'Father Information':'Mother Information',p[person.kind]||{},actions);""")
    p=change(p,"'\"><div class=\"ad-person-actions\">'+individualSaveButton(a,person.kind,person.id,1)+ac('ad-cancel-person','Cancel Edit')+'</div>'+body","'\">'+body")
    p=change(p,"const {nextM,nextMaster}=admissionParentDatePatch(x,a,date);","""const {nextM,nextMaster}=admissionParentDatePatch(x,a,date);
 const d=new FormData(form),v=k=>String(d.get(k)||'').trim(),status=v('parentStatus');
 if(!['Active','Leave'].includes(status))throw Error('Choose valid parent status.');
 const fields={guardianName:v('guardian'),livingCity:v('city'),visitorName:v('visitorName'),visitorPhone:v('visitorPhone'),visitorRelation:v('visitorRelation')};
 Object.assign(nextM,{status,profile:{...nextM.profile,...fields}});
 if(!A.sessions.some(q=>q.id!==x.id&&q.start>x.start&&q.familyAccounts?.[a]))Object.assign(nextMaster,fields);""")
    # Never mutate the registry object in-place for a historical record.
    p=change(p,"toast('Admission Date saved · '+a+' · '+date)","toast('Parent Account saved · '+a+' · '+date)")
    p=change(p,"if(d.has('admission'))({nextM,nextMaster}=admissionParentDatePatch(x,a,v('admission'),kind==='student'?id:'',kind==='student'?v('date_'+i):''));","// Parent account date is written only by its own Save button.")
    p=change(p,"f.querySelector('#ad-children').insertAdjacentHTML('beforeend',childBlock(x,admissionCounter));updateRollPreview(f);","f.querySelector('#ad-children').insertAdjacentHTML('beforeend',childBlock(x,admissionCounter));const addSave=f.querySelector('[data-new-student-save]');if(addSave)addSave.hidden=false;updateRollPreview(f);")
    p=change(p,"b.closest('[data-child]').remove();updateRollPreview(f);","b.closest('[data-child]').remove();const addSave=f.querySelector('[data-new-student-save]');if(addSave)addSave.hidden=f.querySelectorAll('[data-child]').length<=Object.values(x.familyEnrollments).filter(e=>e.account===f.dataset.editAccount).length;updateRollPreview(f);")
    p=change(p,"function readAdForm(form){","function readAdForm(form,newOnly=false){")
    p=change(p,"admissionDate=v('admission');if(!validISO(admissionDate)","admissionDate=newOnly&&edit?(x.familyAccounts[account].admissionDate||registry.parents[account].admissionDate):v('admission');if(!validISO(admissionDate)")
    p=change(p,"if(!v('father_name'))throw Error('Father name is required.');","if(!newOnly&&!v('father_name'))throw Error('Father name is required.');")
    p=change(p,"for(let i of ids){let old=edit?.children[i-1],id=old?old.ad:","for(let i of ids){let old=edit?.children[i-1];if(newOnly&&old)continue;let id=old?old.ad:")
    p=change(p,"if(p.dob&&(!validISO(p.dob)||p.dob>today()))throw Error('Invalid parent birth date.');","if(!newOnly&&p.dob&&(!validISO(p.dob)||p.dob>today()))throw Error('Invalid parent birth date.');")
    p=change(p,"let z=readAdForm(form),x=z.x;if(!z.edit)throw Error('No existing admission selected.');","let z=readAdForm(form,true),x=z.x;if(!z.edit||!z.children.length)throw Error('Use each existing record’s Save button or add a new student.');")
    p=change(p,"photos={};for(let k of ['father','mother'])photos[k]=await photoValue(z.d.get(k+'_photo'));","photos={};")
    p=change(p,"z=readAdForm(form);if(snapshot()!==baseline","z=readAdForm(form,true);if(snapshot()!==baseline")
    start=p.index(" let parent={...p,...z.profile,number:a")
    end=p.index(" for(let child of z.children)",start)
    p=p[:start]+" // Do not write parent, father, mother or already-enrolled children when adding new students.\n"+p[end:]
    p=change(p,"toast('Admission updated · '+a)","toast('New students saved · '+a)")
    return p
def startup(p):
    p=change(p,'<div class="startup-connection-track" role="progressbar" aria-label="Connecting to school"><span></span></div>','<div class="startup-connection-track toss-scanner" role="progressbar" aria-label="Connecting to school">'+''.join(f'<i style="--i:{i}"></i>' for i in range(12))+'</div>')
    old='<button type="button" onclick="location.reload()">Restart / دوبارہ کوشش</button>'
    p=change(p,old,'')
    p=change(p,'</div></footer></main></div><dialog id="dialog">','</div></footer>'+old+'</main></div><dialog id="dialog">')
    return p
def developer(p):
    p=change(p,"tr('1. Prepare backup','1۔ بیک اپ تیار کریں')","tr('Download encrypted backup','محفوظ بیک اپ ڈاؤن لوڈ کریں')")
    p=change(p,"backupDownload(blob,record,'TOSS',link);pw.value=repeat.value='';","backupDownload(blob,record,'TOSS',link);link.click();pw.value=repeat.value='';")
    p=change(p,"tr('Backup ready. Tap Save backup file to download it.','بیک اپ تیار ہے۔ فائل ڈاؤن لوڈ کرنے کے لیے Save backup file دبائیں۔')","tr('Backup prepared. If download did not start, tap Save backup file.','بیک اپ تیار ہے۔ اگر ڈاؤن لوڈ نہ ہو تو Save backup file دبائیں۔')")
    p=change(p,"const tossPlans={",'''const tossPackages={silver:{label:'Silver',monthly:2500,tabs:['Session','Admission','Fees','Attendance']},gold:{label:'Gold',monthly:5000,tabs:['Session','Admission','Fees','Attendance','Staff','Examination','Syllabus']},platinum:{label:'Platinum',monthly:10000,tabs:['Session','Admission','Fees','Attendance','Staff','Examination','Syllabus','Pay','Reports','School Shop']}};
const tossPlans={''')
    p=change(p,"const label=tag('label','Activation plan'),plan=tag('select');",'''const ownerName=field('Customer owner name','text',r.ownerName||'');
  const packageLabel=tag('label','Package (contract configuration)'),packageSelect=tag('select');
  const none=tag('option','Existing custom contract');none.value='';packageSelect.append(none);
  for(const [key,tier] of Object.entries(tossPackages)){const o=tag('option',tier.label+' · PKR '+tier.monthly+'/month');o.value=key;packageSelect.append(o)}packageSelect.value=r.package||'';packageLabel.append(packageSelect);form.append(packageLabel);
  const packageNote=tag('p','Package tabs are a requested access configuration. Existing school access remains unchanged until secure per-school enforcement is released.');form.append(packageNote);
  const checks=tag('div');checks.className='toss-package-tabs';const modules=[...new Set(Object.values(tossPackages).flatMap(t=>t.tabs))],controls={};for(const name of modules){const l=tag('label',name),c=tag('input');c.type='checkbox';c.checked=(r.enabledTabs||[]).includes(name);controls[name]=c;l.prepend(c);checks.append(l)}form.append(checks);
  const enforcePackageControls=()=>{const t=tossPackages[packageSelect.value];for(const m of modules){controls[m].disabled=!!t&&!t.tabs.includes(m);if(controls[m].disabled)controls[m].checked=false}};
  enforcePackageControls();
  packageSelect.onchange=()=>{const t=tossPackages[packageSelect.value];if(t){for(const m of modules)controls[m].checked=t.tabs.includes(m);if(!r.payments.length&&plan.value==='monthly')amount.value=t.monthly;}enforcePackageControls()};
  const label=tag('label','Activation plan'),plan=tag('select');''')
    p=change(p,"ownerEmail:email.value.trim().slice(0,254),start:start.value","ownerEmail:email.value.trim().slice(0,254),ownerName:ownerName.value.trim().slice(0,100),package:packageSelect.value,enabledTabs:modules.filter(m=>controls[m].checked&&(!tossPackages[packageSelect.value]||tossPackages[packageSelect.value].tabs.includes(m))),start:start.value")
    return p
edit('employee.js',visitor)
edit('academic.js',admission)
edit('index.html',startup)
edit('developer-release.js',developer)
with (root/'compact.css').open('a') as f:f.write((Path(__file__).parent/'experience.css').read_text())
