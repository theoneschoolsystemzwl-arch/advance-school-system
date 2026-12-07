// TOSS appointment sections. Only teachers see these controls; the login role remains Teacher.
const teacherExtraFields=[
 ['appointmentDate','Appointment date','date'],['appointmentTypeLabel','Appointment type',['New Appointment','Reappointment','Promotion / Transfer']],
 ['gender','Gender',['Male','Female','Other']],['age','Age','number'],['religion','Religion','text'],['maritalStatus','Marital status',['Single','Married','Divorced','Widowed']],['fatherPhone','Father phone','tel'],['city','City','text'],
 ['department','Department','text'],['workType','Work type',['Full Time','Part Time','Contract','Temporary']],['employmentCategory','Employment category',['Teaching Staff','Academic Coordinator','Management','Visiting Faculty']],['qualificationLevel','Qualification level','text'],['gradeClass','Teaching class / grade','text'],['payScale','Pay scale','text'],['probationPeriod','Probation',['No Probation','1 Month','3 Months','6 Months']],['reportingTo','Reporting to','text'],
 ['agreementDuration','Agreement duration',['3 Months','6 Months','1 Year','2 Years','Permanent']],['agreementType','Agreement type',['Contract','Permanent','Probation','Visiting']],['agreementStart','Agreement start','date'],['agreementEnd','Agreement end','date'],['payMode','Payment method',['Bank Transfer','Cash','Cheque']],['security','Security','text'],['leavingDate','Leave date (if applicable)','date']];
