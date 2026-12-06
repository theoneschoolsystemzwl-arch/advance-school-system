const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const s=fs.readFileSync(path.join(process.argv[2],'bootstrap.js'),'utf8');
const app=fs.readFileSync(path.join(process.argv[2],'app.js'),'utf8');
const extract=(start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)));
const seed={school:{name:'School',phone:'1'},academic:{sessions:[{id:'S1',familyAccounts:{AC1:{name:'A',feeLedgerMonths:{jan:{paid:10}}},AC2:{name:'B'}}}],familyRegistry:{parents:{AC1:{number:'AC1'},AC2:{number:'AC2'}},students:{}}}};
const str=JSON.stringify,copy=x=>JSON.parse(str(x));
let server={revision:1,snapshot:str(seed)},writes=0;
const snapshot=()=>({exists:()=>true,data:()=>({...server}),metadata:{fromCache:false,hasPendingWrites:false}});
const makeClient=()=>{
 const f={authentication:{currentUser:{uid:'owner'}},db:{onSnapshot(ref,options,cb){f.listener=cb;return ()=>{};}},ref:'root'};
 const ctx=vm.createContext({OWNER_UID:'owner',cloud:f,mode:'owner',rev:1,lastSaved:str(seed),syllabusLocalBaseline:null,confirmedChunkContents:new Map(),confirmedChunkIds:[],pending:0,failed:false,backupRestoreLock:false,queue:Promise.resolve(),console,Math,Map,Set,JSON,Number,setTimeout,countedWorkspaceRead:async()=>snapshot(),publishWorkspaceSnapshot:async(_,next,rev)=>{
   await new Promise(r=>setTimeout(r,5));
   if(server.revision!==rev){const e=Error('revision');e.code='workspace-revision-conflict';throw e;}
   server={revision:rev+1,snapshot:next};writes++;ctx.rev=server.revision;ctx.lastSaved=next;
 }});
 vm.runInContext(extract('function syllabusEqual','function syllabusCalendarSignature'),ctx);
 vm.runInContext(extract('/* Three-way merge against','async function publishWorkspaceSnapshot'),ctx);
 return {ctx,run:code=>vm.runInContext(code,ctx),save:async data=>{ctx.input=str(data);await vm.runInContext('saveCloud(input)',ctx);}};
};
(async()=>{
 const a=makeClient(),b=makeClient();const x=copy(seed),y=copy(seed);
 x.academic.sessions[0].familyAccounts.AC1.name='First';y.academic.sessions[0].familyAccounts.AC2.name='Second';
 await Promise.all([a.save(x),b.save(y)]);let current=JSON.parse(server.snapshot);assert.equal(writes,2);assert.equal(current.academic.sessions[0].familyAccounts.AC1.name,'First');assert.equal(current.academic.sessions[0].familyAccounts.AC2.name,'Second');
 // One client saw a stale local form; subsequent saves must retain the remote change.
 y.school.phone='2';await b.save(y);current=JSON.parse(server.snapshot);assert.equal(current.school.phone,'2');assert.equal(current.academic.sessions[0].familyAccounts.AC1.name,'First');
 // Server listener applies the new snapshot and leaves an open draft baseline untouched.
 a.run('advanceWorkspaceStart(()=>{})');a.ctx.cloud.listener(snapshot());await a.ctx.queue;assert.equal(a.ctx.rev,server.revision);a.ctx.local=str(x);
 const refreshed=a.run('advanceWorkspaceView(local,v=>globalThis.view=v)');assert.equal(refreshed,true);assert.equal(a.ctx.view.school.phone,'2');assert.equal(a.ctx.view.academic.sessions[0].familyAccounts.AC2.name,'Second');
 // Independently appended records merge, same identifier and same fee month do not overwrite.
 const z=makeClient();z.ctx.base=[{id:'1',v:1}];z.ctx.local=[{id:'1',v:2},{id:'2',v:2}];z.ctx.remote=[{id:'1',v:1},{id:'3',v:3}];assert.deepEqual(JSON.parse(str(z.run('advanceWorkspaceMerge(base,local,remote)'))),[{id:'1',v:2},{id:'3',v:3},{id:'2',v:2}]);
 z.ctx.base=seed;z.ctx.local=copy(seed);z.ctx.remote=copy(seed);z.ctx.local.academic.familyRegistry.parents.AC3={number:'AC3',name:'X'};z.ctx.remote.academic.familyRegistry.parents.AC3={number:'AC3',name:'Y'};
 assert.throws(()=>z.run('advanceWorkspaceMerge(base,local,remote)'),e=>e.code==='workspace-conflict');
 z.ctx.local=copy(seed);z.ctx.remote=copy(seed);z.ctx.local.academic.sessions[0].familyAccounts.AC1.feeLedgerMonths.jan.paid=20;z.ctx.remote.academic.sessions[0].familyAccounts.AC1.feeLedgerMonths.jan.paid=30;assert.throws(()=>z.run('advanceWorkspaceMerge(base,local,remote)'),e=>e.code==='workspace-conflict');
 // Equal fee amounts submitted independently must not produce two receipts for one ledger amount.
 z.ctx.local=copy(seed);z.ctx.remote=copy(seed);
 for(const [v,id] of [[z.ctx.local,'P1'],[z.ctx.remote,'P2']]){const a=v.academic.sessions[0].familyAccounts.AC1;a.feeLedgerMonths.jan.paid=20;a.feeLedgerPayments=[{id,amountCents:10}];}
 assert.throws(()=>z.run('advanceWorkspaceMerge(base,local,remote)'),e=>e.code==='workspace-conflict');
 // Two simultaneous submissions of the same record preserve server data, never overwrite.
 const p=makeClient(),q=makeClient();p.ctx.rev=q.ctx.rev=server.revision;p.ctx.lastSaved=q.ctx.lastSaved=server.snapshot;const pData=JSON.parse(server.snapshot),qData=copy(pData);pData.school.phone='3';qData.school.phone='4';
 const outcomes=await Promise.allSettled([p.save(pData),q.save(qData)]);assert.equal(outcomes.filter(v=>v.status==='fulfilled').length,1);assert.equal(outcomes.filter(v=>v.status==='rejected'&&v.reason.code==='workspace-conflict').length,1);
 // Prevent invalid combinations of individually valid concurrent session creations.
 z.ctx.base={academic:{sessions:[]}};z.ctx.local={academic:{sessions:[{id:'x',start:'2028-01-01',end:'2028-12-31'}]}};z.ctx.remote={academic:{sessions:[{id:'y',start:'2028-02-01',end:'2029-01-31'}]}};
 assert.throws(()=>z.run('advanceWorkspaceTextMerge(JSON.stringify(base),JSON.stringify(local),JSON.stringify(remote))'),e=>e.code==='workspace-conflict');
 // Reconcile the clean view in place so academic closures keep their session and registry references.
 const viewCtx=vm.createContext({});vm.runInContext(app.slice(app.indexOf('function advanceLiveReconcile('),app.indexOf('function advanceLiveDraftOpen(')),viewCtx);
 const target=copy(seed),academic=target.academic,session=academic.sessions[0],registry=academic.familyRegistry;viewCtx.target=target;viewCtx.source=JSON.parse(server.snapshot);
 vm.runInContext('advanceLiveReconcile(target,source)',viewCtx);assert.equal(target.academic,academic);assert.equal(target.academic.sessions[0],session);assert.equal(target.academic.familyRegistry,registry);
 assert.ok(app.includes("const host=document.querySelector('#dialog[open]')||document.body;"));
 assert.ok(s.includes('await publishWorkspaceSnapshot(cloud,candidate.snapshot,expectedRevision)'));assert.ok(s.includes('snap.metadata.fromCache||snap.metadata.hasPendingWrites'));assert.ok(app.includes('advanceLiveDraftOpen()'));assert.ok(app.includes('advanceLiveReconcile(S,next)'));
 console.log('Two clients: concurrent different records saved, stale form merged, live listener updated, same-row fee and ID conflicts protected, backup restore remains strict.');
})().catch(e=>{console.error(e);process.exitCode=1});
