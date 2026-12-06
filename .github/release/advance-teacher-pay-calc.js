/* Adapted from TOSS recovery-source/public/modules/TeacherAttendance.js,
 * commit 314ab0578055c14db5e7ff806beb1d7f61b8bb8d, lines 1280-1495.
 * Currency PKR, normalized school-week rate, separated bonus ledger. */
function teacherPayCalculate({dates,attendance,timing,holiday,basic,system,bonusRule,overtimeMode,adjust,openingBonus=0,join='',leave=''}) {
 const num=v=>Math.max(0,Number(v)||0), round=Math.round;
 const min=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const span=(a,b)=>a===null||b===null?0:Math.max(0,b-a);
 const overlap=(a,b,c,d)=>[a,b,c,d].includes(null)?0:Math.max(0,Math.min(b,d)-Math.max(a,c));
 const weekday=d=>new Date(d+'T12:00:00Z').getUTCDay();
 const standard=Math.max(1,dates.filter(d=>weekday(d)!==0).length);
 const working=dates.filter(d=>!holiday(d));
 const scheduledDay=d=>{const t=timing(d)||{},v=span(min(t.assemblyTime),min(t.schoolOff))||(weekday(d)===5?240:360);return weekday(d)===5?Math.min(v,240):v};
 const average=[1,2,3,4,5,6].reduce((n,w)=>{const d=dates.find(d=>weekday(d)===w);return n+(d?scheduledDay(d):w===5?240:360)},0)/6;
 const scheduled=Math.max(60,round(average*Math.max(1,working.length)));
 basic=num(basic);const perDay=basic/standard,perMinute=basic/scheduled;
 let present=0,regular=0,leaveMinutes=0,ot=0,morning=0,evening=0,sunday=0,holidayPay=0,eligible=0;
 for(const d of dates){
  if((join&&d<join)||(leave&&d>leave))continue;
  const r=attendance[d]||{},t=timing(d)||{},h=holiday(d),a=min(r.checkIn),b=min(r.checkOut),start=min(t.assemblyTime),end=min(t.schoolOff),lo=min(r.leaveOut),li=min(r.leaveIn),o=span(min(r.overtimeIn),min(r.overtimeOut));
  if(!h){eligible++;if(a!==null&&b!==null&&b>=a){present++;const cut=overlap(Math.max(start??0,a),Math.min(end??0,b),lo,li);leaveMinutes+=cut;regular+=Math.max(0,overlap(a,b,start,end)-cut);morning+=overlap(a,b,min(t.schoolOpen),start);evening+=overlap(a,b,end,min(t.schoolClose));}}
  const prefix=h==='S'?'sunday':h==='H'?'holiday':'';
  if(prefix&&r[prefix+'BonusEnabled']){const type=r[prefix+'BonusType'];const p=type==='half'?perDay/2:type==='hourly'?o*perMinute:type==='fixed'?num(r[prefix+'BonusFixedAmount']):perDay;if(h==='S')sunday+=p;else holidayPay+=p;}else ot+=o;
 }
 const overtimePay=ot*perMinute*(overtimeMode==='double'?2:1),base=system==='time'?regular*perMinute:present*perDay;
 const bonusEarned=system==='time'&&bonusRule==='bonus'?(morning+evening)*perMinute:0;
 const bonusTotal=round(num(openingBonus)+bonusEarned),bonusPaid=Math.min(bonusTotal,round(num(adjust.bonusPaid)));
 const gross=round(Math.max(0,base+overtimePay+sunday+holidayPay+num(adjust.bonus)+num(adjust.previous)));
 const net=round(Math.max(0,gross-num(adjust.advance)-num(adjust.cut)-num(adjust.tax)-num(adjust.fine))),paid=Math.min(net,round(num(adjust.paid)));
 return {basic:round(basic),system,bonusRule,overtimeMode,perDay:round(perDay),perHour:Number((perMinute*60).toFixed(2)),workingDays:working.length,eligibleDays:eligible,presentDays:present,absentDays:Math.max(0,eligible-present),scheduledMinutes:scheduled,regularPaidMinutes:regular,leaveMinutes,overtimeMinutes:ot,overtimePay:round(overtimePay),sundayBonus:round(sunday),holidayPay:round(holidayPay),baseAttendancePay:round(base),attendanceDeduction:round(Math.max(0,basic-base)),bonusMorningMinutes:morning,bonusEveningMinutes:evening,bonusOpeningBalance:round(num(openingBonus)),currentBonusEarned:round(bonusEarned),bonusTotal,bonusPaid,bonusBalance:bonusTotal-bonusPaid,bonus:round(num(adjust.bonus)),previous:round(num(adjust.previous)),advance:round(num(adjust.advance)),cut:round(num(adjust.cut)),tax:round(num(adjust.tax)),fine:round(num(adjust.fine)),gross,net,paid,balance:net-paid,status:paid>=net&&net>0?'Paid':paid>0?'Partial Paid':'Pending'};
}
