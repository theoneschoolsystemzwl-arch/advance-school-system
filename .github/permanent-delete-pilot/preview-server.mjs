/** A school-local read-only HTTP preview service. No deletion endpoint. */
import { createServer } from 'node:http';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { PILOT_PROJECT } from './core.mjs';
import { createWorker } from './worker.mjs';
import { createFirebaseReadOnlyAdapter } from './firebase-inspector.mjs';
const projectId=process.env.GOOGLE_CLOUD_PROJECT||process.env.GCLOUD_PROJECT;
if(projectId!==PILOT_PROJECT||!process.env.TOSS_OWNER_UID)throw Error('School 17 server identity and Owner UID must be configured.');
const app=initializeApp({projectId,credential:applicationDefault()});
const adapter=createFirebaseReadOnlyAdapter({db:getFirestore(app),auth:getAuth(app),projectId,ownerUid:process.env.TOSS_OWNER_UID});
const worker=createWorker(adapter);
const acceptedOrigins=new Set(['https://toss-school-seventeen.web.app','https://toss-school-seventeen.firebaseapp.com']);
const server=createServer(async(req,res)=>{
  const origin=req.headers.origin;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Vary','Origin');
  const send=(status,obj)=>{res.writeHead(status);res.end(JSON.stringify(obj))};
  if(origin){
    if(!acceptedOrigins.has(origin))return send(403,{error:'Origin not authorized'});
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  }
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
  if(req.method!=='POST'||req.url!=='/inspect')return send(404,{error:'Read-only preview endpoint only'});
  const token=req.headers.authorization?.match(/^Bearer ([A-Za-z0-9._-]+)$/)?.[1];
  if(!token)return send(401,{error:'Owner login required'});
  try{
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>4096)return send(413,{error:'Request too large'});chunks.push(chunk)}
    const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const request={projectId:input.projectId,role:input.role,id:input.id,cascadeChildren:input.cascadeChildren===true};
    const result=await worker.inspect(request,token);
    return send(200,result);
  }catch{
    // Do not expose token, Firestore paths, UID, data values or exception details.
    return send(403,{error:'Preview unavailable. Owner authentication or complete inventory could not be verified.'});
  }
});
server.listen(Number(process.env.PORT)||8080,'127.0.0.1');
