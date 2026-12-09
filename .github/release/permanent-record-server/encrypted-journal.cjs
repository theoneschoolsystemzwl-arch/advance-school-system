'use strict';
const {createCipheriv,createDecipheriv,createHash,randomBytes}=require('node:crypto');
const {PATH}=require('./maintenance-fence.cjs');
const COLLECTION='advancePermanentDeleteJournal';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=m=>{throw Error(m)};
const data=s=>s?.exists?s.data():null;
function createEncryptedJournal({db,projectId,ownerUid,key,serverTimestamp}){
 if(!db||!projectId||!ownerUid||!Buffer.isBuffer(key)||key.length!==32||typeof serverTimestamp!=='function')fail('Trusted journal encryption key required');
 if(db.projectId&&db.projectId!==projectId)fail('School isolation mismatch');
 const control=db.doc(PATH),ref=op=>{if(!uuid.test(op))fail('Invalid operation');return db.doc(COLLECTION+'/'+op)};
 const aad=(op,epoch,planHash)=>Buffer.from(JSON.stringify([projectId,ownerUid,op,epoch,planHash]));
 async function put(operation,entry){
  if(entry?.projectId!==projectId||entry.ownerUid!==ownerUid||!Number.isSafeInteger(entry.epoch)||entry.epoch<1||entry.planHash!==hash(entry.plan))fail('Journal scope mismatch');
  const raw=Buffer.from(JSON.stringify(entry));
  if(raw.length>600000)fail('Journal exceeds safe document capacity');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad(operation,entry.epoch,entry.planHash));
  const ciphertext=Buffer.concat([cipher.update(raw),cipher.final()]).toString('base64'),tag=cipher.getAuthTag().toString('base64');
  const record={projectId,operation,epoch:entry.epoch,planHash:entry.planHash,ciphertext,iv:iv.toString('base64'),tag,createdAt:serverTimestamp()};
  await db.runTransaction(async tx=>{
   const lock=data(await tx.get(control)),r=ref(operation),prior=data(await tx.get(r));
   if(lock?.phase!=='active'||lock.projectId!==projectId||lock.ownerUid!==ownerUid||lock.operation!==operation||lock.epoch!==entry.epoch||lock.planHash!==entry.planHash)fail('Journal lock mismatch');
   if(prior){if(prior.planHash!==entry.planHash||prior.epoch!==entry.epoch||prior.projectId!==projectId||prior.operation!==operation)fail('Journal collision');return}
   tx.create(r,record);
  });
 }
 async function read(operation){
  const lock=data(await control.get()),r=data(await ref(operation).get());
  if(!r||r.projectId!==projectId||r.operation!==operation||lock?.projectId!==projectId||lock.ownerUid!==ownerUid||!['active','recovery'].includes(lock.phase)||lock.operation!==operation||lock.epoch!==r.epoch||lock.planHash!==r.planHash)fail('No bound recovery journal');
  const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(r.iv,'base64'));decipher.setAAD(aad(operation,r.epoch,r.planHash));decipher.setAuthTag(Buffer.from(r.tag,'base64'));
  const entry=JSON.parse(Buffer.concat([decipher.update(Buffer.from(r.ciphertext,'base64')),decipher.final()]).toString('utf8'));
  if(entry.projectId!==projectId||entry.ownerUid!==ownerUid||entry.epoch!==r.epoch||entry.planHash!==r.planHash||hash(entry.plan)!==r.planHash)fail('Recovery journal integrity mismatch');
  return entry;
 }
 async function remove(operation){
  await db.runTransaction(async tx=>{
   const lock=data(await tx.get(control)),r=ref(operation),entry=data(await tx.get(r));
   if(!entry)return;
   if(entry.projectId!==projectId||entry.operation!==operation||lock?.projectId!==projectId||lock.ownerUid!==ownerUid||lock.operation===operation||lock.epoch<entry.epoch||lock.epoch===entry.epoch&&lock.phase!=='idle')fail('Operation is not completed');
   tx.delete(r);
  });
 }
 return {put,read,remove};
}
module.exports={COLLECTION,createEncryptedJournal};
