const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocs,collection,updateDoc,serverTimestamp}=require('firebase/firestore');
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-advance-spark',firestore:{rules:fs.readFileSync('firestore-owner.rules','utf8')}});
 try {
  await env.clearFirestore();
  const ctx=(uid,email=uid+'@example.test')=>env.authenticatedContext(uid,{email}).firestore();
  const owner=ctx('tP8gZ1zpK4bXmF7b51UaO0U4utB2'),admin=ctx('admin'),ordinary=ctx('ordinary'),stale=ctx('stale'),parent=ctx('parent'),outsider=ctx('outsider'),guest=env.unauthenticatedContext().firestore();
  const perms=Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'write']));
  await env.withSecurityRulesDisabled(async c=>{
   const d=c.firestore();
   for(const [id,uid,grant] of [['A1','admin','admin'],['A2','ordinary',null],['A3','stale','old-uid']]){
     await setDoc(doc(d,'advanceAdminBindings',uid),{id});
     await setDoc(doc(d,'advanceSparkAccounts',id),{id,role:'Admin',uid,alias:uid+'@example.test',status:'active',profile:{id,role:'Admin',permissions:perms}});
     if(grant)await setDoc(doc(d,'advanceRoleAuthority',id),{canEditRoles:false,fullOwnerAuthority:true,grantedToUid:grant});
   }
   await setDoc(doc(d,'advanceSparkAccounts','AC1'),{id:'AC1',role:'Parent',uid:'parent',alias:'parent@example.test',status:'active',profile:{id:'AC1',role:'Parent'}});
   await setDoc(doc(d,'advanceSparkAccounts','AC2'),{id:'AC2',role:'Parent',uid:'other-parent',alias:'other-parent@example.test',status:'active',profile:{id:'AC2',role:'Parent'}});
  });
  const policy=d=>doc(d,'advanceSalaryPolicy','current');
  await assertSucceeds(setDoc(policy(admin),{pointRate:100,revision:1}));
  for(const d of [ordinary,stale,parent,outsider,guest])await assertFails(setDoc(policy(d),{pointRate:120,revision:2}));
  await assertSucceeds(updateDoc(policy(admin),{pointRate:120,revision:2}));
  const a=id=>({employeeId:id,payload:'{}',pointRate:120,policyRevision:2,effectiveMonth:'2027-01',revision:1});
  for(const id of ['O1','A1','T1','E1'])await assertSucceeds(setDoc(doc(admin,'advanceSalaryAssessments',id),a(id)));
  for(const d of [ordinary,stale,parent,outsider,guest])await assertFails(setDoc(doc(d,'advanceSalaryAssessments','T2'),a('T2')));
  await assertSucceeds(setDoc(doc(admin,'advanceSalaryAssessments','T1','evidence','test-proof'),{name:'proof.pdf',mime:'application/pdf',base64:'JVBERg==',kind:'qualification'}));
  const monthly={employeeId:'T1',effectiveMonth:'2027-01',minimumPaisa:4000000,payPackage:'silver',confirmed:true,forfeitureConfirmed:false,revision:1,previous:[]};
  await assertSucceeds(setDoc(doc(admin,'advanceMonthlyPayPolicies','T1'),monthly));
  await assertFails(setDoc(doc(ordinary,'advanceMonthlyPayPolicies','T2'),{...monthly,employeeId:'T2'}));
  const diary={sessionId:'s2027',sessionName:'2027',start:'2027-01-01',end:'2027-12-31',school:'Test',classes:[],classIds:[]};
  for(const id of ['AC1','AC2','AC1-F','ST1'])await assertSucceeds(setDoc(doc(admin,'advanceDiaryFamilies',id),diary));
  await assertSucceeds(getDocs(collection(admin,'advanceDiaryFamilies')));
  await assertSucceeds(getDoc(doc(parent,'advanceDiaryFamilies','AC1')));
  await assertFails(getDoc(doc(parent,'advanceDiaryFamilies','AC2')));
  await assertFails(getDocs(collection(ordinary,'advanceDiaryFamilies')));
  await assertFails(setDoc(doc(ordinary,'advanceDiaryFamilies','AC1'),diary));
  const panel={uid:'parent',role:'Parent',payload:'{}'};
  await assertSucceeds(setDoc(doc(admin,'advanceRolePanels','AC1'),panel));
  await assertSucceeds(getDoc(doc(parent,'advanceRolePanels','AC1')));
  await assertFails(getDoc(doc(parent,'advanceRolePanels','AC2')));
  await assertFails(setDoc(doc(ordinary,'advanceRolePanels','AC1'),panel));
  await assertFails(setDoc(doc(admin,'advanceRoleAuthority','A2'),{canEditRoles:true,fullOwnerAuthority:true,grantedToUid:'ordinary',updatedAt:serverTimestamp()}));
  await env.withSecurityRulesDisabled(async c=>updateDoc(doc(c.firestore(),'advanceRoleAuthority','A1'),{fullOwnerAuthority:false}));
  await assertFails(updateDoc(policy(admin),{pointRate:130,revision:3}));
  await assertFails(setDoc(doc(admin,'advanceDiaryFamilies','AC1'),diary));
  await assertSucceeds(updateDoc(policy(owner),{pointRate:130,revision:3}));
  console.log('PASS salary agreement policy, evidence, family diary/panel, UID-bound authority, revocation, parent isolation, true Owner remains authorized.');
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1});
