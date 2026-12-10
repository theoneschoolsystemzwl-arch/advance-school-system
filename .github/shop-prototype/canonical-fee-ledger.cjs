'use strict';
// Applies the verified School Shop charge to the existing TOSS workspace schema.
// Produce a new snapshot only; real publication must use the same tenant's
// compare-and-swap workspace commit and transaction as the shop order.
function addCanonicalShopCharge(envelope,charge,now){
 if(!envelope||envelope.schoolId!==charge?.schoolId||!Number.isSafeInteger(envelope.revision)||envelope.revision<1||charge.kind!=='charge'||charge.paidMinor!==0||!Number.isSafeInteger(charge.amountMinor)||charge.amountMinor<=0)throw Error('Invalid tenant fee charge');
 if(typeof charge.key!=='string'||!charge.key.startsWith('shop:'+charge.schoolId+':')||!/^shop:(?:S(?:0[1-9]|1[0-7])|MASTER):[-_A-Za-z0-9]{1,80}$/.test(charge.key))throw Error('Invalid charge identity');
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))throw Error('Trusted server time required');
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const date=['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-'),month=date.slice(0,7);
 const current=JSON.parse(envelope.snapshot),academic=current.academic,session=academic?.sessions?.find(s=>s.id===charge.sessionId);
 if(!session||academic.activeId!==session.id||session.status!=='Active'||date<session.start||date>session.end)throw Error('Current active session required');
 // Do not accept inherited or prototype properties as IDs.
 const own=(o,k)=>o&&Object.hasOwn(o,k)?o[k]:null;
 const parent=own(session.familyAccounts,charge.accountId),student=own(session.familyEnrollments,charge.studentId),registry=academic.familyRegistry;
 if(!parent||!student||student.account!==charge.accountId||!own(registry?.students,charge.studentId)||parent.status!=='Active'||student.status!=='Active'||(student.admissionDate&&student.admissionDate>date)||(student.leavingDate&&student.leavingDate<=date&&(!student.reactivationDate||student.reactivationDate<=student.leavingDate||student.reactivationDate>date)))throw Error('Student does not belong to active family');
 const audit=parent.shopFeeCharges||{},prior=own(audit,charge.key);
 if(prior){
  if(prior.studentId!==charge.studentId||prior.amountMinor!==charge.amountMinor||prior.sessionId!==charge.sessionId)throw Error('Conflicting shop charge replay');
  return {...envelope,replay:true};
 }
 const months=parent.feeLedgerMonths||{},old=own(months,month)||{},oldCharge=Number(old.shop||0);
 if(!Number.isSafeInteger(oldCharge)||oldCharge<0||!Number.isSafeInteger(oldCharge+charge.amountMinor))throw Error('Invalid existing shop balance');
 parent.feeLedgerMonths={...months,[month]:{...old,shop:oldCharge+charge.amountMinor}};
 parent.shopFeeCharges={...audit,[charge.key]:{studentId:charge.studentId,sessionId:charge.sessionId,month,amountMinor:charge.amountMinor,postedAt:now.toISOString()}};
 return {...envelope,snapshot:JSON.stringify(current),replay:false};
}
module.exports={addCanonicalShopCharge};
