const unifiedStaffRoles=['Owner','Admin','Teacher','Employee'];
const unifiedStaffTab=role=>({Owner:43,Admin:17,Teacher:18,Employee:19,Visitor:20})[role];
let unifiedStaffRegistration={role:'',existing:null,source:null},unifiedStaffIds={O1:'EMP1'};
function unifiedStaffId(id){return unifiedStaffIds[id]||data().records[id]?.employeeId||''}
function unifiedStaffLabel(r){return [unifiedStaffId(r.id),r.id,r.name].filter(Boolean).join(' · ')}
function unifiedStaffOwnerSource(){const p=S.school||{};return {id:'O1',role:'Owner',name:p.owner||'',email:p.email||'',phone:p.phone||'',qualification:p.qualification||'',designation:p.designation||'Owner',dob:p.birthDate||'',joiningDate:p.joiningDate||'',photo:p.photo||''}}
function unifiedStaffOwnerRecord(){const r=data().records.O1;return r?{...r,...Object.fromEntries(Object.entries(unifiedStaffOwnerSource()).filter(([k,v])=>v!==''||['id','role'].includes(k)))}:null}
function unifiedStaffSeed(){return Object.values(data().records).filter(r=>unifiedStaffRoles.includes(r.role)).map(r=>({id:r.id,createdAt:r.createdAt||''}))}
function unifiedStaffUsed(){return [...Object.keys(data().records),...(S.users||[]).map(r=>r.id)]}
async function unifiedStaffAllocate(role,id){const result=await BOOT.advanceStaffIdentity(unifiedStaffSeed(),unifiedStaffUsed(),role,id);unifiedStaffIds=result.next.ids;return result}
function unifiedStaffApplyIds(map){for(const [id,emp] of Object.entries(map))if(data().records[id])data().records[id].employeeId=emp}
function unifiedStaffPreview(role){
 if(role==='Owner')return 'EMP1 · O1';
 const records=Object.values(data().records).filter(r=>unifiedStaffRoles.includes(r.role)&&r.id!=='O1');
 const ids=records.map(r=>unifiedStaffId(r.id)).filter(id=>/^EMP[0-9]+$/.test(id));
 const next=Math.max(1,...ids.map(id=>Number(id.slice(3))))+1+records.length-ids.length;
 return 'EMP'+next+' · '+serial(role)+' (assigned on Save)';
}
function unifiedStaffStartRole(){return owner()&&!data().records.O1?'Owner':'Employee'}
function unifiedStaffCanEdit(role){return (owner()||advanceFullAdmin())&&!!(role==='Owner'?owner():editor(unifiedStaffTab(role)))}
function unifiedStaffCommonControls(f,r,role){
 const p=E('fieldset');p.className='teacher-agreement-fields';p.append(E('legend',role+' Agreement'));
 const extra=teacherExtraFields.filter(([k])=>role!=='Employee'||!['gradeClass','qualificationLevel'].includes(k));
 for(const [k,label,t] of extra){
  if(Array.isArray(t)){const l=E('label',label),s=E('select');s.name=k;for(const v of (k==='employmentCategory'&&role!=='Teacher'?['Management','Administration','Support Staff','Other']:t)){const o=E('option',v);o.value=v;s.append(o)}if(r?.[k])s.value=r[k];l.append(s);p.append(l)}
  else input(p,label,k,t,false,r?.[k]||'');
 }
 const effective=input(p,'Salary effective month','payRuleEffectiveMonth','month',true,r?.payRuleEffectiveMonth||String(r?.joiningDate||today()).slice(0,7));
 f.append(p);return {p,values(fd){const result=Object.fromEntries(extra.map(([k])=>[k,String(fd.get(k)||'')]));result.payRuleEffectiveMonth=effective.value;if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(result.payRuleEffectiveMonth))throw Error('Select salary effective month.');if(result.agreementStart&&result.agreementEnd&&result.agreementStart>result.agreementEnd)throw Error('Agreement end precedes start.');return result}};
}
function unifiedStaffFormAuthorities(f,role,r){
 const section=E('section');section.className='panel';section.append(E('h3','Role & Authority'));
 if(role==='Admin'){section.append(E('p','Automatic operational Admin authority. The actual Owner can grant or revoke Full Owner Authority and Role Authority after account activation.'));if(r&&owner()){if(r.pendingAuthority?.role||r.pendingAuthority?.fullOwner)section.append(E('p','Requested access at registration: '+[r.pendingAuthority.role?'Role Authority':'',r.pendingAuthority.fullOwner?'Full Owner Authority':''].filter(Boolean).join(', ')+'. Apply after account activation.'));void authoritySettings(r.id,section)}
 else if(owner()){
  for(const [key,label] of [['requestedRoleAuthority','Role Authority'],['requestedFullOwnerAuthority','Full Owner Authority']]){const row=E('label'),check=E('input');check.type='checkbox';check.name=key;row.append(check,E('span',label+' (after account activation)'));section.append(row)}
 }}
 else if(role==='Teacher'){section.append(E('p','Teacher permissions are managed here after the agreement is saved.'));if(r)section.append(B('Edit Teacher Authority',()=>permissions(r.id)));
 else if(owner()){for(const [key,label] of advancePermissionRows(false)){
  const row=E('label'),check=E('input');check.type='checkbox';check.name='teacherGrant-'+key;check.value='write';row.append(check,E('span',label+' · Read & Edit'));section.append(row)
 }
 const dashboard=E('label'),check=E('input');check.type='checkbox';check.name='teacherGrant-25';check.value='read';dashboard.append(check,E('span','Dashboard Authority · View'));section.append(dashboard);
 }}
 else if(role==='Owner')section.append(E('p','Existing Owner login and authority remain unchanged.'));
 else section.append(E('p','Worker employment record — no Admin or Teacher authority.'));
 f.append(section);return section;
}
function unifiedStaffAgreementHistory(previous,entry){
 if(entry.role==='Teacher')return previous?.agreementHistory;
 const history=[...(previous?.agreementHistory||[])];const snapshot=r=>({month:r.payRuleEffectiveMonth||String(r.joiningDate||today()).slice(0,7),salary:r.salary||'',terms:r.terms||'',appointmentType:r.appointmentTypeLabel||'',agreementStart:r.agreementStart||'',agreementEnd:r.agreementEnd||''});
 if(previous&&!history.length)history.push(snapshot(previous));
 const next=snapshot(entry);const i=history.findIndex(x=>x.month===next.month);
 if(i>=0)history[i]=next;else history.push(next);
 return history.sort((a,b)=>a.month.localeCompare(b.month));
}
function unifiedStaffOwnerPanel(box,r){
 if(!r){box.append(E('p','Register your existing Owner profile as EMP1.'),B('+ Owner Agreement',()=>agreement('Owner')));return}
 box.append(E('h3',unifiedStaffLabel(r)),E('p','Linked to the existing Owner profile and login.'),B('Edit agreement',()=>agreement('Owner','O1')),B('View Profile',()=>profileView('O1')),B('Attendance record',()=>attendance('O1')));
}

