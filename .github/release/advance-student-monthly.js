// Derived from the saved session. Nothing is published to a public or family portal.
const studentMonthPercent=(amount,max)=>max>0?Math.max(0,Math.min(100,100*amount/max)):null;
const studentMonthNum=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
const studentMonthScore=v=>typeof v==='number'&&v>=0&&v<=100?v:null;
const studentMonthFormat=v=>v===null?'—':new Intl.NumberFormat('en-PK',{maximumFractionDigits:2}).format(v)+'%';
const studentMonthLabels=['January','February','March','April','May','June','July','August','September','October','November','December'];
function studentMonthWindow(key){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(key))throw Error('Choose a valid month');
 const [year,month]=key.split('-').map(Number);
 return {start:key+'-01',end:key+'-'+new Date(Date.UTC(year,month,0)).getUTCDate()};
}
function studentMonthModel(x,key,cls,todayKey){
 const {start,end}=studentMonthWindow(key),to=[end,x.end,todayKey].sort()[0],from=[start,x.start].sort().at(-1);
 const closed=todayKey>=end,calendar=advanceCalendarEvents(x);
 const confirmed=calendar.filter(e=>['holiday','vacation'].includes(e.kind)&&!String(e.name).includes('Estimated'));
 const holidays=d=>!!taAuto(x,d)||confirmed.some(e=>e.start<=d&&d<=e.end);
 const dayList=from<=to?days(from,to).filter(d=>!holidays(d)):[];
 const scheduled=new Set(afrTerms(x).flatMap(t=>afrDates(x,t)));
 const classes=Object.entries(x.familyEnrollments||{}).filter(([id,e])=>e?.classId===cls&&!['deleted','disabled'].includes(String(e.status||'').toLowerCase()));
 const fees=new Map();
 function fee(account){
  if(!account)return null;
  if(!fees.has(account)){
   const q=advanceLedgerPreview(x,account),r=q?.months.find(v=>v.monthKey===key);
   const heads=ledgerHeads.filter(([k])=>k!=='previousDue');
   const payable=r?heads.reduce((a,[k])=>a+studentMonthNum(r[k]),0):0;
   const paid=r?heads.reduce((a,[,p])=>a+studentMonthNum(r[p]),0):0;
   fees.set(account,payable>0?studentMonthPercent(paid,payable):null);
  }
  return fees.get(account);
 }
 const rows=classes.flatMap(([id,e])=>{
  const profile=registry.students[id]||registry.students[e.ad]||{},joined=e.admissionDate||profile.admissionDate||x.start,left=e.leavingDate;
  if(!left&&['leave','inactive'].includes(String(e.status||'').toLowerCase()))return [];
  const work=dayList.filter(d=>d>=joined&&(!left||d<left||e.reactivationDate&&d>=e.reactivationDate));
  if(!work.length)return [];
  const tests=work.filter(d=>scheduled.has(d));
  let earned=0,max=0,taken=0,absent=0,unmarked=0;
  for(const d of tests){
   const saved=x.fridayExamResults?.[d]?.[id],modern=saved?.find(m=>m.subject==='__friday_total__');
   const actual=Array.isArray(saved)&&saved.length&&!modern?saved:null;
   const dateMax=studentMonthNum(modern?.maximum)||(actual?.reduce((v,m)=>v+studentMonthNum(m.maximum),0)||100);
   max+=dateMax;
   const score=afrSaved(x,id,d);
   if(!score){unmarked++;continue}
   if(score.absent){absent++;continue}
   taken++;
   earned+=actual?actual.reduce((v,m)=>v+Math.min(studentMonthNum(m.obtained),studentMonthNum(m.maximum)),0):Math.min(dateMax,studentMonthNum(score.value));
  }
  const marks=work.map(d=>taStatus(x,id,d)).filter(v=>v!=='H'&&v!=='S');
  const present=marks.filter(v=>v==='P').length,unrecorded=marks.filter(v=>!['P','A','L'].includes(v)).length;
  const values=[studentMonthPercent(earned,max),marks.length?studentMonthPercent(present,marks.length):null,fee(e.account),studentMonthScore(x.studentMonthlyAssessments?.[key]?.[id])];
  // Unknown or inapplicable components don't silently become zero, nor do
  // they change the four-part weights or make class positions incomparable.
  const ready=values.every(v=>v!==null)&&!unmarked&&!unrecorded;
  const overall=ready?Math.round(values.reduce((a,v)=>a+v,0)*25)/100:null;
  return [{id,name:e.profile?.name||profile.name||id,roll:e.roll,earned,max,taken,absent,unmarked,tests:tests.length,present,days:marks.length,unrecorded,values,overall,rank:null}];
 });
 for(const r of rows)if(closed&&r.overall!==null)r.rank=1+rows.filter(v=>v.overall!==null&&v.overall>r.overall).length;
 return {start,end,closed,rows};
}
let studentMonthView='list',studentMonthSession='',studentMonthClass='',studentMonthId='',studentMonthKey='',studentMonthSaving=false;
function studentMonthDirectoryAccess(){return WORKSPACE==='owner'&&!!BOOT.cloud&&allowed(8)&&(owner()||advanceFullAdmin());}
function studentMonthAllowed(){return studentMonthDirectoryAccess()&&allowed(12)&&allowed(26);}
function studentMonthToolbar(){
 if(tab!==8||!studentMonthDirectoryAccess())return '';
 return '<nav class="student-month-nav" aria-label="Student tools">'+[['list','Students'],['diary','Student Diary'],...(studentMonthAllowed()?[['report','Student Report']]:[])].map(([key,label])=>'<button type="button" data-student-month-view="'+key+'" aria-pressed="'+(key===studentMonthView)+'">'+label+'</button>').join('')+'</nav>';
}
const studentMonthShort=studentMonthLabels.map(m=>m.slice(0,3));
let studentMonthYear='',studentMonthZoom=100,studentMonthExporting=false;
function studentMonthRoster(x,cls,year){
 return Object.entries(x.familyEnrollments||{}).filter(([,e])=>e?.classId===cls&&!['deleted','disabled'].includes(String(e.status||'').toLowerCase())&&(!e.admissionDate||e.admissionDate<=year+'-12-31')&&(!e.leavingDate||e.leavingDate>=year+'-01-01'||e.reactivationDate&&e.reactivationDate<=year+'-12-31'))
 .map(([id,e])=>({id,name:e.profile?.name||registry.students[id]?.name||registry.students[e.ad]?.name||id,roll:e.roll}))
 .sort((a,b)=>String(a.roll??'').localeCompare(String(b.roll??''),undefined,{numeric:true})||a.name.localeCompare(b.name));
}
function studentMonthCard(x,cls,student,key,now){
 const m=studentMonthModel(x,key,cls.id,now),r=m.rows.find(s=>s.id===student.id);
 const name=studentMonthLabels[Number(key.slice(5))-1]+' '+key.slice(0,4);
 const vals=r?.values||[null,null,null,null];
 const notes=r?[r.taken+' of '+r.tests+' taken; '+r.absent+' absent; '+r.unmarked+' pending. '+r.earned+' / '+r.max+' marks.',r.present+' present / '+r.days+' working days; '+r.unrecorded+' not marked.','Payment for this month only. Siblings share the family ledger.','Monthly score entered by the school.']:['','','',''];
 return {name,year:key.slice(0,4),school:S.school?.name||'The One School System Zafarwal',student:student.name,roll:student.roll,className:cls.name,session:x.name||x.id,id:student.id,
  status:r?(m.closed?'Month ended · '+m.end:'In progress · closes '+m.end):(key>now.slice(0,7)?'Upcoming month':'No eligible working days / no report'),values:vals,notes,
  overall:r?.overall??null,rank:r?.rank??null,complete:m.rows.filter(q=>q.overall!==null).length,count:m.rows.length,r};
}
function studentMonthPaint(card){
 const c=document.createElement('canvas');c.width=1240;c.height=1754;
 const g=c.getContext('2d');if(!g)throw Error('Image generation is unavailable.');
 g.fillStyle='#fffdf6';g.fillRect(0,0,c.width,c.height);
 g.strokeStyle='#9f7727';g.lineWidth=4;g.strokeRect(35,35,1170,1684);
 g.fillStyle='#173f48';g.fillRect(40,40,1160,310);g.fillStyle='#f2d489';g.fillRect(40,347,1160,5);
 const draw=(str,x,y,size,color='#173f48',weight='400',max=1090)=>{g.font=weight+' '+size+'px Arial, sans-serif';g.fillStyle=color;g.fillText(String(str),x,y,max);};
 g.textAlign='center';draw(card.school,620,120,45,'#fffdf6','700',1030);
 draw('MONTHLY STUDENT REPORT',620,209,58,'#fffdf6','700',1060);
 draw(card.name,620,291,43,'#f2d489','700');g.textAlign='left';
 draw(card.student,83,440,58,'#173f48','700',1060);
 draw([card.className,card.roll?'Roll '+card.roll:'',card.id,card.session].filter(Boolean).join('   ·   '),83,505,32);
 draw(card.status,83,566,32,'#546773');
 const labels=['Friday Tests','Attendance','Monthly Fee','Teacher Progress','Overall','Class Position'];
 const values=[...card.values.map(studentMonthFormat),studentMonthFormat(card.overall),card.rank===null?'—':'#'+card.rank];
 const notes=[...card.notes,'Each of the four sections has equal weight.',card.complete+' / '+card.count+' complete in this class.'];
 for(let i=0;i<6;i++){
  const x=82+553*(i%2),y=641+306*Math.floor(i/2);
  g.fillStyle=i<4?'#f1f6f5':'#173f48';g.fillRect(x,y,523,270);
  g.strokeStyle='#ba9b54';g.lineWidth=2;g.strokeRect(x,y,523,270);
  const ink=i<4?'#173f48':'#fffdf6';
  draw(labels[i],x+28,y+57,36,ink,'700',465);
  draw(values[i],x+28,y+151,74,ink,'700',465);
  let line='',lines=[];g.font='27px Arial, sans-serif';
  for(const word of notes[i].split(/\s+/)){const next=[line,word].filter(Boolean).join(' ');if(g.measureText(next).width>460&&line){lines.push(line);line=word;}else line=next;}
  if(line)lines.push(line);lines.slice(0,2).forEach((s,j)=>draw(s,x+28,y+206+j*35,27,ink,'400',467));
 }
 g.textAlign='center';draw('A4 STUDENT REPORT  ·  '+card.name,620,1650,29,'#546773','600');
 const url=c.toDataURL('image/jpeg',0.9);c.width=1;c.height=1;return url;
}
function studentMonthPdf(jpegs){
 if(!Array.isArray(jpegs)||jpegs.length!==12)throw Error('Expected twelve monthly images.');
 const enc=new TextEncoder(),chunks=[],offsets=[0];let bytes=0;
 const put=(v)=>{const b=typeof v==='string'?enc.encode(v):v;chunks.push(b);bytes+=b.length;};
 const obj=(n,value)=>{offsets[n]=bytes;put(n+' 0 obj\n');put(value);put('\nendobj\n');};
 put('%PDF-1.4\n');put(new Uint8Array([37,226,227,207,211,10]));
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count 12 /Kids ['+jpegs.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(let i=0;i<12;i++){
  const n=3+i*3,jpeg=Uint8Array.from(atob(jpegs[i].split(',')[1]),c=>c.charCodeAt(0));
  obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /XObject << /Report '+(n+2)+' 0 R >> >> /Contents '+(n+1)+' 0 R >>');
  const stream='q 595.17 0 0 841.89 0.053 0 cm /Report Do Q\n';
  obj(n+1,'<< /Length '+enc.encode(stream).length+' >>\nstream\n'+stream+'endstream');
  offsets[n+2]=bytes;put((n+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n');put(jpeg);put('\nendstream\nendobj\n');
 }
 const xref=bytes;
 put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(let i=1;i<offsets.length;i++)put(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
function studentMonthSaveFile(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function studentMonthPrint(jpegs){
 const frame=document.createElement('iframe');frame.title='Print A4 student reports';frame.style.cssText='position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0;';
 frame.srcdoc='<!doctype html><meta charset="utf-8"><title>A4 Student Reports</title><style>@page{size:A4;margin:0}html,body{margin:0;padding:0}img{display:block;width:210mm;height:297mm;break-after:page}img:last-child{break-after:auto}</style>'+jpegs.map(url=>'<img alt="" src="'+url+'">').join('');
 frame.addEventListener('load',()=>{try{frame.contentWindow.focus();frame.contentWindow.addEventListener('afterprint',()=>frame.remove(),{once:true});frame.contentWindow.print();}catch(err){frame.remove();toast('Print is unavailable in this app. Download PDF and print from your PDF viewer.');}},{once:true});
 document.body.append(frame);setTimeout(()=>frame.remove(),180000);
}
async function studentMonthExport(mode){
 if(studentMonthExporting||tab!==8||studentMonthView!=='report'||!studentMonthAllowed())return;
 const x=current(),cls=x?.classes?.find(c=>c.id===studentMonthClass),year=studentMonthYear;
 const student=cls&&studentMonthRoster(x,cls.id,year).find(s=>s.id===studentMonthId);
 if(!student)return;
 const out=document.querySelector('[data-student-month-export-status]'),buttons=[...document.querySelectorAll('[data-student-month-export]')];
 studentMonthExporting=true;buttons.forEach(b=>b.disabled=true);if(out)out.textContent='Preparing all 12 A4 pages…';
 try{
  const now=taToday(),jpegs=[];
  for(let i=1;i<=12;i++){
   const key=year+'-'+String(i).padStart(2,'0');jpegs.push(studentMonthPaint(studentMonthCard(x,cls,student,key,now)));
   await new Promise(r=>setTimeout(r,0));
   if(tab!==8||!studentMonthAllowed()||studentMonthView!=='report'||studentMonthId!==student.id||studentMonthClass!==cls.id||studentMonthYear!==year)return;
  }
  if(mode==='print')studentMonthPrint(jpegs);
  else studentMonthSaveFile(studentMonthPdf(jpegs),'Student-Report-'+student.id.replace(/[^a-z\d_-]/gi,'')+'-'+year+'.pdf');
  if(out)out.textContent=mode==='print'?'Print opened. If no dialog appears, download the PDF.':'A4 PDF prepared (12 pages).';
 }catch(err){if(out)out.textContent='Could not create the file. '+(err.message||'Please retry.');}
 finally{studentMonthExporting=false;buttons.forEach(b=>b.disabled=false);if(out?.textContent.startsWith('Preparing'))out.textContent='';}
}
function studentMonthPage(x){
 if(!studentMonthAllowed())return '';
 if(x.id!==studentMonthSession){studentMonthSession=x.id;studentMonthClass='';studentMonthId='';studentMonthKey='';studentMonthYear='';studentMonthZoom=100;}
 const now=taToday(),year=String(x.start).slice(0,4);
 const years=Array.from({length:Math.min(12,Math.max(1,Number(String(x.end).slice(0,4))-Number(year)+1))},(_,i)=>String(Number(year)+i));
 if(!years.includes(studentMonthYear))studentMonthYear=years.includes(now.slice(0,4))?now.slice(0,4):years[0];
 if(!studentMonthKey.startsWith(studentMonthYear+'-'))studentMonthKey=studentMonthYear+'-'+(studentMonthYear===now.slice(0,4)?now.slice(5,7):'01');
 const classes=x.classes||[],cls=classes.find(c=>c.id===studentMonthClass),roster=cls?studentMonthRoster(x,cls.id,studentMonthYear):[],student=roster.find(r=>r.id===studentMonthId);
 const choice=(attr,id,label,selected)=>'<button type="button" '+attr+'="'+esc(id)+'" aria-pressed="'+(id===selected)+'">'+esc(label)+'</button>';
 const choices='<div class="sm-heading"><h3>Class</h3>'+(years.length>1?'<label>Year <select aria-label="Report year" data-student-month-field="year">'+years.map(y=>opt(y,y,studentMonthYear)).join('')+'</select></label>':'')+'</div><div class="sm-choices">'+classes.map(c=>choice('data-sm-class',c.id,c.name,studentMonthClass)).join('')+'</div>'+
 (cls?'<h3>Student</h3><div class="sm-choices">'+(roster.length?roster.map(s=>choice('data-sm-student',s.id,[s.roll,s.name].filter(Boolean).join(' · '),studentMonthId)).join(''):'<p>No students for this class and year.</p>')+'</div>':'');
 let content='';
 if(student){
  const card=studentMonthCard(x,cls,student,studentMonthKey,now),r=card.r,idx=Number(studentMonthKey.slice(5))-1;
  content='<h3 class="sm-report-label">'+esc(student.name)+' · '+esc(card.name)+'</h3><div class="sm-months" aria-label="Twelve months">'+studentMonthShort.map((name,i)=>choice('data-sm-month',String(i+1).padStart(2,'0'),name,studentMonthKey.slice(5))).join('')+'</div>'+
  '<div class="sm-controls"><button type="button" data-sm-step="-1" aria-label="Previous month" '+(idx===0?'disabled':'')+'>‹</button><button type="button" data-sm-zoom="-25" aria-label="Zoom out">−</button><output data-sm-zoom-label>'+studentMonthZoom+'%</output><button type="button" data-sm-zoom="25" aria-label="Zoom in">+</button><button type="button" data-sm-step="1" aria-label="Next month" '+(idx===11?'disabled':'')+'>›</button></div>'+
  '<div class="sm-frame"><img class="sm-image" style="--sm-zoom:'+studentMonthZoom+'%" src="'+studentMonthPaint(card)+'" width="1240" height="1754" alt="'+esc([card.name,card.student,card.status,...card.values.map((v,i)=>['Friday Tests','Attendance','Monthly Fee','Teacher Progress'][i]+' '+studentMonthFormat(v)),'Overall '+studentMonthFormat(card.overall),card.rank===null?'Position pending':'Position '+card.rank].join(' · '))+'"></div>'+
  '<div class="sm-controls sm-export"><button type="button" data-student-month-export="print">Print A4</button><button class="primary" type="button" data-student-month-export="pdf">Download PDF</button></div><p class="sm-status" role="status" data-student-month-export-status>12 A4 pages · January–December</p>'+
  (r&&owner()&&writable(8,x)?'<form data-student-month-assessment><label>Teacher Progress (%)<input name="score" type="number" min="0" max="100" step="0.01" value="'+(r.values[3]??'')+'" required></label><button class="primary" '+(studentMonthSaving?'disabled':'')+'>Save Teacher Progress</button><output role="status"></output></form>':'');
 }
 return picker(x)+'<section class="panel student-month-page">'+studentMonthToolbar()+'<h2>Monthly Student Report</h2>'+choices+content+'</section>';
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-student-month-view]');if(!b||tab!==8||!studentMonthDirectoryAccess())return;
 const next=b.dataset.studentMonthView;
 if(next==='diary'){window.AdvanceOpenStudentDiary?.().catch(err=>toast(err.message||'Unable to open diary'));return;}
 if(next==='list'||next==='report'&&studentMonthAllowed()){if(next==='report'&&studentMonthView!=='report'){studentMonthClass='';studentMonthId='';studentMonthZoom=100;}studentMonthView=next;render();}
});
document.addEventListener('click',e=>{
 if(tab!==8||!studentMonthAllowed()||studentMonthView!=='report')return;
 const b=e.target.closest?.('.student-month-page button');if(!b)return;
 const d=b.dataset;
 if(d.smClass!==undefined){studentMonthClass=d.smClass;studentMonthId='';studentMonthZoom=100;render();}
 else if(d.smStudent!==undefined){studentMonthId=d.smStudent;studentMonthZoom=100;render();}
 else if(d.smMonth!==undefined){studentMonthKey=studentMonthYear+'-'+d.smMonth;studentMonthZoom=100;render();}
 else if(d.smStep!==undefined){
  const step=Number(studentMonthKey.slice(5))+Number(d.smStep);
  if(step>=1&&step<=12){studentMonthKey=studentMonthYear+'-'+String(step).padStart(2,'0');studentMonthZoom=100;render();}
 }else if(d.smZoom!==undefined){
  studentMonthZoom=Math.max(75,Math.min(200,studentMonthZoom+Number(d.smZoom)));
  const box=b.closest('.student-month-page');box.querySelector('.sm-image')?.style.setProperty('--sm-zoom',studentMonthZoom+'%');
  const label=box.querySelector('[data-sm-zoom-label]');if(label)label.textContent=studentMonthZoom+'%';
 }else if(d.studentMonthExport)void studentMonthExport(d.studentMonthExport);
});
document.addEventListener('change',e=>{
 if(tab!==8||!studentMonthAllowed()||studentMonthView!=='report'||e.target.dataset?.studentMonthField!=='year')return;
 studentMonthYear=e.target.value;studentMonthKey='';studentMonthId='';studentMonthZoom=100;render();
});
document.addEventListener('submit',async e=>{
 const form=e.target;if(!form.matches?.('[data-student-month-assessment]'))return;
 e.preventDefault();
 const x=current(),key=studentMonthKey,id=studentMonthId,raw=new FormData(form).get('score');
 if(studentMonthSaving||tab!==8||studentMonthView!=='report'||!studentMonthAllowed()||!owner()||!x||!writable(8,x)||!x.familyEnrollments?.[id]||!raw||!/^\d{4}-(0[1-9]|1[0-2])$/.test(key))return;
 const value=studentMonthScore(Number(raw));if(value===null)return;
 const prior=x.studentMonthlyAssessments,next={...prior,[key]:{...prior?.[key],[id]:value}};
 const out=form.querySelector('output'),b=form.querySelector('button');
 studentMonthSaving=true;b.disabled=true;out.textContent='Saving…';
 try{x.studentMonthlyAssessments=next;if(!save())throw Error('Could not queue save');await BOOT.flush();studentMonthSaving=false;toast('Teacher progress saved.');if(out.isConnected)render();}
 catch(err){if(x.studentMonthlyAssessments===next){if(prior===undefined)delete x.studentMonthlyAssessments;else x.studentMonthlyAssessments=prior;}if(out.isConnected)out.textContent='Save not confirmed. '+(err.message||'Please retry.');}
 finally{studentMonthSaving=false;if(b.isConnected)b.disabled=false;}
});
