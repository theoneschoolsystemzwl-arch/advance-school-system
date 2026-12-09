'use strict';
// Only the permanent Owner uses the existing Firebase Authentication account.
// Operator credentials and issued sessions never become Firebase Auth users.
function createOwnerVerifier({auth,projectId,ownerUid,clock=()=>Date.now()}){
 if(!auth||!projectId||!ownerUid)throw Error('Verified school configuration required');
 return async(token,{fresh=false}={})=>{
  if(typeof token!=='string'||!token)throw Error('Primary Owner authentication required');
  const t=await auth.verifyIdToken(token,true);
  if(t.uid!==ownerUid||t.aud!==projectId||t.iss!=='https://securetoken.google.com/'+projectId)throw Error('Primary Owner authentication required');
  if(fresh&&(!Number.isSafeInteger(t.auth_time)||clock()/1000-t.auth_time>300||t.auth_time>clock()/1000+30))throw Error('Sign in again before deleting');
  return {uid:ownerUid,projectId,role:'Owner'};
 };
}
module.exports={createOwnerVerifier};
