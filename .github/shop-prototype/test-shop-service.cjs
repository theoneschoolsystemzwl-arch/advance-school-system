const a=require('node:assert/strict'),{schoolShopService}=require('./shop-service.cjs');
// Serialized, atomic transaction fixture; no Firebase production access.
const docs=new Map([['shopCatalog/BOOK',{schoolId:'S17',active:true,name:'Book',priceMinor:9000,stock:2}],['ledger/AC1',{entries:[],schoolId:'S17'}]]);
let chain=Promise.resolve();
const store={runTransaction(fn){const p=chain.then(async()=>{const draft=structuredClone(docs);let write=false;const tx={get:async k=>{a.equal(write,false,'read after write');return draft.get(k)||null},create(k,v){write=true;if(draft.has(k))throw Error('Duplicate document');draft.set(k,v)},set(k,v){write=true;draft.set(k,v)},update(k,v){write=true;draft.set(k,{...draft.get(k),...v})}};const res=await fn(tx);docs.clear();for(const [k,v] of draft)docs.set(k,v);return res});chain=p.catch(()=>{});return p}};
const actors={parent:{id:'AC1',role:'Parent',schoolId:'S17',accountId:'AC1'},other:{id:'AC2',role:'Parent',schoolId:'S16',accountId:'AC2'},admin:{id:'A1',schoolId:'S17',canReviewShopPayment:true,canManageShopHandover:true}};
const base={schoolId:'S17',store,resolveActor:async t=>actors[t],readFamily:async()=>({schoolId:'S17',accountId:'AC1',students:['ST1']}),ledger:{read:async(tx,o)=>({eligible:o.studentId==='ST1',session:{id:'2026',schoolId:'S17',status:'Active'},entries:(await tx.get('ledger/AC1')).entries}),write:(tx,data,charge)=>tx.update('ledger/AC1',{entries:[...data.entries,charge]})},verifyPayment:async ({schoolId,reference})=>({schoolId,reference,independentlyVerified:reference==='DEMO123',amountMinor:9000})};
const service=schoolShopService(base),req={schoolId:'S17',accountId:'AC1',studentId:'ST1',method:'fee-ledger',items:[{sku:'BOOK',quantity:1,priceMinor:1}]};
(async()=>{
 await a.rejects(service.createOrder('other',req,'one'),/Unauthorized/);
 await a.rejects(service.createOrder('parent',{...req,studentId:'ST2'},'one'),/Wrong school/);
 await a.rejects(schoolShopService({...base,ledger:null}).createOrder('parent',req,'one'),/unavailable/);
 a.equal(docs.get('shopCatalog/BOOK').stock,2);
 const [one,replay]=await Promise.all([service.createOrder('parent',req,'one'),service.createOrder('parent',req,'one')]);
 a.deepEqual(one,replay);a.equal(one.status,'charge-posted');a.equal(one.total,9000);a.equal(docs.get('shopCatalog/BOOK').stock,1);a.equal(docs.get('ledger/AC1').entries.length,1);a.equal(docs.get('ledger/AC1').entries[0].paidMinor,0);
 const outcomes=await Promise.allSettled([service.createOrder('parent',{...req,method:'jazzcash'},'two'),service.createOrder('parent',req,'three')]);
 a.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);a.equal(docs.get('shopCatalog/BOOK').stock,0);
 const jazz=docs.get('shopOrders/two');a.equal(jazz.status,'awaiting-receipt');
 await a.rejects(service.advanceHandover('admin','two','ready'),/Invalid handover/);
 // Receipt attachment will be handled by a separate authenticated private-upload flow.
 docs.set('shopOrders/two',{...jazz,status:'receipt-submitted'});
 await a.rejects(service.confirmPayment('parent','two','DEMO123'),/Unauthorized/);
 await a.rejects(service.confirmPayment('admin','two','FAKE'),/verification/);
 const paid=await service.confirmPayment('admin','two','DEMO123');a.equal(paid.status,'paid-verified');
 a.deepEqual(await service.confirmPayment('admin','two','DEMO123'),paid);
 a.equal((await service.advanceHandover('admin','two','ready')).status,'ready');
 a.equal((await service.advanceHandover('admin','two','handed-over')).status,'handed-over');
 console.log('PASS atomic stock/ledger order, replay, cross-school and wrong-child denial, stock race, no payment on receipt alone, authorized handover');
})().catch(e=>{console.error(e);process.exitCode=1});
