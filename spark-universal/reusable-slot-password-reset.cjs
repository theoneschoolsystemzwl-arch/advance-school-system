'use strict';
// Firebase Spark only. An available owner-controlled recovery mailbox and a
// genuine Firebase reset action code are prerequisites; never log or store secrets.
const validUid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function validate({slot,email,uid,ownerUid,phase}){
 if(typeof slot!=='string'||! /^(EMP|AC|TV|PV)[1-9][0-9]{0,8}$/.test(slot)||slot==='EMP1'||
 !validUid(uid)||!validUid(ownerUid)||uid===ownerUid||typeof email!=='string'||!email.includes('@')||
 !['vacate','assign'].includes(phase))throw Error('Invalid non-owner slot reset');
}
async function requestSlotReset(sdk,auth,scope){validate(scope);await sdk.sendPasswordResetEmail(auth,scope.email)}
// Call only with the real reset action code obtained by the school owner.
// This does not allocate a new Auth user or write any profile.
async function rotateSlotPassword(sdk,auth,scope,code,randomBytes=()=>globalThis.crypto.getRandomValues(new Uint8Array(24))){
 validate(scope);
 if(typeof code!=='string'||code.length<12)throw Error('Valid password reset code required');
 if(auth.currentUser)throw Error('Use an isolated secondary Firebase auth session');
 const target=await sdk.verifyPasswordResetCode(auth,code);
 if(target!==scope.email)throw Error('Reset link belongs to another slot');
 const random=randomBytes();
 if(!(random instanceof Uint8Array)||random.length!==24)throw Error('Secure random password unavailable');
 let secret=Array.from(random,x=>x.toString(16).padStart(2,'0')).join('');
 await sdk.confirmPasswordReset(auth,code,secret);
 try{
  const {user}=await sdk.signInWithEmailAndPassword(auth,scope.email,secret);
  if(user.uid!==scope.uid)throw Error('Firebase UID changed; hold this slot blocked');
  const result=await user.getIdTokenResult(true);
  const authTime=result.claims.auth_time;
  if(!Number.isInteger(authTime)||authTime<=0)throw Error('Missing authenticated reset timestamp');
  return scope.phase==='assign'?{uid:user.uid,authTime,temporaryPassword:secret}:{uid:user.uid,authTime};
 }finally{secret='';await sdk.signOut(auth)}
}
module.exports={requestSlotReset,rotateSlotPassword};
