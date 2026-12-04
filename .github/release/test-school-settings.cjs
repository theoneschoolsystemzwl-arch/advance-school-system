'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/developer-release.js','utf8');
class Element{
 constructor(tag,text=''){this.tagName=tag;this.textContent=text;this.children=[];this.style={};this.dataset={};this.value='';this.validity={valid:true};}
 append(...items){this.children.push(...items)}
 prepend(...items){this.children.unshift(...items)}
 replaceChildren(...items){this.children=items}
 querySelector(){return null}
 setAttribute(){}
 allText(){return [this.textContent,...this.children.map(x=>typeof x==='string'?x:x.allText())].join(' ')}
}
async function check(edition){
 const host=new Element('main'),root=new Element('main');
 const installed={schema:1,edition,schoolName:'TOSS-SCHOOL-TWO',releaseNumber:2,softwareVersion:'1.1',
  schools:[{name:'TOSS-SCHOOL-THREE',state:'active'}],entitlements:[]};
 const seen=[];
 const doc={documentElement:{lang:'en'},createElement:t=>new Element(t),getElementById:x=>x==='advance-installed-release'?{textContent:JSON.stringify(installed)}:root,querySelector:()=>host};
 const ctx={window:{owner:()=>true},document:doc,MutationObserver:class{observe(){}},queueMicrotask,TextEncoder,TextDecoder,sessionStorage:{getItem:()=>null},Date,console,
  fetch:async url=>{seen.push(url);return {ok:true,json:async()=>({schema:1,releaseNumber:3,softwareVersion:'1.2',requiredFeatures:[],title:'PRIVATE MASTER ONLY NOTE',schools:installed.schools})}}};
 vm.runInNewContext(source,ctx);
 await new Promise(r=>setImmediate(r));
 const t=host.allText();
 assert.match(t,/Installed version: 1.1/);
 assert.match(t,/Backup & recovery/);
 if(edition==='school'){
  assert.match(t,/TOSS-SCHOOL-TWO/);assert.match(t,/Available software version: 1.2/);
  assert.doesNotMatch(t,/TOSS-SCHOOL-THREE|PRIVATE MASTER ONLY NOTE|Developer settings|TOSS Master version|Developer: Dr/);
  assert(seen.every(u=>u.includes('/release-update.json?')));
 }else{
  assert.match(t,/TOSS-SCHOOL-THREE|PRIVATE MASTER ONLY NOTE/);
  assert.match(t,/Developer settings/);
  assert(seen.every(u=>u.startsWith('/release-version.json?')));
 }
}
(async()=>{await check('school');await check('master');console.log('Rendered customer settings contain local school only; Master settings remain intact')})().catch(e=>{console.error(e);process.exitCode=1});
