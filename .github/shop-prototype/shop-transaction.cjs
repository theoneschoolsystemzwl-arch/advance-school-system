'use strict';
// Pure transaction planner for emulator review. NOT a live database adapter.
// Caller must authenticate actor and load all documents in one server transaction.
const {shopQuote,shopFeeEntry,shopReviewReceipt}=require('./shop-domain.cjs');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function orderKey(schoolId,orderId){
 if(!/^S(?:0[1-9]|1[0-7])$|^MASTER$/.test(schoolId)||!/^[A-Za-z0-9_-]{1,80}$/.test(orderId))throw Error('Invalid order identity');
 return schoolId+':'+orderId;
}
function submit({request,actor,family,catalog,existing,orderId}){
 if(!actor||actor.role!=='Parent'||actor.schoolId!==request.schoolId||actor.accountId!==request.accountId)throw Error('Unauthorized parent');
 const key=orderKey(actor.schoolId,orderId);
 if(!family||family.schoolId!==actor.schoolId||family.accountId!==actor.accountId||!family.students.includes(request.studentId))throw Error('Wrong school or family');
 if(existing){
  if(existing.key!==key||existing.accountId!==actor.accountId||existing.studentId!==request.studentId||existing.method!==request.method||
   !Array.isArray(request.items)||!equal(existing.lines.map(({sku,quantity})=>({sku,quantity})),request.items.map(({sku,quantity})=>({sku,quantity}))))throw Error('Order ID already used');
  return {order:existing,stockUpdates:[],replay:true};
 }
 const quote=shopQuote(request,catalog,family);
 const stockUpdates=quote.lines.map(line=>{
  const item=catalog.find(c=>c.schoolId===actor.schoolId&&c.sku===line.sku&&c.active===true);
  if(!Number.isSafeInteger(item.stock)||item.stock<line.quantity)throw Error('Insufficient stock');
  return {schoolId:actor.schoolId,sku:line.sku,expectedStock:item.stock,nextStock:item.stock-line.quantity};
 });
 return {order:{id:orderId,key,...quote},stockUpdates,replay:false};
}
function postFee({order,actor,entries,session}){
 if(order.method!=='fee-ledger'||actor?.schoolId!==order.schoolId||actor?.canPostShopFee!==true||session?.schoolId!==order.schoolId||session?.status!=='Active'||!session?.id)throw Error('Unauthorized or inactive session');
 const prior=entries.find(e=>e.key==='shop:'+order.schoolId+':'+order.id);
 if(prior){
  if(prior.accountId!==order.accountId||prior.studentId!==order.studentId||prior.amountMinor!==order.total||prior.sessionId!==session.id||prior.paidMinor!==0)throw Error('Conflicting fee entry');
  return {order,charge:null,replay:true};
 }
 const charge=shopFeeEntry(order,entries,true);
 if(!charge)throw Error('Unexpected duplicate');
 return {order:{...order,status:'charge-posted'},charge:{...charge,sessionId:session.id},replay:false};
}
function reviewJazzCash({order,actor,verified,existingReference}){
 if(actor?.schoolId!==order.schoolId||actor?.canReviewShopPayment!==true||verified?.independentlyVerified!==true||verified?.schoolId!==order.schoolId||
  typeof verified.reference!=='string'||!/^[A-Za-z0-9_-]{4,80}$/.test(verified.reference))throw Error('Independent payment verification required');
 if(existingReference){
  if(existingReference.orderKey!==order.key||existingReference.amountMinor!==order.total||existingReference.schoolId!==order.schoolId)throw Error('Duplicate payment reference');
  if(order.status!=='paid-verified'||order.transactionId!==verified.reference||verified.amountMinor!==order.total)throw Error('Conflicting payment replay');
  return {order,reference:null,replay:true};
 }
 const next=shopReviewReceipt(order,{authorized:true,verifiedTransactionId:verified.reference,amountMinor:verified.amountMinor});
 return {order:next,reference:{schoolId:order.schoolId,reference:verified.reference,orderKey:order.key,amountMinor:order.total,reviewerId:actor.id},replay:false};
}
module.exports={submit,postFee,reviewJazzCash};
