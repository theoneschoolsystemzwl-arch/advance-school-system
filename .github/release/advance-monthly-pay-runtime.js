// Owner-authorized daily salary policy; no changes to saved or pre-effective payroll.
const advanceMonthlyPolicyCache=new Map();
function advanceMonthlyPolicyFor(id,month){
 let s=advanceMonthlyPolicyCache.get(id);
 if(!s){s={loading:true};advanceMonthlyPolicyCache.set(id,s);BOOT.advanceMonthlyPolicyRead(id).then(v=>s.value=v).catch(e=>s.error=e.message).finally(()=>{s.loading=false;if([28,29,38,39,40,41,44,46,47].includes(tab))render()})}
 if(s.loading)return {loading:true};if(s.error)return {error:s.error};
 const policy=s.value;if(!policy)return {policy:null};
 const effective=[...(policy.previous||[]),policy].filter(p=>p.effectiveMonth<=month).sort((a,b)=>b.effectiveMonth.localeCompare(a.effectiveMonth))[0];return {policy:effective||null}
}
function advanceMonthlyPolicyCalculation({x,t,month,pkg,basic,attendance,policy}){
 if(policy.payPackage!==pkg)throw Error('Payroll package changed. Owner must confirm a new daily policy for this package.');
 const basicPaisa=Math.round(Number(basic)*100);
 if(!Number.isSafeInteger(basicPaisa)||basicPaisa<policy.minimumPaisa)throw Error('Agreement pay is below the approved lawful wage floor. Update Agreement before generating.');
 const monthly=advanceAnnualMonthlyBase({month,agreementPaisa:basicPaisa,payPackage:pkg,attendance,join:t.joiningDate,leave:t.leavingDate,protectedDay:d=>taAuto(x,d)==='H'});
 const worked=advanceStatutoryOvertime({month,agreementPaisa:basicPaisa,attendance,timing:d=>taTiming(x,d),holiday:d=>taAuto(x,d),join:t.joiningDate,leave:t.leavingDate});
 return {...monthly,overtimePaisa:worked.paisa,extraMinutes:worked.minutes,monthlyPayPaisa:monthly.basePaisa+worked.paisa};
}
function advanceDailyTeacherResult(old,m,adjust){
 const n=v=>Math.max(0,Math.round(Number(v)||0)),base=Math.round(m.basePaisa/100),overtime=Math.ceil(m.overtimePaisa/100),gross=base+overtime+n(adjust.bonus)+n(adjust.previous),net=Math.max(0,gross-n(adjust.advance)-n(adjust.cut)-n(adjust.tax)-n(adjust.fine)),paid=Math.min(net,n(adjust.paid));
 return {...old,payRuleVersion:'daily-annual-v1',perDay:Math.round(m.dailyRatePaisa/100),workingDays:m.workingDays,eligibleDays:m.eligibleDays,absentDays:m.personalDays,presentDays:m.eligibleDays-m.personalDays,baseAttendancePay:base,attendanceDeduction:Math.round(m.deductionPaisa/100),overtimePay:overtime,overtimeMinutes:m.extraMinutes,sundayBonus:0,holidayPay:0,gross,net,paid,balance:net-paid,status:paid===net?'Paid':paid?'Partial Paid':'Pending'}
}
