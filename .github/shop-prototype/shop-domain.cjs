'use strict';
// Offline domain prototype, not wired to production. Every caller must authenticate
// the actor and tenant on the server; client-supplied identity is never authoritative.
function shopQuote({schoolId,accountId,studentId,items,method}, catalog, family) {
  if(!schoolId||family.schoolId!==schoolId||family.accountId!==accountId||!family.students.includes(studentId)) throw Error('Wrong school or family');
  if(!['fee-ledger','jazzcash'].includes(method)||!Array.isArray(items)||!items.length||items.length>30) throw Error('Invalid order');
  const found=new Set();let total=0;
  const lines=items.map(({sku,quantity})=>{
    if(typeof sku!=='string'||found.has(sku)||!Number.isSafeInteger(quantity)||quantity<1||quantity>100)throw Error('Invalid item');
    found.add(sku);const item=catalog.find(x=>x.sku===sku&&x.schoolId===schoolId&&x.active===true);
    if(!item||!Number.isSafeInteger(item.priceMinor)||item.priceMinor<=0)throw Error('Unavailable item');
    const subtotal=item.priceMinor*quantity;if(!Number.isSafeInteger(subtotal))throw Error('Invalid subtotal');
    total+=subtotal;if(!Number.isSafeInteger(total))throw Error('Invalid total');
    return {sku,name:item.name,quantity,priceMinor:item.priceMinor,subtotal};
  });
  return {schoolId,accountId,studentId,method,lines,total,status:method==='fee-ledger'?'pending-fee-post':'awaiting-receipt'};
}
function shopFeeEntry(order, existing, authorized) {
  if(!authorized||!order.id||order.method!=='fee-ledger'||!Number.isSafeInteger(order.total)||order.total<=0)throw Error('Not authorized');
  const key='shop:'+order.schoolId+':'+order.id;
  // Use this key as a unique transaction document, never a random duplicate.
  if(existing.some(e=>e.key===key))return null;
  if(order.status!=='pending-fee-post')throw Error('Invalid order status');
  return {key,schoolId:order.schoolId,accountId:order.accountId,studentId:order.studentId,amountMinor:order.total,kind:'charge',paidMinor:0};
}
function shopReviewReceipt(order,review) {
  if(order.method!=='jazzcash'||order.status!=='receipt-submitted'||!review.authorized||!review.verifiedTransactionId||review.amountMinor!==order.total)throw Error('Receipt not independently verified');
  // Persist transaction reference uniqueness and reviewer audit in the same server transaction.
  return {...order,status:'paid-verified',transactionId:review.verifiedTransactionId,paidMinor:review.amountMinor};
}
module.exports={shopQuote,shopFeeEntry,shopReviewReceipt};
