const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const source=fs.readFileSync(process.argv[2]||'bootstrap.js','utf8');
const block=source.slice(source.indexOf('function splitCloudSnapshot('),source.indexOf('const bytes=h=>'));
const db=new Map(),reads=[],writes=[];
const stamp=()=>({server:true});
const makeSnapshot=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
const f={authentication:{currentUser:{uid:'test-owner'}},ref:'root',db:{
 doc:(_,...path)=>path.join('/'),serverTimestamp:stamp,
 getDocFromServer:async r=>{reads.push(r);return makeSnapshot(r)},
 runTransaction:async (_,fn)=>{const staged=[];const result=await fn({get:async r=>{reads.push(r);return makeSnapshot(r)},set:(r,d)=>staged.push([r,d])});for(const [r,d]of staged){writes.push(r);db.set(r,structuredClone(d))}return result}
}};
const ctx=vm.createContext({TextEncoder,crypto:webcrypto,Map,Set,Array,Math,Promise,JSON,Number,structuredClone,console,CHUNK_SIZE:180000,MAX_CHUNKS:160,OWNER_UID:'test-owner',mode:'owner',cloud:f,lastSaved:null,rev:0,confirmedChunkContents:new Map(),confirmedChunkIds:[],database:()=>{},chunkRef:(f,g,i)=>'advanceOwnerWorkspace/test-owner/chunks/'+g+'-'+i});
const store=new Map();ctx.config={projectId:'test-project'};ctx.window={};ctx.sessionStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
vm.runInContext(source.slice(source.indexOf('// BEGIN WORKSPACE USAGE'),source.indexOf('// END WORKSPACE USAGE')),ctx);
vm.runInContext(block,ctx);
assert.equal(vm.runInContext("workspaceUsageDay(new Date('2026-12-03T07:59:59Z'))",ctx),'2026-12-02');
assert.equal(vm.runInContext("workspaceUsageDay(new Date('2026-12-03T08:00:00Z'))",ctx),'2026-12-03');
ctx.VAULT='test-vault';ctx.localStorage={getItem:()=>null};
vm.runInContext(source.slice(source.indexOf('async function verifyWorkspaceLogin('),source.indexOf('async function loadCloud(')),ctx);
const run=code=>vm.runInContext(code,ctx);
(async()=>{
 const students=Array.from({length:1800},(_,i)=>({id:'ST'+i,name:'Student '+i,class:i%10,fees:Array.from({length:12},(_,j)=>({month:j,paid:(i*617+j*117)%10000,remarks:'مدرسہ فیس '+i+' '+j+' '+(i*92821+j)}))}));
 const first=JSON.stringify({school:{name:'Example'},students,notice:'اردو 😀'});
 assert.ok(first.length>700000);
 ctx.input=first;
 await run('saveCloud(input)');
 const initial=db.get('root'),initialWrites=writes.length;
 const usage=ctx.window.AdvanceWorkspaceUsage();assert.equal(usage.writes,initialWrites);assert.equal(usage.reads,reads.length);assert.equal(usage.bytes,new TextEncoder().encode(first).length);
 assert.equal(usage.projectId,'test-project');assert.ok([...store.values()].every(v=>!v.includes('Student')),'No student data in counters');
 reads.length=0;await run('verifyWorkspaceLogin(cloud)');
 assert.deepEqual(reads,['root'],'Owner login preflight must not download chunk data before dashboard load');
 f.authentication.currentUser.uid='unauthorized';reads.length=0;
 await assert.rejects(run('verifyWorkspaceLogin(cloud)'),/not authorized/);assert.equal(reads.length,0);
 f.authentication.currentUser.uid='test-owner';
 assert.equal(initial.format,3);assert.ok(initial.chunkIds.length>4);
 assert.equal(await run('readWorkspaceChunks(cloud, '+JSON.stringify(initial)+')'),first);
 students[900].fees[5].paid=99;const second=JSON.stringify({school:{name:'Example'},students,notice:'اردو 😀'});
 ctx.input=second;writes.length=0;
 await run('saveCloud(input)');const current=db.get('root');
 const reused=current.chunkIds.filter(x=>initial.chunkIds.includes(x)).length;
 assert.ok(reused>=initial.chunkIds.length-3,'Most unchanged chunks should be reused');
 assert.ok(writes.length<=4,'Single fee edit must not rewrite the full workspace');
 assert.equal(await run('readWorkspaceChunks(cloud, '+JSON.stringify(current)+')'),second);
 const editWrites=writes.length;const priorUsage=ctx.window.AdvanceWorkspaceUsage();await run('saveCloud(input)');assert.equal(ctx.window.AdvanceWorkspaceUsage().writes,priorUsage.writes);assert.equal(writes.length,editWrites,'Identical saves should be skipped');
 // A long JSON record without content-defined anchors triggers fixed-size boundaries.
 const boundaryFixture=JSON.stringify({students:Array.from({length:16},(_,i)=>({id:i,notes:String.fromCharCode(65+i).repeat(179960)}))});
 ctx.input=boundaryFixture;await run('saveCloud(input)');
 const boundaryManifest=db.get('root'),before=ctx.rev;
 const insertion=boundaryFixture.replace('"notes":"A','"notes":"😀A');ctx.input=insertion;
 const planned=run('chooseWorkspaceParts(input)'),normal=run('reusableWorkspaceParts(input)');
 assert.equal(planned.join(''),insertion);
 const known=new Set(ctx.confirmedChunkContents.values());
 const cost=parts=>new Set(parts.filter(p=>!known.has(p))).size;
 assert.ok(cost(planned)<cost(normal),'Localized plan must reduce writes for shifted boundaries');
 writes.length=0;await run('saveCloud(input)');const boundaryWrites=writes.length;
 assert.equal(ctx.rev,before+1);assert.ok(boundaryWrites<=3);
 assert.equal(await run('readWorkspaceChunks(cloud, '+JSON.stringify(db.get('root'))+')'),insertion);
 console.log(JSON.stringify({localizedEditWrites:boundaryWrites,phase1ExpectedWrites:cost(normal)+1,unicodeRoundtrip:'passed'}));
 // Restore the primary fixture for the stale/conflict checks below.
 ctx.input=second;await run('saveCloud(input)');const restored=db.get('root');
 const legacy='g'+'b'.repeat(32);db.set('advanceOwnerWorkspace/test-owner/chunks/'+legacy+'-0',{content:'{"legacy":'});db.set('advanceOwnerWorkspace/test-owner/chunks/'+legacy+'-1',{content:'true}'});
 assert.equal(await run('readWorkspaceChunks(cloud,{format:2,generation:"'+legacy+'",chunkCount:2})'),'{"legacy":true}');
 assert.ok(initial.chunkIds.every(x=>db.has('advanceOwnerWorkspace/test-owner/chunks/'+x)),'Original chunks preserved');
 // Stale concurrent manifest must not overwrite the newer school's records.
 ctx.input=second.replace('Example','Changed');ctx.rev=1;
 await assert.rejects(run('saveCloud(input)'),/Workspace changed/);assert.deepEqual(db.get('root'),restored);
 // Missing/corrupt chunks are rejected; no partial workspace displayed or saved.
 const id=current.chunkIds[0],k='advanceOwnerWorkspace/test-owner/chunks/'+id,original=db.get(k);
 db.set(k,{content:'invalid'});await assert.rejects(run('readWorkspaceChunks(cloud, '+JSON.stringify(current)+')'),/invalid/);db.set(k,original);
 // Exercise the owner-only API without real Firebase.
 ctx.rev=restored.revision;ctx.lastSaved=second;ctx.pending=0;ctx.failed=false;ctx.flush=async()=>{};
 vm.runInContext(source.slice(source.indexOf('// BEGIN WORKSPACE BACKUP API'),source.indexOf('// END WORKSPACE BACKUP API')),ctx);
 const api=ctx.window.AdvanceWorkspaceBackup;
 const saved=await api.capture();assert.equal(saved.snapshot,second);assert.equal(saved.revision,restored.revision);
 ctx.mode='admin';await assert.rejects(api.capture(),/Only the authenticated/);ctx.mode='owner';
 const old={...saved,snapshot:first};
 await assert.rejects(api.restore({...old,projectId:'other-school'},saved.revision),/different school/);
 await assert.rejects(api.restore(old,saved.revision-1),/changed since safety backup/);
 assert.deepEqual(db.get('root'),restored);
 const recovered=await api.restore(old,saved.revision);
 assert.equal(recovered.revision,saved.revision+1);
 assert.equal(await run('readWorkspaceChunks(cloud, '+JSON.stringify(db.get('root'))+')'),first);
 assert.equal(run('backupRestoreLock'),true);
 await assert.rejects(api.capture(),/Recovery in progress/);
 console.log('Backup API: owner checks, stale revision and cross-school rejection, atomic restore and post-restore write lock passed');
 console.log(JSON.stringify({students:1800,initialChunks:initial.chunkIds.length,initialWrites,afterOneFeeEditWrites:editWrites,reusedChunks:reused,legacyRead:'passed',staleSave:'blocked',originalChunks:'preserved'}));
})().catch(e=>{console.error(e);process.exit(1)});

