'use strict';
// Trusted server-side Google Cloud Storage JSON API adapter. An authenticated
// project-local request function is injected; there is no credential in source.
// This module does not grant IAM, alter bucket policies or enable billing.
const base='https://storage.googleapis.com/storage/v1/b/';
const decimal=x=>typeof x==='string'&&/^[1-9]\d{0,29}$/.test(x);
const fail=m=>{throw Error(m)};
function createGcsStorageProvider({projectId,projectNumber,bucketName,request,certifyNoHiddenSoftDeleted=async()=>false,now=()=>Date.now()}){
 if(typeof projectId!=='string'||!decimal(projectNumber)||![projectId+'.appspot.com',projectId+'.firebasestorage.app'].includes(bucketName)||typeof request!=='function')fail('Trusted school storage provider required');
 const root=base+encodeURIComponent(bucketName);
 async function call(method,url){
  // Never transmit authentication or object metadata into errors/logs.
  let v;try{v=await request({method,url})}catch{fail('Storage request failed')}
  if(!v||!Number.isInteger(v.status))fail('Storage response unavailable');
  return v;
 }
 async function bucket(){
  const response=await call('GET',root),b=response.data;
  if(response.status!==200||b?.name!==bucketName||String(b.projectNumber)!==projectNumber)fail('Storage bucket ownership not verified');
  const raw=b.softDeletePolicy?.retentionDurationSeconds;
  const text=String(raw??'unknown');
  if(!/^\d+$/.test(text))fail('Storage soft-delete policy not verified');
  return {softDeleteEnabled:BigInt(text)>0n,retentionPolicy:b.retentionPolicy,metageneration:String(b.metageneration??'')};
 }
 async function list(mode,b){
  const rows=[],seen=new Set();let pageToken;
  for(let page=0;page<100;page++){
   const q=new URLSearchParams({projection:'noAcl',maxResults:'1000',[mode]:'true'});if(pageToken)q.set('pageToken',pageToken);
   const response=await call('GET',root+'/o?'+q);
   if(response.status===400&&response.data?.error?.errors?.some(e=>e.reason==='invalidArgument')&&mode==='softDeleted'&&page===0&&!b.softDeleteEnabled&&await certifyNoHiddenSoftDeleted({projectId,projectNumber,bucketName})===true)return [];
   if(response.status!==200||!response.data||typeof response.data!=='object')fail('Storage generation listing incomplete');
   const items=response.data.items??[];
   if(!Array.isArray(items))fail('Storage generation listing invalid');
   for(const item of items){
    if(item.bucket!==bucketName||typeof item.name!=='string'||!decimal(item.generation)||!decimal(item.metageneration))fail('Storage object identity invalid');
    const hold=item.temporaryHold===true||item.eventBasedHold===true;
    const retained=(value)=>value!==undefined&&(!Number.isFinite(Date.parse(value))||Date.parse(value)>now());
    // A bucket retention policy without an object-level expiration is not
    // evidence the object may be erased. Conservatively block such objects.
    const retentionBlocked=hold||retained(item.retentionExpirationTime)||retained(item.retention?.retainUntilTime)||(b.retentionPolicy&&item.retentionExpirationTime===undefined)||item.retention?.mode==='Locked';
    rows.push({...item,retentionBlocked:!!retentionBlocked,softDeleted:mode==='softDeleted'||!!item.softDeleteTime});
    if(rows.length>25000)fail('Storage generation inventory exceeds limit');
   }
   const token=response.data.nextPageToken;
   if(!token)return rows;
   if(typeof token!=='string'||seen.has(token))fail('Storage pagination did not advance');
   seen.add(token);pageToken=token;
  }
  fail('Storage generation inventory exceeds page limit');
 }
 async function inventory(scope){
  if(scope?.projectId!==projectId||scope.bucketName!==bucketName)fail('Storage project isolation mismatch');
  const b=await bucket();
  const live=await list('versions',b),soft=await list('softDeleted',b);
  const after=await bucket();
  if(!b.metageneration||b.metageneration!==after.metageneration||b.softDeleteEnabled!==after.softDeleteEnabled)fail('Storage bucket policy changed');
  const objects=[...live,...soft];if(objects.length>25000)fail('Storage generation inventory exceeds limit');
  return {projectId,bucketName,complete:true,allGenerations:true,softDeletedChecked:true,softDeleteEnabled:b.softDeleteEnabled,objects};
 }
 async function deleteExact(o){
  if(o?.projectId!==projectId||o.bucket!==bucketName||typeof o.name!=='string'||!o.name||o.name==='.'||o.name==='..'||o.name.includes('\0')||Buffer.byteLength(o.name,'utf8')>1024||!decimal(o.generation)||!decimal(o.ifMetagenerationMatch)||o.ifGenerationMatch!==o.generation)fail('Exact storage generation required');
  const b=await bucket();if(b.softDeleteEnabled)fail('Permanent storage deletion cannot be verified under soft-delete policy');
  const query=new URLSearchParams({generation:o.generation,ifGenerationMatch:o.generation,ifMetagenerationMatch:o.ifMetagenerationMatch});
  const response=await call('DELETE',root+'/o/'+encodeURIComponent(o.name)+'?'+query);
  if(response.status!==204&&response.status!==404)fail('Conditional storage deletion failed');
  // The independent complete inventory verification must confirm absence;
  // even a 404 alone is not proof of permanent deletion.
 }
 return {inventory,deleteExact};
}
module.exports={createGcsStorageProvider};
