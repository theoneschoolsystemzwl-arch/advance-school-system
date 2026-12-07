// Package-specific calculation, separate from legacy day/time payroll.
const advancePayPackageNames={silver:'Silver',gold:'Gold',platinum:'Platinum'};
function advanceDefaultPayPackage(role,administrator=false){return role==='Owner'||role==='Admin'&&administrator?'platinum':role==='Admin'?'gold':'silver'}
function advancePackagePay({dates,attendance,timing,holiday,basic,payPackage,overtimeMode='same',join='',leave=''}){
 if(!['silver','gold'].includes(payPackage))throw Error('Platinum calculation requires an approved rule.');
 const minute=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'')?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const range=(a,b)=>a===null||b===null||b<=a?null:[a,b];
 const intersection=(a,b)=>a&&b?range(Math.max(a[0],b[0]),Math.min(a[1],b[1])):null;
 const length=a=>a?a[1]-a[0]:0;
 const merged=arr=>{const out=[];for(const a of arr.filter(Boolean).sort((a,b)=>a[0]-b[0])){const p=out.at(-1);if(p&&p[1]>=a[0])p[1]=Math.max(p[1],a[1]);else out.push([...a])}return out};
 let scheduled=0,regular=0,extra=0,overtime=0,leaveMinutes=0,present=0,eligible=0,workingDays=0;
 for(const d of dates){
  const h=holiday(d),t=timing(d)||{},duty=range(minute(t.assemblyTime),minute(t.schoolOff));
  if(!h){if(!duty)throw Error('Complete school assembly and dismissal timings first.');scheduled+=length(duty);workingDays++}
  if(join&&d<join||leave&&d>leave)continue;
  const r=attendance[d]||{},actual=range(minute(r.checkIn??r.in),minute(r.checkOut??r.out)),short=range(minute(r.leaveOut),minute(r.leaveIn)),ot=range(minute(r.overtimeIn),minute(r.overtimeOut));
  const counted=h?null:payPackage==='gold'?actual:intersection(actual,duty);
  if(!h){eligible++;if(actual)present++}
  const reg=intersection(counted,duty),regularCut=length(intersection(reg,short)),actualCut=length(intersection(counted,short));
  regular+=length(reg)-regularCut;leaveMinutes+=actualCut;extra+=Math.max(0,length(counted)-actualCut-length(reg)+regularCut);
  // Explicit overtime is separate; overlapping ordinary paid time is not paid twice.
  const occupied=merged([counted,short]);overtime+=Math.max(0,length(ot)-occupied.reduce((n,a)=>n+length(intersection(a,ot)),0));
 }
 if(!scheduled)throw Error('No scheduled duty minutes in selected month.');
 const rate=Number(basic)/scheduled;
 if(!Number.isFinite(rate)||rate<0)throw Error('Invalid agreement salary.');
 return {scheduled,regular,extra,overtime,leaveMinutes,present,eligible,workingDays,rate,base:(regular+extra)*rate,overtimePay:overtime*rate*(overtimeMode==='double'?2:1)};
}

// Merge existing self check-ins with Owner-recorded corrections, keeping deliberate
// manual values and separately recorded leave/overtime. Local school time only.
function advanceMergeStaffAttendance(ownerRecords,liveRows){
 const result={...ownerRecords};
 const fmt=value=>{if(!value)return '';const dt=new Date(value);if(!Number.isFinite(dt.valueOf()))return '';return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(dt)};
 for(const row of liveRows||[]){if(!/^\d{4}-\d{2}-\d{2}$/.test(row.date||''))continue;const manual=result[row.date]||{};result[row.date]={in:fmt(row.in),out:fmt(row.out),...manual}}
 return result;
}
