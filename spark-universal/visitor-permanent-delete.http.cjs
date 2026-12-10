'use strict';
const {createVisitorDeletion}=require('./visitor-permanent-delete.cjs');
// Mount only at the reviewed same-origin /visitor-admin/delete route.
// No external credentials or client-specified project are accepted.
function visitorDeleteHandler({db,auth,projectId,ownerUid,origin}){
 const del=createVisitorDeletion({db,auth,projectId,ownerUid});
 return async(req,res)=>{
  res.set('Cache-Control','no-store');
  if(req.method!=='POST'||req.get('origin')!==origin)return res.status(403).json({error:'Forbidden'});
  const token=/^Bearer ([A-Za-z0-9._-]+)$/.exec(req.get('authorization')||'')?.[1];
  const body=req.body;
  if(!token||!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='id,identityKey,uid')return res.status(400).json({error:'Invalid request'});
  try{return res.json(await del({token,id:body.id,uid:body.uid,identityKey:body.identityKey}))}
  catch(e){return res.status(e.status===409?409:e.status===403||e.code?.startsWith('auth/id-token')?403:503).json({error:'Deletion not confirmed; no successful result reported'})}
 };
}
module.exports={visitorDeleteHandler};
