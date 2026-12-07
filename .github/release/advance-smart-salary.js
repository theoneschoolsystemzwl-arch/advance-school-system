// Proposed qualification premium schedule. Rate is owner-configured, not an employee wage floor.
const advanceDegreePoints=Object.freeze({'Matric Arts':25,'Matric Science':35,FA:35,'I.Com':50,ICS:53,FSc:55,BA:55,BSc:80,'BS (4 Years)':85,MA:80,MSc:110,MPhil:150,PhD:210});
function advanceResultPoints(percent){return percent>=90?15:percent>=80?10:percent>=70?8:percent>=60?5:percent>=50?3:0}
function advanceCompletedYears(start,end){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end||'')||end<start||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end)))return null;
 if(new Date(start).toISOString().slice(0,10)!==start||new Date(end).toISOString().slice(0,10)!==end)return null;
 return Number(end.slice(0,4))-Number(start.slice(0,4))-(end.slice(5)<start.slice(5)?1:0);
}
function advanceSmartSalary({degrees=[],computer=false,computerYears=0,experience=[],training=[],pointRate=100,adjustment=0,lawfulBasic}){
 const integer=(v,n,max=100000000)=>{if(!Number.isSafeInteger(v)||v<0||v>max)throw Error('Invalid '+n);return v};
 integer(pointRate,'point rate');integer(lawfulBasic,'applicable basic wage');if(!lawfulBasic)throw Error('Enter applicable lawful basic wage');
 if(!Number.isSafeInteger(adjustment)||Math.abs(adjustment)>100000000)throw Error('Invalid adjustment');
 const rows=[],seen=new Set(),degreeRows=[];
 for(const d of degrees){if(!Object.hasOwn(advanceDegreePoints,d.degree)||seen.has(d.degree))throw Error('Invalid or duplicate qualification');seen.add(d.degree);
  if(d.status!=='pass')continue;
  let result=0;if(d.total!==undefined||d.obtained!==undefined){integer(d.total,'total marks');integer(d.obtained,'obtained marks');if(!d.total||d.obtained>d.total)throw Error('Invalid marks');result=advanceResultPoints(d.obtained*100/d.total)}
  degreeRows.push({label:d.degree,base:advanceDegreePoints[d.degree],result});
 }
 // Highest verified qualification only; lower awards are not repeatedly stacked.
 degreeRows.sort((a,b)=>b.base-a.base||b.result-a.result);
 if(degreeRows.length){rows.push({label:degreeRows[0].label,points:degreeRows[0].base});if(degreeRows[0].result)rows.push({label:'Qualification result',points:degreeRows[0].result})}
 if(computer)rows.push({label:'Computer skills',points:5+3*Math.min(5,integer(computerYears,'computer years',80))});
 const asDate=v=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v||'')||Number.isNaN(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error('Invalid work date');return v};
 const jobs=experience.map(j=>({...j,start:asDate(j.start),end:asDate(j.end)})).sort((a,b)=>a.start.localeCompare(b.start));
 let last='';
 for(const j of jobs){if(!j.school?.trim()||j.end<j.start||last&&j.start<=last)throw Error('Invalid or overlapping work history');last=j.end;let years=+j.end.slice(0,4)-+j.start.slice(0,4);if(j.end.slice(5)<j.start.slice(5))years--;rows.push({label:j.school,points:years*(j.certificateVerified?10:5)+(j.leavingLetterVerified?2:0)+(j.goodTeacherVerified?5:0)})}
 const trainingPoints={'B.Ed':15,'M.Ed':20};for(const k of new Set(training)){if(!Object.hasOwn(trainingPoints,k))throw Error('Unknown training');rows.push({label:k,points:trainingPoints[k]})}
 const points=rows.reduce((a,r)=>a+r.points,0),premium=points*pointRate,adjustedPremium=Math.max(0,premium+adjustment);
 return {rows,points,pointRate,premium,adjustment,adjustedPremium,lawfulBasic,agreementPay:lawfulBasic+adjustedPremium};
}
if(typeof module!=='undefined')module.exports={advanceDegreePoints,advanceSmartSalary,advanceResultPoints};
