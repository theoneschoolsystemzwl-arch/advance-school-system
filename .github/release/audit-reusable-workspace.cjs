const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const source=fs.readFileSync(process.argv[2]||'bootstrap.js','utf8');
const block=source.slice(source.indexOf('function splitCloudSnapshot('),source.indexOf('const bytes=h=>'));
const db=new Map(),reads=[],writes=[];
const stamp=()=>({server:true});
const makeSnapshot=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
const f={authentication:{currentUser:{uid:'test-owner'}},ref:'root',db:{
 doc:(_,...path)=>path.join('/'),serverTimestamp:stamp,
 getDocFromServer:async r=>{reads.push(r);return makeSnapshot(r)},
 runTransaction:async (_,fn)=>{const staged=[];await fn({get:async r=>{reads.push(r);return makeSnapshot(r)},set:(r,d)=>staged.push([r,d])});for(const [r,d]of staged){writes.push(r);db.set(r,structuredClone(d))}}
}};
const ctx=vm.createContext({TextEncoder,crypto:webcrypto,Map,Set,Array,Math,Promise,JSON,Number,structuredClone,console,CHUNK_SIZE:180000,MAX_CHUNKS:160,OWNER_UID:'test-owner',mode:'owner',cloud:f,lastSaved:null,rev:0,confirmedChunkContents:new Map(),database:()=>{},chunkRef:(f,g,i)=>'advanceOwnerWorkspace/test-owner/chunks/'+g+'-'+i});
vm.runInContext(block,ctx);
const run=code=>vm.runInContext(code,ctx);
(async()=>{
 const students=Array.from({length:1800},(_,i)=>({id:'ST'+i,name:'Student '+i,class:i%10,fees:Array.from({length:12},(_,j)=>({month:j,paid:(i*617+j*117)%10000,remarks:'مدرسہ فیس '+i+' '+j+' '+(i*92821+j)}))}));
 const first=JSON.stringify({school:{name:'Example'},students,notice:'اردو 😀'});
 assert.ok(first.length>700000);
 ctx.input=first;
 await run('saveCloud(input)');
 const initial=db.get('root'),initialWrites=writes.length;
 assert.equal(initial.format,3);assert.ok(initial.chunkIds.length>4);
 assert.equal(await run('readWorkspaceChunks(cloud, '+JSON.stringify(initial)+')'),first);
 students[900].fees[5].paid=99;const second=JSON.stringify({school:{name:'Example'},students,notice:'اردو 😀'});
 ctx.input=second;writes.length=0;
 await run('saveCloud(input)');const current=db.get('root');
 const reused=current.chunkIds.filter(x=>initial.chunkIds.includes(x)).length;
 assert.ok(reused>=initial.chunkIds.length-3,'Most unchanged chunks should be reused');
 assert.ok(writes.length<=4,'Single fee edit must not rewrite the full workspace');
 assert.equal(await run('readWorkspaceChunks(cloud, '+JSON.stringify(current)+')'),second);
 const editWrites=writes.length;await run('saveCloud(input)');assert.equal(writes.length,editWrites,'Identical saves should be skipped');
 const legacy='g'+'b'.repeat(32);db.set('advanceOwnerWorkspace/test-owner/chunks/'+legacy+'-0',{content:'{"legacy":'});db.set('advanceOwnerWorkspace/test-owner/chunks/'+legacy+'-1',{content:'true}'});
 assert.equal(await run('readWorkspaceChunks(cloud,{format:2,generation:"'+legacy+'",chunkCount:2})'),'{"legacy":true}');
 assert.ok(initial.chunkIds.every(x=>db.has('advanceOwnerWorkspace/test-owner/chunks/'+x)),'Original chunks preserved');
 // Stale concurrent manifest must not overwrite the newer school's records.
 ctx.input=second.replace('Example','Changed');ctx.rev=1;
 await assert.rejects(run('saveCloud(input)'),/Workspace changed/);assert.deepEqual(db.get('root'),current);
 // Missing/corrupt chunks are rejected; no partial workspace displayed or saved.
 const id=current.chunkIds[0],k='advanceOwnerWorkspace/test-owner/chunks/'+id,original=db.get(k);
 db.set(k,{content:'invalid'});await assert.rejects(run('readWorkspaceChunks(cloud, '+JSON.stringify(current)+')'),/invalid/);db.set(k,original);
 console.log(JSON.stringify({students:1800,initialChunks:initial.chunkIds.length,initialWrites,afterOneFeeEditWrites:editWrites,reusedChunks:reused,legacyRead:'passed',staleSave:'blocked',originalChunks:'preserved'}));
})().catch(e=>{console.error(e);process.exit(1)});
