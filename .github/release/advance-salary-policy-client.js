function advanceSalaryPolicyRef(){
 const f=cloud;
 if(!f||!f.authentication.currentUser||!['owner','admin'].includes(mode)||(mode==='owner'&&f.authentication.currentUser.uid!==OWNER_UID)||(mode==='admin'&&adminProfile?.role!=='Admin'))throw Error('Owner/Admin salary policy access required.');
 return {f,ref:f.db.doc(database(f),'advanceSalaryPolicy','current')};
}
async function advanceSalaryPolicyRead(){
 const {f,ref}=advanceSalaryPolicyRef(),snap=await f.db.getDocFromServer(ref);
 return snap.exists()?snap.data():{pointRate:100,revision:0};
}
async function advanceSalaryPolicyWrite(expected,pointRate){
 const {f,ref}=advanceSalaryPolicyRef();
 if(mode!=='owner'||f.authentication.currentUser.uid!==OWNER_UID)throw Error('Only Owner may change point value.');
 if(!Number.isSafeInteger(pointRate)||pointRate<0||pointRate>100000||!Number.isSafeInteger(expected)||expected<0)throw Error('Invalid point policy.');
 return f.db.runTransaction(database(f),async tx=>{
  const snap=await tx.get(ref),old=snap.exists()?snap.data():{revision:0};
  if(old.revision!==expected)throw Error('Point policy changed on another device. Reopen the form.');
  const next={pointRate,revision:expected+1};tx.set(ref,next);return next;
 });
}
