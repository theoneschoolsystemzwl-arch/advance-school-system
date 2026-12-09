'use strict';
const assert=require('node:assert/strict');
const {createGcsStorageProvider}=require('./gcs-storage-provider.cjs');
const projectId='toss-school-seventeen',projectNumber='635024874257',bucketName=projectId+'.firebasestorage.app';
function harness(){let soft='0',wrong=false,cert=false,repeat=false,metageneration='1',callCount=0;const calls=[];
 const object={bucket:bucketName,name:'family/AC1/تصویر.jpg',generation:'9223372036854775808',metageneration:'2'};
 const p=createGcsStorageProvider({projectId,projectNumber,bucketName,certifyNoHiddenSoftDeleted:async()=>cert,request:async({method,url})=>{calls.push({method,url});const u=new URL(url);if(method==='DELETE')return {status:204};if(!u.pathname.endsWith('/o')){callCount++;return {status:200,data:{name:bucketName,projectNumber:wrong?'1':projectNumber,metageneration:metageneration==='change'?String(callCount):metageneration,softDeletePolicy:{retentionDurationSeconds:soft}}}}if(u.searchParams.has('softDeleted'))return {status:400,data:{error:{errors:[{reason:'invalidArgument'}]}}};if(!u.searchParams.has('pageToken'))return {status:200,data:{items:[object],nextPageToken:'p2'}};return {status:200,data:repeat?{items:[],nextPageToken:'p2'}:{items:[]}}}});
 return {p,calls,object,allowCertificate:()=>cert=true,wrong:()=>wrong=true,repeat:()=>repeat=true,change:()=>metageneration='change',enableSoft:()=>soft='604800'};}
(async()=>{const h=harness();await assert.rejects(h.p.inventory({projectId,bucketName}),/listing incomplete/);h.allowCertificate();const inv=await h.p.inventory({projectId,bucketName});assert.equal(inv.objects.length,1);assert(inv.softDeletedChecked);assert.equal(inv.objects[0].retentionBlocked,false);
 await h.p.deleteExact({projectId,bucket:bucketName,name:h.object.name,generation:h.object.generation,ifGenerationMatch:h.object.generation,ifMetagenerationMatch:'2'});const u=new URL(h.calls.at(-1).url);assert.equal(u.searchParams.get('generation'),h.object.generation);assert.equal(u.searchParams.get('ifGenerationMatch'),h.object.generation);assert.equal(u.searchParams.get('ifMetagenerationMatch'),'2');assert(u.pathname.includes('%2F'));
 await assert.rejects(h.p.deleteExact({projectId:'other',bucket:bucketName,name:'x',generation:'1',ifGenerationMatch:'1',ifMetagenerationMatch:'1'}),/Exact/);
 for(const action of ['wrong','repeat','change','enableSoft']){const n=harness();n.allowCertificate();n[action]();await assert.rejects(n.p.inventory({projectId,bucketName}));assert(!n.calls.some(x=>x.method==='DELETE'))}
 console.log('PASS GCS school project-number verification, paginated all generations, hidden soft-delete blockers, conditional exact-generation request and cross-school isolation.');
})().catch(e=>{console.error(e);process.exitCode=1});
