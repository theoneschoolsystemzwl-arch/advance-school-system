/** Development-only client SDK facade.
 * Pin the epoch before loading ANY cloud state. Never hot-refresh a stale
 * runtime to a new epoch: a full clean boot and server reads are necessary.
 * Atomic write stamps ensure even a refreshed auth token cannot revive data.
 */
export async function pinClientEpoch(sdk,authSdk,defaultApp,projectId,{nonce=()=>crypto.randomUUID()}={}){
 const invalid=()=>{throw Error('School data changed. Close this screen and reload before saving.');};
 if(!projectId||defaultApp.options?.projectId!==projectId)invalid();
 const raw=sdk.getFirestore(defaultApp),state=await sdk.getDocFromServer(sdk.doc(raw,'advancePermanentDeleteEpoch','state'));
 const data=state.exists()?state.data():null;
 if(data&&(data.projectId!==projectId||!Number.isSafeInteger(data.epoch)||data.epoch<1||typeof data.locked!=='boolean'))invalid();
 const epoch=data?.epoch??null;
 if(data?.locked)invalid();
 // Dormant deployment must preserve the complete native SDK API, including
 // overloads and existing offline behavior, until school activation.
 if(epoch===null)return Object.freeze({...sdk,tossPinnedEpoch:null});
 const dbApps=new WeakMap([[raw,defaultApp]]);
 function getFirestore(app=defaultApp,...args){
  if(app.options?.projectId!==projectId)invalid();
  const db=sdk.getFirestore(app,...args);dbApps.set(db,app);return db;
 }
 function binding(db){
  const app=dbApps.get(db);
  if(!app||app.options?.projectId!==projectId)invalid();
  return authSdk.getAuth(app).currentUser?.uid??null;
 }
 function stamp(db,writer,uid){
  if(epoch===null)return;
  if(!uid||binding(db)!==uid)invalid();
  const n=nonce();
  if(!/^[a-f0-9-]{36}$/.test(n))invalid();
  writer.set(sdk.doc(db,'advancePermanentDeleteWriteStamps',uid),{epoch,nonce:n,at:sdk.serverTimestamp()});
 }
 function writeBatch(db) {
  const batch=sdk.writeBatch(db),uid=binding(db);
  let count=0,done=false;
  const api={};
  for(const method of ['set','update','delete'])api[method]=(...args)=>{
   if(done||(epoch!==null&&count>=499))invalid();
   batch[method](...args);count++;return api;
  };
  api.commit=()=>{
   if(done||binding(db)!==uid)invalid();done=true;
   if(count)stamp(db,batch,uid);
   return batch.commit();
  };
  return api;
 }
 function runTransaction(db,callback,options){
  const uid=binding(db);
  return sdk.runTransaction(db,async tx=>{
   if(binding(db)!==uid)invalid();
   let count=0;const facade={get:(...a)=>tx.get(...a)};
   for(const k of ['set','update','delete'])facade[k]=(...a)=>{
    if(epoch!==null&&count>=499)invalid();tx[k](...a);count++;return facade;
   };
   const result=await callback(facade);
   if(count)stamp(db,tx,uid);
   return result;
  },options);
 }
 function single(method,ref,...args){
  // Reviewed public applicant intake is a create-only exception. It has no
  // UID; pin the same epoch in the actual document. All other anonymous writes
  // remain prohibited after activation.
  if(epoch!==null&&!binding(ref.firestore)&&method==='set'&&/^advanceApplicantIntake\/V[A-F0-9]{20}$/.test(ref.path||'')){
   if(args.length!==1||!args[0]||Object.hasOwn(args[0],'tossEpoch'))invalid();
   return sdk.setDoc(ref,{...args[0],tossEpoch:epoch});
  }
  const batch=writeBatch(ref.firestore);batch[method](ref,...args);return batch.commit();
 }
 return Object.freeze({...sdk,getFirestore,writeBatch,runTransaction,
  setDoc:(ref,...args)=>single('set',ref,...args),updateDoc:(ref,...args)=>single('update',ref,...args),
  deleteDoc:ref=>single('delete',ref),addDoc:async(ref,value)=>{
   const target=sdk.doc(ref);await single('set',target,value);return target;
  },tossPinnedEpoch:epoch});
}
