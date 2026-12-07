function advancePrivatePayRef(collection,employeeId){
 const {f}=advanceSalaryPolicyRef();
 if(!/^(O1|[ATE][1-9][0-9]{0,8})$/.test(employeeId))throw Error('Invalid employee ID');
 return {f,db:database(f),ref:f.db.doc(database(f),collection,employeeId)};
}
async function advancePrivatePayRead(collection,id){
 if(!['advanceSalaryAssessments','advanceMonthlyPayPolicies'].includes(collection))throw Error('Invalid private collection');
 const {f,ref}=advancePrivatePayRef(collection,id),snap=await f.db.getDocFromServer(ref);
 return snap.exists()?snap.data():null;
}
async function advanceSalaryAssessmentRead(id){return advancePrivatePayRead('advanceSalaryAssessments',id)}
async function advanceMonthlyPolicyRead(id){return advancePrivatePayRead('advanceMonthlyPayPolicies',id)}
function advanceOwnerPayCheck(f){if(mode!=='owner'||f.authentication.currentUser.uid!==OWNER_UID)throw Error('Only Owner can change salary assessment and pay policy.')}
async function advanceSalaryAssessmentWrite(id,expected,record,files){
 if(!/^(O1|[ATE][1-9][0-9]{0,8})$/.test(id)||!Number.isSafeInteger(expected)||expected<0||typeof record?.payload!=='string'||record.payload.length>90000||!Array.isArray(files)||files.length>50)throw Error('Invalid salary assessment');
 const {f,db,ref}=advancePrivatePayRef('advanceSalaryAssessments',id);advanceOwnerPayCheck(f);
 const policy=f.db.doc(db,'advanceSalaryPolicy','current');
 return f.db.runTransaction(db,async tx=>{
  const [a,p]=await Promise.all([tx.get(ref),tx.get(policy)]),old=a.exists()?a.data():null,rate=p.exists()?p.data():{revision:0,pointRate:100};
  if((old?.revision||0)!==expected||rate.revision!==record.policyRevision||rate.pointRate!==record.pointRate)throw Error('Assessment or point policy changed. Reopen the agreement.');
  for(const file of files){if(!/^[a-z0-9-]{1,64}$/.test(file.id)||!['experience','leaving','good','qualification'].includes(file.kind)||file.data.base64.length>164000)throw Error('Invalid assessment evidence');tx.set(f.db.doc(db,'advanceSalaryAssessments',id,'evidence',file.id),{...file.data,kind:file.kind})}
  const next={...record,employeeId:id,revision:expected+1};tx.set(ref,next);return next;
 });
}
async function advanceSalaryEvidenceRead(id,key){
 const {f,db}=advancePrivatePayRef('advanceSalaryAssessments',id);if(!/^[a-z0-9-]{1,64}$/.test(key))throw Error('Invalid evidence ID');
 const snap=await f.db.getDocFromServer(f.db.doc(db,'advanceSalaryAssessments',id,'evidence',key));
 if(!snap.exists())throw Error('Evidence not found.');return snap.data();
}
async function advanceMonthlyPolicyWrite(id,expected,record){
 const {f,db,ref}=advancePrivatePayRef('advanceMonthlyPayPolicies',id);advanceOwnerPayCheck(f);
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(record.effectiveMonth)||!Number.isSafeInteger(record.minimumPaisa)||record.minimumPaisa<=0||!record.confirmed||!['silver','gold','platinum'].includes(record.payPackage))throw Error('Invalid monthly payroll policy');
 return f.db.runTransaction(db,async tx=>{
  const snap=await tx.get(ref),old=snap.exists()?snap.data():null;if((old?.revision||0)!==expected)throw Error('Pay policy changed. Reopen the agreement.');
  if(old&&record.effectiveMonth<=old.effectiveMonth)throw Error('New policy must start after the previous effective month.');
  const next={...record,employeeId:id,revision:expected+1,previous:old?[...(old.previous||[]),{effectiveMonth:old.effectiveMonth,minimumPaisa:old.minimumPaisa,payPackage:old.payPackage,confirmed:old.confirmed,forfeitureConfirmed:!!old.forfeitureConfirmed}]:[]};
  if(next.previous.length>100)throw Error('Pay policy history review required.');tx.set(ref,next);return next;
 })
}
