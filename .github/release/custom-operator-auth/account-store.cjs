'use strict';
// Server-only prototype. Each school has one independent, durable SQLite file.
// Never ship this module, the database, or credential hashes to a browser/APK.
const {DatabaseSync}=require('node:sqlite');
const {chmodSync}=require('node:fs');
const {randomBytes,randomUUID,createHash,scrypt,timingSafeEqual}=require('node:crypto');
const {promisify}=require('node:util');
const derive=promisify(scrypt);
const roles={A:'Admin',T:'Teacher',EMP:'Employee',E:'Worker',C:'Coordinator',AC:'Parent',ST:'Student',TV:'Teacher Visitor',PV:'Parent Visitor'};
const prefixes='(?:EMP|AC|ST|TV|PV|A|T|E|C)';
const valid=new RegExp('^'+prefixes+'[1-9]\\d{0,8}$');
const cleanId=x=>{const id=String(x||'').trim().toUpperCase();if(!valid.test(id)||id==='EMP1')throw Error('Invalid or protected account ID');return id};
const prefix=id=>id.match(/^[A-Z]+/)[0];
const tokenHash=t=>createHash('sha256').update(t).digest('hex');
const MAX_PASSWORD=128;
const passwordPolicy=p=>typeof p==='string'&&p.length>=12&&p.length<=MAX_PASSWORD;
const generate=()=>randomBytes(18).toString('base64url');
const fields=row=>row?{id:row.id,uid:row.uid,role:row.role,name:row.name,mobile:row.mobile,status:row.status}:null;
const safeText=(x,max)=>{if(typeof x!=='string'||x.length>max||/[\x00-\x1f]/.test(x))throw Error('Invalid profile field');return x.trim()};
const options={N:131072,r:8,p:1,maxmem:256*1024*1024};
let kdfRunning=0;
async function key(p,salt){
 if(kdfRunning>=2)throw Error('Login service busy; retry shortly');
 kdfRunning++;
 try{return await derive(p,salt,32,options)}finally{kdfRunning--}
}
function createStore({file,projectId,ownerUid,authorizeOwner,purgeByUid,now=()=>Date.now()}){
 if(!file||!projectId||!ownerUid||typeof authorizeOwner!=='function')throw Error('School-specific trusted server configuration required');
 const db=new DatabaseSync(file);
 if(file!==':memory:')chmodSync(file,0o600);
 db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS school_meta(project_id TEXT PRIMARY KEY, owner_uid TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, uid TEXT UNIQUE NOT NULL, role TEXT NOT NULL, name TEXT NOT NULL, mobile TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','blocked','deleting')), salt TEXT, digest TEXT, epoch INTEGER NOT NULL, created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES accounts(uid) ON DELETE CASCADE, epoch INTEGER NOT NULL, expires_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS session_uid ON sessions(uid);
 CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,count INTEGER NOT NULL,until_at INTEGER NOT NULL);
 `);
 const meta=db.prepare('SELECT * FROM school_meta').all();
 if(!meta.length)db.prepare('INSERT INTO school_meta VALUES(?,?)').run(projectId,ownerUid);
 else if(meta.length!==1||meta[0].project_id!==projectId||meta[0].owner_uid!==ownerUid){db.close();throw Error('This account database belongs to another school or Owner')}
 const lookup=id=>db.prepare('SELECT * FROM accounts WHERE id=?').get(id);
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}};
 async function owner(token,{fresh=false}={}){
  const actor=await authorizeOwner(token,{fresh});
  if(actor?.uid!==ownerUid||actor?.projectId!==projectId||actor?.role!=='Owner')throw Error('Primary Owner required');
 }
 async function credentials(password){
  if(!passwordPolicy(password))throw Error('Password must be 12–128 characters');
  const salt=randomBytes(16),digest=await key(password,salt);
  return {salt:salt.toString('hex'),digest:digest.toString('hex')};
 }
 function revoke(row){db.prepare('DELETE FROM sessions WHERE uid=?').run(row.uid)}
 async function create(token,{id,name,mobile='',password}){
  await owner(token);id=cleanId(id);name=safeText(name,150);mobile=safeText(mobile,40);
  if(!name)throw Error('Name required');
  password=password===undefined?generate():password;const h=await credentials(password);await owner(token);
  const row=tx(()=>{
   if(lookup(id))throw Error('Account ID already in use or reserved for cleanup');
   const uid=randomUUID();
   db.prepare('INSERT INTO accounts(id,uid,role,name,mobile,status,salt,digest,epoch,created_at) VALUES(?,?,?,?,?,\'active\',?,?,1,?)').run(id,uid,roles[prefix(id)],name,mobile,h.salt,h.digest,now());
   return fields(lookup(id));
  });
  // Return newly issued password once; never store or show it later.
  return {...row,password};
 }
 async function list(token){await owner(token);return db.prepare('SELECT id,uid,role,name,mobile,status FROM accounts ORDER BY id').all().map(fields)}
 async function update(token,id,patch){
  await owner(token);id=cleanId(id);const next={};
  if(Object.hasOwn(patch,'name')){next.name=safeText(patch.name,150);if(!next.name)throw Error('Name required')}
  if(Object.hasOwn(patch,'mobile'))next.mobile=safeText(patch.mobile,40);
  return tx(()=>{const r=lookup(id);if(!r||r.status==='deleting')throw Error('Account not editable');
   db.prepare('UPDATE accounts SET name=?,mobile=? WHERE uid=?').run(next.name??r.name,next.mobile??r.mobile,r.uid);return fields(lookup(id))});
 }
 async function reset(token,id,password){
  await owner(token);id=cleanId(id);const prior=lookup(id);if(!prior||prior.status==='deleting')throw Error('Account not editable');
  password=password===undefined?generate():password;const h=await credentials(password);await owner(token);
  return tx(()=>{const current=lookup(id);if(!current||current.uid!==prior.uid||current.epoch!==prior.epoch||current.status==='deleting')throw Error('Account changed. Retry.');
   db.prepare('UPDATE accounts SET salt=?,digest=?,epoch=epoch+1 WHERE uid=?').run(h.salt,h.digest,current.uid);revoke(current);return {...fields(lookup(id)),password}});
 }
 async function setBlocked(token,id,blocked){
  await owner(token);id=cleanId(id);if(typeof blocked!=='boolean')throw Error('Invalid status');
  return tx(()=>{const r=lookup(id);if(!r||r.status==='deleting')throw Error('Account not editable');
   db.prepare('UPDATE accounts SET status=?,epoch=epoch+1 WHERE uid=?').run(blocked?'blocked':'active',r.uid);revoke(r);return fields(lookup(id))});
 }
 // Per-ID lockout and server-wide KDF concurrency guard. Deployment also needs
 // a distributed source/global rate limiter and TLS before exposing any endpoint.
 function allowAttempt(id){
  return tx(()=>{const at=now();db.prepare('DELETE FROM attempts WHERE until_at<=?').run(at);const row=db.prepare('SELECT count,until_at FROM attempts WHERE id=?').get(id);
   if(row&&row.count>=5)throw Error('Incorrect login or retry later');
   db.prepare('INSERT INTO attempts(id,count,until_at) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1').run(id,at+15*60*1000)});
 }
 async function login(value,p){
  const id=cleanId(value);
  if(typeof p!=='string'||p.length>MAX_PASSWORD||!p.length)throw Error('Incorrect login or retry later');
  allowAttempt(id);
  const r=lookup(id);
  const known=r?.status==='active'&&r.salt&&r.digest;
  const salt=known?Buffer.from(r.salt,'hex'):Buffer.alloc(16,0);
  const candidate=await key(p,salt);
  const actual=known?Buffer.from(r.digest,'hex'):Buffer.alloc(32,0);
  const match=timingSafeEqual(candidate,actual);
  if(!known||!match)throw Error('Incorrect login or retry later');
  return tx(()=>{const current=lookup(id);
   if(!current||current.uid!==r.uid||current.epoch!==r.epoch||current.status!=='active')throw Error('Account changed. Sign in again.');
   const token=randomBytes(32).toString('base64url'),expiresAt=now()+8*3600*1000;
   db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now());
   db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(tokenHash(token),r.uid,r.epoch,expiresAt);
   db.prepare('DELETE FROM attempts WHERE id=?').run(id);
   return {token,expiresAt,account:fields(current)};
  });
 }
 function verify(token){
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('Invalid or expired session');
  const row=db.prepare(`SELECT a.id,a.uid,a.role,a.name,a.mobile,a.status FROM sessions s JOIN accounts a ON a.uid=s.uid WHERE s.token_hash=? AND s.expires_at>? AND a.status='active' AND a.epoch=s.epoch`).get(tokenHash(token),now());
  if(!row)throw Error('Invalid or expired session');return {...fields(row),projectId};
 }
 function logout(token){if(typeof token==='string'&&token.length===43)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(token))}
 // A serial cannot be reused while old business records are still present. The
 // injected purge adapter is a trusted server function, NOT deserialized client data.
 async function remove(token,id,typedId){
  await owner(token,{fresh:true});id=cleanId(id);if(typedId!==id)throw Error('Type the exact record ID to confirm');
  if(typeof purgeByUid!=='function')throw Error('Permanent data cleanup is not configured');
  const r=tx(()=>{const a=lookup(id);if(!a)throw Error('Account not found');
   db.prepare('UPDATE accounts SET status=\'deleting\',salt=NULL,digest=NULL,epoch=epoch+1 WHERE uid=?').run(a.uid);revoke(a);return a});
  // Retry only with the same immutable UID; a failed purge keeps the number reserved.
  const result=await purgeByUid({projectId,id:r.id,uid:r.uid,role:r.role});
  if(result?.school!==projectId||result?.uid!==r.uid||result?.records!==true||result?.storage!==true||result?.history!==true)throw Error('Cleanup incomplete; ID remains reserved');
  await owner(token);
  return tx(()=>{const current=lookup(id);if(!current||current.uid!==r.uid||current.status!=='deleting')throw Error('Account changed');
   db.prepare('DELETE FROM accounts WHERE uid=?').run(r.uid);db.prepare('DELETE FROM attempts WHERE id=?').run(id);return {id,status:'deleted',available:true}});
 }
 return {create,list,update,reset,setBlocked,login,verify,logout,remove,close:()=>db.close()};
}
module.exports={createStore};
