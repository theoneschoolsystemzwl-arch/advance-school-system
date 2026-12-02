'use strict';
// Server adapter for staged Teacher Portal V2. Mount only behind authenticated HTTPS.
// Inject Firebase Admin SDK and services. No client-supplied role, permission, UID or owner identity.
const policy=require('./permission-policy-v2.cjs');
function createTeacherEndpoint({auth,db,timingService}){
 if(!auth||!db||!timingService)throw Error('Missing trusted service configuration');
 async function run(token,action,body){
   if(typeof token!=='string'||!token||!body||typeof body!=='object')throw Error('Authentication required');
   if(action==='timing.read')return timingService.read(token,body);
   if(action==='timing.write')return timingService.write(token,body);
   if(action!=='portal.me')throw Error('Unknown module action');
   const u=await auth.verifyIdToken(token,true),id=body.accountId;
   if(!u?.uid||typeof id!=='string'||!/^[ATE][1-9][0-9]{0,8}$/.test(id))throw Error('Staff identity required');
   const expected={A:'Admin',T:'Teacher',E:'Employee'}[id[0]];
   return db.runTransaction(async tx=>{
     const a=await tx.get(db.collection('advanceSparkAccounts').doc(id));
     const row=a.exists?a.data():null;
     if(row?.id!==id||row.role!==expected||row.status!=='active'||row.uid!==u.uid||!u.email||row.alias!==u.email)throw Error('Active staff identity required');
     const g=await tx.get(db.collection('advancePermissionGrantsV2').doc(id));
     const grant=g.exists?g.data():null;
     const permissions=grant?.id===id&&grant.role===expected&&policy.validMap(grant.permissions)?grant.permissions:policy.defaults('Teacher');
     // Return only own identity and implemented module grants, never the shared workspace.
     const key='settings.school-timing';
     return {profile:{id,role:expected,name:String(row.profile?.name||id)},permissions:{[key]:permissions[key]}};
   });
 }
 return {run};
}
module.exports={createTeacherEndpoint};
