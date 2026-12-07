const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,writeBatch,updateDoc}=require('firebase/firestore');
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-advance-spark',firestore:{rules:fs.readFileSync('firestore-owner.rules','utf8')}});
 try{
 await env.clearFirestore();
 const owner=env.authenticatedContext('tP8gZ1zpK4bXmF7b51UaO0U4utB2').firestore(),other=env.authenticatedContext('other').firestore();
 const pol=d=>doc(d,'advanceSalaryPolicy','current');
 await assertSucceeds(setDoc(pol(owner),{pointRate:100,revision:1}));
 await assertFails(getDoc(pol(other)));await assertFails(setDoc(pol(other),{pointRate:99,revision:2}));
 await assertFails(updateDoc(pol(owner),{pointRate:-1,revision:2}));await assertSucceeds(updateDoc(pol(owner),{pointRate:120,revision:2}));
 const ledger=d=>doc(d,'advanceAnnualIncentive','T1');
 const month=(d,m)=>doc(d,'advanceAnnualIncentive','T1','months',m);
 const pay=(d,m)=>doc(d,'advanceTeacherPayroll','s2027','months','T1_'+m);
 const commit=(i,d=owner,alter={})=>{
  const m='2027-'+String(i).padStart(2,'0'),payout=i===12?12000:0,rev=i;
  const l={employeeId:'T1',count:i===12?0:i,balancePaisa:i===12?0:i*1000,lastMonth:m,revision:rev};
  const e={employeeId:'T1',sessionId:'s2027',month:m,cycleMonth:i,sundayPaisa:1000,extraPaisa:0,forfeitedPaisa:0,payoutPaisa:payout,qualifiedSundays:[],extraMinutes:0,payPackage:'silver',revision:rev};
  const p={sessionId:'s2027',teacherId:'T1',month:m,revision:1,basic:1000,net:1000+payout/100,paid:0,balance:1000+payout/100,frozen:true,annualPayoutPaisa:payout,annualCycleMonth:i};
  const b=writeBatch(d);b.set(ledger(d),{...l,...alter});b.set(month(d,m),e);b.set(pay(d,m),p);return b.commit();
 };
 await assertFails(commit(1,other));await assertFails(commit(1,owner,{balancePaisa:1}));
 await assertSucceeds(commit(1));await assertFails(commit(1));await assertFails(getDoc(ledger(other)));await assertFails(getDoc(month(other,'2027-01')));
 for(let i=2;i<=12;i++)await assertSucceeds(commit(i));
 await assertFails(updateDoc(month(owner,'2027-12'),{payoutPaisa:0}));
 await assertSucceeds(getDoc(ledger(owner)));await assertSucceeds(getDoc(pay(owner,'2027-12')));
 console.log('PASS owner-only point policy and atomic 12-slip annual incentive');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
