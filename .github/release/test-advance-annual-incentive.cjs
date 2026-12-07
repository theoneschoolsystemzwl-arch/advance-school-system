const assert=require('node:assert/strict');
const {advanceAnnualMonth,advanceAnnualClose,advanceAnnualMonthlyBase,advanceStatutoryOvertime}=require('./advance-annual-incentive.js');
const {advanceSmartSalary}=require('./advance-smart-salary.js');
const attendance={};for(let d=new Date('2026-12-01');d<=new Date('2027-01-31');d.setUTCDate(d.getUTCDate()+1)){attendance[d.toISOString().slice(0,10)]={in:'07:00',out:'15:00',overtimeIn:'14:30',overtimeOut:'15:00'}}
const args={month:'2027-01',agreementPaisa:1000000,contract:'1 Year',timing:()=>({assemblyTime:'08:00',schoolOff:'14:00'}),attendance,asOf:'2027-01-31'};
const silver=advanceAnnualMonth({...args,payPackage:'silver'});assert.equal(silver.nonSundayDays,26);assert.equal(silver.qualifiedSundays.length,5);assert.equal(silver.extraPaisa,0);assert.equal(silver.sundayPaisa,192308);
const gold=advanceAnnualMonth({...args,payPackage:'gold'});assert.equal(gold.extraMinutes,26*90);assert.equal(gold.extraPaisa,250000);assert.deepEqual(advanceAnnualMonth({...args,payPackage:'platinum'}).extraPaisa,gold.extraPaisa);
assert.equal(advanceAnnualMonth({...args,payPackage:'gold',contract:'6 Months'}).eligible,false);
const absent={...attendance};for(const day of ['01','02','04','05','06','07'])absent['2027-01-'+day]={payDayStatus:'absent'};
const missed=advanceAnnualMonth({...args,payPackage:'silver',attendance:absent});assert.equal(missed.sundayPaisa,0);assert.equal(missed.priorForfeitPaisa,76923);
let ledger;for(let i=1;i<=12;i++){const month='2027-'+String(i).padStart(2,'0');const s={...silver,month};const r=advanceAnnualClose(ledger,s);ledger=r.ledger;assert.equal(r.entry.payoutPaisa,i===12?12*silver.sundayPaisa:0);assert.equal(advanceAnnualClose(ledger,s).replayed,true)}assert.equal(ledger.count,0);assert.equal(ledger.balancePaisa,0);
assert.throws(()=>advanceAnnualClose(null,{...silver,unknownDays:['2027-01-01']}));
assert.throws(()=>advanceAnnualMonth({...args,payPackage:'silver',asOf:'2027-01-20'}));
let r=advanceSmartSalary({degrees:[{degree:'Matric Arts',status:'pass'}],lawfulBasic:40000});assert.equal(r.points,25);assert.equal(r.agreementPay,42500);
r=advanceSmartSalary({degrees:[{degree:'Matric Science',status:'pass',total:100,obtained:75}],computer:true,computerYears:1,experience:[{school:'A',start:'2020-01-01',end:'2021-01-01',certificateVerified:true}],lawfulBasic:40000,pointRate:100,adjustment:-1000});assert.equal(r.points,61);assert.equal(r.agreementPay,45100);
const monthly=advanceAnnualMonthlyBase({...args,payPackage:'silver',attendance:absent});assert.equal(monthly.basePaisa,769231);assert.equal(monthly.workingDays,26);assert.equal(monthly.personalDays,6);
assert.equal(advanceAnnualMonthlyBase({...args,payPackage:'platinum',contractualOvertimePaisa:50000}).overtimePaisa,0);
assert.equal(advanceAnnualMonthlyBase({...args,payPackage:'platinum',lawfulOvertimePaisa:50000}).overtimePaisa,50000);
let l=advanceAnnualClose(null,silver).ledger;let forfeited=advanceAnnualClose(l,{...missed,month:'2027-02'});assert.equal(forfeited.ledger.balancePaisa,silver.sundayPaisa-missed.priorForfeitPaisa);
assert.equal(advanceAnnualClose({count:1,balancePaisa:1,history:[]},{...missed,month:'2027-02'}).ledger.balancePaisa,0);
const overtime=advanceStatutoryOvertime({month:'2027-01',agreementPaisa:2600000,attendance:{'2027-01-04':{in:'07:00',out:'15:00',overtimeIn:'14:00',overtimeOut:'15:00'},'2027-01-03':{in:'08:00',out:'14:00'}},timing:()=>({assemblyTime:'08:00',schoolOff:'14:00'}),holiday:d=>d==='2027-01-03'?'S':''});assert.equal(overtime.minutes,480);assert.equal(overtime.paisa,266667);
const noSun=advanceAnnualMonthlyBase({month:'2027-01',agreementPaisa:2600000,payPackage:'silver',attendance:{'2027-01-04':{payDayStatus:'absent'},'2027-01-05':{payDayStatus:'approved leave'}}});assert.equal(noSun.basePaisa,2500000);
console.log('Annual incentive and Smart Salary review tests passed');
;(async()=>{
 const fs=require('node:fs'),vm=require('node:vm'),data=new Map(),doc=(db,...parts)=>parts.join('/');
 const f={authentication:{currentUser:{uid:'owner'}},db:{doc,runTransaction:async(_,fn)=>{const writes=new Map(),tx={get:async k=>({exists:()=>data.has(k),data:()=>data.get(k)}),set:(k,v)=>writes.set(k,v)};const out=await fn(tx);for(const [k,v]of writes)data.set(k,v);return out}}};
 const c={console,advanceSalaryPolicyRef:()=>({f}),database:()=>0,mode:'owner',OWNER_UID:'owner'};vm.createContext(c);
 vm.runInContext(fs.readFileSync(__dirname+'/advance-annual-incentive.js','utf8')+'\n'+fs.readFileSync(__dirname+'/advance-annual-storage-client.js','utf8'),c);
 data.set('advanceMonthlyPayPolicies/T1',{effectiveMonth:'2027-01',confirmed:true,forfeitureConfirmed:true});
 const pay=async(month,rev,sundayPaisa,extraPaisa,priorForfeitPaisa)=>{
 const sessionId='s'+month,employeeId='T1',snapshot={version:'annual-2026-v1',month,eligible:true,payPackage:'gold',sundayPaisa,extraPaisa,priorForfeitPaisa,unknownDays:[],qualifiedSundays:[],extraMinutes:0};
 return c.advanceAnnualPayWrite({sessionId,id:employeeId+'_'+month,employeeId,expected:0,record:{month,sessionId,teacherId:employeeId,gross:1000,net:1000,paid:0,balance:1000},snapshot,expectedAnnual:rev});
 };
 await pay('2027-01',0,10000,5000,0);await pay('2027-02',1,0,8000,20000);
 const l=data.get('advanceAnnualIncentive/T1');assert.equal(l.sundayBalancePaisa,0);assert.equal(l.extraBalancePaisa,13000);assert.equal(l.balancePaisa,13000);
 await assert.rejects(pay('2027-02',1,0,8000,20000));
 console.log('PASS prospective policy and protected split annual rewards');
})().catch(e=>{console.error(e);process.exitCode=1})
