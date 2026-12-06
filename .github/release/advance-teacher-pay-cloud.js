/* Payroll lives outside shared teacher-readable workspace snapshots. */
function teacherPayCloudRef(sessionId){
 const f=cloud;
 if(!f||!f.authentication.currentUser||!['owner','admin'].includes(mode)||(mode==='admin'&&adminProfile?.role!=='Admin')||(mode==='owner'&&f.authentication.currentUser.uid!==OWNER_UID))throw Error('Owner or Admin access required.');
 if(typeof sessionId!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(sessionId))throw Error('Invalid session.');
 return {f,col:f.db.collection(database(f),'advanceTeacherPayroll',sessionId,'months')};
}
async function teacherPayRead(sessionId){
 const {f,col}=teacherPayCloudRef(sessionId),rows=await f.db.getDocsFromServer(col);
 return rows.docs.map(d=>({...d.data(),id:d.id}));
}
async function teacherPayWrite(sessionId,id,expected,record){
 const {f,col}=teacherPayCloudRef(sessionId);
 if(!/^T[1-9][0-9]{0,8}_[0-9]{4}-(0[1-9]|1[0-2])$/.test(id)||record.sessionId!==sessionId||id!==record.teacherId+'_'+record.month)throw Error('Invalid payroll record.');
 const ref=f.db.doc(col,id);
 return f.db.runTransaction(database(f),async tx=>{
  const snap=await tx.get(ref),old=snap.exists()?snap.data():null;
  if((old?.revision||0)!==expected)throw Error('Record changed on another device. Reload payroll.');
  if(old?.frozen&&record.frozen)throw Error('Unfreeze first.');
  if(old?.frozen&&!record.frozen){tx.set(ref,{...old,frozen:false,paymentUnlocked:true,revision:expected+1});return;}
  tx.set(ref,{...record,revision:expected+1});
 });
}
// Sensitive agreement payment details and supporting files are not part of the shared workspace.
function teacherAgreementPrivateRef(sessionId,teacherId){
 const {f}=teacherPayCloudRef(sessionId);if(!/^T[1-9][0-9]{0,8}$/.test(teacherId))throw Error('Invalid teacher ID.');
 return {f,ref:f.db.doc(database(f),'advanceTeacherAgreementPrivate',sessionId,'teachers',teacherId)}
}
async function teacherAgreementPrivateRead(sessionId,id){
 const {f,ref}=teacherAgreementPrivateRef(sessionId,id),snap=await f.db.getDocFromServer(ref);return snap.exists()?snap.data():{}
}
async function teacherAgreementPrivateWrite(sessionId,id,expected,record){
 const {f,ref}=teacherAgreementPrivateRef(sessionId,id);
 await f.db.runTransaction(database(f),async tx=>{const snap=await tx.get(ref),old=snap.exists()?snap.data():{};if((old.revision||0)!==expected)throw Error('Agreement documents changed on another device. Reopen the form.');
 tx.set(ref,{sessionId,teacherId:id,bankName:record.bankName,accountNumber:record.accountNumber,documents:record.documents,revision:expected+1})})
}
