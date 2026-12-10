'use strict';
// A tenant-private morning work list, not an external message or scheduler.
function morningHandover({schoolId,actor,orders,notifications,now,morningHour=7}){
 if(!actor||actor.schoolId!==schoolId||actor.active!==true||actor.canManageShopHandover!==true)throw Error('Unauthorized school handover');
 if(!(now instanceof Date)||!Number.isFinite(now.getTime())||!Number.isInteger(morningHour)||morningHour<0||morningHour>23)throw Error('Invalid trusted time');
 const ps=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const val=x=>ps.find(y=>y.type===x).value;
 const date=val('year')+'-'+val('month')+'-'+val('day');
 if(Number(val('hour'))<morningHour)return null;
 const key='shop-handover:'+schoolId+':'+date;
 if(notifications.some(n=>n.key===key&&n.schoolId===schoolId))return null;
 const ready=orders.filter(o=>o.schoolId===schoolId&&['charge-posted','paid-verified','ready'].includes(o.status)).map(o=>({
  orderId:o.id,accountId:o.accountId,studentId:o.studentId,status:o.status,lines:o.lines.map(({sku,name,quantity})=>({sku,name,quantity}))
 }));
 if(!ready.length)return null;
 return {key,schoolId,date,createdAt:now.toISOString(),audience:'authorized-shop-staff',orders:ready,orderCount:ready.length};
}
module.exports={morningHandover};
