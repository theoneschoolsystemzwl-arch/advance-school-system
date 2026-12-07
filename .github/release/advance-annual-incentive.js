// Proposed TOSS annual-incentive engine. All money is integer paisa.
// Statutory wages/overtime are separate and are never deferred or clawed back here.
const advanceAnnualVersion='annual-2026-v1';
const advanceAnnualEligible=contract=>['permanent','1 year','one year','12 months','for year','for 1 year'].includes(String(contract||'').trim().toLowerCase());
const aaDay=d=>new Date(d+'T00:00:00Z').getUTCDay();
const aaShift=(d,n)=>{const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10)};
const aaMonth=m=>{if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))throw Error('Invalid pay month');const first=m+'-01',out=[];for(let d=first;d.startsWith(m);d=aaShift(d,1))out.push(d);return out};
const aaMin=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
const aaMoney=v=>{if(!Number.isSafeInteger(v)||v<0)throw Error('Invalid paisa amount');return v};
function advanceAnnualMonth({month,agreementPaisa,payPackage,contract,attendance={},timing,join='',leave='',asOf,protectedDay=()=>false}){
 if(!['silver','gold','platinum'].includes(payPackage))throw Error('Invalid package');
 const days=aaMonth(month),rate=aaMoney(agreementPaisa)/days.filter(d=>aaDay(d)!==0).length;
 if(!asOf||asOf<days.at(-1))throw Error('Annual incentive requires a completed month');
 const within=d=>(!join||d>=join)&&(!leave||d<=leave);
 const marked=d=>String(attendance[d]?.payDayStatus||attendance[d]?.status||'').trim().toLowerCase();
 const absent=d=>!protectedDay(d)&&['absent','a','unauthorized','unapproved absence','personal leave','personal-leave'].includes(marked(d));
 const timely=d=>{
  if(!within(d)||d>asOf||absent(d))return false;
  if(protectedDay(d))return true;
  const r=attendance[d]||{},m=marked(d);if(['approved','approved leave','approved-leave','leave','late'].includes(m)||r.approvedLeave||r.late||r.leaveOut)return false;
  const t=timing(d)||{},a=aaMin(t.assemblyTime),b=aaMin(t.schoolOff),i=aaMin(r.checkIn??r.in),o=aaMin(r.checkOut??r.out);
  return a!==null&&b!==null&&b>a&&i!==null&&o!==null&&i<=a&&o>=b;
 };
 let personalAbsences=0,qualifiedSundays=[],extraPaisa=0,extraMinutes=0,unknownDays=[];
 for(const d of days){
  if(!within(d))continue;
  if(aaDay(d)===0){if([1,2,3,4,5,6].every(k=>timely(aaShift(d,-k))))qualifiedSundays.push(d);continue}
  if(absent(d)){personalAbsences++;continue}
  if(protectedDay(d))continue;
  const r=attendance[d]||{},t=timing(d)||{},a=aaMin(t.assemblyTime),b=aaMin(t.schoolOff),i=aaMin(r.checkIn??r.in),o=aaMin(r.checkOut??r.out);
  if(i===null||o===null||a===null||b===null||o<=i||b<=a){if(!marked(d))unknownDays.push(d);continue}
  if(payPackage==='silver')continue;
  const ranges=[[i,Math.min(o,a)],[Math.max(i,b),o]];
  const exclusions=[[aaMin(r.overtimeIn),aaMin(r.overtimeOut)],[aaMin(r.leaveOut),aaMin(r.leaveIn)]].filter(([s,e])=>s!==null&&e!==null&&e>s).sort((a,b)=>a[0]-b[0]);
  let minutes=0;
  for(const [s,e] of ranges){if(e<=s)continue;let cursor=s;for(const [x,y] of exclusions){if(y<=cursor||x>=e)continue;minutes+=Math.max(0,Math.min(x,e)-cursor);cursor=Math.max(cursor,y);if(cursor>=e)break}minutes+=Math.max(0,e-cursor)}
  extraMinutes+=minutes;extraPaisa+=rate*minutes/(b-a);
 }
 const eligible=advanceAnnualEligible(contract);
 const sundayPaisa=eligible&&personalAbsences<=4?Math.round(rate*qualifiedSundays.length):0;
 return {version:advanceAnnualVersion,month,payPackage,eligible,agreementPaisa,nonSundayDays:days.filter(d=>aaDay(d)!==0).length,personalAbsences,qualifiedSundays:eligible&&personalAbsences<=4?qualifiedSundays:[],sundayPaisa,extraMinutes:eligible?extraMinutes:0,extraPaisa:eligible?Math.round(extraPaisa):0,priorForfeitPaisa:eligible?Math.round(rate*Math.max(0,personalAbsences-4)):0,unknownDays};
}
function advanceAnnualClose(previous,snapshot){
 // Caller MUST atomically write this result and finalized payslip, using revision checks.
 if(snapshot.version!==advanceAnnualVersion||!snapshot.eligible)throw Error('Not an eligible annual incentive');
 if(snapshot.unknownDays?.length)throw Error('Complete attendance before finalizing annual incentive');
 const history=previous?.history||[];const existing=history.find(x=>x.month===snapshot.month);
 if(existing)return {ledger:previous,entry:existing,replayed:true};
 if(history.at(-1)?.month>=snapshot.month)throw Error('Finalize unique pay months chronologically');
 let count=previous?.count||0,balance=aaMoney(previous?.balancePaisa||0);
 if(!Number.isInteger(count)||count<0||count>11)throw Error('Invalid annual cycle');
 const forfeitedPaisa=Math.min(balance,aaMoney(snapshot.priorForfeitPaisa));
 balance=balance-forfeitedPaisa+aaMoney(snapshot.sundayPaisa)+aaMoney(snapshot.extraPaisa);
 count++;
 const payoutPaisa=count===12?balance:0,entry={...snapshot,forfeitedPaisa,payoutPaisa,cycleMonth:count};
 return {entry,replayed:false,ledger:{version:advanceAnnualVersion,count:count===12?0:count,balancePaisa:count===12?0:balance,history:[...history,entry]}};
}
// Monthly base for review: ordinary daily pay is independent of Sunday incentives.
function advanceAnnualMonthlyBase({month,agreementPaisa,payPackage,attendance={},join='',leave='',protectedDay=()=>false,lawfulOvertimePaisa=0,contractualOvertimePaisa=0}){
 const days=aaMonth(month).filter(d=>aaDay(d)!==0),base=aaMoney(agreementPaisa);
 if(!['silver','gold','platinum'].includes(payPackage))throw Error('Invalid package');
 const eligible=days.filter(d=>(!join||d>=join)&&(!leave||d<=leave));
 const personal=eligible.filter(d=>!protectedDay(d)&&['absent','a','unauthorized','unapproved absence','personal leave','personal-leave'].includes(String(attendance[d]?.payDayStatus||attendance[d]?.status||'').toLowerCase()));
 const deduction=Math.round(base*personal.length/days.length),prorated=Math.round(base*eligible.length/days.length);
 const legalOT=aaMoney(lawfulOvertimePaisa),packageOT=payPackage==='gold'||payPackage==='silver'?aaMoney(contractualOvertimePaisa):0;
 return {workingDays:days.length,eligibleDays:eligible.length,personalDays:personal.length,dailyRatePaisa:Math.round(base/days.length),basePaisa:prorated-deduction,deductionPaisa:deduction,overtimePaisa:Math.max(legalOT,packageOT),monthlyPayPaisa:prorated-deduction+Math.max(legalOT,packageOT)};
}
function advanceStatutoryOvertime({month,agreementPaisa,attendance={},timing,holiday,join='',leave=''}){
 const dates=aaMonth(month),dayRate=aaMoney(agreementPaisa)/dates.filter(d=>aaDay(d)!==0).length;
 let paisa=0,minutes=0;
 for(const d of dates){if(join&&d<join||leave&&d>leave)continue;
  const r=attendance[d]||{},t=timing(d)||{},a=aaMin(t.assemblyTime),b=aaMin(t.schoolOff);
  const intervals=[[aaMin(r.checkIn??r.in),aaMin(r.checkOut??r.out)],[aaMin(r.overtimeIn),aaMin(r.overtimeOut)]].filter(([s,e])=>s!==null&&e!==null&&e>s).sort((a,b)=>a[0]-b[0]);
  if(!intervals.length)continue;
  if(a===null||b===null||b<=a)throw Error('School timings required to calculate payable overtime.');
  const merged=[];for(const [s,e]of intervals){if(merged.length&&s<=merged.at(-1)[1])merged.at(-1)[1]=Math.max(e,merged.at(-1)[1]);else merged.push([s,e])}
  const h=holiday(d),leaveFrom=aaMin(r.leaveOut),leaveTo=aaMin(r.leaveIn);
  const outside=(s,e)=>{if(e<=s)return 0;return Math.max(0,e-s-(leaveFrom!==null&&leaveTo!==null?Math.max(0,Math.min(e,leaveTo)-Math.max(s,leaveFrom)):0))};
  const count=merged.reduce((n,[s,e])=>n+(h==='H'||h==='S'||aaDay(d)===0?outside(s,e):outside(s,Math.min(e,a))+outside(Math.max(s,b),e)),0);
  minutes+=count;paisa+=dayRate*count/(b-a)*(h==='H'?3:2);
 }
 return {minutes,paisa:Math.ceil(paisa)};
}
if(typeof module!=='undefined')module.exports={advanceAnnualEligible,advanceAnnualMonth,advanceAnnualClose,advanceAnnualMonthlyBase,advanceStatutoryOvertime};
