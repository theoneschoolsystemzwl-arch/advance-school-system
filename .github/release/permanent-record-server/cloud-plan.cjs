'use strict';
// Explicit path ownership classification for server-enumerated Firestore documents.
// Paths and data must come from the project's Admin SDK, never the browser.
const direct=new Set(['advanceSparkAccounts','advanceSparkRoutes','advanceRoleAuthority','advanceRolePanels','advanceClassGrants','advanceTeacherPunches','advanceTeacherBasicProfiles','advanceFamilyDashboards','advanceFamilyMessages','advanceFamilyProfileEdits','advanceDiaryFamilies','advanceEmploymentPrivate','advanceAnnualIncentive','advanceSalaryAssessments','advanceMonthlyPayPolicies']);
const visitor=new Set(['advanceVisitorProfiles','advanceVisitorLogins']);
const bindings=new Set(['advanceAdminBindings','advanceTeacherBindings','advanceDiaryIdentity','advanceDiaryTeacherBindings','advanceVisitorUids']);
const validUid=x=>typeof x==='string'&&x.length>0&&x.length<=128&&!x.includes('/');
function planCloudDocuments(documents,workspacePlan,ownerUid){
 const ids=new Set([...workspacePlan.linkedIds,...workspacePlan.authIds].map(x=>x.toUpperCase()));
 const authKeys=new Set(workspacePlan.authIds.map(x=>x.toUpperCase()));
 const has=x=>typeof x==='string'&&ids.has(x.toUpperCase());
 const targetAuth=x=>typeof x==='string'&&authKeys.has(x.toUpperCase());
 const byUid=new Map(),byAlias=new Map(),blocks=[],paths=new Set();
 function collectIdentity(doc){
  const [collection,id]=doc.path.split('/'),d=doc.data||{};
  if(!targetAuth(id)||doc.path.split('/').length!==2||!['advanceSparkAccounts','advanceVisitorProfiles'].includes(collection))return;
  if(d.uid===ownerUid){blocks.push('Protected Owner identity in '+doc.path);return}
  if(typeof d.alias!=='string'||!d.alias.includes('@')){blocks.push('Missing verified authentication alias: '+doc.path);return}
  if(d.uid&&!validUid(d.uid)){blocks.push('Invalid immutable UID: '+doc.path);return}
  const record={uid:d.uid||null,alias:d.alias,source:doc.path};
  if(byAlias.has(d.alias)&&byAlias.get(d.alias).uid!==record.uid){blocks.push('Ambiguous authentication alias: '+doc.path);return}
  byAlias.set(d.alias,record);
  if(record.uid){
   if(byUid.has(record.uid)&&byUid.get(record.uid).alias!==record.alias)blocks.push('Ambiguous UID ownership: '+doc.path);
   byUid.set(record.uid,record);
  }
 }
 for(const d of documents)collectIdentity(d);
 const uids=new Set(byUid.keys());
 // Password resets in older releases create a new Auth UID and retain older UID
 // bindings. Count them separately; a historical binding is not by itself
 // sufficient proof that an account is safe to delete.
 const historical=new Map();
 for(const doc of documents){
  const [collection,uid]=doc.path.split('/'),d=doc.data||{};
  if(doc.path.split('/').length!==2||!bindings.has(collection)||!targetAuth(d.id))continue;
  if(!validUid(uid)||uid===ownerUid){blocks.push('Protected or invalid historical UID binding: '+doc.path);continue}
  if(!uids.has(uid)){
   const sources=historical.get(uid)||[];
   sources.push(doc.path);
   historical.set(uid,sources);
  }
 }
 for(const doc of documents){
  const [collection,uid]=doc.path.split('/'),d=doc.data||{};
  if(doc.path.split('/').length!==2||!bindings.has(collection)||!historical.has(uid))continue;
  if(!targetAuth(d.id))blocks.push('Conflicting historical UID binding: '+doc.path);
 }
 for(const doc of documents){
  const [collection,id]=doc.path.split('/');
  const uid=doc.data?.uid;
  if(doc.path.split('/').length===2&&['advanceSparkAccounts','advanceVisitorProfiles'].includes(collection)&&(historical.has(uid)||uids.has(uid))&&!targetAuth(id))
   blocks.push('Authentication UID assigned to another account: '+doc.path);
 }
 function mentions(node){
  if(typeof node==='string'){
   if(has(node)||uids.has(node)||byAlias.has(node))return true;
   // Structured JSON projections may contain nested student/person references.
   if(node[0]==='{'||node[0]==='['){try{return mentions(JSON.parse(node))}catch{}}
   return false;
  }
  if(!node||typeof node!=='object')return false;
  if(Array.isArray(node))return node.some(mentions);
  return Object.entries(node).some(([k,v])=>has(k)||uids.has(k)||mentions(v));
 }
 for(const doc of documents){
  const p=doc.path.split('/'),[c,id]=p,d=doc.data||{};
  if(c==='advanceOwnerWorkspace')continue; // handled through workspace manifest and chunk rewrite
  if(c==='advanceStaffRegistry'||c==='advanceVisitorCounters')continue; // dedicated allocator transaction, not whole-doc delete
  let match=false;
  if(direct.has(c)&&has(id))match=true;
  else if(visitor.has(c)&&targetAuth(id))match=true;
  else if(bindings.has(c)&&uids.has(id))match=true;
  else if(c==='advanceTeacherAgreementPrivate'&&p[2]==='teachers'&&has(p[3])){
   if(p.length===4&&d.teacherId&&d.teacherId!==p[3]){blocks.push('Agreement ownership mismatch: '+doc.path);continue}
   match=true;
  }else if(['advanceTeacherPayroll','advanceStaffPayroll'].includes(c)&&p[2]==='months'){
   const role=c==='advanceTeacherPayroll'?d.teacherId:d.staffId;
   if(has(role)){
    if(p.length!==4||p[3]!==role+'_'+d.month){blocks.push('Payroll ownership mismatch: '+doc.path);continue}
    match=true;
   }
  }
  if(match){
   // Refuse a route without its matching identity proof; it could point to another user.
   if((c==='advanceSparkRoutes'||c==='advanceVisitorLogins')&&p.length===2&&!byAlias.has(d.alias)){
    blocks.push('Login alias has no verified profile: '+doc.path);continue;
   }
   paths.add(doc.path);
  }else if(mentions(d)||p.some(has)){
   blocks.push('Unresolved cloud reference: '+doc.path);
  }
 }
 return {paths:[...paths].sort(),historical: [...historical].map(([uid,sources])=>({uid,sources:sources.sort()})).sort((a,b)=>a.uid.localeCompare(b.uid)),identities:[...byAlias.values()].sort((a,b)=>a.source.localeCompare(b.source)),blockers:[...new Set(blocks)].sort()};
}
// Resolve each current alias against Auth; refuse mismatches or cross-account identities.
// Missing users are safe only for a documented pending/previously-deleted login.
async function resolveAuthIdentities(auth,identities,ownerUid){
 const proved=[],seen=new Set();
 for(const item of identities){
  let u=null;
  try{u=await auth.getUserByEmail(item.alias)}catch(e){if(e.code!=='auth/user-not-found')throw e}
  if(!u){
   if(item.uid){
    try{await auth.getUser(item.uid);throw Error('UID still exists under a different alias')}catch(e){if(e.code!=='auth/user-not-found')throw e}
   }
   continue;
  }
  if(!validUid(u.uid)||u.uid===ownerUid||u.email!==item.alias||(item.uid&&u.uid!==item.uid))throw Error('Authentication identity mismatch');
  if(seen.has(u.uid))throw Error('Duplicate Authentication identity proof');
  seen.add(u.uid);proved.push({uid:u.uid,alias:item.alias});
 }
 return proved;
}
async function inspectHistoricalAuth(auth,candidates,ownerUid){
 let active=0,missing=0;
 for(const c of candidates){
  if(!validUid(c.uid)||c.uid===ownerUid)throw Error('Protected historical Authentication UID');
  try{const user=await auth.getUser(c.uid);if(user.uid!==c.uid)throw Error('Historical UID mismatch');active++}
  catch(e){if(e.code!=='auth/user-not-found')throw e;missing++}
 }
 return {active,missing};
}
async function revokeAndDeleteAuth(auth,proved,protectedUids){
 // Validate the entire confirmed list before the first destructive mutation.
 // A later protected or mismatched UID must never produce a partial delete
 // simply because it occurred after an ordinary account in the list.
 const seen=new Set();
 for(const entry of proved){
  if(!validUid(entry.uid)||protectedUids.has(entry.uid)||seen.has(entry.uid)||typeof entry.alias!=='string'||!entry.alias.includes('@'))throw Error('Protected or invalid Authentication account');
  seen.add(entry.uid);
  let current;
  try{current=await auth.getUser(entry.uid)}catch(e){if(e.code==='auth/user-not-found')continue;throw e}
  if(current.uid!==entry.uid||current.email!==entry.alias)throw Error('Authentication account changed after confirmation');
 }
 for(const entry of proved){
  if(!validUid(entry.uid)||protectedUids.has(entry.uid))throw Error('Protected Authentication account');
  let current;
  try{current=await auth.getUser(entry.uid)}catch(e){if(e.code==='auth/user-not-found')continue;throw e}
  if(current.uid!==entry.uid||current.email!==entry.alias)throw Error('Authentication account changed after confirmation');
  await auth.updateUser(entry.uid,{disabled:true});
  await auth.revokeRefreshTokens(entry.uid);
  await auth.deleteUser(entry.uid);
  try{await auth.getUser(entry.uid);throw Error('Authentication removal not verified')}catch(e){if(e.code!=='auth/user-not-found')throw e}
 }
}
module.exports={planCloudDocuments,resolveAuthIdentities,inspectHistoricalAuth,revokeAndDeleteAuth};
