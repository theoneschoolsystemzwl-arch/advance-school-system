
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/pilot.js','utf8');
const classes=Array.from({length:11},(_,i)=>({id:'class'+i,name:'Grade '+i,active:true,sections:i%2?[]:[{id:'A'}],subjects:[{id:'m',name:'Math',marks:100},{id:'e',name:'English',marks:50}]}));
const x={id:'2026',status:'Active',start:'2026-01-01',end:'2026-12-31',classes,terms:[0,1,2].map(i=>({i})),familyAccounts:{},familyEnrollments:{},rollSequences:{},yearResults:{},fridayExamResults:{},tossAttendance:{student:{}}};
const r={parents:{},students:{},nextAdmission:121,nextAccount:21},A={sessions:[x],familyRegistry:r};const S={academic:A};
for(let i=1;i<=20;i++){
 const ac='AC'+i,p={number:ac,name:'Father '+i+' (Demo)',father:{name:'Father '+i+' (Demo)',photo:'original'},mother:{name:'Mother '+i+' (Demo)'},admissionDate:'2026-01-01'};
 r.parents[ac]=p;x.familyAccounts[ac]={number:ac,profile:JSON.parse(JSON.stringify(p)),feeLedgerPayments:i===1?[{id:'payment'}]:[]};
 for(let j=0;j<6;j++){
 const id='ST'+((i-1)*6+j+1),profile={ad:id,account:ac,name:id+' (Demo)',gender:'Male',admissionDate:'2026-01-01',photo:'original-'+id};r.students[id]=profile;x.familyEnrollments[id]={ad:id,account:ac,profile:JSON.parse(JSON.stringify(profile)),classId:'class'+j,sectionId:'A',roll:i,admissionDate:'2026-01-01',feeReferences:i===1?{monthlyFee:220000}:{}};
 }
}
x.yearResults.ST1={0:[{subject:'m',name:'Math',maximum:100,obtained:0}]};
x.fridayExamResults['2026-01-02']={ST1:[{subject:'__friday_total__',obtained:0,maximum:100}]};
x.tossAttendance.student.ST1={'2026-01-01':'A'};
const ctx={location:{hostname:'toss-school-seventeen.web.app'},BOOT:{mode:'owner',cloud:true},owner:()=>true,WORKSPACE:'owner',current:()=>A.sessions[0],A,S,registry:r,clone:v=>JSON.parse(JSON.stringify(v)),document:{getElementById:()=>true,createElement:()=>({getContext:()=>({scale(){},fillRect(){},beginPath(){},arc(){},fill(){},fillText(){}}),toDataURL:()=>'data:image/png;base64,TEST'})},feeFields:[['monthlyFee'],['transport'],['examFund'],['fridayTestFund'],['securityFee'],['booksFee'],['uniformFee']],feeStructureValues:()=>({monthlyFee:150000,transport:200000,examFund:250000,fridayTestFund:300000,securityFee:250000,booksFee:120000,uniformFee:200000}),taToday:()=>'2026-12-10',taAuto:(_,d)=>d==='2026-01-04',taStatus:(v,id,d)=>v.tossAttendance.student[id]?.[d]||'',days:()=>['2026-01-01','2026-01-02','2026-01-04','2026-12-10','2026-12-11'],afrDates:(_,t)=>[['2026-01-02'],['2026-04-10'],['2026-12-04','2026-12-11']][t.i],afrSaved:(v,id,d)=>v.fridayExamResults[d]?.[id]?.length?{value:0}:null,TextEncoder};
vm.createContext(ctx);vm.runInContext(src+'\nglobalThis.plan=s17DemoPlan;globalThis.next=s17DemoNext;',ctx);
assert.equal(ctx.next(),1);const original=JSON.stringify(S);const p=ctx.plan(1,20);
assert.equal(JSON.stringify(S),original);assert.equal(p.x.yearResults.ST1[0][0].obtained,0);assert.equal(p.x.fridayExamResults['2026-01-02'].ST1[0].obtained,0);assert.equal(p.x.tossAttendance.student.ST1['2026-01-01'],'A');assert.equal(p.x.tossAttendance.student.ST1['2026-12-11'],undefined);assert.equal(p.x.fridayExamResults['2026-12-11'],undefined);assert.equal(p.x.familyEnrollments.ST1.feeReferences.monthlyFee,220000);assert.equal(p.r.parents.AC1.father.photo,'original');assert.equal(p.x.familyAccounts.AC1.feeLedgerPayments.length,1);
p.x.s17DemoImport={repaired20:true};A.sessions[0]=p.x;Object.assign(r,p.r);
assert.equal(ctx.next(),21);const q=ctx.plan(21,22);assert.equal(q.counts.families,2);assert.equal(q.counts.children,12);assert.equal(new Set(Object.values(q.x.familyEnrollments).filter(e=>e.account==='AC21').map(e=>e.classId)).size,6);assert.equal(q.r.students.ST121.admissionDate,'2026-01-01');assert.equal(q.r.students.ST121.loginStatus,'Not provisioned');assert.equal(q.x.familyEnrollments.ST121.feeReferences.monthlyFee,150000);
assert.equal(q.x.familyAccounts.AC21.profile.father.cnic,'DEMO-AC21-F');
assert.throws(()=>ctx.plan(20,21),/Invalid batch/);ctx.location.hostname='toss-school-one.web.app';assert.throws(()=>ctx.plan(21,22),/School 17/);ctx.location.hostname='toss-school-seventeen.web.app';ctx.BOOT.mode='admin';assert.throws(()=>ctx.plan(21,22),/School 17/);
console.log('S17 importer: preview purity, ownership/host, six distinct classes, zero/payment/photo preservation, future-date guard, sequential IDs passed.');
