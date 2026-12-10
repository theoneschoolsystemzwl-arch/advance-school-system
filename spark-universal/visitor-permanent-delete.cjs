'use strict';
// Privileged Firebase Admin operation. Never bundle into the browser.
const visitorId=/^(tv|pv)[1-9][0-9]{0,8}$/;
const uidPattern=/^[A-Za-z0-9_-]{1,128}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const fail=m=>{throw Object.assign(new Error(m),{code:'VISITOR_DELETE_CONFLICT',status:409})};
const requireThat=(c,m)=>{if(!c)fail(m)};
const same=(v,s)=>v?.uid===s.uid&&v?.id===s.id&&v?.identityKey===s.identityKey&&v?.alias===s.alias&&v?.ownerUid===s.ownerUid;
const ownerClaim=u=>Object.entries(u.customClaims||{}).some(([k,v])=>(k.toLowerCase().includes('owner')&&v)||(typeof v==='string'&&v.toLowerCase()==='owner'));
async function userOrNull(auth,uid){try{return await auth.getUser(uid)}catch(e){if(e.code==='auth/user-not-found')return null;throw e}}
async function ignoreMissing(fn){try{await fn()}catch(e){if(e.code!=='auth/user-not-found')throw e}}
function createVisitorDeletion({db,auth,projectId,ownerUid}){
 if(!/^[a-z0-9-]{1,80}$/.test(projectId)||!uidPattern.test(ownerUid))throw Error('Trusted tenant configuration required');
 if(db.projectId!==projectId||auth.app.options.projectId!==projectId)throw Error('Firebase tenant mismatch');
 return async function permanentDelete({token,id,uid,identityKey=null}){
  const decoded=await auth.verifyIdToken(token,true);
  if(decoded.uid!==ownerUid||decoded.aud!==projectId||decoded.iss!=='https://securetoken.google.com/'+projectId)throw Object.assign(Error('Only the actual school owner can delete'),{status:403});
  requireThat(typeof id==='string'&&visitorId.test(id)&&typeof uid==='string'&&uidPattern.test(uid)&&uid!==ownerUid&&(identityKey===null||typeof identityKey==='string'&&uuid.test(identityKey)),'Invalid visitor identity');
  const profiles=db.collection('advanceVisitorProfiles'),root=profiles.doc(id),route=db.collection('advanceVisitorLogins').doc(id),link=db.collection('advanceVisitorUids').doc(uid),job=db.collection('advanceVisitorDeletionJobs').doc(id);
  const existing=(await root.get()).data(),pending=(await job.get()).data();
  const alias=existing?.alias??pending?.alias;
  const scope={id,uid,identityKey,alias,ownerUid};
  requireThat(typeof alias==='string'&&new RegExp('^visitor-(?:account|'+id+')-[a-f0-9]{16}@'+projectId+'[.]firebaseapp[.]com$').test(alias),'Visitor authentication alias does not match this project');
  const getUser=async()=>{const u=await userOrNull(auth,uid);if(u)requireThat(u.email===alias&&!ownerClaim(u),'UID does not belong exclusively to this visitor');return u};
  await getUser();
  async function verify(tx,allowMissing=false){
   const [p,r,l,j,teacher,admin,diary]=await tx.getAll(root,route,link,job,db.collection('advanceTeacherBindings').doc(uid),db.collection('advanceAdminBindings').doc(uid),db.collection('advanceDiaryIdentity').doc(uid));
   const pd=p.data(),rd=r.data(),ld=l.data(),jd=j.data();
   requireThat(!teacher.exists&&!admin.exists&&!diary.exists,'UID has another school authorization');
   requireThat(!j.exists||same(jd,scope),'Deletion marker belongs to another identity');
   requireThat(r.exists&&rd.alias===alias&&l.exists&&ld.id===id,'Visitor route or UID link changed');
   requireThat(p.exists?(pd.uid===uid&&pd.alias===alias&&(pd.identityKey??null)===identityKey&&pd.job===(id.startsWith('tv'))&&pd.admission===(id.startsWith('pv'))):(allowMissing&&same(jd,scope)),'Visitor profile changed');
   const [ps,links,roles,legacy,v2,apps]=await Promise.all([
    tx.get(profiles.where('uid','==',uid)),tx.get(db.collection('advanceVisitorUids').where('id','==',id)),
    tx.get(db.collection('advanceSparkAccounts').where('uid','==',uid)),tx.get(db.collection('advanceApplicants').where('uid','==',uid)),
    tx.get(db.collection('tossIdentityV2Records').where('legacyAuth.uid','==',uid)),tx.get(root.collection('applications'))
   ]);
   requireThat((p.exists?ps.size===1&&ps.docs[0].id===id:ps.empty)&&links.size===1&&links.docs[0].id===uid&&roles.empty&&legacy.empty&&v2.empty,'Shared or historical UID links require a separate verified audit');
   requireThat(apps.docs.every(d=>!['Appointed successful','Admission successful','Accepted'].includes(d.data().status)),'Accepted or transferred visitor requires separate conversion review');
   return {p,j};
  }
  // Freeze every client mutation before any destructive Auth operation.
  await db.runTransaction(async tx=>{const {p,j}=await verify(tx,true);if(!j.exists)tx.create(job,scope);if(p.exists)tx.update(root,{blocked:true,updatedAt:new Date()})});
  if(await getUser()){
   await ignoreMissing(()=>auth.revokeRefreshTokens(uid));
   await getUser();await ignoreMissing(()=>auth.deleteUser(uid));
  }
  requireThat(!(await userOrNull(auth,uid)),'Firebase UID is still present');
  // Marker and route remain until recursive removal succeeds; retry is safe.
  await db.runTransaction(tx=>verify(tx,true),{readOnly:true});
  await db.recursiveDelete(root);
  await db.runTransaction(async tx=>{await verify(tx,true);tx.delete(route);tx.delete(link);tx.delete(job)});
  return {deleted:true,id,uid};
 };
}
module.exports={createVisitorDeletion};