// Test the monitor's rendering and warning thresholds without a browser or Firebase.
const panelSource=fs.readFileSync(require('node:path').join(__dirname,'developer-release.js'),'utf8');
const panelBlock=panelSource.slice(panelSource.indexOf('const quotaFields='),panelSource.indexOf('// BEGIN ENCRYPTED BACKUP'));
const storage=new Map();
const el=(name,text)=>({name,textContent:text||'',children:[],style:{},dataset:{},value:'',validity:{valid:true},append(...nodes){this.children.push(...nodes)},replaceChildren(){this.children=[]}});
const ui=vm.createContext({tag:el,tr:(en)=>en,window:{AdvanceWorkspaceUsage:()=>({day:'2026-12-03',projectId:'test-project',reads:42,writes:7,bytes:1048576})},sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}});
vm.runInContext(panelBlock,ui);
const panel=vm.runInContext('quotaPanel()',ui);
const all=n=>[n,...n.children.flatMap(all)];
const nodes=all(panel);
assert.ok(nodes.some(n=>n.href==='https://console.firebase.google.com/project/test-project/firestore/usage'));
assert.ok(nodes.some(n=>n.textContent.includes('42 / 50,000')));
assert.ok(nodes.some(n=>n.textContent.includes('1 MiB')));
const readsInput=nodes.find(n=>n.id==='advance-quota-reads');readsInput.value='45000';readsInput.oninput();
assert.ok(all(panel).some(n=>n.textContent.includes('90% · critical')));
nodes.find(n=>n.textContent==='Save console readings in this tab').onclick();
assert.equal(JSON.parse(storage.get('advance-quota-manual-v1:test-project')).values.reads,45000);
assert.equal(JSON.parse(storage.get('advance-quota-manual-v1:test-project')).values.writes,undefined);
assert.equal(vm.runInContext('quotaStatus(0,50000).percent',ui),0);
assert.equal(vm.runInContext('quotaStatus(null,50000).percent',ui),null);
console.log('Quota UI: project link, tab-only counters, blank vs zero, thresholds and manual readings passed');

