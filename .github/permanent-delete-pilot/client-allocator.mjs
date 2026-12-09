/** School-local browser-side allocation under the staged atomic-epoch rules.
 * A client may consume an existing certified release or advance high-water,
 * never add a release, reset a counter, or change the school/epoch.
 * This module deliberately does NOT handle self-registering visitors.
 */
const allowed=new Set(['A','T','E','EMP','AC','ST']);
const fail=m=>{throw Error(m);};
export function takeClientSerials(pool,prefix,count,projectId,epoch){
 if(!allowed.has(prefix)||!Number.isSafeInteger(count)||count<1||count>6||pool?.projectId!==projectId||!Number.isSafeInteger(epoch)||epoch<1||!Number.isSafeInteger(pool.next)||pool.next<(prefix==='EMP'?2:1)||pool.next>1000000000||!Array.isArray(pool.released)||new Set(pool.released).size!==pool.released.length||pool.released.some(n=>!Number.isSafeInteger(n)||n<(prefix==='EMP'?2:1)||n>=pool.next))fail('Serial pool needs server review.');
 let next=pool.next,released=[...pool.released].sort((a,b)=>a-b);const ids=[];
 for(let i=0;i<count;i++){
  const n=released.length?released.shift():next++;
  if(n>999999999)fail('Serial limit reached.');ids.push(prefix+n);
 }
 return {ids,pool:{projectId,next,released,epoch}};
}
export async function reserveClientSerials({sdk,db,projectId,prefixes}){
 const epoch=sdk?.tossPinnedEpoch;
 if(!Number.isSafeInteger(epoch)||epoch<1||!sdk||!db||db.app?.options?.projectId!==projectId||!Array.isArray(prefixes)||!prefixes.length||prefixes.length>6||prefixes.some(p=>!allowed.has(p)))fail('Current school allocator not enabled.');
 const unique=[...new Set(prefixes)];
 return sdk.runTransaction(db,async tx=>{
  const refs=unique.map(p=>sdk.doc(db,'advancePermanentDeleteSerials',p));
  const docs=await Promise.all(refs.map(r=>tx.get(r)));const results={};
  for(let i=0;i<unique.length;i++){
   const p=unique[i];const n=prefixes.filter(v=>v===p).length;
   if(!docs[i].exists())fail('Serial pool not initialized.');
   results[p]=takeClientSerials(docs[i].data(),p,n,projectId,epoch);
  }
  const ids=prefixes.map(p=>results[p].ids.shift());
  for(let i=0;i<unique.length;i++)tx.set(refs[i],results[unique[i]].pool);
  return ids;
 });
}
