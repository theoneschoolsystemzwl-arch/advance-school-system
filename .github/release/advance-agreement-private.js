// Direct, revision-checked confidential documents; never include in shared workspace chunks.
function advanceEmploymentPrivateRef(id,month='agreement'){
 if(!/^(?:O1|[ATE][1-9][0-9]{0,8})$/.test(id)||!(month==='agreement'||/^receipt_[-a-zA-Z0-9_]{1,100}_\d{4}-(0[1-9]|1[0-2])$/.test(month)))throw Error('Invalid confidential document key.');
 const {f}=teacherPayCloudRef('employment-private');
 return {f,ref:f.db.doc(database(f),'advanceEmploymentPrivate',id,'documents',month)};
}
async function advanceEmploymentPrivateRead(id,month){
 const {f,ref}=advanceEmploymentPrivateRef(id,month),snap=await f.db.getDocFromServer(ref);
 return snap.exists()?snap.data():{};
}
async function advanceEmploymentPrivateWrite(id,month,expected,payload){
 const {f,ref}=advanceEmploymentPrivateRef(id,month);
 return f.db.runTransaction(database(f),async tx=>{
  const snap=await tx.get(ref),prior=snap.exists()?snap.data():{};
  if((prior.revision||0)!==expected)throw Error('Confidential record changed on another device. Reload and retry.');
  tx.set(ref,{...payload,revision:expected+1});
 });
}
