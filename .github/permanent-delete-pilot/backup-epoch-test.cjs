/** Run against exact staged developer-release JS, not a stand-in implementation. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const path=process.argv[2];
if(!path)throw Error('Staged developer-release.js required');
const source=fs.readFileSync(path,'utf8'),start=source.indexOf('const backupMax='),end=source.indexOf('function backupDownload(',start);
assert(start>=0&&end>start);
const context=vm.createContext({crypto:webcrypto,TextEncoder,TextDecoder,Blob,Uint8Array,ArrayBuffer,DataView});
vm.runInContext(source.slice(start,end)+'\nthis.backup={sealSchoolBackup,openSchoolBackup};',context);
(async()=>{
 const {sealSchoolBackup,openSchoolBackup}=context.backup,projectId='toss-school-seventeen',ownerUid='synthetic-owner',password='SyntheticPassphraseOnly42';
 const record={projectId,ownerUid,revision:1,snapshot:JSON.stringify({school:{name:'Synthetic only'},users:[]}),createdAt:new Date().toISOString()};
 const legacy=await sealSchoolBackup(record,password);
 assert.equal((await openSchoolBackup(legacy,password,{projectId,ownerUid})).snapshot,record.snapshot);
 await assert.rejects(openSchoolBackup(legacy,password,{projectId,ownerUid,tossDataEpoch:1}),/predates/);
 const first=await sealSchoolBackup({...record,tossDataEpoch:1},password);
 assert.equal((await openSchoolBackup(first,password,{projectId,ownerUid,tossDataEpoch:1})).tossDataEpoch,1);
 await assert.rejects(openSchoolBackup(first,password,{projectId,ownerUid,tossDataEpoch:2}),/predates/);
 await assert.rejects(openSchoolBackup(first,password,{projectId:'toss-school-one',ownerUid,tossDataEpoch:1}),/another school/);
 // A changed plaintext header must not bypass epoch checks; AES-GCM binds it.
 const bytes=await first.arrayBuffer(),len=new DataView(bytes).getUint32(0),header=new Uint8Array(bytes,4,len),text=new TextDecoder().decode(header);
 const changed=text.replace('"tossDataEpoch":1','"tossDataEpoch":2');
 assert.notEqual(changed,text);header.set(new TextEncoder().encode(changed));
 await assert.rejects(openSchoolBackup(new Blob([bytes]),password,{projectId,ownerUid,tossDataEpoch:2}),/damaged backup/);
 console.log('PASS: actual encrypted backup envelope; legacy/stale/cross-school/tampered backups rejected after epoch change.');
})().catch(e=>{console.error(e);process.exitCode=1});
