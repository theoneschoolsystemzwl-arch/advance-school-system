function advancePackageControls(f,prior,role){
 const section=E('section');section.className='toss-agreement-card advance-package-card';
 section.append(E('h3','C · Payroll Package'));
 const choices=E('div');choices.className='advance-package-options';
 const administrator=E('input');administrator.type='checkbox';administrator.name='payAdministrator';administrator.checked=!!prior?.payAdministrator||!!prior?.pendingAuthority?.fullOwner;
 const adminLabel=E('label');adminLabel.append(administrator,E('span','Administrator (pay classification)'));adminLabel.hidden=role!=='Admin';
 section.append(adminLabel,choices);
 let value=prior?.payPackage||advanceDefaultPayPackage(role,administrator.checked),manual=!!prior?.payPackage;
 const descriptions={silver:'Daily policy · non-Sunday pay · perfect-week Sunday incentive',gold:'Daily policy · Sunday + extra-time annual incentive · separate monthly overtime',platinum:'Fixed pay · Sunday + extra-time annual incentive · statutory overtime where applicable'};
 const refresh=()=>{for(const i of choices.querySelectorAll('input'))i.checked=i.value===value;};
 for(const p of ['silver','gold','platinum']){const l=E('label');l.className='advance-package-option';l.dataset.package=p;const check=E('input');check.type='radio';check.name='payPackageChoice';check.value=p;const detail=E('span');detail.append(E('strong',advancePayPackageNames[p]),E('small',descriptions[p]));l.append(check,detail);choices.append(l);check.addEventListener('change',()=>{value=p;manual=true;refresh()})}
 administrator.addEventListener('change',()=>{value=advanceDefaultPayPackage(role,administrator.checked);manual=false;refresh()});
 refresh();f.append(section);
 return {section,get value(){return value},get administrator(){return administrator.checked},setAdministrator(v){administrator.checked=v;if(!manual)value=advanceDefaultPayPackage(role,v);refresh()}};
}
function advanceAgreementRepeater(parent,title,name,columns,existing){
 const sec=E('section');sec.className='toss-agreement-card advance-agreement-repeat';sec.append(E('h3',title));
 const rows=E('div');sec.append(rows);
 function add(value={}){
  if(rows.children.length>=50){toast('Maximum 50 rows per section.');return}
  const row=E('div');row.className='advance-agreement-row';
  for(const [key,label,type] of columns){if(Array.isArray(type)){const l=E('label',label),sel=E('select');sel.dataset.rowKey=key;for(const v of type){const o=E('option',v);o.value=v;sel.append(o)}sel.value=type.includes(value[key])?value[key]:type[0];l.append(sel);row.append(l)}else{const i=input(row,label,'',type,false,value[key]||'');i.removeAttribute('name');i.dataset.rowKey=key}}
  row.append(B('Remove row',()=>row.remove()));rows.append(row);
 }
 for(const r of (existing||[]).slice(0,50))add(r);
 sec.append(B('+ Add new',()=>add()));parent.append(sec);
 return ()=>[...rows.children].map(row=>Object.fromEntries([...row.querySelectorAll('[data-row-key]')].map(i=>[i.dataset.rowKey,i.value.trim()]))).filter(r=>columns.some(([key,,type])=>!Array.isArray(type)&&r[key]));
}
function advanceAgreementDetails(f,prior,role){
 const personal=E('section');personal.className='toss-agreement-card advance-agreement-row';personal.append(E('h3','A · Personal & family'));
 const values=[['motherName','Mother name','text'],['familyFatherPhone','Father phone','tel'],['brotherCount','Brothers','number'],['sisterCount','Sisters','number'],['marriageDate','Expected / actual marriage date','date']];
 for(const [key,label,type] of values)input(personal,label,key,type,false,prior?.[key]||'');
 f.append(personal);
 const bank=E('section');bank.className='toss-agreement-card advance-agreement-row';bank.append(E('h3','Bank / payment account (confidential)'));input(bank,'Bank or wallet service','bankName','text',false,prior?.bankName||'');input(bank,'Account number','accountNumber','text',false,prior?.accountNumber||'');if(role!=='Teacher')f.append(bank);
 const siblings=advanceAgreementRepeater(f,'Family members','siblings',[['name','Name','text'],['relation','Relation',['Brother','Sister']],['qualification','Qualification','text']],prior?.siblings);
 const education=role==='Teacher'?()=>prior?.education||[]:advanceAgreementRepeater(f,'B1 · Qualifications','education',[['year','Year','number'],['degree','Degree / qualification','text'],['grade','Grade','text'],['total','Total marks','number'],['obtained','Obtained marks','number'],['status','Status',['Passed / Clear','In progress','Unclear / Failed']]],prior?.education);
 const experience=role==='Teacher'?()=>prior?.experienceHistory||[]:advanceAgreementRepeater(f,'B2 · Employment experience','experienceHistory',[['year','Year','number'],['school','School','text'],['joining','Joining date','date'],['leaving','Leaving date','date'],['role','Designation','text'],['reason','Reason for leaving','text'],['salary','Previous salary','number'],['minutes','Total work minutes','number']],prior?.experienceHistory);
 return fd=>({...Object.fromEntries(values.map(([k])=>[k,String(fd.get(k)||'')])),siblings:siblings(),education:education(),experienceHistory:experience(),bankName:role==='Teacher'?String(prior?.bankName||''):String(fd.get('bankName')||''),accountNumber:role==='Teacher'?String(prior?.accountNumber||''):String(fd.get('accountNumber')||'')});
}
function advanceAppointmentControls(f,prior,role){
 const sec=E('section');sec.className='toss-agreement-card';
 sec.append(E('h3','D · Appointment & status'));
 const type=E('select');type.name='appointmentDuty';
 for(const v of ['Teacher','Coordinator']){const o=E('option',v);o.value=v;type.append(o)}type.value=prior?.appointmentDuty||'Teacher';
 const l=E('label','Appointment');l.append(type);l.hidden=role!=='Teacher';sec.append(l);
 const classList=E('div');classList.className='advance-agreement-row';
 for(const c of (current()?.classes||[]).filter(c=>c.active!==false)){const label=E('label'),check=E('input');check.type='checkbox';check.name='assignedClass';check.value=c.id;check.checked=(prior?.assignedClasses||[]).includes(c.id);label.append(check,E('span',c.name));classList.append(label)}
 sec.append(classList);classList.hidden=role!=='Teacher'||type.value!=='Teacher';type.onchange=()=>classList.hidden=role!=='Teacher'||type.value!=='Teacher';
 if(role==='Teacher'){
 const grants=E('div');grants.className='advance-agreement-row';
 for(const [key,label] of [['diary','Diary'],['exams','Term exams'],['friday','Friday tests'],['studentAttendance','Student attendance'],['selfAttendance','Own attendance'],['syllabus','Syllabus'],['books','Books'],['calendar','Calendar'],['feesRead','Fee clearance · read only']]){
 const row=E('label'),check=E('input');check.type='checkbox';check.name='appointmentAccess';check.value=key;check.checked=(prior?.requestedModuleAccess||[]).includes(key);row.append(check,E('span',label));grants.append(row)}
 grants.hidden=type.value!=='Coordinator';const original=type.onchange;type.onchange=()=>{original();grants.hidden=type.value!=='Coordinator'};
 sec.append(grants,E('small','Class and module permissions are saved as a proposal. Restricted class access requires server-side authorization; existing role permissions are not expanded.'))}

 const status=E('select');status.name='employmentStatus';for(const v of ['Active','Leave']){const o=E('option',v);o.value=v;status.append(o)}status.value=prior?.employmentStatus||(prior?.leavingDate?'Leave':'Active');const sl=E('label','Employment status');sl.append(status);sec.append(sl);
 f.append(sec);return fd=>({appointmentDuty:role==='Teacher'?type.value:'',assignedClasses:role==='Teacher'&&type.value==='Teacher'?fd.getAll('assignedClass'):[],requestedModuleAccess:role==='Teacher'&&type.value==='Coordinator'?fd.getAll('appointmentAccess'):[],employmentStatus:status.value});
}

function advancePrivateAgreementDetails(f,id,role){
 const host=E('section');host.className='advance-appointment-host';host.append(E('p','Loading confidential agreement details…'));f.append(host);
 let get=null,prior={},failure=null;
 const pending=(id?BOOT.advanceEmploymentPrivateRead(id,'agreement'):Promise.resolve({})).then(v=>{prior=v;host.replaceChildren();get=advanceAgreementDetails(host,v.details||{},role)}).catch(e=>{failure=e;host.replaceChildren(E('p','Private agreement unavailable · '+e.message))});
 const prepare=async fd=>{await pending;if(failure||!get)throw Error('Unable to load confidential agreement.');return {expected:prior.revision||0,details:get(new FormData(f))}};prepare.host=host;return prepare;
}
