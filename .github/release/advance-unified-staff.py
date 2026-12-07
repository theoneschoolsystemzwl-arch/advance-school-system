"""One employee registration entry, persistent dual IDs, common payroll routes."""
from pathlib import Path
import subprocess
HERE=Path(__file__).resolve().parent
def apply(root):
 def patch(s,a,b):
  assert s.count(a)==1,(a[:120],s.count(a))
  return s.replace(a,b,1)
 p=root/'app.js';s=p.read_text()
 s=patch(s,"function advanceStaffParent(n){return [28,29,42].includes(n)?18:[38,39].includes(n)?17:[40,41].includes(n)?19:n}","function advanceStaffParent(n){return [28,29,42].includes(n)?18:[38,39].includes(n)?17:[40,41].includes(n)?19:[46,47].includes(n)?43:n}")
 start=s.index('function advanceStaffSubnav(){');end=s.index('function advanceNumberedTab(n){',start)
 s=s[:start]+"""
function advanceStaffSubnav(){
 if(group!==3||!academicContentOpen)return '';
 const parent=advanceStaffParent(tab),role=({17:'Admin',18:'Teacher',19:'Employee',43:'Owner'})[parent];
 if(!role)return '';
 const entries=parent===18?[[42,'Teacher Attendance'],[28,'Pay Generate'],[29,'Pay Record']]:parent===17?[[38,'Pay Generate'],[39,'Pay Record']]:parent===19?[[40,'Pay Generate'],[41,'Pay Record']]:[[46,'Pay Generate'],[47,'Pay Record']];
 const item=(n,label)=>'<button type="button" data-action="tab" data-i="'+n+'" class="'+(tab===n?'active':'')+'" aria-current="'+(tab===n?'page':'false')+'">'+esc(label)+'</button>';
 return '<div class="toss-staff-subnav" aria-label="'+role+' tools">'+item(parent,role+' Directory')+entries.filter(([n])=>allowed(n)).map(([n,l])=>item(n,l)).join('')+'</div>';
}
function advanceUnifiedStaffTabs(){
 if(group!==3)return '';
 const item=(n,label)=>allowed(n)?'<button type="button" class="advance-compact-subtab '+(advanceStaffParent(tab)===n?'active':'')+'" data-action="tab" data-i="'+n+'" aria-current="'+(advanceStaffParent(tab)===n?'page':'false')+'">'+esc(label)+'</button>':'';
 return item(43,'Owner')+item(44,'Pay Generate')+item(45,'Pay Record');
}
"""+s[end:]
 s=patch(s,"function advanceNumberedTab(n){if(n===16)return '';","function advanceNumberedTab(n){if(n===16)return '<button type=\"button\" class=\"advance-compact-subtab '+(tab===16?'active':'')+'\" data-action=\"tab\" data-i=\"16\">Employee Registration</button>';")
 s=patch(s," +tabs+'</div>'+advanceStaffSubnav()"," +tabs+advanceUnifiedStaffTabs()+'</div>'+advanceStaffSubnav()")
 s=patch(s,"function allowed(n,mode='view'){","function allowed(n,mode='view'){if(n===16)return owner()||advanceFullAdmin();if(n===43)return owner();if([44,45,46,47].includes(n))return owner()||advanceFullAdmin();")
 s=patch(s,"function page(n){if([38,39,40,41].includes(n))return window.AdvanceStaffPayPage?.(n)||'';","function page(n){if([28,29,38,39,40,41,44,45,46,47].includes(n))return window.AdvanceUnifiedPayrollPage?.(n)||'';if(n===16||n===43)return allowed(n)?'<section id=\"employee-directory-page\" class=\"panel section\"></section>':'';")
 # Remove unreachable legacy routes only after keeping permission slots intact.
 s=patch(s,"if(n===16)return '<section class=\"panel\">'+button('employee-folder','Add Employee','primary')+'</section>';","")
 s=patch(s,"if(auth&&tab>=17&&tab<=20&&academicContentOpen&&allowed(tab))","if(auth&&(tab>=16&&tab<=20||tab===43)&&academicContentOpen&&allowed(tab))")
 assert s.count("if(n>=17&&n<=20)window.AdvanceEmployee?.resetDirectory()")==2
 s=s.replace("if(n>=17&&n<=20)window.AdvanceEmployee?.resetDirectory()", "if(n===16)window.AdvanceEmployee?.resetRegistration();if(n===44||n===45)window.AdvanceResetUnifiedPayroll?.(n);if(n>=17&&n<=20||n===43)window.AdvanceEmployee?.resetDirectory()")
 s=patch(s,"if(tab===16&&editor(16))window.AdvanceEmployee?.folder()","")
 # The authority controls are now accessed from Admin Agreement/profile, not Owner Settings.
 s=patch(s,":tile('role-authority','🔐','Admin Role Authority','Access controls')",":''")
 p.write_text(s)
 p=root/'employee.js';s=p.read_text()
 s=patch(s,"function agreement(role,existing=null,source=null){",(HERE/'advance-unified-staff-form.js').read_text()+"\nfunction agreement(role,existing=null,source=null,mount=false){")
 s=patch(s,"guard();if(!['Admin','Teacher','Employee'].includes(role))return;const d=data();let r=existing?d.records[existing]:null;if(existing&&(!r||r.role!==role))throw Error('Staff category mismatch');const target=17+staffTabs.indexOf(role);if(!editor(target))throw Error('Staff agreement edit access required');selectedFolder=role;selectedProfile=existing||'';ensureDirectory();const box=panel(role+' Agreement');","""guard();if(!unifiedStaffRoles.includes(role)||!unifiedStaffCanEdit(role))throw Error('Staff agreement edit access required');
 if(role==='Owner'&&data().records.O1)existing='O1';
 const d=data();let r=existing?d.records[existing]:null;if(existing&&(!r||r.role!==role))throw Error('Staff category mismatch');
 if(role==='Owner'){r=unifiedStaffOwnerRecord();source=unifiedStaffOwnerSource()}
 unifiedStaffRegistration={role,existing,source};
 if(tab!==16||group!==3||!academicContentOpen){group=3;tab=16;academicContentOpen=true;ownerSettingsOpen=false;render();return}
 const box=panel('Employee Registration / Agreement');""")
 s=patch(s,"const preview=E('h3',r?.id||serial(role));for(const kind of [role]){","const preview=E('h3',r?unifiedStaffLabel(r):unifiedStaffPreview(role));let allocation=null;for(const kind of unifiedStaffRoles){")
 s=patch(s,"radio.type='radio';radio.name='employeeRole';","radio.type='checkbox';radio.name='employeeRole';")
 s=patch(s,"radio.disabled=!!r;","radio.disabled=!!r||!unifiedStaffCanEdit(kind)||(kind==='Owner'&&!!d.records.O1);")
 s=patch(s,"radio.addEventListener('change',()=>{if(radio.checked){role=kind;preview.textContent=serial(role)}});","""radio.addEventListener('change',()=>{if(!radio.checked){radio.checked=true;return}
 const previous=role;for(const other of choices.querySelectorAll('input'))other.checked=other===radio;
 role=kind;allocation=null;unifiedStaffRegistration.role=role;
 if(previous==='Owner'||role==='Owner'){source=role==='Owner'?unifiedStaffOwnerSource():null;unifiedStaffRegistration.source=source;const src=source||{};for(const [key] of fields){const input=f.querySelector('[name="'+key+'"]');if(input)input.value=src[key]|| (key==='joiningDate'?today():'')} }
 preview.textContent=unifiedStaffPreview(role);
 });""")
 s=patch(s,"l.append(radio,E('span',kind));","l.append(radio,E('span',kind==='Employee'?'Worker':kind));")
 s=patch(s,"choices.hidden=true;f.append(choices,preview);","f.append(choices,preview);")
 s=patch(s,"let teacherControls=null,teacherSession=null;","let teacherControls=null,teacherSession=null,commonControls=null,authorityPanel=null,roleReady=false;")
 a="function categoryFields(){emailInput.required=role!=='Employee';"
 s=patch(s,a,"function categoryFields(){roleReady=false;emailInput.required=role!=='Employee';")
 s=patch(s,"else if(teacherControls){teacherControls.cleanup();teacherControls.p.remove();teacherControls=null;teacherSession=null}}","""else if(teacherControls){teacherControls.cleanup();teacherControls.p.remove();teacherControls=null;teacherSession=null}
 if(commonControls){commonControls.p.remove();commonControls=null}
 if(role!=='Teacher')commonControls=unifiedStaffCommonControls(f,r||source,role);
 authorityPanel?.remove();authorityPanel=unifiedStaffFormAuthorities(f,role,r);
 roleReady=true;
 }""")
 s=patch(s,"const selected=r?.role||role;if(!editor(17+staffTabs.indexOf(selected)))throw Error('Staff agreement edit access required');if(!['Admin','Teacher','Employee'].includes(selected))throw Error('Select an employee category');","const selected=r?.role||role;if(!roleReady||!unifiedStaffCanEdit(selected)||!unifiedStaffRoles.includes(selected))throw Error('Staff agreement edit access required');")
 s=patch(s,"const profile=Object.fromEntries(fields.map(([name])=>[name,String(fd.get(name)||'').trim()]));","const profile={...Object.fromEntries(fields.map(([name])=>[name,String(fd.get(name)||'').trim()])),...(role==='Teacher'?{}:commonControls.values(fd))};")
 s=patch(s,"const id=r?.id||serial(role);const entry={...r,...profile,id,role,photo:image||r?.photo||'',","const reserved=allocation||await unifiedStaffAllocate(role,r?.id||null);allocation=reserved;const id=reserved.id;const entry={...r,...profile,id,employeeId:reserved.employeeId,role,photo:image||r?.photo||(role==='Owner'?unifiedStaffOwnerSource().photo:'')||'',")
 s=patch(s,"let teacherChange=null;const oldRecord=d.records[id];","if(!r&&role==='Admin'&&owner())entry.pendingAuthority={role:fd.has('requestedRoleAuthority'),fullOwner:fd.has('requestedFullOwnerAuthority')};if(!r&&role==='Teacher'&&owner()){entry.permissions=Object.fromEntries([...fd.entries()].filter(([k,v])=>/^teacherGrant-[0-9]+$/.test(k)&&['read','write'].includes(v)).map(([k,v])=>[k.slice(13),v]));if(advancePermissionRows(false).every(([k])=>entry.permissions[k]==='write'))entry.permissions['11']='write'}if(role!=='Teacher')entry.agreementHistory=unifiedStaffAgreementHistory(r,entry);let teacherChange=null;const oldRecord=d.records[id];")
 s=patch(s,"d.records[id]=entry;r=entry;d.next[role]=","const priorSchool=role==='Owner'?{...S.school}:null;d.records[id]=entry;unifiedStaffApplyIds(reserved.next.ids);r=entry;if(role==='Owner'){Object.assign(S.school,{owner:entry.name,email:entry.email,phone:entry.phone,qualification:entry.qualification,designation:entry.designation,birthDate:entry.dob,joiningDate:entry.joiningDate,photo:entry.photo})}d.next[role]=")
 s=patch(s,"if(oldRecord)d.records[id]=oldRecord;else delete d.records[id];throw e","if(oldRecord)d.records[id]=oldRecord;else delete d.records[id];if(priorSchool)Object.assign(S.school,priorSchool);r=oldRecord||null;throw e")
 s=patch(s,"preview.textContent=id;selectedFolder=entry.role;selectedProfile=id;ensureDirectory();profileView(id,true);","preview.textContent=unifiedStaffLabel(entry);selectedFolder=entry.role;selectedProfile=id;unifiedStaffRegistration={role:unifiedStaffStartRole(),existing:null,source:null};ensureDirectory();profileView(id,true);")
 # Keep one entry form, distinguish the Owner role directory from ordinary staff.
 s=patch(s,"function folder(){guard();directory('Employee')}","function folder(){guard();unifiedStaffRegistration={role:unifiedStaffStartRole(),existing:null,source:null};agreement(unifiedStaffRegistration.role)}")
 s=patch(s,"const role=staffTabs[tab-17];if(!role||!allowed(tab))return;","if(tab===16){const q=unifiedStaffRegistration;return agreement(q.role||unifiedStaffStartRole(),q.existing,q.source,true)}const role=tab===43?'Owner':staffTabs[tab-17];if(!role||!allowed(tab))return;")
 s=patch(s,"const target=17+staffTabs.indexOf(selectedFolder);","const target=unifiedStaffTab(selectedFolder);")
 s=patch(s,"if(target<17||!allowed(target))","if(!target||!allowed(target))")
 s=patch(s,"if(!staffTabs.includes(role))return;","if(![...staffTabs,'Owner'].includes(role))return;")
 s=patch(s,"const box=panel(role);if(['Admin','Teacher','Employee'].includes(role))box.append(B('+ New '+role,()=>agreement(role)));","const box=panel(role==='Employee'?'Worker':role);if(role==='Owner')return unifiedStaffOwnerPanel(box,unifiedStaffOwnerRecord());")
 s=patch(s,"const name=E('strong',r.id+' · '+r.name)","const name=E('strong',unifiedStaffLabel(r))")
 s=patch(s,"const r=data().records[id];if(!r||r.status==='Deleted')throw Error('Profile not found');selectedProfile=id;","const r=id==='O1'?unifiedStaffOwnerRecord():data().records[id];if(!r||r.status==='Deleted'||id==='O1'&&!owner())throw Error('Profile not found');selectedProfile=id;")
 s=patch(s,"const box=panel(id+' · '+r.name);","const box=panel(unifiedStaffLabel(r));")
 s=patch(s,"line(box,'Account ID',r.id);line(box,'Profile status',r.status);","if(!agreementProfile&&r.role!=='Teacher')for(const [k,l] of teacherExtraFields)line(box,l,r[k]);line(box,'Employee ID',unifiedStaffId(r.id));line(box,'Account ID',r.id);line(box,'Profile status',r.status);")
 s=patch(s,"line(box,'Agreement terms',r.terms);box.append(B('Edit agreement'","line(box,'Agreement terms',r.terms);if(r.role==='Owner'){box.append(B('Edit agreement',()=>agreement('Owner','O1')),B('Attendance record',()=>attendance('O1')),B('Back to Owner',()=>directory('Owner')));return}box.append(B('Edit agreement'")
 s=patch(s,"function attendance(id){guard();const r=data().records[id],box=panel(id+' · Attendance');","function attendance(id){guard();if(id==='O1'&&!owner())throw Error('Only Owner may edit Owner attendance');const r=data().records[id],box=panel(unifiedStaffLabel(r)+' · Attendance');")
 s=patch(s,"const live=E('section');live.className='panel';live.append(E('h3','Self-recorded attendance'));","if(id==='O1'){box.append(B('Back',()=>profileView(id)));return}const live=E('section');live.className='panel';live.append(E('h3','Self-recorded attendance'));")
 s=patch(s,"async function authoritySettings(onlyId=''){", "async function authoritySettings(onlyId='',host=null){")
 s=patch(s,"const box=panel('Admin Role Authority',false);","const box=host||panel('Admin Role Authority',false);")
 s=patch(s,"window.AdvanceEmployee={headerSearch:", "window.AdvanceEmployee={resetRegistration:()=>{unifiedStaffRegistration={role:unifiedStaffStartRole(),existing:null,source:null}},headerSearch:")
 s=s.replace("[r.id,r.name,r.phone,r.email].some","[r.id,unifiedStaffId(r.id),r.name,r.phone,r.email].some")
 # Display the EMP ID on PDF/print as metadata. Original account key remains unchanged.
 s=patch(s,"['Account ID',r.id],['Category',r.role]","['Employee ID',unifiedStaffId(r.id)],['Account ID',r.id],['Category',r.role]")
 p.write_text(s)
 p=root/'academic.js';s=p.read_text()
 s=patch(s,"const staffPayRole=n=>[38,39].includes(n)?'Admin':'Employee';","const staffPayRole=n=>[46,47].includes(n)?'Owner':[38,39].includes(n)?'Admin':'Employee';")
 s=patch(s,"new RegExp('^'+(role==='Admin'?'A':'E')+'[1-9][0-9]{0,8}$').test(r.id)","(role==='Owner'?r.id==='O1':new RegExp('^'+(role==='Admin'?'A':'E')+'[1-9][0-9]{0,8}$').test(r.id))")
 s=patch(s,"if([38,39,40,41].includes(tab)&&current()?.id===x.id)render()","if([38,39,40,41,44,45,46,47].includes(tab)&&current()?.id===x.id)render()")
 s=patch(s,"history=n===39||n===41","history=n===39||n===41||n===47")
 s=patch(s,"const basic=old?old.basic/100:(t.salary||'');","const version=(t.agreementHistory||[]).filter(a=>a.month<=staffPayState.month).sort((a,b)=>b.month.localeCompare(a.month))[0];const basic=old?old.basic/100:(version?.salary??t.salary??'');")
 s=patch(s,"const n={Admin:17,Teacher:18,Employee:19}[r.role];","const n={Admin:17,Teacher:18,Employee:19,Owner:43}[r.role];")
 s=patch(s,"title:id+' · '+(r.name||id),detail:r.role", "title:[r.employeeId,id,r.name||id].filter(Boolean).join(' · '),detail:r.role")
 s=patch(s,"fields:[id,r.name,r.fatherName,r.phone,r.email]", "fields:[id,r.employeeId,r.name,r.fatherName,r.phone,r.email]")
 s=patch(s,"!staffPayAccess()||staffPayBusy||![38,40].includes(tab)","!staffPayAccess()||staffPayBusy||![38,40,46].includes(unifiedPayEffective(tab))")
 s=patch(s,"role=staffPayRole(tab)","role=staffPayRole(unifiedPayEffective(tab))")
 s=patch(s,"r.id+' · '+r.name]),t.id)","unifiedPayEmpLabel(r.id,r.name)]),t.id)")
 s=patch(s,"r.staffId+' · '+r.staffName+' · '+r.month","unifiedPayEmpLabel(r.staffId,r.staffName)+' · '+r.month")
 s=patch(s,"if([28,29].includes(tab)&&paySelection.session===x.id)render()","if(([28,29].includes(tab)&&paySelection.session===x.id)||[44,45].includes(tab)&&(current()?.id===x.id||unifiedPayRole==='Teacher'&&paySelection.session===x.id))render()")
 s=patch(s,"payButton('teacher',t.id,t.id+' · '+t.name","payButton('teacher',t.id,unifiedPayEmpLabel(t.id,t.name)")
 s=patch(s,"const prevPage=page;",(HERE/'advance-unified-staff-pay.js').read_text()+"\nconst prevPage=page;")
 p.write_text(s)
 p=root/'bootstrap.js';s=p.read_text();s=patch(s,"window.__advanceBoot={mode,initial,adminProfile,persist,flush,staffPayRead,staffPayWrite,",(HERE/'advance-unified-staff-identity.js').read_text()+"\nwindow.__advanceBoot={mode,initial,adminProfile,persist,flush,advanceStaffIdentity,staffPayRead,staffPayWrite,");p.write_text(s)
 p=root/'language.js';s=p.read_text();s=patch(s,"const originals=new WeakMap()","Object.assign(dict,{'Employee Registration':'ملازم رجسٹریشن','Employee Registration / Agreement':'ملازم رجسٹریشن اور معاہدہ','Employee ID':'ملازم آئی ڈی','Worker':'ورکر','Pay Generate':'تنخواہ بنائیں','Pay Record':'تنخواہ ریکارڈ','Owner Agreement':'مالک معاہدہ','Owner Directory':'مالک ریکارڈ','Employee Pay Record':'تمام ملازمین کی تنخواہ','Employee Pay Generate':'ملازم تنخواہ بنائیں','All Employee Pay Record':'تمام تنخواہ ریکارڈ','Role & Authority':'اختیارات'});const originals=new WeakMap()");p.write_text(s)
 p=root/'compact.css';p.write_text(p.read_text()+"""
html[data-toss-picture-master="true"][data-language] body #root#root#root#root#root .toss-compact-agreement .toss-compact-role-choice{grid-template-columns:repeat(2,minmax(0,1fr))!important}
.toss-compact-role-choice label:has(input:checked){border-color:var(--appearance-accent,#5947aa)!important;box-shadow:inset 0 0 0 1px currentColor}
""")
 for name in ('app.js','employee.js','academic.js','bootstrap.js','language.js'):subprocess.run(['node','--check',str(root/name)],check=True)
 subprocess.run(['node',str(HERE/'test-unified-staff.cjs'),str(root)],check=True)
