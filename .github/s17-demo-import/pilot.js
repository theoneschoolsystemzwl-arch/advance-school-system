
/* S17 owner-only synthetic data pilot. No Auth provisioning or direct Firebase writes. */
const s17DemoPilotVersion='s17-demo-import-v2';
function s17DemoAllowed(){
 const x=current();
 return location.hostname==='toss-school-seventeen.web.app'&&BOOT?.mode==='owner'&&BOOT.cloud===true&&owner()&&WORKSPACE==='owner'&&x?.status==='Active'&&x.start==='2026-01-01'&&x.end==='2026-12-31'&&typeof afrDates==='function'&&typeof taAuto==='function'&&typeof feeStructureValues==='function';
}
const s17DemoBlank=v=>v==null||v==='';
const s17DemoTagged=p=>/\(demo\)/i.test(String(p?.name||''));
function s17DemoRand(key,lo,hi){let n=2166136261;for(const c of String(key)){n=Math.imul(n^c.charCodeAt(0),16777619)}return lo+(n>>>0)%(hi-lo+1)}
let s17DemoPortraits={};
function s17DemoPortrait(role){
 if(s17DemoPortraits[role])return s17DemoPortraits[role];
 const c=document.createElement('canvas');c.width=c.height=32;const ctx=c.getContext('2d');ctx.scale(2/3,2/3);
 ctx.fillStyle={F:'#275985',M:'#925b83',B:'#2b8179',G:'#a55b75'}[role];ctx.fillRect(0,0,48,48);ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(24,15,7,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(24,34,13,Math.PI,0);ctx.fill();ctx.font='bold 8px sans-serif';ctx.textAlign='center';ctx.fillText('DEMO',24,44);
 return s17DemoPortraits[role]=c.toDataURL('image/png');
}
function s17DemoPerson(n,role){
 const male=role==='F', names=male?['Ali','Usman','Hamza','Bilal','Hassan','Imran','Tariq','Salman']:['Ayesha','Fatima','Maryam','Sara','Hira','Sana','Amina','Zainab'];
 const year=male?1978+n%17:1982+n%17;
 return {name:names[n%names.length]+' Demo '+n+' (Demo)',phone:'00000000000',cnic:'DEMO-AC'+n+'-'+role,residence:'Demo Address '+n+', Zafarwal',qualification:'Graduate (Demo)',occupation:male?'Business (Demo)':'Teacher (Demo)',monthlyIncome:String(male?35000+n*120:25000+n*80),religion:'Islam (Demo)',dob:year+'-01-01',age:String(2026-year),medicalNote:'None (Demo)',caste:'Not applicable (Demo)',language:'Urdu',bloodGroup:['A+','B+','O+','AB+'][n%4],photo:s17DemoPortrait(role)};
}
function s17DemoFill(target,defaults){for(const [k,v] of Object.entries(defaults))if(s17DemoBlank(target[k]))target[k]=v;return target}
function s17DemoPlan(first,last){
 if(!s17DemoAllowed())throw Error('School 17 active 2026 Owner only.');
 if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>500||first>last||first<=20&&last>20)throw Error('Invalid batch.');
 const source=current(),x=clone(source),r=clone(registry);
 const cls=x.classes.filter(c=>c.active!==false&&c.subjects?.length);
 if(cls.length<6||x.terms.length!==3)throw Error('Unexpected 2026 class/term setup: '+cls.length+' active classes, '+x.terms.length+' terms. Nothing changed.');
 const todayDate=taToday(),attendance=days(x.start,x.end).filter(d=>d<=todayDate&&!taAuto(x,d));
 const fridays=[...new Set(x.terms.flatMap(t=>afrDates(x,t)))].sort().filter(d=>d<=todayDate);
 if(!attendance.length||!fridays.length)throw Error('No valid attendance or Friday schedule.');
 const counts={families:0,children:0,feeFields:0,termMarks:0,fridayMarks:0,attendance:0,photos:0};
 const used=new Set([...Object.keys(r.students),...A.sessions.flatMap(s=>Object.keys(s.familyEnrollments||{}))]);let next=Math.max(121,r.nextAdmission||1);
 x.yearResults??={};x.fridayExamResults??={};x.tossAttendance??={};x.tossAttendance.student??={};
 for(let n=first;n<=last;n++){
  const ac='AC'+n;let p=r.parents[ac],fa=x.familyAccounts[ac];
  let children=Object.values(x.familyEnrollments).filter(e=>e.account===ac);
  if(n<=20&&(!p||!fa||children.length!==6))throw Error(ac+' expected existing six demo children; stop for review.');
  if(p||fa||children.length){
   if(!p||!fa||children.length!==6||!children.every(e=>s17DemoTagged(e.profile||r.students[e.ad])))throw Error(ac+' contains non-demo or incomplete identity; nothing changed.');
   if(![p.name,p.father?.name,p.mother?.name].some(v=>/\(demo\)/i.test(String(v||''))))throw Error(ac+' parent is not explicitly demo.');
  }else{
   if(A.sessions.some(s=>s.id!==x.id&&s.familyAccounts?.[ac]))throw Error(ac+' already belongs to another session.');
   const father=s17DemoPerson(n,'F'),mother=s17DemoPerson(n,'M');
   p={number:ac,name:father.name,admissionDate:x.start,guardianName:father.name,livingCity:'Zafarwal (Demo)',visitorName:'Not applicable (Demo)',visitorPhone:'00000000000',visitorRelation:'Not applicable (Demo)',father,mother,loginIds:{father:ac+'-F',mother:ac+'-M'},loginStatus:'Not provisioned'};
   r.parents[ac]=p;fa=x.familyAccounts[ac]={number:ac,admissionDate:x.start,balanceCents:0,previousBalanceCents:0,balanceCarried:false,profile:clone(p)};counts.families++;counts.photos+=2;
   const choices=cls.slice().sort((a,b)=>s17DemoRand(ac+a.id,0,1e9)-s17DemoRand(ac+b.id,0,1e9));
   for(let j=0;j<6;j++){
    while(used.has('ST'+next))next++;
    const id='ST'+next++;used.add(id);const c=choices[j],section=c.sections?.[0]?.id||Object.values(x.familyEnrollments).find(e=>e.classId===c.id)?.sectionId||'A',gender=j%2?'Female':'Male',role=j%2?'G':'B';
    const names=j%2?['Amina','Hiba','Noor','Mariam','Zara','Sana']:['Ahmad','Omar','Hasan','Haris','Ayan','Zaid'];
    const dob=(2022-cls.indexOf(c))+'-01-01';
    const profile={ad:id,account:ac,name:names[(n+j)%names.length]+' '+n+'-'+(j+1)+' (Demo)',admissionDate:x.start,dob,gender,birthFormNo:'DEMO-'+id,photo:s17DemoPortrait(role),loginId:id,loginStatus:'Not provisioned'};
    const roll=Math.max(Number(x.rollSequences[c.id])||0,0,...Object.values(x.familyEnrollments).filter(e=>e.classId===c.id).map(e=>Number(e.roll)||0))+1;
    x.rollSequences[c.id]=roll;r.students[id]=profile;
    const e={ad:id,account:ac,classId:c.id,sectionId:section,roll,admissionDate:x.start,status:'Active',promotionStatus:'New Admission',leavingDate:'',reactivationDate:'',feeReferences:{},profile:clone(profile)};
    x.familyEnrollments[id]=e;children.push(e);counts.children++;counts.photos++;
   }
  }
  // Preserve existing identities, pictures, fees, receipts and historical admission dates.
  for(const record of [p,fa.profile??=clone(p)]){
   for(const [key,role] of [['father','F'],['mother','M']]){
    record[key]??={};s17DemoFill(record[key],s17DemoPerson(n,role));
   }
   s17DemoFill(record,{guardianName:record.father.name,livingCity:'Zafarwal (Demo)',visitorName:'Not applicable (Demo)',visitorPhone:'00000000000',visitorRelation:'Not applicable (Demo)'});
  }
  for(const e of children){
   const id=e.ad,sp=r.students[id];if(!sp||sp.account!==ac||!s17DemoTagged(sp)||e.account!==ac||!s17DemoTagged(e.profile))throw Error('Identity mismatch '+id);
   const c=x.classes.find(q=>q.id===e.classId);if(!c)throw Error('Missing class '+id);
   for(const profile of [sp,e.profile])s17DemoFill(profile,{birthFormNo:'DEMO-'+id,photo:s17DemoPortrait(String(profile.gender).toLowerCase()==='female'?'G':'B')});
   const fees=feeStructureValues(x,c);e.feeReferences??={};
   const blankFees=!Object.values(e.feeReferences).some(v=>Number(v)>0)&&!(fa.feeLedgerPayments||[]).length;
   for(const [k] of feeFields){
    const value=Number(fees[k]);if(!Number.isSafeInteger(value)||value<0)throw Error('Invalid fee template '+c.name+' '+k);
    if(s17DemoBlank(e.feeReferences[k])||blankFees&&Number(e.feeReferences[k])===0){e.feeReferences[k]=value;counts.feeFields++}
   }
   if(!(Number(e.feeReferences.monthlyFee)>0))throw Error('No monthly fee for '+id+'; review existing zero fee.');
   x.yearResults[id]??={};
   x.terms.forEach((t,i)=>{
    const rows=x.yearResults[id][i]??=[];if(!Array.isArray(rows))throw Error('Unexpected exam rows '+id);
    for(const sub of c.subjects.filter(s=>s.name&&Number(s.marks)>0)){
     const key=String(sub.id||sub.name),max=Number(sub.marks),row=rows.find(v=>String(v.subject)===key);
     if(!row||s17DemoBlank(row.obtained)){const obtained=Math.round(max*s17DemoRand(id+key+i,55,98)/100);if(row)row.obtained=obtained;else rows.push({subject:key,name:sub.name,maximum:max,obtained});counts.termMarks++}
    }
   });
   for(const d of fridays){
    if(d<e.admissionDate)continue;
    x.fridayExamResults[d]??={};const old=x.fridayExamResults[d][id];
    if(!old||Array.isArray(old)&&!old.length){x.fridayExamResults[d][id]=[{subject:'__friday_total__',name:'Friday Test',maximum:100,obtained:s17DemoRand(id+d,54,98),absent:false}];counts.fridayMarks++}
    else if(afrSaved(x,id,d)===null)throw Error('Partial existing Friday score '+id+' '+d+'; review required.');
   }
   const marks=x.tossAttendance.student[id]??={};
   for(const d of attendance){if(d<e.admissionDate||!s17DemoBlank(marks[d])||taStatus(x,id,d))continue;const v=s17DemoRand(id+d+'attendance',1,100);marks[d]=v<=5?'A':v<=8?'L':'P';counts.attendance++}
  }
 }
 r.nextAccount=Math.max(r.nextAccount||1,last+1);r.nextAdmission=Math.max(r.nextAdmission||1,next);
 // Conservative limit: official workspace remains subject to its actual manifest limit.
 const estimated=new TextEncoder().encode(JSON.stringify({...S,academic:{...A,familyRegistry:r,sessions:A.sessions.map(s=>s.id===x.id?x:s)}})).length;
 if(estimated>26000000)throw Error('Workspace size safety limit: '+estimated+' bytes. Use a smaller batch; no data changed.');
 return {x,r,counts,estimated,first,last,attendance:attendance.length,fridays:fridays.length};
}
function s17DemoNext(){
 const x=current();if(!x)return 1;
 // Existing first 20 must be reviewed and committed before creating anything.
 if(!x.s17DemoImport?.repaired20)return 1;
 for(let n=21;n<=500;n++)if(!x.familyAccounts['AC'+n])return n;
 return 501;
}
function s17DemoMount(){
 if(!s17DemoAllowed()||document.getElementById('s17-demo-pilot'))return;
 const panel=document.createElement('details');panel.id='s17-demo-pilot';panel.style.cssText='position:fixed;bottom:12px;right:12px;z-index:10000;max-width:min(360px,95vw);padding:10px;background:#132b48;color:white;border:1px solid #87d5bd;border-radius:12px;box-shadow:0 3px 14px #0005;font:14px sans-serif';
 panel.innerHTML='<summary style="cursor:pointer">School 17 · Owner Demo Import</summary><p>Fictional data only. Existing records retained. No real payments or sign-in credentials created. Future attendance / Friday marks remain pending.</p><label>New families per batch <select id="s17-demo-batch"><option>5</option><option>10</option><option selected>20</option><option>50</option><option>100</option></select></label><p><button type="button" id="s17-demo-preview">Preview next batch</button> <button type="button" id="s17-demo-apply" disabled>Save batch</button></p><pre id="s17-demo-log" style="white-space:pre-wrap;max-height:180px;overflow:auto"></pre>';
 document.body.append(panel);let pending=null,busy=false;
 const log=panel.querySelector('#s17-demo-log'),preview=panel.querySelector('#s17-demo-preview'),apply=panel.querySelector('#s17-demo-apply');
 const describe=p=>'AC'+p.first+'–AC'+p.last+'\n'+JSON.stringify(p.counts,null,2)+'\n'+p.attendance+' eligible working days; '+p.fridays+' eligible Fridays\nEstimated workspace '+(p.estimated/1e6).toFixed(2)+' MB';
 preview.onclick=()=>{if(busy)return;apply.disabled=true;pending=null;try{const first=s17DemoNext();if(first===501){log.textContent='AC1–AC500 exist. No further creation.';return}const last=first===1?20:Math.min(500,first+Number(panel.querySelector('#s17-demo-batch').value)-1);pending=s17DemoPlan(first,last);log.textContent=describe(pending);apply.disabled=false}catch(e){log.textContent=e.message}};
 apply.onclick=async()=>{if(busy||!pending)return;if(!confirm('Save fictional demo records AC'+pending.first+'–AC'+pending.last+' to School 17 only?'))return;busy=true;preview.disabled=apply.disabled=true;try{
  await BOOT.flush();if(!s17DemoAllowed()||s17DemoNext()!==pending.first)throw Error('Session or batch changed; preview again.');
  const p=s17DemoPlan(pending.first,pending.last);if(p.first===1)p.x.s17DemoImport={...(p.x.s17DemoImport||{}),repaired20:true};
  // Install plan atomically in local model; normal existing cloud persistence performs revision/merge checks.
  const i=A.sessions.findIndex(s=>s.id===p.x.id);if(i<0)throw Error('Session changed.');
  Object.assign(registry,p.r);A.sessions[i]=p.x;
  if(!sync())throw Error('Save could not be queued. Stop and reload after resolving save status.');
  await BOOT.flush();
  log.textContent='CLOUD SAVE CONFIRMED\n'+describe(p)+'\nNext: '+(s17DemoNext()===501?'All 500 accounts exist':'AC'+s17DemoNext());pending=null;
  // Do not force a large UI rerender while another batch is being prepared.
 }catch(e){log.textContent='STOP · '+e.message+' · Verify cloud state before retry.';pending=null;return}finally{busy=false;preview.disabled=false}};
}
s17DemoMount();