function teacherAgreementControls(f,r,session){
 const p=E('fieldset');p.className='teacher-agreement-fields';p.append(E('legend','Teacher Agreement · '+session.name));
 const join=f.querySelector('[name=joiningDate]'),isExisting=!!r?.sessionId,api=window.AdvanceTeacherAgreement;
 const savedJoin=isExisting&&r.joiningDate;
 if(savedJoin){join.value=savedJoin;join.readOnly=false;join.min=savedJoin<session.start?'':session.start;join.max=session.end}
 else{join.readOnly=false;join.min=session.start;join.max=session.end;if(!join.value||join.value<session.start||join.value>session.end)join.value=session.start}
 const initial=api.dates(session,join.value,r?.payRuleEffectiveMonth);
 const field=(name,label,type,value)=>{if(!Array.isArray(type))return input(p,label,name,type,false,value);const l=E('label',label),s=E('select');s.name=name;for(const v of type){const o=E('option',v);o.value=v;s.append(o)}s.value=type.includes(value)?value:type[0];l.append(s);p.append(l);return s};
 p.append(E('h3','Appointment, personal & employment details'));for(const [k,l,t] of teacherExtraFields)field(k,l,t,r?.[k]|| (k==='agreementStart'?initial.start:k==='agreementEnd'?session.end:k==='appointmentDate'?r?.joiningDate||today():''));
 p.append(E('h3','Agreement Pay Rule (PKR)'));
 const salary=input(p,'Fixed monthly basic salary','agreementPay','number',true,r?.agreementPay??r?.salary??'');salary.step='1';salary.max='100000000';
 const rule=field('teacherPaySystem','Teacher pay system',['day','time'],r?.teacherPaySystem||'day');rule.options[0].textContent='Silver — Attendance Day Pay';rule.options[1].textContent='Gold — Hour & Bonus Pay';
 const bonus=field('bonusPayRule','Gold Pay Rule',['basic','bonus'],r?.bonusPayRule||'basic');bonus.options[0].textContent='Gold Basic Hour Pay';bonus.options[1].textContent='Gold Bonus Time Pay';
 const overtime=field('overtimeRateMode','Overtime rate',['same','double'],r?.overtimeRateMode||'same');overtime.options[0].textContent='Same per-hour rate';overtime.options[1].textContent='Double per-hour rate';
 const effective=input(p,'Effective month','payRuleEffectiveMonth','month',true,initial.month);effective.min=initial.min;effective.max=initial.max;
 const agreementStart=p.querySelector('[name=agreementStart]'),agreementEnd=p.querySelector('[name=agreementEnd]'),leave=p.querySelector('[name=leavingDate]');
 const hint=E('p','');hint.setAttribute('role','status');hint.style.gridColumn='1/-1';p.append(hint);
 let manualMonth=!!r?.payRuleEffectiveMonth,manualStart=!!r?.agreementStart;
 function syncDates(){
  const b=api.dates(session,join.value,effective.value);
  effective.min=b.min;effective.max=b.max;
  if(!manualMonth||!effective.value||effective.value<b.min||effective.value>b.max)effective.value=manualMonth?b.month:b.min;
  const startMin=isExisting&&r.agreementStart&&r.agreementStart>=session.start&&r.agreementStart<b.start?r.agreementStart:b.start;
  agreementStart.min=startMin;agreementStart.max=session.end;
  if(!manualStart||!agreementStart.value||agreementStart.value<startMin||agreementStart.value>session.end)agreementStart.value=b.start;
  agreementEnd.min=agreementStart.value||b.start;agreementEnd.max=session.end;
  if(!agreementEnd.value||agreementEnd.value<agreementEnd.min||agreementEnd.value>session.end)agreementEnd.value=session.end;
  leave.min=b.start;leave.max=session.end;
  hint.textContent='Effective month: '+effective.value+' · Allowed '+b.min+' to '+b.max;
 }
 const onJoin=()=>{if(!join.value||join.value>session.end||join.min&&join.value<join.min)return;syncDates();if(r?.payRuleFrozen&&effective.value!==r.payRuleEffectiveMonth){unlock.checked=true;refresh()}};
 join.addEventListener('input',onJoin);join.addEventListener('change',onJoin);
 effective.addEventListener('change',()=>{manualMonth=true;syncDates();if(r?.payRuleFrozen&&effective.value!==r.payRuleEffectiveMonth){unlock.checked=true;refresh()}});agreementStart.addEventListener('change',()=>{manualStart=true;syncDates()});
 syncDates();
 const unlock=input(p,'Unlock pay rule for a new effective month','payRuleUnlock','checkbox');unlock.checked=false;unlock.closest('label').hidden=!r?.payRuleFrozen;
 function refresh(){const locked=!!r?.payRuleFrozen&&!unlock.checked;salary.readOnly=locked;effective.readOnly=false;rule.disabled=overtime.disabled=locked;bonus.disabled=locked||rule.value!=='time';if(rule.value!=='time')bonus.value='basic'}
 rule.addEventListener('change',refresh);unlock.addEventListener('change',refresh);refresh();f.append(p);const privatePrepare=teacherAgreementPrivateControls(p,session,r?.sessionId?r.id:null);
 return {p,privatePrepare,cleanup(){join.removeEventListener('input',onJoin);join.removeEventListener('change',onJoin);join.min='';join.max='';join.readOnly=false},values(fd){syncDates();const result=Object.fromEntries(teacherExtraFields.map(([k])=>[k,String(fd.get(k)||'')]));Object.assign(result,{agreementStart:agreementStart.value,agreementEnd:agreementEnd.value,agreementPay:salary.value,teacherPaySystem:rule.value,bonusPayRule:rule.value==='time'?bonus.value:'basic',overtimeRateMode:overtime.value,payRuleEffectiveMonth:effective.value,payRuleUnlock:unlock.checked});if(!/^\d+$/.test(result.agreementPay)||Number(result.agreementPay)>100000000)throw Error('Enter a valid monthly salary in whole PKR.');return result}}
}
async function teacherAgreementFile(file){
 if(!file||!file.size)return null;
 if(file.size>120*1024||!['application/pdf','image/jpeg','image/png'].includes(file.type))throw Error('Use PDF, JPEG or PNG files up to 120 KB.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 const pdf=bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70, jpg=bytes[0]===255&&bytes[1]===216, png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71;
 if(file.type==='application/pdf'?!pdf:file.type==='image/jpeg'?!jpg:!png)throw Error('Invalid attachment file content.');
 let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.slice(i,i+8192));
 return {name:file.name.slice(0,250),mime:file.type,base64:btoa(raw)}
}
function teacherAgreementPrivateControls(p,session,id){
 const section=E('section');section.className='panel teacher-agreement-private';section.append(E('h3','Private Payment Details & Documents'),E('p','Owner/Admin only · stored separately by academic session.'));
 const bank=input(section,'Bank name','privateBank','text'),account=input(section,'Account number','privateAccount','text');
 const inputs={},notes={};for(const [key,label] of [['qualification','Degree / Certificates'],['idCard','CNIC / National ID'],['medical','Supporting documents']]){
  const i=input(section,label+' · PDF/JPG/PNG, up to 120 KB','private_'+key,'file');i.accept='application/pdf,image/jpeg,image/png';inputs[key]=i;const note=E('p','No file');notes[key]=note;section.append(note)
 }
 p.append(section);if(id){bank.disabled=account.disabled=true;for(const i of Object.values(inputs))i.disabled=true}let prior={},err=null,loading=!!id;const pending=id?BOOT.teacherAgreementPrivateRead(session.id,id).then(v=>{prior=v;bank.value=v.bankName||'';account.value=v.accountNumber||'';for(const [key,file] of Object.entries(v.documents||{}))if(notes[key]){
  const note=notes[key];note.replaceChildren(E('span',file.name+' · '),B('Download',()=>{const bytes=Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:file.mime})),a=E('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}))
 }}).catch(e=>{err=e;section.append(E('p','Private agreement could not be loaded: '+e.message))}).finally(()=>{loading=false;if(!err){bank.disabled=account.disabled=false;for(const i of Object.values(inputs))i.disabled=false}}):Promise.resolve();
 return async function prepare(){
  await pending;if(loading||err)throw Error('Private agreement could not load. Reopen before saving.');
  const documents={...prior.documents};let changed=bank.value!==String(prior.bankName||'')||account.value!==String(prior.accountNumber||'');
  for(const [key,input] of Object.entries(inputs)){const file=await teacherAgreementFile(input.files[0]);if(file){documents[key]=file;changed=true}}
  if(!changed)return null;return {expected:prior.revision||0,record:{bankName:bank.value.trim(),accountNumber:account.value.trim(),documents}}
 }
}
