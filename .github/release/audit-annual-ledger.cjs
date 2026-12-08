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
 const assess=d=>doc(d,'advanceSalaryAssessments','T1'),evidence=d=>doc(d,'advanceSalaryAssessments','T1','evidence','verified-certificate');
 const a={employeeId:'T1',payload:'{}',pointRate:120,policyRevision:2,effectiveMonth:'2027-01',revision:1};
 await assertSucceeds(setDoc(assess(owner),a));
 for(const id of ['O1','A1','E1']){const ref=d=>doc(d,'advanceSalaryAssessments',id);await assertSucceeds(setDoc(ref(owner),{...a,employeeId:id}));await assertFails(getDoc(ref(other)));await assertFails(setDoc(ref(other),{...a,employeeId:id}));}await assertFails(getDoc(assess(other)));await assertFails(setDoc(assess(other),a));
 await assertSucceeds(setDoc(evidence(owner),{name:'proof.pdf',mime:'application/pdf',base64:'JVBERg==',kind:'experience'}));await assertFails(getDoc(evidence(other)));
 const mp=d=>doc(d,'advanceMonthlyPayPolicies','T1'),policy={employeeId:'T1',effectiveMonth:'2027-01',minimumPaisa:4000000,payPackage:'silver',confirmed:true,forfeitureConfirmed:false,revision:1,previous:[]};
 await assertSucceeds(setDoc(mp(owner),policy));await assertFails(getDoc(mp(other)));await assertFails(setDoc(mp(other),policy));await assertFails(updateDoc(mp(owner),{minimumPaisa:1,revision:2}));
 const emp=d=>doc(d,'advanceEmploymentPrivate','T1','records','agreement'),details={motherName:'Test',familyFatherPhone:'',brotherCount:'1',sisterCount:'1',marriageDate:'',bankName:'',accountNumber:'',siblings:[],education:[],experienceHistory:[]};
 await assertSucceeds(setDoc(emp(owner),{employeeId:'T1',recordKey:'agreement',revision:1,details}));await assertFails(getDoc(emp(other)));
 const receipt=d=>doc(d,'advanceEmploymentPrivate','T1','records','receipt_s2027_2027-01');
 await assertSucceeds(setDoc(receipt(owner),{employeeId:'T1',recordKey:'receipt_s2027_2027-01',revision:1,receipt:{name:'pay.pdf',mime:'application/pdf',base64:'JVBERg=='}}));await assertFails(getDoc(receipt(other)));
 console.log('PASS owner-only point policy and atomic 12-slip annual incentive');
 }finally{await env.cleanup()}
})().then(()=>require('node:child_process').execFileSync(process.execPath,['.release-input/.github/release/audit-class-scope.cjs'],{stdio:'inherit'})).then(()=>require('node:child_process').execFileSync(process.execPath,['.release-input/.github/release/audit-class-permission-modes.cjs'],{stdio:'inherit'})).then(()=>require('node:child_process').execFileSync(process.execPath,['.release-input/.github/release/audit-teacher-punches.cjs'],{stdio:'inherit'})).then(()=>require('node:child_process').execFileSync(process.execPath,['.release-input/.github/release/audit-owner-pay-family-parity.cjs'],{stdio:'inherit'})).catch(e=>{console.error(e);process.exitCode=1});
