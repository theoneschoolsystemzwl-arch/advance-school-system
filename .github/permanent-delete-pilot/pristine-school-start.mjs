/** Initialize a genuinely unused school's normal empty schema and deletion
 * metadata. Never invent a student/staff/visitor, change an Auth identity, or
 * overwrite any existing workspace. Only reviewed deployments can call this. */
import {randomUUID,createHash} from 'node:crypto';
import {protectedAuthDigest} from './protected-unbound-auth.mjs';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const prefixes=['A','T','E','EMP','AC','ST','TV','PV','AV','V'];
const allowed=new Set('two three four five six seven nine ten eleven twelve thirteen fourteen fifteen sixteen'.split(' ').map(w=>'toss-school-'+w));
const protectedGroup=new Set('two three four five six seven'.split(' ').map(w=>'toss-school-'+w));
const fail=m=>{throw Error(m)};
const digest=s=>createHash('sha256').update(s).digest('hex');
export function emptySchoolSnapshot(){return {academic:{sessions:[],activeId:'',archivedSessions:[],familyRegistry:{nextAccount:1,nextAdmission:1,parents:{},students:{},transfers:[]}},employeeDirectory:{records:{},next:{},accepted:{},admissionRequests:{}}}}
export async function activatePristineSchool({db,auth,projectId,ownerUid,proof,expected,inspectRetention,timestamp,clock=()=>Date.now(),cacheDelay=15*60*1000}){
 if(!allowed.has(projectId)||db.projectId&&db.projectId!==projectId||auth.app?.options?.projectId!==projectId||typeof ownerUid!=='string'||!ownerUid||ownerUid.includes('/')||typeof timestamp!=='function'||typeof inspectRetention!=='function')fail('Only approved unused schools, exact Owner and school-local identity');
 const keys=['rulesHash','hostingHash','writerAuditHash'];
 if(proof?.projectId!==projectId||proof.ownerUid!==ownerUid||!Number.isSafeInteger(proof.checkedAt)||Math.abs(clock()-proof.checkedAt)>300000||keys.some(k=>!hex(proof[k])||proof[k]!==expected?.[k])||!Number.isSafeInteger(cacheDelay)||cacheDelay<15*60*1000)fail('Fresh exact deployment proof mandatory');
 const cert={projectId,ownerUid,...Object.fromEntries(keys.map(k=>[k,proof[k]])),allWritesReviewed:true,backupRestoreEpochReviewed:true,serialAllocationReviewed:true};
 const path={w:'advanceOwnerWorkspace/'+ownerUid,r:'advanceStaffRegistry/identity',q:'advancePermanentDeleteQueue/state',c:'advancePermanentDeleteControl/state',e:'advancePermanentDeleteEpoch/state',o:'advancePermanentDeleteOperations/initial-migration'};
 const ref=k=>db.doc(path[k]),pools=prefixes.map(p=>({p,ref:db.doc('advancePermanentDeleteSerials/'+p)}));
 const registry={ids:{O1:'EMP1'},nextEmp:2,nextRole:{A:1,T:1,E:1},revision:1};
 const nonce=randomUUID(),snapshot=JSON.stringify(emptySchoolSnapshot());
 const safeState=async()=>{const u=await auth.getUser(ownerUid);if(u.uid!==ownerUid||u.disabled)fail('Owner unavailable');const a=await auth.listUsers(1000);const owners=a.users.filter(x=>x.uid===ownerUid),extra=a.users.filter(x=>x.uid!==ownerUid);if(a.pageToken||owners.length!==1||extra.length!==(protectedGroup.has(projectId)?1:0))fail('Unexpected Auth identity count; no initialization');const hashes=extra.map(x=>protectedAuthDigest(projectId,x));const r=await inspectRetention();if(r?.projectId!==projectId||r.bucketCount!==0||r.backupCount!==0||r.scheduleCount!==0||r.pitrEnabled!==false||r.storageEmpty!==true||r.managedBackupsAbsent!==true)fail('Existing managed retention requires review');return hashes};
 async function emptyRoots(locked=false){const allowedPaths=new Set(locked?[path.q,path.c,path.e]:[]);for(const col of await db.listCollections()){for(const d of await col.listDocuments()){if(!allowedPaths.has(d.path)||(await d.listCollections()).length)fail('Existing database document; no initialization')}}}
 const protectedHashes=await safeState();if(protectedHashes.length)cert.protectedAuthHashes=protectedHashes;await emptyRoots();
 const fixed=[ref('w'),ref('r'),ref('q'),ref('c'),ref('e'),ref('o'),...pools.map(x=>x.ref)];
 let acquired=false,committed=false;
 try{
  await db.runTransaction(async tx=>{const rows=await Promise.all(fixed.map(r=>tx.get(r)));if(rows.some(s=>s.exists))fail('School no longer unused');tx.create(ref('q'),{projectId,ownerUid,previewEnabled:true,executionEnabled:false,createdAt:timestamp()});tx.create(ref('c'),{projectId,ownerUid,activationNonce:nonce,activationStartedAt:clock(),registryVersion:'missing',locked:true,migrationReady:false,epoch:1});tx.create(ref('e'),{projectId,locked:true,epoch:1});});acquired=true;
  await emptyRoots(true);if(JSON.stringify(await safeState())!==JSON.stringify(protectedHashes))fail('Protected Auth changed while fenced');
  const notBefore=clock()+cacheDelay;
  await db.runTransaction(async tx=>{const [w,r,q,c,e,o,...p]=await Promise.all(fixed.map(r=>tx.get(r)));const cc=c.data(),qq=q.data(),ee=e.data();if(w.exists||r.exists||o.exists||p.some(s=>s.exists)||!qq||qq.projectId!==projectId||qq.ownerUid!==ownerUid||qq.executionEnabled!==false||qq.previewEnabled!==true||cc?.activationNonce!==nonce||cc.locked!==true||cc.migrationReady!==false||ee?.projectId!==projectId||ee.epoch!==1||ee.locked!==true)fail('Initial lock or empty state changed');if(Math.abs(clock()-proof.checkedAt)>300000)fail('Deployment proof expired');
   tx.create(ref('w'),{snapshot,revision:1,updatedAt:timestamp()});tx.create(ref('r'),registry);for(const {p,ref} of pools)tx.create(ref,{projectId,next:p==='EMP'?2:1,released:[]});tx.create(ref('o'),{projectId,status:'migration-verified',revision:1,hash:digest(snapshot)});tx.set(ref('c'),{projectId,locked:false,migrationReady:true,epoch:1,activationCertificate:cert});tx.set(ref('e'),{projectId,locked:false,epoch:1});tx.update(ref('q'),{executionEnabled:true,executionNotBefore:notBefore,activatedAt:timestamp()});
  });committed=true;
  const rows=await db.getAll(...fixed);const [w,r,q,c,e,o,...p]=rows.map(x=>x.data());if(w?.snapshot!==snapshot||w.revision!==1||r?.ids?.O1!=='EMP1'||q?.executionEnabled!==true||q.ownerUid!==ownerUid||c?.migrationReady!==true||c.locked!==false||c.activationCertificate?.rulesHash!==cert.rulesHash||JSON.stringify(c.activationCertificate?.protectedAuthHashes??[])!==JSON.stringify(protectedHashes)||e?.epoch!==1||e.locked!==false||o?.hash!==digest(snapshot)||p.some((x,i)=>x?.projectId!==projectId||x.next!==(prefixes[i]==='EMP'?2:1)||x.released?.length!==0))fail('Committed initialization requires independent review');
  return {projectId,status:'active',workspaceRevision:1,pools:p.length,executionNotBefore:notBefore};
 }catch(e){if(acquired&&!committed){await db.runTransaction(async tx=>{const [w,r,q,c,m,o,...p]=await Promise.all(fixed.map(r=>tx.get(r)));if(w.exists||r.exists||o.exists||p.some(s=>s.exists)||c.data()?.activationNonce!==nonce||c.data()?.locked!==true||q.data()?.executionEnabled!==false||m.data()?.locked!==true)fail('No rollback: state changed');tx.delete(ref('c'));tx.delete(ref('e'));tx.delete(ref('q'));});}throw e}
}
