/** Server-only Firebase Auth cleanup, never exposed as a public endpoint.
 * Uses immutable UID + verified alias and creation timestamp (identity evidence),
 * refuses cross-school/Owner/ambiguous identities. A separate fence is required.
 * Auth and Firestore cannot be transacted together; partial failures quarantine.
 */
import { assertProject } from './project-scope.mjs';
const fail=m=>{throw Error(m)};
const missing=e=>e?.code==='auth/user-not-found';
export function createAuthStore({db,auth,projectId,ownerUid}){
 assertProject(projectId);
 if(!db||!auth||!ownerUid||db.projectId&&db.projectId!==projectId||auth.app?.options?.projectId&&auth.app.options.projectId!==projectId)fail('Project SDK mismatch.');
 const control=db.doc('advancePermanentDeleteControl/state');
 async function fence(lock){
  if(!lock||lock.projectId!==projectId||typeof lock.operationId!=='string'||! /^[a-f0-9-]{36}$/.test(lock.operationId))fail('Invalid Auth cleanup fence.');
  const [cs,op]=await Promise.all([control.get(),db.doc('advancePermanentDeleteOperations/'+lock.operationId).get()]);
  const s=cs.data(),o=op.data();
  if(s?.projectId!==projectId||s.locked!==true||s.operationId!==lock.operationId||s.fingerprint!==lock.fingerprint||s.epoch!==lock.epoch||o?.status!=='locked'||o.fingerprint!==lock.fingerprint||o.projectId!==projectId)fail('Auth cleanup fence lost.');
 }
 const validAlias=x=>typeof x==='string'&&x.endsWith('@'+projectId+'.firebaseapp.com')&&x.indexOf('@')===x.lastIndexOf('@');
 async function get(uid){try{return await auth.getUser(uid)}catch(e){if(missing(e))return null;throw e}}
 async function byAlias(email){try{return await auth.getUserByEmail(email)}catch(e){if(missing(e))return null;throw e}}
 function validate(records){
  if(!Array.isArray(records)||records.length>100||new Set(records.map(r=>r.uid)).size!==records.length||new Set(records.map(r=>r.alias)).size!==records.length||records.some(r=>typeof r.uid!=='string'||!r.uid||r.uid===ownerUid||!validAlias(r.alias)||typeof r.creationTime!=='string'||!r.creationTime))fail('Unverified authentication evidence.');
 }
 async function check(r){
  const [user,aliasUser]=await Promise.all([get(r.uid),byAlias(r.alias)]);
  if(user&&(user.email!==r.alias||user.metadata.creationTime!==r.creationTime)||aliasUser&&aliasUser.uid!==r.uid||Boolean(user)!==Boolean(aliasUser))fail('Authentication UID or alias generation changed.');
  return user;
 }
 async function purgeReviewed(lock,records){
  validate(records);await fence(lock);
  // All UIDs must be confirmed by the internal locked inventory, not the client.
  for(const r of records)await check(r);
  for(const r of records){
   await fence(lock);
   if(!await check(r))continue;
   await auth.updateUser(r.uid,{disabled:true});
   await auth.revokeRefreshTokens(r.uid);
   await fence(lock);
   if(!await check(r))fail('Auth record changed during revocation.');
   await auth.deleteUser(r.uid);
  }
  await fence(lock);
  for(const r of records)if(await check(r))fail('Previous Auth identity still exists.');
  return {projectId,verifiedAbsent:records.length};
 }
 return Object.freeze({purgeReviewed});
}
