'use strict';
// Public read-only verification: no Auth, Firestore reads/writes or deployment.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const schools=['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen'];
const targets=[{id:'MASTER',project:'advance-school-system-zwl-2026'},...schools.map((s,i)=>({id:'S'+String(i+1).padStart(2,'0'),project:'toss-school-'+s}))];
async function fetchText(url){
 const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 return r.text();
}
async function audit(t){
 const base='https://'+t.project+'.web.app',nonce=Date.now();
 const read=name=>fetchText(base+'/'+name+'?tossAudit='+nonce);
 const before=await read('release-version.json'),m=JSON.parse(before);
 const [source,bootstrap,after]=await Promise.all([read('academic.js'),read('bootstrap.js'),read('release-version.json')]);
 assert.equal(before,after,'Release changed during verification');
 assert.equal(m.schoolId,t.id);
 assert.equal(m.edition,t.id==='MASTER'?'master':'school');
 const configuredProject=bootstrap.match(/["']?projectId["']?\s*:\s*["']([^"']+)["']/)?.[1];
 assert.equal(configuredProject,t.project,'Firebase project mismatch');
 const section=source.slice(source.indexOf('// TOSS positive payment auto-save.'),source.indexOf('function ledgerPaymentForm(x,p,row){'));
 return {school:t.id,project:t.project,release:m.releaseNumber,software:m.softwareVersion,display:m.displayVersion,sha:m.version,
  markerCount:source.split('toss-fee-autosave-3sec-v1').length-1,threeSecondCode:section.includes('},3000)')&&section.includes('ledgerSubmitPayment'),
  academicSha256:createHash('sha256').update(source).digest('hex')};
}
(async()=>{
 const results=[];
 for(let i=0;i<targets.length;i+=3){
  results.push(...await Promise.all(targets.slice(i,i+3).map(async t=>{try{return await audit(t)}catch(e){return {school:t.id,project:t.project,error:e.message}}})));
 }
 console.log(JSON.stringify(results,null,2));console.log('Audited '+results.filter(r=>!r.error).length+'/'+targets.length+' school releases');
 const expected='f19480b76c4b63fa37b167da9c070e152372bb7f';
 console.log('Release 182 and exact marker independently verified: '+results.filter(r=>r.sha===expected&&r.markerCount===1&&r.threeSecondCode).length+'/'+targets.length);
 if(results.some(r=>r.error))process.exitCode=1;
})().catch(e=>{console.error(e.message);process.exitCode=1});
