function advanceEmploymentPrivateRef(id,key){
 const f=cloud;
 if(!f||!f.authentication.currentUser||!['owner','admin'].includes(mode)||(mode==='owner'&&f.authentication.currentUser.uid!==OWNER_UID)||(mode==='admin'&&adminProfile?.role!=='Admin'))throw Error('Owner/Admin access required.');
 if(!/^(O1|[ATE][1-9][0-9]{0,8})$/.test(id)||!(key==='agreement'||/^receipt_[-a-zA-Z0-9_]{1,100}_[0-9]{4}-(0[1-9]|1[0-2])$/.test(key)))throw Error('Invalid private employment record');
 return {f,ref:f.db.doc(database(f),'advanceEmploymentPrivate',id,'records',key)}
}
async function advanceEmploymentPrivateRead(id,key){const {f,ref}=advanceEmploymentPrivateRef(id,key),snap=await f.db.getDocFromServer(ref);return snap.exists()?snap.data():{}}
async function advanceEmploymentPrivateWrite(id,key,expected,record){
 const {f,ref}=advanceEmploymentPrivateRef(id,key);
 return f.db.runTransaction(database(f),async tx=>{const snap=await tx.get(ref),old=snap.exists()?snap.data():{};if((old.revision||0)!==expected)throw Error('Private record changed. Reopen and retry.');tx.set(ref,{...record,employeeId:id,recordKey:key,revision:expected+1})})
}
