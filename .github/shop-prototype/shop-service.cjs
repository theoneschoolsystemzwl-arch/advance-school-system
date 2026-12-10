'use strict';
// Trusted server-side transaction adapter. NOT enabled on production Hosting.
// The deployment must provide a tenant-bound Firestore Admin SDK, an ID-token
// verifier/role resolver, an existing-workspace ledger adapter and provider
// verification. Never invoke these methods from untrusted browser code.
const {submit,postFee,reviewJazzCash}=require('./shop-transaction.cjs');
function schoolShopService({schoolId,store,resolveActor,readFamily,ledger,verifyPayment}){
 if(!/^S(?:0[1-9]|1[0-7])$|^MASTER$/.test(schoolId)||typeof store?.runTransaction!=='function'||typeof resolveActor!=='function'||typeof readFamily!=='function')throw Error('Invalid trusted server configuration');
 const part=(value)=>{if(typeof value!=='string'||!/^[-_A-Za-z0-9]{1,80}$/.test(value))throw Error('Invalid document ID');return value};
 const path=(collection,id)=>collection+'/'+part(id);
 async function actor(token){
  const a=await resolveActor(token);if(!a||a.schoolId!==schoolId||typeof a.id!=='string')throw Error('Unauthorized school account');return a;
 }
 function guardOrder(order){if(!order||order.schoolId!==schoolId)throw Error('Order not found for school');return order}
 async function createOrder(token,request,orderId){
  const a=await actor(token);
  if(a.role!=='Parent'||request.schoolId!==schoolId||a.accountId!==request.accountId||!Array.isArray(request.items)||!request.items.length||request.items.length>30)throw Error('Unauthorized order');
  const orderPath=path('shopOrders',orderId);
  return store.runTransaction(async tx=>{
   const existing=await tx.get(orderPath),family=await readFamily(tx,a);
   const unique=[...new Set(request.items.map(x=>part(x.sku)))];
   const catalog=existing?[]:await Promise.all(unique.map(async sku=>{const item=await tx.get(path('shopCatalog',sku));return item&&{...item,sku}}));
   const result=submit({actor:a,request,family,catalog:catalog.filter(Boolean),existing,orderId});
   if(result.replay)return result.order;
   let order=result.order,fee;
   if(order.method==='fee-ledger'){
    if(!ledger||typeof ledger.read!=='function'||typeof ledger.write!=='function')throw Error('School fee-ledger integration is unavailable');
    const data=await ledger.read(tx,order);
    if(data?.eligible!==true||!Array.isArray(data.entries))throw Error('Student is not eligible for fee-ledger ordering');
    fee=postFee({order,actor:{schoolId,canPostShopFee:true},entries:data.entries,session:data.session});
    if(fee.replay||!fee.charge)throw Error('Conflicting pre-existing fee charge');
    order=fee.order;
    // All transaction reads are now complete. This trusted adapter must use the
    // existing tenant's ledger schema, not create a second shadow balance.
    ledger.write(tx,data,fee.charge);
   }
   for(const item of result.stockUpdates)tx.update(path('shopCatalog',item.sku),{stock:item.nextStock});
   tx.create(orderPath,order);
   return order;
  });
 }
 async function confirmPayment(token,orderId,providerReference){
  const a=await actor(token);if(a.canReviewShopPayment!==true||typeof verifyPayment!=='function')throw Error('Unauthorized review');
  const reference=part(providerReference);
  // Read-only, independently authenticated payment-provider check. A receipt
  // image or client assertion is never accepted as proof. No money is sent.
  const verified=await verifyPayment({schoolId,reference});
  if(!verified||verified.reference!==reference||verified.schoolId!==schoolId||verified.independentlyVerified!==true)throw Error('Independent payment verification required');
  return store.runTransaction(async tx=>{
   const orderPath=path('shopOrders',orderId),referencePath=path('shopVerifiedPayments',reference);
   const order=guardOrder(await tx.get(orderPath)),existingReference=await tx.get(referencePath);
   const result=reviewJazzCash({order,actor:a,verified,existingReference});
   if(!result.replay){tx.create(referencePath,result.reference);tx.set(orderPath,result.order)}
   return result.order;
  });
 }
 async function advanceHandover(token,orderId,next){
  const a=await actor(token);if(a.canManageShopHandover!==true||!['ready','handed-over'].includes(next))throw Error('Unauthorized handover');
  return store.runTransaction(async tx=>{
   const orderPath=path('shopOrders',orderId),order=guardOrder(await tx.get(orderPath));
   if(order.status===next)return order;
   if(next==='ready'&&!['charge-posted','paid-verified'].includes(order.status)||next==='handed-over'&&order.status!=='ready')throw Error('Invalid handover state');
   const updated={...order,status:next,handoverBy:a.id};tx.set(orderPath,updated);return updated;
  });
 }
 return {createOrder,confirmPayment,advanceHandover};
}
// Firestore Admin adapter; bound to one explicitly configured school database.
function firestoreShopStore(db){
 if(typeof db?.runTransaction!=='function'||typeof db?.doc!=='function')throw Error('Missing tenant database');
 return {runTransaction:(fn)=>db.runTransaction(async t=>fn({
  get:async path=>{const s=await t.get(db.doc(path));return s.exists?s.data():null},
  create:(path,data)=>t.create(db.doc(path),data),
  set:(path,data)=>t.set(db.doc(path),data),
  update:(path,data)=>t.update(db.doc(path),data),
 }))};
}
module.exports={schoolShopService,firestoreShopStore};
