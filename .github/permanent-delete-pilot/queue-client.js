/* Staged Spark-compatible client adapter. Preview only, never deletes.
 * Writes authorized via exact-Owner Firebase rules; no service credentials,
 * Firebase ID token, or private records passed to GitHub.
 */
(()=>{
'use strict';
const project='__TOSS_BOUND_PROJECT__';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const saved='toss-preview-request:'+project;
const pendingReceipt='toss-deletion-receipt:'+project;
const rId=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
window.AdvancePermanentDeletePilotApi=Object.freeze({
 async inspect(request){
  if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud||request.projectId!==project)throw Error('Actual Owner login required.');
  const f=await window.AdvanceFirebase.employeeContext();
  if(f.config.projectId!==project||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Project Owner mismatch.');
  const database=f.db.getFirestore(f.authentication.app);
  let prior;
  try{prior=JSON.parse(sessionStorage.getItem(saved)||'null')}catch{}
  const same=prior?.role===request.role&&prior?.id===request.id&&prior?.cascadeChildren===request.cascadeChildren&&/^[a-f0-9-]{36}$/.test(prior?.requestId||'');
  let requestId=same?prior.requestId:crypto.randomUUID();
  const ref=f.db.doc(database,'advancePermanentDeleteRequests',requestId);
  if(!same){
   await f.db.setDoc(ref,{ownerUid:f.ownerUid,projectId:project,role:request.role,id:request.id,cascadeChildren:request.cascadeChildren,status:'preview-requested',createdAt:f.db.serverTimestamp()});
   // Store only request routing metadata for the current browser session.
   sessionStorage.setItem(saved,JSON.stringify({requestId,role:request.role,id:request.id,cascadeChildren:request.cascadeChildren}));
  }
  for(let i=0;i<12;i++){
   if(f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Owner session expired.');
   const snap=await f.db.getDocFromServer(ref);
   if(!snap.exists())throw Error('Preview request unavailable.');
   const d=snap.data();
   if(d.ownerUid!==f.ownerUid||d.projectId!==project||d.id!==request.id||d.role!==request.role||d.cascadeChildren!==request.cascadeChildren)throw Error('Preview identity changed.');
   if(d.status==='preview-rejected'){sessionStorage.removeItem(saved);throw Error('Preview request was rejected or expired; submit again.');}
   if(d.status==='preview-ready'){
    sessionStorage.removeItem(saved);
    return {...d.result,previewId:requestId,executionEnabled:d.result?.executionEnabled===true};
   }
   await sleep(5000);
  }
  throw Error('Preview is queued. The automatic server may take 15 minutes or longer. Then press Check deletion preview again. No data has been deleted.');
 },
 async execute(request){
  if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud||request.projectId!==project||!rId(request.previewId)||request.confirmation!=='DELETE '+request.id)throw Error('Exact Owner confirmation required.');
  const f=await window.AdvanceFirebase.employeeContext();
  if(f.config.projectId!==project||f.authentication.currentUser?.uid!==f.ownerUid||!Number.isSafeInteger(f.db.tossPinnedEpoch))throw Error('Deletion is not active for this school.');
  const database=f.db.getFirestore(f.authentication.app);
  const ref=f.db.doc(database,'advancePermanentDeleteConfirmations',request.previewId),receipt=f.db.doc(database,'advancePermanentDeleteReceipts',request.previewId);
  await f.db.setDoc(ref,{projectId:project,ownerUid:f.ownerUid,previewId:request.previewId,id:request.id,role:request.role,cascadeChildren:request.cascadeChildren,fingerprint:request.fingerprint,confirmation:request.confirmation,status:'execute-requested',createdAt:f.db.serverTimestamp()});
  sessionStorage.setItem(pendingReceipt,request.previewId);
  for(let i=0;i<12;i++){
   if(f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Owner session expired.');
   const snap=await f.db.getDocFromServer(receipt);
   if(snap.exists()){
    const d=snap.data();
    if(d.projectId!==project||d.ownerUid!==f.ownerUid)throw Error('Receipt scope changed.');
    sessionStorage.removeItem(pendingReceipt);return {projectId:project,id:request.id,status:d.status};
   }
   await sleep(5000);
  }
  return {projectId:project,id:request.id,status:'queued',previewId:request.previewId};
 },
 async checkReceipt(){
  if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud)throw Error('Actual Owner login required.');
  const f=await window.AdvanceFirebase.employeeContext();
  if(f.config.projectId!==project||f.authentication.currentUser?.uid!==f.ownerUid)throw Error('Actual Owner login required.');
  const id=sessionStorage.getItem(pendingReceipt);
  if(!rId(id))return {status:'no-receipt'};
  const db=f.db.getFirestore(f.authentication.app),snap=await f.db.getDocFromServer(f.db.doc(db,'advancePermanentDeleteReceipts',id));
  if(!snap.exists())return {status:'queued'};
  const d=snap.data();
  if(d.projectId!==project||d.ownerUid!==f.ownerUid||!['verified-deleted','execution-unverified'].includes(d.status))throw Error('Unverified deletion receipt.');
  sessionStorage.removeItem(pendingReceipt);return {status:d.status};
 }
});
})();
