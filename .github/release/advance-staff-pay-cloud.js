function staffPayRef(sessionId){
 const {f}=teacherPayCloudRef(sessionId);
 return {f,col:f.db.collection(database(f),'advanceStaffPayroll',sessionId,'months')};
}
async function staffPayRead(sessionId){
 const {f,col}=staffPayRef(sessionId),rows=await f.db.getDocsFromServer(col);return rows.docs.map(d=>d.data());
}
async function staffPayWrite(sessionId,id,expected,record){
 const {f,col}=staffPayRef(sessionId);
 if(!/^(?:O1|[AE][1-9][0-9]{0,8})_[0-9]{4}-(0[1-9]|1[0-2])$/.test(id)||record.sessionId!==sessionId||id!==record.staffId+'_'+record.month)throw Error('Invalid staff payroll record.');
 const ref=f.db.doc(col,id);return f.db.runTransaction(database(f),async tx=>{
  const snap=await tx.get(ref),old=snap.exists()?snap.data():null;
  if((old?.revision||0)!==expected)throw Error('Payroll changed on another device. Refresh records.');
  tx.set(ref,{...record,revision:expected+1});
 });
}
