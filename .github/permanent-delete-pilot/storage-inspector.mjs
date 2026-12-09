/** Read-only Cloud Storage inventory. Include previous generations and
 * retained soft-deleted objects, not just current object paths.
 * No storage cleanup can be certified from filenames/metadata alone.
 */
import {assertProject} from './project-scope.mjs';
import {containsReference} from './firebase-inspector.mjs';
const fail=m=>{throw Error(m)};
export async function inspectStorage({bucket,projectId,ids,uids,aliases,maxObjects=10000}){
 assertProject(projectId);
 if(!bucket||![projectId+'.firebasestorage.app',projectId+'.appspot.com'].includes(bucket.name)||!Array.isArray(ids)||!Array.isArray(uids)||!Array.isArray(aliases)||!Number.isSafeInteger(maxObjects)||maxObjects<1||maxObjects>100000)fail('Invalid project-local bucket inventory scope.');
 const refs=new Set([...ids,...uids,...aliases]);
 const [meta]=await bucket.getMetadata();
 if(meta.name!==bucket.name||meta.softDeletePolicy===undefined&&typeof meta.projectNumber!=='string')fail('Bucket metadata unavailable.');
 const counts={objectVersions:0,matchedVersions:0,softDeletedVersions:0,matchedSoftDeletedVersions:0,unreviewedObjects:0};
 async function list(soft){
  let query={autoPaginate:false,maxResults:500,...(soft?{softDeleted:true}:{versions:true})};
  const seen=new Set();
  while(query){
   const [files,next]=await bucket.getFiles(query);
   for(const f of files){
    const d=f.metadata;
    if(!d||d.bucket!==bucket.name||typeof d.name!=='string'||typeof d.generation!=='string')fail('Object generation metadata unavailable.');
    const key=d.name+'\u0000'+d.generation;
    if(seen.has(key))fail('Duplicate object generation in paginated inventory.');
    seen.add(key);
    if(++counts[soft?'softDeletedVersions':'objectVersions']+counts[soft?'objectVersions':'softDeletedVersions']>maxObjects)fail('Storage inventory exceeds review limit.');
    const match=containsReference(d.name,refs)||containsReference(d.metadata||{},refs);
    if(match)counts[soft?'matchedSoftDeletedVersions':'matchedVersions']++;
    // Unmatched names are not proof of no embedded personal data.
    if(!soft&&!match)counts.unreviewedObjects++;
   }
   query=next?{...query,...next,autoPaginate:false}:null;
  }
 }
 await list(false);await list(true);
 return {projectId,counts,softDeleteRetentionSeconds:meta.softDeletePolicy?.retentionDurationSeconds??null,coverage:false};
}
