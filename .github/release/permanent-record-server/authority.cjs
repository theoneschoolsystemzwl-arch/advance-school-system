'use strict';
// Never accept a project, Owner UID, role, or Firebase UID from an untrusted client.
function createAuthority({auth,db,projectId,ownerUid,now=()=>Date.now()}){
 if(!auth||!db||!projectId||!ownerUid)throw Error('Server project and verified Owner configuration required');
 async function authorize(token,{fresh=false}={}){
  if(typeof token!=='string'||!token)throw Error('Authenticated user required');
  const t=await auth.verifyIdToken(token,true);
  const uid=t.uid;
  if(t.aud!==projectId||t.iss!=='https://securetoken.google.com/'+projectId||!uid)throw Error('Invalid school identity');
  if(fresh&&(!Number.isFinite(t.auth_time)||t.auth_time>Math.floor(now()/1000)+30||Math.floor(now()/1000)-t.auth_time>300))throw Error('Sign in again before permanently deleting records');
  if(uid===ownerUid)return {uid,role:'Owner',id:'O1',projectId};
  const read=async(p)=>(await db.doc(p).get()).data();
  const binding=await read('advanceAdminBindings/'+uid);
  const id=binding?.id;if(!/^A[1-9]\d{0,8}$/.test(id||''))throw Error('Full Owner Authority required');
  const [account,grant]=await Promise.all([read('advanceSparkAccounts/'+id),read('advanceRoleAuthority/'+id)]);
  if(account?.role!=='Admin'||account.uid!==uid||account.status!=='active'||account.alias!==t.email||grant?.grantedToUid!==uid||grant.fullOwnerAuthority!==true)throw Error('Full Owner Authority required');
  return {uid,role:'Admin',id,projectId};
 }
 return authorize;
}
module.exports={createAuthority};