const cryptoBlock=panelSource.slice(panelSource.indexOf('// BEGIN ENCRYPTED BACKUP'),panelSource.indexOf('function backupDownload('));
const cryptoCtx=vm.createContext({TextEncoder,TextDecoder,Blob,ArrayBuffer,DataView,Uint8Array,crypto:webcrypto});
vm.runInContext(cryptoBlock,cryptoCtx);
(async()=>{
 const record={projectId:'test-project',ownerUid:'test-owner',revision:4,createdAt:'2026-12-03T00:00:00Z',snapshot:JSON.stringify({school:{name:'Private student details اردو 😀'},users:[]})};
 const seal=vm.runInContext('sealSchoolBackup',cryptoCtx),open=vm.runInContext('openSchoolBackup',cryptoCtx),pass='correct horse battery staple';
 const file=await seal(record,pass),next=await seal(record,pass);
 const buf=Buffer.from(await file.arrayBuffer());
 assert.ok(!buf.includes('Private student details'));
 assert.notDeepEqual(buf,Buffer.from(await next.arrayBuffer()),'Fresh salt and nonce');
 const opened=await open(file,pass,record);assert.equal(opened.snapshot,record.snapshot);assert.equal(opened.revision,record.revision);
 assert.equal(opened.format,'TOSS-ENCRYPTED-BACKUP');
 const legacyCtx=vm.createContext({TextEncoder,TextDecoder,Blob,ArrayBuffer,DataView,Uint8Array,crypto:webcrypto});
 vm.runInContext(cryptoBlock.replace("format:'TOSS-ENCRYPTED-BACKUP'","format:'ASS-ENCRYPTED-BACKUP'"),legacyCtx);
 const legacy=await vm.runInContext('sealSchoolBackup',legacyCtx)(record,pass);
 const restoredLegacy=await open(legacy,pass,record);assert.equal(restoredLegacy.snapshot,record.snapshot);assert.equal(restoredLegacy.format,'ASS-ENCRYPTED-BACKUP');
 await assert.rejects(open(file,'incorrect passphrase',record),/Incorrect password/);
 await assert.rejects(open(file,pass,{...record,projectId:'another-school'}),/another school/);
 const tampered=Buffer.from(buf);tampered[tampered.length-1]^=1;
 await assert.rejects(open(new Blob([tampered]),pass,record),/damaged backup/);
 const headerTampered=Buffer.from(buf);const pos=headerTampered.indexOf('"revision":4');assert.ok(pos>=0);headerTampered[pos+11]=53;
 await assert.rejects(open(new Blob([headerTampered]),pass,record),/damaged backup/);
 console.log('Encrypted backup: AES-GCM roundtrip, unique salt/nonce, wrong password, school binding and ciphertext/header tampering passed');
})().catch(e=>{console.error(e);process.exit(1)});
const saferEl=(name,text)=>({...el(name,text),setAttribute(){},prepend(...nodes){this.children.unshift(...nodes)}});
const backupUi=vm.createContext({TextEncoder,TextDecoder,Blob,crypto:webcrypto,tag:saferEl,tr:en=>en,window:{AdvanceWorkspaceBackup:{}},document:{}});
vm.runInContext(panelSource.slice(panelSource.indexOf('// BEGIN ENCRYPTED BACKUP'),panelSource.indexOf('// END ENCRYPTED BACKUP')),backupUi);
const backupNodes=all(vm.runInContext('backupPanel()',backupUi));
assert.equal(backupNodes.find(n=>n.textContent==='Restore reviewed backup').disabled,true);
assert.equal(backupNodes.find(n=>n.textContent==='Download current safety backup').disabled,true);
assert.equal(backupNodes.find(n=>n.placeholder==='RESTORE').disabled,true);
assert.equal(backupNodes.find(n=>n.type==='checkbox').disabled,true);
console.log('Backup UI: restore disabled until inspection, safety backup and confirmation');

