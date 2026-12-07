const advanceAnnualCache=new Map();
function advanceAnnualPayPanel({x,t,month,pkg,basic,attendance,old,contract}){
 if(!pkg||!advanceAnnualEligible(contract)||month<'2026-12'||!BOOT.advanceAnnualLedgerRead)return '';
 const key=t.id+'|'+month;
 let state=advanceAnnualCache.get(key);
 if(!state){state={loading:true};advanceAnnualCache.set(key,state);Promise.all([BOOT.advanceAnnualLedgerRead(t.id),BOOT.advanceAnnualLedgerEntryRead(t.id,month)]).then(([ledger,entry])=>{state.ledger=ledger;state.entry=entry}).catch(e=>state.error=e.message).finally(()=>{state.loading=false;if([28,29,38,39,40,41,44,45,46,47].includes(tab))render()})}
 const start='<section class="panel"><h3>Annual Bonus Ledger</h3>',end='</section>';
 if(state.loading)return start+'<p>Loading bonus ledger…</p>'+end;
 if(state.error)return start+'<p>'+esc(state.error)+'</p>'+end;
 const money=n=>'PKR '+(n/100).toLocaleString('en-PK',{maximumFractionDigits:2}),ledger=state.ledger;
 const grid=arr=>'<div class="teacher-pay-grid">'+arr.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</div>';
 const summary=grid([['Pay slips in current cycle',ledger.count+' / 12'],['Unvested incentive balance',money(ledger.balancePaisa)]]);
 if(state.entry)return start+summary+grid([['Cycle pay slip',state.entry.cycleMonth+' / 12'],['Sunday incentive',money(state.entry.sundayPaisa)],['Extra-time incentive',money(state.entry.extraPaisa)],['Conditional Sunday adjustment',money(state.entry.forfeitedPaisa||0)],['Annual payout included in slip',money(state.entry.payoutPaisa)]])+end;
 if(old)return start+summary+'<p>Previous payslip is preserved. Annual incentive starts with a new payslip.</p>'+end;
 try{
 const snap=advanceAnnualSnapshot({x,t,month,pkg,basic,attendance,contract});
 const amount=snap.sundayPaisa+snap.extraPaisa,forfeit=Math.min(ledger.sundayBalancePaisa||0,snap.priorForfeitPaisa),payout=ledger.count===11?ledger.balancePaisa+amount-forfeit:0;
 const info=grid([['Qualified Sundays',snap.qualifiedSundays.length],['Sunday incentive',money(snap.sundayPaisa)],['Extra-time incentive',money(snap.extraPaisa)],['12th slip payout estimate',money(payout)],['Unverified workdays',snap.unknownDays.length]]);
 const active=advanceMonthlyPolicyFor(t.id,month).policy;const authorized=owner()||!!active?.confirmed;const ready=authorized&&!snap.unknownDays.length&&(!ledger.lastMonth||ledger.lastMonth<month);
 const approval=ready?'<label><input type="checkbox" name="annualFinalize" value="yes" '+(active?.confirmed?'checked':'')+'> Finalize annual incentive with this new payslip. Confirm eligibility, attendance, and all applicable wages and overtime are separately paid.</label>':'<p>'+(!authorized?'Owner confirmation required.':'Complete attendance and finalize months in chronological order.')+'</p>';
 return start+summary+info+(snap.proposedForfeitPaisa?'<p>Conditional Sunday adjustment: '+money(Math.min(ledger.sundayBalancePaisa||0,snap.priorForfeitPaisa))+' · earned wages and extra-time credits are protected.</p>':'')+approval+'<p>Annual incentive is separate from monthly wages. No historical payroll is changed.</p>'+end;
 }catch(e){return start+summary+'<p>'+esc(e.message)+'</p>'+end}
}
function advanceAnnualSnapshot({x,t,month,pkg,basic,attendance,contract}){
 const end=aaMonth(month).at(-1);if(t.agreementStart&&t.agreementStart>end||t.agreementType!=='Permanent'&&t.agreementEnd&&t.agreementEnd<month+'-01')throw Error('Month is outside agreement period');const attendanceFor={...attendance};const first=month+'-01';for(let i=1;i<=6;i++){const d=aaShift(first,-i);const previous=A.sessions.find(q=>q.id!==x.id&&q.start<=d&&q.end>=d);const rec=previous?.tossAttendance?.teacher?.[t.id]?.[d];if(rec&&!attendanceFor[d])attendanceFor[d]=rec;}const daySession=d=>A.sessions.find(q=>q.start<=d&&q.end>=d)||x;const snap=advanceAnnualMonth({month,agreementPaisa:Math.round(Number(basic)*100),payPackage:pkg,contract,attendance:attendanceFor,timing:d=>taTiming(daySession(d),d),join:t.joiningDate,leave:t.leavingDate,asOf:today(),protectedDay:d=>taAuto(daySession(d),d)==='H'});
 // Do not confiscate an accrued amount without review of the lawful terms.
 const p=advanceMonthlyPolicyFor(t.id,month);return {...snap,proposedForfeitPaisa:snap.priorForfeitPaisa,priorForfeitPaisa:p.policy?.forfeitureConfirmed?snap.priorForfeitPaisa:0};
}
async function advanceAnnualSaveChoice(form,params,record,expected){
 if(new FormData(form).get('annualFinalize')!=='yes')return false;
 if(!owner()&&!advanceMonthlyPolicyFor(params.t.id,record.month).policy?.confirmed)throw Error('Owner-authorized annual policy required.');
 const month=record.month,key=params.t.id+'|'+month,state=advanceAnnualCache.get(key);
 if(!state?.ledger||state.loading||state.error)throw Error('Reload annual ledger.');
 const snapshot=advanceAnnualSnapshot({...params,month});
 await BOOT.advanceAnnualPayWrite({sessionId:record.sessionId,id:params.t.id+'_'+month,employeeId:params.t.id,expected,record,snapshot,expectedAnnual:state.ledger.revision});
 advanceAnnualCache.clear();return true;
}