function unifiedStaffRosterPanel(box,role,selected=''){
 const records=Object.values(data().records).filter(r=>r.role===role&&r.status!=='Deleted').sort((a,b)=>Number((unifiedStaffId(a.id)||'EMP999999999').slice(3))-Number((unifiedStaffId(b.id)||'EMP999999999').slice(3))||a.id.localeCompare(b.id,undefined,{numeric:true}));
 if(role==='Owner'&&!records.length){box.append(E('p','Register your existing Owner profile as EMP1.'),B('+ Owner Agreement',()=>agreement('Owner')));return}
 if(!records.length){box.append(E('p','No '+(role==='Employee'?'Worker':role)+' agreements yet.'));return}
 const grid=E('div');grid.className='emp-roster';
 for(const raw of records){const r=raw.id==='O1'?unifiedStaffOwnerRecord()||raw:raw,b=B('',()=>profileView(r.id));b.className='emp-card';b.setAttribute('aria-pressed',String(selected===r.id));
  if(/^data:image\/(jpeg|png|webp);base64,/.test(r.photo||'')||/^\/school-gallery\/[\w.-]+\.jpg$/.test(r.photo||'')){const img=E('img');img.src=r.photo;img.alt='';b.append(img)}else{const initial=E('span',r.name?.slice(0,1)||'?');initial.className='emp-fallback';b.append(initial)}
  b.append(E('strong',unifiedStaffId(r.id)||r.id),E('small',r.name||r.id),E('small',r.id));grid.append(b)
 }
 box.append(grid);
}
