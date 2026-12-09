/** School-local retention metadata; zero writes, no object or document data.
 * An empty managed inventory is not proof of absence of external exports,
 * device caches, Google's internal retention, or data in other systems.
 */
import {assertProject} from './project-scope.mjs';
export async function inspectManagedRetention({projectId,tokenProvider,fetchImpl=fetch}){
 assertProject(projectId);
 if(typeof tokenProvider!=='function'||typeof fetchImpl!=='function')throw Error('Scoped retention credential required.');
 const fs='https://firestore.googleapis.com/v1/projects/'+projectId;
 const storage='https://storage.googleapis.com/storage/v1/b';
 const {access_token:token}=await tokenProvider();
 if(typeof token!=='string'||!token)throw Error('Retention audit access token unavailable.');
 async function pages(base,key,params={}){
  const items=[];const seen=new Set();
  for(let i=0;i<20;i++){
   const url=new URL(base);
   for(const [k,v] of Object.entries(params))url.searchParams.set(k,v);
   const response=await fetchImpl(url.toString(),{method:'GET',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000),redirect:'error'});
   if(!response.ok)throw Error('Retention metadata unavailable: HTTP '+response.status);
   const r=await response.json();
   if(!r||typeof r!=='object'||Array.isArray(r)||r[key]!==undefined&&!Array.isArray(r[key]))throw Error('Unreviewed retention payload');
   items.push(...(r[key]||[]));
   if(!r.nextPageToken)return items;
   if(typeof r.nextPageToken!=='string'||seen.has(r.nextPageToken))throw Error('Retention inventory pagination invalid.');
   seen.add(r.nextPageToken);params={...params,pageToken:r.nextPageToken};
  }
  throw Error('Retention inventory exceeded safety limit.');
 }
 const [buckets,dbs,backups]=await Promise.all([
  pages(storage,'items',{project:projectId,maxResults:'100',fields:'items(name,projectNumber),nextPageToken'}),
  pages(fs+'/databases','databases'),pages(fs+'/locations/-/backups','backups')]);
 if(dbs.length!==1||dbs[0].name!==('projects/'+projectId+'/databases/(default)'))throw Error('Unexpected Firestore database inventory.');
 const schedules=await pages(fs+'/databases/(default)/backupSchedules','backupSchedules');
 const pitr=dbs[0].pointInTimeRecoveryEnablement;
 if(!['POINT_IN_TIME_RECOVERY_ENABLED','POINT_IN_TIME_RECOVERY_DISABLED'].includes(pitr))throw Error('PITR status unverified.');
 return {projectId,bucketCount:buckets.length,backupCount:backups.length,scheduleCount:schedules.length,pitrEnabled:pitr==='POINT_IN_TIME_RECOVERY_ENABLED',
  storageEmpty:buckets.length===0,managedBackupsAbsent:backups.length===0&&schedules.length===0&&pitr==='POINT_IN_TIME_RECOVERY_DISABLED'};
}
