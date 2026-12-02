'use strict';
// Staged server-only integration. Requires Firebase Admin SDK injected by trusted server.
// Does not modify the legacy workspace or its permission maps. No public route is enabled.
const policy=require('./permission-policy-v2.cjs');
function createPermissionService({db,auth,ownerUid,serverTimestamp}){
 if(!ownerUid||!db||!auth||typeof serverTimestamp!=='function')throw Error('Missing trusted configuration');
 const ref=(collection,id)=>db.collection(collection).doc(id);
 const account=id=>ref('advanceSparkAccounts',id);
 const authority=id=>ref('advancePermissionAuthorityV2',id);
 const grants=id=>ref('advancePermissionGrantsV2',id);
 const validId=id=>typeof id==='string'&&/^(?:[ATEV][1-9][0-9]{0,8}|ST[1-9][0-9]{0,8}|AC[1-9][0-9]{0,8}-[FM])$/.test(id);
 const roleFor=id=>id.startsWith('ST')?'Student':id.startsWith('AC')?'Parent':({A:'Admin',T:'Teacher',E:'Employee',V:'Visitor'})[id[0]];
 const identity=async token=>{
   if(typeof token!=='string'||!token)throw Error('Authentication required');
   const u=await auth.verifyIdToken(token,true);
   if(!u?.uid)throw Error('Authentication required');
   return u;
 };
 const data=async(tx,r)=>{const s=await tx.get(r);return s.exists?s.data():null};
 async function actorFor(tx,u){
   if(u.uid===ownerUid)return {id:'O1',uid:u.uid,role:'Owner',status:'active'};
   const b=await data(tx,ref('advanceAdminBindings',u.uid));
   if(!validId(b?.id)||roleFor(b.id)!=='Admin')throw Error('Admin binding required');
   const a=await data(tx,account(b.id));
   if(a?.role!=='Admin'||a.id!==b.id||a.status!=='active'||a.uid!==u.uid||!u.email||a.alias!==u.email)throw Error('Active Admin identity required');
   return {id:b.id,uid:u.uid,role:'Admin',status:'active'};
 }
 async function targetFor(tx,id){
   if(!validId(id))throw Error('Invalid target ID');
   const a=await data(tx,account(id));
   if(!a||a.id!==id||a.role!==roleFor(id))throw Error('Registered target required');
   const g=await data(tx,grants(id));
   // No default elevation of old accounts. Explicit initialization is a separate migration step.
   return {id,uid:a.uid,role:a.role,status:a.status,permissions:g?.permissions||{},revision:g?.revision||0};
 }
 function audit(tx,event){
   const r=db.collection('advancePermissionAuditV2').doc();
   tx.create(r,event);
   return r.id;
 }
 async function setManager(token,{targetId,enabled,roles}={}){
   const u=await identity(token);
   return db.runTransaction(async tx=>{
     const actor=await actorFor(tx,u);
     const target=await targetFor(tx,targetId);
     const previous=await data(tx,authority(targetId));
     const at=serverTimestamp();
     const next=policy.setAuthority(actor,target,enabled,roles,at);
     tx.set(authority(targetId),{...next.authority,updatedAt:at});
     const auditId=audit(tx,{...next.audit,actorUid:actor.uid,before:previous?.enabled===true?previous.roles:[],after:next.authority.roles});
     return {ok:true,auditId};
   });
 }
 async function setPermissions(token,{targetId,permissions,expectedRevision}={}){
   if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('Current revision required');
   const u=await identity(token);
   return db.runTransaction(async tx=>{
     const actor=await actorFor(tx,u);
     const target=await targetFor(tx,targetId);
     const grant=actor.role==='Admin'?await data(tx,authority(actor.id)):null;
     if(target.revision!==expectedRevision)throw Error('Permissions changed; reload before saving');
     const at=serverTimestamp();
     const next=policy.changePermissions(actor,target,grant,permissions,at);
     const revision=target.revision+1;
     tx.set(grants(targetId),{id:targetId,role:target.role,permissions:next.permissions,revision,updatedAt:at});
     const auditId=audit(tx,{...next.audit,actorUid:actor.uid,revision});
     return {ok:true,revision,auditId};
   });
 }
 async function getPermissions(token,{targetId}={}){
   const u=await identity(token);
   return db.runTransaction(async tx=>{
     const actor=await actorFor(tx,u);
     const target=await targetFor(tx,targetId);
     const grant=actor.role==='Admin'?await data(tx,authority(actor.id)):null;
     if(actor.id!==targetId&&!policy.canManage(actor,target,grant))throw Error('Permission view denied');
     return {id:target.id,role:target.role,permissions:target.permissions,revision:target.revision,initialized:target.revision>0};
   });
 }
 return {setManager,setPermissions,getPermissions};
}
module.exports={createPermissionService};
