// Owner-finalized conditional incentive. Existing wage calculations remain untouched.
// State and payroll update are committed together; unique payroll month across all academic sessions.
function advanceAnnualRefs(employeeId,month){
 const {f}=advanceSalaryPolicyRef();
 if(!/^(O1|[ATE][1-9][0-9]{0,8})$/.test(employeeId))throw Error('Invalid employee');
 if(month&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Invalid month');
 const db=database(f),ledger=f.db.doc(db,'advanceAnnualIncentive',employeeId);
 return {f,db,ledger,entry:month?f.db.doc(db,'advanceAnnualIncentive',employeeId,'months',month):null};
}
async function advanceAnnualLedgerRead(employeeId){
 const {f,ledger}=advanceAnnualRefs(employeeId),s=await f.db.getDocFromServer(ledger);
 return s.exists()?s.data():{revision:0,count:0,balancePaisa:0,lastMonth:''};
}
async function advanceAnnualLedgerEntryRead(employeeId,month){
 const {f,entry}=advanceAnnualRefs(employeeId,month),s=await f.db.getDocFromServer(entry);
 return s.exists()?s.data():null;
}
async function advanceAnnualPayWrite({sessionId,id,employeeId,expected,record,snapshot,expectedAnnual}){
 const {f,db,ledger,entry}=advanceAnnualRefs(employeeId,snapshot.month);
 const actualOwner=mode==='owner'&&f.authentication.currentUser.uid===OWNER_UID;if(!actualOwner&&(mode!=='admin'||adminProfile?.role!=='Admin'))throw Error('Owner/Admin confirmation required.');
 if(snapshot.month<'2026-12'||snapshot.month!==record.month||record.sessionId!==sessionId||id!==employeeId+'_'+snapshot.month||!snapshot.eligible||snapshot.unknownDays?.length)throw Error('Invalid or incomplete annual month');
 
 const teacher=employeeId.startsWith('T');
 const ref=f.db.doc(db,teacher?'advanceTeacherPayroll':'advanceStaffPayroll',sessionId,'months',id);
 return f.db.runTransaction(db,async tx=>{
  const policyRef=f.db.doc(db,'advanceMonthlyPayPolicies',employeeId);const [a,m,p,pol]=await Promise.all([tx.get(ledger),tx.get(entry),tx.get(ref),tx.get(policyRef)]);
  const old=a.exists()?a.data():{revision:0,count:0,balancePaisa:0,lastMonth:''};
  const prior=p.exists()?p.data():null;
  if(old.revision!==expectedAnnual||(prior?.revision||0)!==expected)throw Error('Payroll or annual ledger changed. Refresh.');
  if(m.exists()||prior||old.lastMonth>=snapshot.month)throw Error('Annual bonus can only be finalized with a new, chronological payslip. Saved slips remain unchanged.');
  const policy=pol.exists()?pol.data():null,effective=policy?[...(policy.previous||[]),policy].filter(p=>p.effectiveMonth<=snapshot.month).sort((a,b)=>b.effectiveMonth.localeCompare(a.effectiveMonth))[0]:null;
 if(!actualOwner&&(!effective?.confirmed||policy.effectiveMonth>snapshot.month))throw Error('Owner-authorized annual policy required.');const oldSunday=old.sundayBalancePaisa||0,oldExtra=old.extraBalancePaisa??old.balancePaisa;
 const safeForfeit=effective?.forfeitureConfirmed&&policy.effectiveMonth<=snapshot.month?Math.min(oldSunday,snapshot.priorForfeitPaisa):0;
 const {entry:calc,ledger:state}=advanceAnnualClose({count:old.count,balancePaisa:old.balancePaisa},{...snapshot,priorForfeitPaisa:safeForfeit});
 const sundayBalancePaisa=calc.cycleMonth===12?0:oldSunday-safeForfeit+calc.sundayPaisa,extraBalancePaisa=calc.cycleMonth===12?0:oldExtra+calc.extraPaisa;
  const payoutPaisa=teacher?Math.ceil(calc.payoutPaisa/100)*100:calc.payoutPaisa;
  let next;
  if(teacher){const bonus=payoutPaisa/100;next={...record,annualPayoutPaisa:payoutPaisa,annualCycleMonth:calc.cycleMonth,gross:record.gross+bonus,net:record.net+bonus,balance:record.balance+bonus,status:record.paid>=record.net+bonus?'Paid':record.paid?'Partial Paid':'Pending',frozen:true,revision:1}}
  else next={...record,annualPayoutPaisa:payoutPaisa,annualCycleMonth:calc.cycleMonth,bonus:record.bonus+payoutPaisa,net:record.net+payoutPaisa,balance:record.balance+payoutPaisa,revision:1};
  const detail={employeeId,sessionId,month:snapshot.month,cycleMonth:calc.cycleMonth,sundayPaisa:calc.sundayPaisa,extraPaisa:calc.extraPaisa,forfeitedPaisa:safeForfeit,payoutPaisa,qualifiedSundays:calc.qualifiedSundays,extraMinutes:calc.extraMinutes,payPackage:calc.payPackage,revision:old.revision+1};
  tx.set(ledger,{employeeId,count:state.count,balancePaisa:state.balancePaisa,sundayBalancePaisa,extraBalancePaisa,lastMonth:snapshot.month,revision:old.revision+1});
  tx.set(entry,detail);tx.set(ref,next);return next;
 });
}
