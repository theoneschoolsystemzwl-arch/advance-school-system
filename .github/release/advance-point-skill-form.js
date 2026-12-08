// Fixed, sequential Point & Skill Salary assessment for all staff.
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
function advancePointSkillCalculate(stages,rate=100,minus=0,strict=false){
 const int=(v,label,max=100000000)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>max)throw Error('Invalid '+label);return n};
 rate=int(rate,'point value',100000);minus=int(minus,'salary deduction');
 const rows=[],allJobs=[];
 for(let i=0;i<9;i++){
  const d=stages[i]||{},[label,choices]=advancePointSkillStages[i];let points=0;
  if(i<3){if(d.yes)points=5+3*int(d.years||0,label+' experience',80)}
  else if(d.degree){if(!Object.hasOwn(choices,d.degree))throw Error('Invalid '+label+' qualification');points=choices[d.degree];const p=advancePointSkillPercent(d);if(p!==null)points+=advanceResultPoints(p)}
  for(const j of d.jobs||[]){
   const y=int(j.years||0,'job experience',80);
   if(strict&&y){if(!String(j.school||'').trim()||!j.start||!j.end||advanceCompletedYears(j.start,j.end)!==y)throw Error(label+': complete school and matching joining/leaving dates.');}
   if(j.start&&j.end&&j.school&&y){const key=String(j.school).trim().toLowerCase()+'|'+j.start+'|'+j.end;if(allJobs.includes(key))throw Error('The same school experience cannot be counted twice.');allJobs.push(key)}
   points+=y*(j.cert?10:5);
  }
  rows.push({label,points});
 }
 const points=rows.reduce((n,r)=>n+r.points,0),premium=points*rate;return {rows,points,pointRate:rate,premium,minus,agreementPay:Math.max(0,premium-minus)};
}
function advancePointSkillMigrate(saved,prior){
 const stages=advancePointSkillBlank();
 if(Array.isArray(saved?.stages)&&saved.stages.length===9)return saved.stages.map((d,i)=>({...stages[i],...d,classes:Array.isArray(d.classes)?d.classes:[],jobs:Array.isArray(d.jobs)?d.jobs.map(j=>({...j,classes:j.classes||j.subject||''})):[]}));
 if(saved?.computer){stages[2].yes=true;stages[2].years=saved.computerYears||0}
 const aliases={MA:'Other Master',MSc:'MSc Science','B.A':'BA','B.Sc':'BSc','M.A':'Other Master','M.Sc':'MSc Science'};
 const degrees=saved?.degrees?.length?saved.degrees:[{degree:prior?.qualificationLevel||prior?.qualification||''}];
 for(const q of degrees){const name=aliases[q.degree]||q.degree;const i=advancePointSkillStages.findIndex(([,c])=>c&&Object.hasOwn(c,name));if(i<3||stages[i].degree||q.status&&q.status!=='pass')continue;Object.assign(stages[i],{degree:name,year:q.year||'',grade:q.grade||'',board:q.board||'',subject:q.subject||'',...(q.percent!==undefined?{percent:q.percent}:{}),total:q.total??stages[i].total,obtained:q.obtained??'',proof:q.proof||null,certificate:!!q.proof});}
 const i=Math.max(3,...stages.map((d,n)=>d.degree?n:0));
 stages[i].jobs=(saved?.experience||[]).map(j=>({...j,years:advanceCompletedYears(j.start,j.end)??0,cert:!!j.certificateVerified,proof:j.certificate||null,classes:j.classes||j.subject||''}));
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
 let stages=advancePointSkillBlank(),active=0,expanded=new Set(),policy=null,record=null,saved={},dirty=!employeeId,loading=true,failed=false,model=null;
 const canEdit=()=>owner()&&!loading&&!failed, num=(n)=>String(n??'');
 const select=(host,label,options,value,fn)=>{const l=E('label',label),n=E('select');for(const [v,t] of options){const o=E('option',t);o.value=v;n.append(o)}n.value=value??'';n.onchange=()=>{fn(n.value);mark()};n.disabled=!canEdit();l.append(n);host.append(l);return n};
 const check=(host,label,value,fn)=>{const l=E('label');l.className='advance-skill-check';const n=E('input');n.type='checkbox';n.checked=!!value;n.disabled=!canEdit();n.onchange=()=>{fn(n.checked);mark();draw()};l.append(n,E('span',label));host.append(l)};
 const edit=(host,label,type,value,fn)=>{const n=field(host,label,type,num(value));n.disabled=!canEdit();n.oninput=()=>{fn(n.value);mark()};return n};
 const file=(host,label,entity)=>{const l=E('label',label),n=E('input');n.type='file';n.accept='image/*,application/pdf';n.disabled=!canEdit();n.onchange=()=>{if(n.files[0]){entity.file=n.files[0];mark();name.textContent=n.files[0].name}};const name=E('small',entity.file?.name|| (entity.proof?.id?'Saved certificate':'No file selected'));l.append(n,name);host.append(l)};
 const fmt=n=>Number(n).toLocaleString('en-PK');
 function update(){
  try{model=advancePointSkillCalculate(stages,Number(rate.value),Number(minus.value));pointsText.textContent=model.points+' Points';generated.textContent='PKR '+fmt(model.premium);auto.value=model.premium;
   for(const [i,el] of [...tabs.querySelectorAll('[data-skill-points]')].map(e=>[Number(e.dataset.skillPoints),e]))el.textContent=model.rows[i].points+' pts';
   for(const el of tabs.querySelectorAll('[data-skill-percent]')){const d=stages[Number(el.dataset.skillPercent)],p=advancePointSkillPercent(d);el.textContent=p!==null?'Percentage: '+p.toFixed(1)+'% · +'+advanceResultPoints(p)+' points':'Percentage: —';}
   if(!loading&&!failed&&owner()&&dirty&&policy&&Number(rate.value)===policy.pointRate)salary.value=num(model.agreementPay);
   state.textContent=loading?'Loading existing assessment…':failed?'Assessment could not load. Reopen before changing salary.':!owner()?'Point assessment can be approved by Owner. Existing agreement pay remains unchanged.':Number(rate.value)!==policy?.pointRate?'Save the changed point value first.':!dirty&&employeeId?'Saved Agreement Pay retained until a point or deduction is edited.':'Final Agreement Pay: PKR '+fmt(model.agreementPay);
  }catch(e){model=null;state.textContent=e.message}
 }
 function mark(){dirty=true;update()}
 function draw(){
  tabs.replaceChildren();
  advancePointSkillStages.forEach(([title,choices],i)=>{
   const d=stages[i],card=E('section');card.className='advance-skill-stage';
   const h=btn('',()=>{active=active===i?-1:i;draw()});h.className='advance-skill-head';const score=E('span','0 pts');score.dataset.skillPoints=i;h.append(E('b',String(i+1).padStart(2,'0')),E('strong',title),score,E('span',active===i?'⌃':'⌄'));card.append(h);
   if(active===i){const body=E('div');body.className='advance-skill-body';card.append(body);
    if(i<3){check(body,'I know '+title+' / '+title+' Teacher',d.yes,v=>d.yes=v);
     if(d.yes){select(body,'Teaching Experience (Years)',Array.from({length:81},(_,j)=>[String(j),j+' Year'+(j===1?'':'s')]),String(d.years),v=>d.years=Number(v));const c=E('div');c.className='advance-skill-classes';for(const cl of ['Primary','Middle','9th','10th'])check(c,cl,d.classes.includes(cl),v=>d.classes=v?[...d.classes,cl]:d.classes.filter(x=>x!==cl));body.append(c)}
    }else{
     select(body,'Qualification',[['','Not selected'],...Object.entries(choices).map(([k,p])=>[k,k+' · '+p+' points'])],d.degree,v=>{d.degree=v;queueMicrotask(draw)});
     if(d.degree){const g=E('div');g.className='advance-agreement-grid';edit(g,'Passing Year','number',d.year,v=>d.year=v);edit(g,'Total Marks','number',d.total,v=>{d.total=v;delete d.percent});edit(g,'Obtained Marks','number',d.obtained,v=>{d.obtained=v;delete d.percent});edit(g,'Grade','text',d.grade,v=>d.grade=v);body.append(g);const pct=E('small','Percentage: —');pct.dataset.skillPercent=i;body.append(pct);check(body,'Qualification certificate available',d.certificate,v=>d.certificate=v);file(body,'Qualification certificate',d)}
    }
    const actions=E('div');actions.className='advance-skill-actions';if(i<8)actions.append(btn(i<3?'Next':'Add More Education',()=>{active=i+1;draw()}));const ex=btn('Add / Edit Experience',()=>{expanded.add(i);if(!d.jobs.length&&canEdit())d.jobs.push({years:0,cert:false});draw()});actions.append(ex);body.append(actions);
    if(expanded.has(i)||d.jobs.length){d.jobs.forEach((j,n)=>{const box=E('section');box.className='advance-skill-job';box.append(E('strong','School Record '+(n+1)));const g=E('div');g.className='advance-agreement-grid';
     for(const [k,l,t] of [['school','School Name','text'],['start','Joining Date','date'],['end','Leaving Date','date'],['years','Experience Years','number'],['salary','Previous Salary (PKR)','number'],['classes','Classes Taught','text'],['designation','Designation','text'],['reason','Reason for Leaving','text']])edit(g,l,t,j[k]??(k==='classes'?j.subject:''),v=>{j[k]=v;if(k==='classes'&&j.subject!==undefined)j.subject=v;});
     box.append(g);check(box,'Experience certificate available',j.cert,v=>j.cert=v);file(box,'Experience certificate',j);if(canEdit()){box.append(btn('Remove Record',()=>{d.jobs.splice(n,1);mark();draw()}));form.advanceDraft?.add(box,title+' · School Record '+(n+1))}body.append(box)});
     if(canEdit())body.append(btn('+ Add Another School',()=>{d.jobs.push({years:0,cert:false});mark();draw()}));
    }
    if(canEdit())form.advanceDraft?.add(body,title);
   }
   tabs.append(card)
  });update()
 }
 rate.oninput=()=>mark();minus.oninput=()=>mark();minus.disabled=!owner();salary.readOnly=true;
 draw();
 const ready=Promise.resolve().then(()=>Promise.all([BOOT.advanceSalaryPolicyRead(),employeeId?BOOT.advanceSalaryAssessmentRead(employeeId):null])).then(([p,a])=>{policy=p;record=a;rate.value=p.pointRate;saved=a?JSON.parse(a.payload):{};stages=advancePointSkillMigrate(saved,prior);minus.value=saved.minus??Math.max(0,-Number(saved.adjustment||0));loading=false;dirty=!employeeId;draw()}).catch(e=>{failed=true;loading=false;draw();state.textContent='Assessment unavailable: '+e.message});
 function validate(){if(!employeeId&&!owner())throw Error('Owner must approve a new points agreement.');if(employeeId&&!dirty&&existingPay!==''){salary.value=existingPay;return}if(!owner()||loading||failed||!policy||Number(rate.value)!==policy.pointRate)throw Error('Complete and approve the point assessment first.');const m=advancePointSkillCalculate(stages,Number(rate.value),Number(minus.value),true);if(!m.points)throw Error('Select at least one skill or qualification.');salary.value=num(m.agreementPay)}
 async function prepare(){if(!dirty||!owner())return null;validate();const m=advancePointSkillCalculate(stages,Number(rate.value),Number(minus.value),true),files=[];
  async function proof(x,kind){let p=x.proof||null;if(x.file){const data=await teacherAgreementFile(x.file);if(!data)throw Error('Unable to read certificate');const id=crypto.randomUUID();files.push({id,kind,data});p={id,verified:!!(x.cert||x.certificate)}}const {file,...clean}=x;return {...clean,proof:p}}
  const clean=[];for(const d of stages){const q=await proof(d,'qualification'),jobs=[];for(const j of d.jobs)jobs.push(await proof(j,'experience'));clean.push({...q,jobs});}
  const degrees=clean.filter(d=>d.degree).map(d=>({degree:d.degree,year:d.year,total:d.total,obtained:d.obtained,grade:d.grade,board:d.board||'',subject:d.subject||'',...(d.percent!==undefined?{percent:d.percent}:{}),proof:d.proof,status:'pass'})),experience=clean.flatMap(d=>d.jobs).map(j=>({...j,certificateVerified:j.cert,certificate:j.proof}));
  return {expected:record?.revision||0,record:{payload:JSON.stringify({...saved,version:'point-skill-v1',stages:clean,degrees,experience,computer:clean[2].yes,computerYears:clean[2].years,minus:Number(minus.value),adjustment:-Number(minus.value),model:m,actualAgreementPay:m.agreementPay}),pointRate:policy.pointRate,policyRevision:policy.revision,effectiveMonth:form.querySelector('[name=payRuleEffectiveMonth]').value},files};
 }
 return {section,prepare,ready,draftSnapshot(){return canEdit()?{stages,minus:minus.value,active,dirty,rate:rate.value}:null},restoreDraft(d){if(!canEdit()||!Array.isArray(d.stages)||d.stages.length!==9)throw Error('Owner assessment is unavailable');stages=advancePointSkillMigrate({stages:d.stages},{});minus.value=d.minus??0;active=d.active??0;dirty=!!d.dirty;rate.value=d.rate??policy.pointRate;draw()},setBasis(){},validateBasis:validate};
}
function advanceSalaryBasisControls(form,role,prior,worksheet){
 const section=E('div');section.hidden=true;const input=E('input');input.type='hidden';input.name='salaryBasis';input.value='points';section.append(input);form.append(section);return {section,value:'points',refresh(){},validate(){worksheet.validateBasis()}};
}
