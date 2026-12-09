'use strict';
// Pure allocator for a transaction-owned free-ID pool; only verified cleanup releases numbers.
const valid=/^(?:AC|ST|A|T|E|EMP|TV|PV|AV)[1-9]\d{0,8}$/;
const num=x=>Number(x.replace(/^[A-Z]+/,''));
const tag=x=>x.match(/^[A-Z]+/)[0];
function release(pool,ids,verification){
 if(verification?.auth!==true||verification?.records!==true||verification?.chunks!==true||verification?.storage!==true)throw Error('Deletion verification incomplete');
 if(!Array.isArray(ids)||ids.some(x=>!valid.test(x)||x==='EMP1'))throw Error('Protected or invalid ID');
 return [...new Set([...pool,...ids])];
}
function allocate(pool,prefix,next,occupied){
 if(!['AC','ST','A','T','E','EMP','TV','PV','AV'].includes(prefix)||!Number.isSafeInteger(next)||next<1)throw Error('Invalid allocation request');
 const used=new Set(occupied);
 const available=pool.filter(x=>valid.test(x)&&tag(x)===prefix&&x!=='EMP1'&&!used.has(x)).sort((a,b)=>num(a)-num(b));
 if(available.length)return {id:available[0],next,pool:pool.filter(x=>x!==available[0])};
 let n=Math.max(next,prefix==='EMP'?2:1);while(used.has(prefix+n)){n++;if(n>999999999)throw Error('Number capacity reached')}
 if(n>999999999)throw Error('Number capacity reached');
 return {id:prefix+n,next:n+1,pool:[...pool]};
}
module.exports={allocate,release};
