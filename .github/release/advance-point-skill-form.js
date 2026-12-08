// Compact skills and expandable education / experience tables for all staff.
// Non-owner access keeps the existing confidential-assessment authorization.
const advancePointSkillStages=[
 ['English'],['Math'],['Computer'],
 ['Matric',{'Matric Arts':25,'Matric Science':35}],
 ['Intermediate',{'FA':10,'FSc':20,'ICS':18,'I.Com':15}],
 ['Graduation',{'BA':20,'BSc':25,'B.Com':20,'BS (4 Years)':30}],
 ['Master',{'MA English':25,'MA Urdu':25,'MSc Mathematics':30,'MSc Science':30,'Other Master':25}],
 ['MPhil',{'MPhil':40}],['PhD',{'PhD':60}]
];
const advancePointSkillBlank=()=>advancePointSkillStages.map((_,i)=>({yes:false,years:0,classes:[],degree:'',year:'',total:i===3?'1100':'',obtained:'',grade:'',certificate:false,jobs:[]}));
function advancePointSkillPercent(d){
 if(d.percent!==undefined){if(d.percent===''||d.percent==null)return null;const p=Number(d.percent);if(!Number.isFinite(p)||p<0||p>100)throw Error('Percentage must be 0 to 100');return p}
 if(d.obtained===''||d.obtained==null)return null;
 const t=Number(d.total),o=Number(d.obtained);if(!Number.isSafeInteger(t)||t<=0||!Number.isSafeInteger(o)||o<0||o>t)throw Error('Check qualification marks');
 return o*100/t;
}
function advancePointSkillDuration(j){
 const years=advanceCompletedYears(j.start,j.end);if(years===null)return null;
 const months=(Number(j.end.slice(0,4))-Number(j.start.slice(0,4)))*12+Number(j.end.slice(5,7))-Number(j.start.slice(5,7))-(j.end.slice(8)<j.start.slice(8)?1:0);
 return {years,months:Math.max(0,months%12)};
}
function advancePointSkillCalculate(stages,rate=100,minus=0,strict=false){
 const int=(v,label,max=100000000)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>max)throw Error('Invalid '+label);return n};
 rate=int(rate,'point value',100000);minus=int(minus,'salary deduction');
 const rows=[],allJobs=[],jobPoints=[];let skillPoints=0,educationPoints=0,experiencePoints=0;
 for(let i=0;i<9;i++){
  const d=stages[i]||{},[label,choices]=advancePointSkillStages[i];let points=0;
  if(i<3){if(d.yes)points=5+3*int(d.years||0,label+' experience',80);skillPoints+=points}
  else if(d.degree){if(!Object.hasOwn(choices,d.degree))throw Error('Invalid '+label+' qualification');points=choices[d.degree];const p=advancePointSkillPercent(d);if(p!==null)points+=advanceResultPoints(p);educationPoints+=points}
  if(strict&&i>=3&&!d.degree&&(d.board||d.subject||d.year||d.grade||d.percent||d.file||d.proof))throw Error('Select '+label+' qualification for the completed row.');
  const qualificationPoints=points;
  for(const [n,j] of (d.jobs||[]).entries()){
   const school=String(j.school||'').trim(),duration=advancePointSkillDuration(j),y=duration?.years??0;
   const touched=!!(school||j.start||j.end||j.designation||j.subject||j.file||j.proof||Number(j.years||0));
   if(strict&&touched&&(!school||!duration))throw Error('Experience: enter institution and valid From / To dates.');
   if(y>80)throw Error('Experience exceeds 80 years');
   if(school&&duration&&y){const key=school.toLowerCase()+'|'+j.start+'|'+j.end;if(allJobs.includes(key))throw Error('The same school experience cannot be counted twice.');allJobs.push(key)}
   const score=school&&duration?y*(j.cert?10:5):0;
   points+=score;experiencePoints+=score;jobPoints.push({i,n,points:score});
  }
  rows.push({label,points,qualificationPoints});
 }
 const points=rows.reduce((n,r)=>n+r.points,0),premium=points*rate;return {rows,jobPoints,skillPoints,educationPoints,experiencePoints,points,pointRate:rate,premium,minus,agreementPay:Math.max(0,premium-minus)};
}
function advancePointSkillMigrate(saved,prior){
 const stages=advancePointSkillBlank();
 if(Array.isArray(saved?.stages)&&saved.stages.length===9)return saved.stages.map((d,i)=>({...stages[i],...d,classes:Array.isArray(d.classes)?d.classes:[],jobs:Array.isArray(d.jobs)?d.jobs:[]}));
 if(saved?.computer){stages[2].yes=true;stages[2].years=saved.computerYears||0}
 const aliases={MA:'Other Master',MSc:'MSc Science','B.A':'BA','B.Sc':'BSc','M.A':'Other Master','M.Sc':'MSc Science'};
 const degrees=saved?.degrees?.length?saved.degrees:[{degree:prior?.qualificationLevel||prior?.qualification||''}];
 for(const q of degrees){const name=aliases[q.degree]||q.degree;const i=advancePointSkillStages.findIndex(([,c])=>c&&Object.hasOwn(c,name));if(i<3||stages[i].degree||q.status&&q.status!=='pass')continue;Object.assign(stages[i],{degree:name,year:q.year||'',grade:q.grade||'',board:q.board||'',subject:q.subject||'',...(q.percent!==undefined?{percent:q.percent}:{}),total:q.total??stages[i].total,obtained:q.obtained??'',proof:q.proof||null,certificate:!!q.proof});}
 const i=Math.max(3,...stages.map((d,n)=>d.degree?n:0));
 stages[i].jobs=(saved?.experience||[]).map(j=>({...j,years:advanceCompletedYears(j.start,j.end)??0,cert:!!j.certificateVerified,proof:j.certificate||null,classes:j.classes||''}));
 return stages;
}
function advanceSmartSalaryWorksheet(form,role,employeeId,prior={}){
 const section=E('section');section.className='toss-agreement-card advance-point-skill';section.dataset.pointSkill='true';
 section.append(E('h3','Point & Skill Based Salary'));
 const summary=E('div');summary.className='advance-skill-summary';const pointsText=E('strong','0 Points'),generated=E('strong','PKR 0'),state=E('p');summary.append(pointsText,generated);section.append(summary);
 const tabs=E('div');section.append(tabs);
 const salarySummary=E('section');salarySummary.className='toss-agreement-card';salarySummary.dataset.agreementSalarySummary='true';
 const grid=E('div');grid.className='advance-agreement-grid';salarySummary.append(E('h3','Salary Calculation'),grid);
 const field=(host,label,type,val='',name='')=>{const l=E('label',label),n=E('input');n.type=type;n.value=val;if(name)n.name=name;if(type==='number'){n.min='0';n.step='1'}l.append(n);host.append(l);return n};
 const rate=field(grid,'Point Value (PKR)','number',100),minus=field(grid,'Salary Minus (PKR)','number',0),auto=field(grid,'Generated Salary (PKR)','number',0);auto.readOnly=true;
 const btn=(label,fn)=>{const b=E('button',label);b.type='button';b.onclick=fn;return b};
 const saveRate=btn('Save point value',async()=>{try{if(!owner()||!policy)throw Error('Owner only');const n=Number(rate.value);policy=await BOOT.advanceSalaryPolicyWrite(policy.revision,n);dirty=true;update()}catch(e){state.textContent=e.message}});
 saveRate.disabled=!owner();rate.readOnly=!owner();salarySummary.append(saveRate,state);section.append(salarySummary);form.append(section);
 const salary=form.querySelector(role==='Teacher'?'[name=agreementPay]':'[name=salary]');const existingPay=salary.value;
 let stages=advancePointSkillBlank(),active=0,educationRows=new Set([3,4,5,6]),policy=null,record=null,saved={},dirty=!employeeId,loading=true,failed=false,model=null;
 const canEdit=()=>owner()&&!loading&&!failed, num=(n)=>String(n??'');
 const select=(host,label,options,value,fn)=>{const l=E('label',label),n=E('select');for(const [v,t] of options){const o=E('option',t);o.value=v;n.append(o)}n.value=value??'';n.onchange=()=>{fn(n.value);mark()};n.disabled=!canEdit();l.append(n);host.append(l);return n};
 const check=(host,label,value,fn)=>{const l=E('label');l.className='advance-skill-check';const n=E('input');n.type='checkbox';n.checked=!!value;n.disabled=!canEdit();n.onchange=()=>{fn(n.checked);mark();draw()};l.append(n,E('span',label));host.append(l)};
 const fmt=n=>Number(n).toLocaleString('en-PK');
 function syncEducationRows(){for(let i=3;i<9;i++){const d=stages[i];if(d.degree||d.board||d.subject||d.year||d.proof||d.file)educationRows.add(i)}}
 const table=(title,columns)=>{const section=E('section');section.className='advance-point-table-section';section.append(E('h3',title));const scroll=E('div');scroll.className='advance-point-table-scroll';const t=E('table');t.className='advance-point-table';const thead=E('thead'),tr=E('tr');for(const c of columns)tr.append(E('th',c));thead.append(tr);const body=E('tbody');t.append(thead,body);scroll.append(t);section.append(scroll);tabs.append(section);return {section,body}};
 const cell=(tr)=>{const td=E('td');tr.append(td);return td};
 const tableEdit=(tr,label,type,val,fn)=>{const td=cell(tr),n=E('input');n.type=type;n.setAttribute('aria-label',label);n.value=num(val);if(type==='number'){n.min='0';n.step='any'}n.disabled=!canEdit();n.oninput=()=>{fn(n.value);mark()};td.append(n);return n};
 const tableSelect=(tr,label,options,val,fn)=>{const td=cell(tr),n=E('select');n.setAttribute('aria-label',label);for(const [v,t] of options){const o=E('option',t);o.value=v;n.append(o)}n.value=val||'';n.disabled=!canEdit();n.onchange=()=>{fn(n.value);mark()};td.append(n);return n};
 const tableFile=(tr,label,entity,isJob)=>{const td=cell(tr),n=E('input');n.type='file';n.accept='image/*,application/pdf';n.setAttribute('aria-label',label);n.disabled=!canEdit();const name=E('small',entity.file?.name||(entity.proof?.id?'Saved certificate':isJob&&entity.cert?'Certificate marked':'No file'));n.onchange=()=>{if(n.files[0]){entity.file=n.files[0];if(isJob)entity.cert=true;else entity.certificate=true;name.textContent=n.files[0].name;mark()}};td.append(n,name)};
 function actionsCell(tr,label,onRemove){const td=cell(tr);if(!canEdit())return;const b=btn('Save',()=>form.advanceDraft?.checkpoint(label));b.setAttribute('aria-label','Save Step · '+label);const x=btn('×',onRemove);x.setAttribute('aria-label','Remove '+label);td.append(b,x)}
 function subtotal(host,label,key){const r=E('div');r.className='advance-point-subtotal';const score=E('strong','0 pts');score.dataset.pointSubtotal=key;r.append(E('span',label),score);host.append(r)}

 function update(){
  try{model=advancePointSkillCalculate(stages,Number(rate.value),Number(minus.value));pointsText.textContent=model.points+' Points';generated.textContent='PKR '+fmt(model.premium);auto.value=model.premium;
   for(const el of tabs.querySelectorAll('[data-skill-points]'))el.textContent=model.rows[Number(el.dataset.skillPoints)].qualificationPoints+' pts';
   for(const el of tabs.querySelectorAll('[data-education-points]'))el.textContent=model.rows[Number(el.dataset.educationPoints)].qualificationPoints+' pts';
   for(const el of tabs.querySelectorAll('[data-job-points]')){const [i,n]=el.dataset.jobPoints.split(':').map(Number);el.textContent=(model.jobPoints.find(j=>j.i===i&&j.n===n)?.points||0)+' pts'}
   for(const el of tabs.querySelectorAll('[data-point-subtotal]'))el.textContent=model[el.dataset.pointSubtotal]+' pts';
   if(!loading&&!failed&&owner()&&dirty&&policy&&Number(rate.value)===policy.pointRate)salary.value=num(model.agreementPay);
   state.textContent=loading?'Loading existing assessment…':failed?'Assessment could not load. Reopen before changing salary.':!owner()?'Point assessment can be approved by Owner. Existing agreement pay remains unchanged.':Number(rate.value)!==policy?.pointRate?'Save the changed point value first.':!dirty&&employeeId?'Saved Agreement Pay retained until a point or deduction is edited.':'Final Agreement Pay: PKR '+fmt(model.agreementPay);
  }catch(e){model=null;pointsText.textContent='Check entries';generated.textContent='—';for(const el of tabs.querySelectorAll('[data-skill-points],[data-education-points],[data-job-points],[data-point-subtotal]'))el.textContent='—';state.textContent=e.message}
 }
 function mark(){dirty=true;update()}
 function draw(){
  tabs.replaceChildren();
  for(let i=0;i<3;i++){
   const [title]=advancePointSkillStages[i],d=stages[i],card=E('section');card.className='advance-skill-stage';
   const h=btn('',()=>{active=active===i?-1:i;draw()});h.className='advance-skill-head';const score=E('span','0 pts');score.dataset.skillPoints=i;h.append(E('b',String(i+1).padStart(2,'0')),E('strong',title),score,E('span',active===i?'⌃':'⌄'));card.append(h);
   if(active===i){const body=E('div');body.className='advance-skill-body';card.append(body);
    check(body,'I know '+title+' / '+title+' Teacher',d.yes,v=>d.yes=v);
    if(d.yes){select(body,'Teaching Experience (Years)',Array.from({length:81},(_,j)=>[String(j),j+' Year'+(j===1?'':'s')]),String(d.years),v=>d.years=Number(v));const c=E('div');c.className='advance-skill-classes';for(const cl of ['Primary','Middle','9th','10th'])check(c,cl,d.classes.includes(cl),v=>d.classes=v?[...d.classes,cl]:d.classes.filter(x=>x!==cl));body.append(c)}
    if(canEdit())form.advanceDraft?.add(body,title);
   }tabs.append(card);
  }
  subtotal(tabs,'Skill Points','skillPoints');
  const edu=table('Educational Qualification',['Examination','Board / University','Year','Subject / Specialization','Percentage (%)','Division / Grade','Document','Points','']);
  for(const i of [...educationRows].sort((a,b)=>a-b)){
   const [title,choices]=advancePointSkillStages[i],d=stages[i],tr=E('tr');tr.dataset.educationStage=i;edu.body.append(tr);
   tableSelect(tr,title+' qualification',[['','Select '+title],...Object.entries(choices).map(([k,p])=>[k,k])],d.degree,v=>d.degree=v);
   tableEdit(tr,title+' Board / University','text',d.board,v=>d.board=v);
   tableEdit(tr,title+' Passing Year','number',d.year,v=>d.year=v);
   tableEdit(tr,title+' Subject / Specialization','text',d.subject,v=>d.subject=v);
   let percent='';try{percent=advancePointSkillPercent(d)??''}catch{}
   const p=tableEdit(tr,title+' Percentage (%)','number',percent===''?'':Math.round(percent*10000)/10000,v=>d.percent=v);p.max='100';
   tableEdit(tr,title+' Division / Grade','text',d.grade,v=>d.grade=v);
   tableFile(tr,title+' qualification document',d,false);const score=cell(tr);score.className='advance-point-value';score.dataset.educationPoints=i;
   actionsCell(tr,title,()=>{if((d.degree||d.file||d.proof||d.board||d.year)&&!window.confirm('Remove this qualification from the agreement?'))return;const jobs=d.jobs;stages[i]={...advancePointSkillBlank()[i],jobs};educationRows.delete(i);mark();draw()});
  }
  if(canEdit()){const add=btn('+ Add Another Qualification',()=>{const i=[3,4,5,6,7,8].find(i=>!educationRows.has(i));if(i!==undefined){educationRows.add(i);draw()}});add.disabled=educationRows.size>=6;edu.section.append(add);form.advanceDraft?.add(edu.section,'Education')}
  subtotal(edu.section,'Education Points','educationPoints');
  const exp=table('Teaching Experience',['Institution','Designation','Subject Taught','From','To','Total Experience','Document','Points','']);
  for(const [i,d] of stages.entries())for(const [n,j] of (d.jobs||[]).entries()){
   const tr=E('tr');tr.dataset.experienceRow=i+':'+n;exp.body.append(tr);const label='Experience '+(exp.body.children.length);
   tableEdit(tr,label+' Institution','text',j.school,v=>j.school=v);
   tableEdit(tr,label+' Designation','text',j.designation,v=>j.designation=v);
   tableEdit(tr,label+' Subject Taught','text',j.subject??j.classes,v=>j.subject=v);
   const updateDuration=()=>{const d=advancePointSkillDuration(j);j.years=d?.years??0;duration.textContent=d?d.years+'y '+d.months+'m':'—'};
   tableEdit(tr,label+' From','date',j.start,v=>{j.start=v;updateDuration()});
   tableEdit(tr,label+' To','date',j.end,v=>{j.end=v;updateDuration()});
   const duration=cell(tr),d=advancePointSkillDuration(j);duration.textContent=d?d.years+'y '+d.months+'m':'—';
   tableFile(tr,label+' document',j,true);const score=cell(tr);score.className='advance-point-value';score.dataset.jobPoints=i+':'+n;
   actionsCell(tr,label,()=>{if((j.school||j.start||j.end||j.file||j.proof)&&!window.confirm('Remove this experience from the agreement?'))return;stages[i].jobs.splice(n,1);mark();draw()});
  }
  if(canEdit()){exp.section.append(btn('+ Add Another Experience',()=>{stages[3].jobs.push({years:0,cert:false});draw()}));form.advanceDraft?.add(exp.section,'Experience')}
  subtotal(exp.section,'Experience Points','experiencePoints');
  update()
 }
 rate.oninput=()=>mark();minus.oninput=()=>mark();minus.disabled=!owner();salary.readOnly=true;
 draw();
 const ready=Promise.resolve().then(()=>Promise.all([BOOT.advanceSalaryPolicyRead(),employeeId?BOOT.advanceSalaryAssessmentRead(employeeId):null])).then(([p,a])=>{policy=p;record=a;rate.value=p.pointRate;saved=a?JSON.parse(a.payload):{};stages=advancePointSkillMigrate(saved,prior);syncEducationRows();if(!employeeId&&!stages.some(d=>d.jobs.length))stages[3].jobs.push({years:0,cert:false});minus.value=saved.minus??Math.max(0,-Number(saved.adjustment||0));loading=false;dirty=!employeeId;draw()}).catch(e=>{failed=true;loading=false;draw();state.textContent='Assessment unavailable: '+e.message});
 function validate(){if(!employeeId&&!owner())throw Error('Owner must approve a new points agreement.');if(employeeId&&!dirty&&existingPay!==''){salary.value=existingPay;return}if(!owner()||loading||failed||!policy||Number(rate.value)!==policy.pointRate)throw Error('Complete and approve the point assessment first.');const m=advancePointSkillCalculate(stages,Number(rate.value),Number(minus.value),true);if(!m.points)throw Error('Select at least one skill or qualification.');salary.value=num(m.agreementPay)}
 async function prepare(){if(!dirty||!owner())return null;validate();const m=advancePointSkillCalculate(stages,Number(rate.value),Number(minus.value),true),files=[];
  async function proof(x,kind){let p=x.proof||null;if(x.file){const data=await teacherAgreementFile(x.file);if(!data)throw Error('Unable to read certificate');const id=crypto.randomUUID();files.push({id,kind,data});p={id,verified:!!(x.cert||x.certificate)}}const {file,...clean}=x;return {...clean,proof:p}}
  const clean=[];for(const d of stages){const q=await proof(d,'qualification'),jobs=[];for(const j of d.jobs)if(j.school||j.start||j.end||j.file||j.proof||j.designation||j.subject||j.classes||j.salary||j.reason)jobs.push(await proof({...j,years:advancePointSkillDuration(j)?.years??0},'experience'));clean.push({...q,jobs});}
  const degrees=clean.filter(d=>d.degree).map(d=>({degree:d.degree,year:d.year,total:d.total,obtained:d.obtained,grade:d.grade,board:d.board||'',subject:d.subject||'',...(d.percent!==undefined?{percent:d.percent}:{}),proof:d.proof,status:'pass'})),experience=clean.flatMap(d=>d.jobs).map(j=>({...j,certificateVerified:j.cert,certificate:j.proof}));
  return {expected:record?.revision||0,record:{payload:JSON.stringify({...saved,version:'point-skill-v1',stages:clean,degrees,experience,computer:clean[2].yes,computerYears:clean[2].years,minus:Number(minus.value),adjustment:-Number(minus.value),model:m,actualAgreementPay:m.agreementPay}),pointRate:policy.pointRate,policyRevision:policy.revision,effectiveMonth:form.querySelector('[name=payRuleEffectiveMonth]').value},files};
 }
 return {section,prepare,ready,draftSnapshot(){return canEdit()?{stages,minus:minus.value,active,dirty,rate:rate.value,educationRows:[...educationRows]}:null},restoreDraft(d){if(!canEdit()||!Array.isArray(d.stages)||d.stages.length!==9)throw Error('Owner assessment is unavailable');stages=d.stages;educationRows=new Set(Array.isArray(d.educationRows)?d.educationRows.filter(i=>Number.isInteger(i)&&i>=3&&i<=8):[3,4,5,6]);syncEducationRows();minus.value=d.minus??0;active=d.active>=0&&d.active<3?d.active:0;dirty=!!d.dirty;rate.value=d.rate??policy.pointRate;draw()},setBasis(){},validateBasis:validate};
}
function advanceSalaryBasisControls(form,role,prior,worksheet){
 const section=E('div');section.hidden=true;const input=E('input');input.type='hidden';input.name='salaryBasis';input.value='points';section.append(input);form.append(section);return {section,value:'points',refresh(){},validate(){worksheet.validateBasis()}};
}