// Mobile-safe download requires an explicit user click on the prepared file link.
(async()=>{
 const files=new Map();let serial=0,restored=null;
 const record={projectId:'test-project',ownerUid:'test-owner',revision:4,createdAt:'2026-12-06T00:00:00Z',snapshot:JSON.stringify({school:{name:'Example School'},users:[]})};
 const api={capture:async()=>record,scope:()=>record,restore:async(c,r)=>{restored={c,r}}};
 const mockUrl={createObjectURL:b=>{const key='blob:backup-'+(++serial);files.set(key,b);return key},revokeObjectURL:k=>files.delete(k)};
 const uiDoc={body:{append(){} }};
 const make=(n,t)=>({...saferEl(n,t),removeAttribute(k){delete this[k]}});
 const context=vm.createContext({TextEncoder,TextDecoder,Blob,ArrayBuffer,DataView,Uint8Array,crypto:webcrypto,tag:make,tr:en=>en,window:{AdvanceWorkspaceBackup:api,confirm:()=>true},document:uiDoc,URL:mockUrl,location:{reload(){}}});
 vm.runInContext(panelSource.slice(panelSource.indexOf('// BEGIN ENCRYPTED BACKUP'),panelSource.indexOf('// END ENCRYPTED BACKUP')),context);
 const nodes=all(vm.runInContext('backupPanel()',context)),byText=t=>nodes.find(n=>n.textContent===t),pass='correct horse battery staple';
 const passwords=nodes.filter(n=>n.type==='password'),file=nodes.find(n=>n.type==='file'),saveLink=byText('2. Save backup file ↓'),safeLink=byText('2. Save safety backup file ↓'),restore=byText('Restore reviewed backup'),ack=nodes.find(n=>n.type==='checkbox'),confirm=nodes.find(n=>n.placeholder==='RESTORE');
 assert.equal(saveLink.hidden,true);
 passwords[0].value=pass;passwords[1].value='wrong';await byText('1. Prepare backup').onclick();assert.equal(saveLink.hidden,true);
 passwords[1].value=pass;await byText('1. Prepare backup').onclick();assert.equal(saveLink.hidden,false);assert.match(saveLink.download,/test-project.*\.tossbackup$/);assert.ok(files.has(saveLink.href));
 file.files=[files.get(saveLink.href)];file.onchange();passwords[2].value=pass;await byText('1. Check selected file').onclick();assert.equal(restore.disabled,true);
 await byText('Download current safety backup').onclick();assert.equal(safeLink.hidden,false);assert.equal(ack.disabled,true);
 safeLink.onclick();assert.equal(ack.disabled,false);ack.checked=true;confirm.value='RESTORE';confirm.oninput();assert.equal(restore.disabled,false);
 await restore.onclick();assert.equal(restored.r,record.revision);assert.equal(restored.c.snapshot,record.snapshot);
 console.log('Backup mobile flow: password mismatch, prepared download link, file inspection, separate safety link, explicit confirmation and restore passed');
})().catch(e=>{console.error(e);process.exitCode=1});
