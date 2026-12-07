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
 if(state.entry)return start+summary+grid([['Cycle pay slip',state.entry.cycleMonth+' / 12'],['Sunday incentive',money(state.entry.sundayPaisa)],['Extra-time incentive',money(state.entry.extraPaisa)],['Paid with this slip',money(state.entry.payoutPaisa)]])+end;
 if(old)return start+summary+'<p>Previous payslip is preserved. Annual incentive starts with a new payslip.</p>'+end;
 try{
 const snap=advanceAnnualSnapshot({x,t,month,pkg,basic,attendance,contract});
 const amount=snap.sundayPaisa+snap.extraPaisa,payout=ledger.count===11?ledger.balancePaisa+amount:0;
 const info=grid([['Qualified Sundays',snap.qualifiedSundays.length],['Sunday incentive',money(snap.sundayPaisa)],['Extra-time incentive',money(snap.extraPaisa)],['12th slip payout estimate',money(payout)],['Unverified workdays',snap.unknownDays.length]]);
 const ready=owner()&&!snap.unknownDays.length&&(!ledger.lastMonth||ledger.lastMonth<month);
 const approval=ready?'<label><input type="checkbox" name="annualFinalize" value="yes"> Finalize annual incentive with this new payslip (Owner). Confirm eligibility, attendance, and all applicable wages and overtime are separately paid.</label>':'<p>'+(!owner()?'Owner confirmation required.':'Complete attendance and finalize months in chronological order.')+'</p>';
 return start+summary+info+(snap.proposedForfeitPaisa?'<p>Earlier earned balance is protected. Any proposed forfeiture requires lawful review.</p>':'')+approval+'<p>Annual incentive is separate from monthly wages. No historical payroll is changed.</p>'+end;
 }catch(e){return start+summary+'<p>'+esc(e.message)+'</p>'+end}
}
function advanceAnnualSnapshot({x,t,month,pkg,basic,attendance,contract}){
 const snap=advanceAnnualMonth({month,agreementPaisa:Math.round(Number(basic)*100),payPackage:pkg,contract,attendance,timing:d=>taTiming(x,d),join:t.joiningDate,leave:t.leavingDate,asOf:today(),protectedDay:d=>taAuto(x,d)==='H'});
 // Do not confiscate an accrued amount without review of the lawful terms.
 return {...snap,proposedForfeitPaisa:snap.priorForfeitPaisa,priorForfeitPaisa:0};
}
async function advanceAnnualSaveChoice(form,params,record,expected){
 if(new FormData(form).get('annualFinalize')!=='yes')return false;
 if(!owner())throw Error('Only Owner can finalize an annual incentive.');
 const month=record.month,key=params.t.id+'|'+month,state=advanceAnnualCache.get(key);
 if(!state?.ledger||state.loading||state.error)throw Error('Reload annual ledger.');
 const snapshot=advanceAnnualSnapshot({...params,month});
 await BOOT.advanceAnnualPayWrite({sessionId:record.sessionId,id:params.t.id+'_'+month,employeeId:params.t.id,expected,record,snapshot,expectedAnnual:state.ledger.revision});
 advanceAnnualCache.clear();return true;
}
