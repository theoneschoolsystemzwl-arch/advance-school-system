/* Staged Spark-compatible client adapter. Preview only, never deletes.
 * Writes authorized via exact-Owner Firebase rules; no service credentials,
 * Firebase ID token, or private records passed to GitHub.
 */
(()=>{
'use strict';
const project='__TOSS_BOUND_PROJECT__';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const saved='toss-preview-request:'+project;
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
    return {...d.result,executionEnabled:false};
   }
   await sleep(5000);
  }
  throw Error('Preview is queued. The automatic server may take 15 minutes or longer. Then press Check deletion preview again. No data has been deleted.');
 }
});
})();
