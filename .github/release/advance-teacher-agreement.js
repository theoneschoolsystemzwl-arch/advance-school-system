/* Original TOSS Teacher Agreement: session-specific terms and effective-month pay rules.
 * App.js recovery source 314ab057, appointment form and payRuleHistory. */
function teacherAgreementRule(t,month,old){
 if(old&&['day','time'].includes(old.system))return {basic:old.basic,system:old.system,bonusRule:old.system==='time'&&old.bonusRule==='bonus'?'bonus':'basic',overtimeMode:old.overtimeMode==='double'?'double':'same',source:'saved-month'};
 const history=(Array.isArray(t.payRuleHistory)?t.payRuleHistory:[]).filter(r=>r.effectiveMonth<=month).sort((a,b)=>b.effectiveMonth.localeCompare(a.effectiveMonth));
 const effective=history[0]||(!t.payRuleEffectiveMonth||t.payRuleEffectiveMonth<=month?t:null);
 if(!effective)return null;
 const val=effective.agreementPay??effective.salary??t.agreementPay??t.salary;
 if(val===''||val==null||!Number.isFinite(Number(val))||Number(val)<0)return null;
 const system=effective.teacherPaySystem==='time'?'time':'day';
 return {basic:Number(val),system,bonusRule:system==='time'&&effective.bonusPayRule==='bonus'?'bonus':'basic',overtimeMode:effective.overtimeRateMode==='double'?'double':'same',source:history.length?'agreement-history':'agreement-current'}
}
const teacherAgreementExtra=['appointmentDate','appointmentTypeLabel','gender','age','religion','maritalStatus','fatherPhone','city','department','workType','employmentCategory','qualificationLevel','gradeClass','payScale','probationPeriod','reportingTo','agreementDuration','agreementType','payMode','security','agreementStart','agreementEnd','agreementPay','teacherPaySystem','bonusPayRule','overtimeRateMode','payRuleEffectiveMonth','payRuleHistory','payRuleFrozen','payRuleLockedAt','terms','confirmed','salary','hours'];
function teacherAgreementSnapshot(r){
 const profile=teacherIdentity(r);for(const k of teacherAgreementExtra)if(r[k]!==undefined)profile[k]=clone(r[k]);return profile
}
function teacherAgreementMonthHistory(old,entry,month){
 const history=Array.isArray(old?.payRuleHistory)?clone(old.payRuleHistory):[];
 if(old&&!history.length&&(old.agreementPay!==undefined||old.salary!==undefined)){
  const effectiveMonth=old.payRuleEffectiveMonth||(old.joiningDate||entry.joiningDate).slice(0,7);
  if(effectiveMonth)history.push({effectiveMonth,agreementPay:old.agreementPay??old.salary,teacherPaySystem:old.teacherPaySystem||'day',bonusPayRule:old.bonusPayRule||'basic',overtimeRateMode:old.overtimeRateMode||'same'});
 }
 return [...history.filter(r=>r.effectiveMonth!==month),{effectiveMonth:month,agreementPay:entry.agreementPay,teacherPaySystem:entry.teacherPaySystem,bonusPayRule:entry.bonusPayRule,overtimeRateMode:entry.overtimeRateMode,changedAt:new Date().toISOString()}].sort((a,b)=>a.effectiveMonth.localeCompare(b.effectiveMonth))
}
// Date/month boundaries shared by the agreement form and Save, so recalculating
// a new teacher's start cannot leave a stale effective month in the form.
function teacherAgreementDateBounds(session,joining,month){
 const first=session.start,last=session.end;
 const start=validISO(joining)&&joining>=first&&joining<=last?joining:first;
 const min=start.slice(0,7),max=last.slice(0,7);
 const valid=/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')&&month>=min&&month<=max;
 return {start,min,max,month:valid?month:min};
}
function teacherAgreementSession(){const x=current();if(!x||['Closed','Historical'].includes(x.status))throw Error('Select an open academic session first.');return x}
window.AdvanceTeacherAgreement={
 // Staff UI lives in a separate script closure; use the actual selected academic session.
 staffSession(){return current()||null},
 read(id){const x=current();if(!x)return null;const r=teacherRoster(x).find(r=>r.id===id);return r?{...r,sessionId:x.id,sessionName:x.name}:null},
 session(){const x=teacherAgreementSession();return {id:x.id,name:x.name,start:x.start,end:x.end}},
 dates(session,joining,month){return teacherAgreementDateBounds(session,joining,month)},
 save(entry,old,sessionId){
  if(!payAccess())throw Error('Owner/Admin agreement access required.');
  const x=teacherAgreementSession();if(x.id!==sessionId)throw Error('Session changed. Reopen the agreement.');
  const existing=old&&teacherRoster(x).find(r=>r.id===entry.id);
  if(old&&!existing)throw Error('Transfer this teacher into the selected session first.');
  const start=entry.joiningDate||existing?.joiningDate||x.start;
  if(!validISO(start)||start>x.end||(!old&&start<x.start))throw Error('Joining date must be in the selected session.');
  const bounds=teacherAgreementDateBounds(x,start,entry.payRuleEffectiveMonth),month=bounds.month;
  // For a locked existing agreement preserve its valid saved month unless explicitly unlocked.
  if(existing?.payRuleFrozen&&!entry.payRuleUnlock){
   const saved=teacherAgreementDateBounds(x,start,existing.payRuleEffectiveMonth);
   if(existing.payRuleEffectiveMonth===saved.month&&month!==saved.month)throw Error('Unlock the agreement pay rule before changing its effective month.');
  }
  entry={...entry,payRuleEffectiveMonth:month};
  const oldRule=existing&&teacherAgreementRule(existing,month,null);
  const changed=oldRule&&(oldRule.basic!==Number(entry.agreementPay)||oldRule.system!==entry.teacherPaySystem||oldRule.bonusRule!==entry.bonusPayRule||oldRule.overtimeMode!==entry.overtimeRateMode);
  if(existing?.payRuleFrozen&&changed&&!entry.payRuleUnlock)throw Error('Unlock the agreement pay rule before changing it.');
  if(entry.agreementStart&&(!validISO(entry.agreementStart)||entry.agreementStart<x.start||entry.agreementStart>x.end))throw Error('Agreement start must be in this session.');
  if(entry.agreementEnd&&(!validISO(entry.agreementEnd)||entry.agreementEnd<(entry.agreementStart||x.start)||entry.agreementEnd>x.end))throw Error('Invalid agreement end date.');
  if(entry.leavingDate&&(!validISO(entry.leavingDate)||entry.leavingDate<start||entry.leavingDate>x.end))throw Error('Invalid leave date.');
  const prior=clone(x.teacherMembership||{}),snap=teacherAgreementSnapshot(entry);
  snap.payRuleHistory=teacherAgreementMonthHistory(existing,entry,month);snap.payRuleFrozen=true;snap.payRuleLockedAt=new Date().toISOString();snap.salary=String(entry.agreementPay);snap.joiningDate=old?.joiningDate&&old.joiningDate<x.start&&existing?.joiningDate!==old.joiningDate?old.joiningDate:start;
  x.teacherMembership??={};x.teacherMembership[entry.id]={...x.teacherMembership[entry.id],profile:snap,start,status:entry.leavingDate?'Leave':'Active',leave:entry.leavingDate||''};
  return {rollback(){x.teacherMembership=prior},profile:snap}
 },
 openAttendance(id){if(!allowed(21))throw Error('Attendance access required');const x=current();if(!x||!teacherRoster(x).some(r=>r.id===id))throw Error('Teacher is not in this session.');group=4;tab=21;academicContentOpen=true;ownerSettingsOpen=false;taMode='teacher';taSession=x.id;taTeacher=id;taRender()}
};
