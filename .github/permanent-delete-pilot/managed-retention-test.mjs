import test from 'node:test';import assert from 'node:assert/strict';import {inspectManagedRetention} from './managed-retention.mjs';
const projectId='toss-school-seventeen';
const request=fetchImpl=>inspectManagedRetention({projectId,tokenProvider:async()=>({access_token:'synthetic-only'}),fetchImpl});
const fixture=(extra={})=>async(url,options)=>{
 assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,'Bearer synthetic-only');
 const u=new URL(url);
 if(u.hostname==='storage.googleapis.com'){assert.equal(u.searchParams.get('project'),projectId);return new Response(JSON.stringify(extra.buckets||{}));}
 assert(u.pathname.startsWith('/v1/projects/'+projectId+'/'));
 if(u.pathname.endsWith('/databases'))return new Response(JSON.stringify({databases:[{name:'projects/'+projectId+'/databases/(default)',pointInTimeRecoveryEnablement:'POINT_IN_TIME_RECOVERY_DISABLED',...extra.db}]}));
 if(u.pathname.endsWith('/backups'))return new Response(JSON.stringify(extra.backups||{}));
 if(u.pathname.endsWith('/backupSchedules'))return new Response(JSON.stringify(extra.schedules||{}));
 throw Error('unexpected path');
};
test('empty managed bucket and backup lists produce scoped proof only',async()=>{
 const v=await request(fixture());assert.equal(v.storageEmpty,true);assert.equal(v.managedBackupsAbsent,true);assert.equal(v.bucketCount,0);assert.equal(v.cachesAndBackups,undefined);
});
test('any bucket, backup schedule or enabled PITR refuses absence proof',async()=>{
 const v=await request(fixture({buckets:{items:[{}]},schedules:{backupSchedules:[{}]}}));assert.equal(v.storageEmpty,false);assert.equal(v.managedBackupsAbsent,false);
 assert.equal((await request(fixture({db:{pointInTimeRecoveryEnablement:'POINT_IN_TIME_RECOVERY_ENABLED'}}))).managedBackupsAbsent,false);
});
test('403, unrecognized database, and incomplete pagination fail closed',async()=>{
 await assert.rejects(request(async()=>new Response('',{status:403})),/403/);
 await assert.rejects(request(fixture({db:{name:'projects/other/databases/(default)'}})),/inventory/);
 await assert.rejects(request(fixture({buckets:{nextPageToken:'same'}})),/pagination/);
});
