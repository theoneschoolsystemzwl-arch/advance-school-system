'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const appSdk=require('firebase/app'),authSdk=require('firebase/auth'),db=require('firebase/firestore');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
test('actual application handlers: RG Teacher/Parent create and owner delete without adding Auth accounts',async()=>{
 const projectId='demo-spark-alias-test',ah=process.env.FIREBASE_AUTH_EMULATOR_HOST,dh=process.env.FIRESTORE_EMULATOR_HOST;
 for(const host of [ah,dh])assert.match(host||'',/^127\.0\.0\.1:\d+$/);
 const config={projectId,apiKey:'fixture-key',authDomain:projectId+'.firebaseapp.com'};
 const a=appSdk.initializeApp(config,'temporary-intake-owner'),auth=authSdk.getAuth(a);authSdk.connectAuthEmulator(auth,'http://'+ah,{disableWarnings:true});
 const owner=(await authSdk.createUserWithEmailAndPassword(auth,'fixture-owner@example.test','fixture-password')).user;
 const source=fs.readFileSync(process.env.TOSS_TEMP_VISITOR_RULES,'utf8'),match=source.match(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([^']+)'; \}/);
 assert.ok(match);const env=await initializeTestEnvironment({projectId,firestore:{rules:source.split(match[1]).join(owner.uid)}});
 const guestApp=appSdk.initializeApp(config,'temporary-intake-guest'),[host,port]=dh.split(':'),guestDb=db.getFirestore(guestApp),ownerDb=db.getFirestore(a);
 db.connectFirestoreEmulator(guestDb,host,+port);db.connectFirestoreEmulator(ownerDb,host,+port);
 const count=async()=>{const r=await fetch('http://'+ah+'/identitytoolkit.googleapis.com/v1/projects/'+projectId+'/accounts:batchGet',{headers:{Authorization:'Bearer owner'}});assert.ok(r.ok);return (await r.json()).users?.length||0};
 const src=fs.readFileSync(process.env.TOSS_TEMP_VISITOR_SOURCE,'utf8');
 assert.ok(!src.includes('createUserWithEmailAndPassword'));
 const segment=(start,end)=>{const i=src.indexOf(start),j=src.indexOf(end,i+1);assert.ok(i>=0&&j>i);return src.slice(i,j)};
 const node=(tag,text)=>({tag,text,children:[],append(...n){this.children.push(...n)},replaceChildren(...n){this.children=n},remove(){this.removed=true}});
 const flatten=n=>[n,...n.children.flatMap(flatten)];
 let panel,submit,actualOwner=false;
 const f={db:{...db,setDoc:(ref,data)=>db.setDoc(ref,{...data})},app:appSdk,config},ctx={crypto:crypto.webcrypto,E:node,B:(t,fn)=>({...node('button',t),fn}),panel:t=>(panel=node('panel',t)),input:()=>node('input'),area:()=>node('textarea'),submit:(form,label,fn)=>{submit=fn},avTypes:{Teacher:'Job Application',Admission:'Admission Application'},avPhone:s=>s,avServer:f=>f.db.serverTimestamp(),avErr:e=>e.message,applicantPublic:async()=>({f,db:guestDb}),owner:()=>actualOwner,confirm:()=>true,avLogin:()=>{throw Error('legacy login not under test')}};
 vm.createContext(ctx);vm.runInContext(segment("function avRegister(type=''){",'async function avLoginWithCredentials('),ctx);
 try{
  await env.clearFirestore();const before=await count();assert.equal(before,1);
  const register=async(kind,name)=>{ctx.avRegister(kind);const msg={};await submit(new Map([['name',name],['phone','03000000000'],['details','Synthetic application']]),msg);assert.equal(msg.textContent,undefined);const ref=flatten(panel).find(x=>/^Reference: RG/.test(x.text||''));assert.ok(ref);return ref.text.slice(11)};
  const teacher=await register('Teacher','Synthetic TV'),parent=await register('Admission','Synthetic PV');
  assert.match(teacher,/^RG[A-F0-9]{32}$/);assert.match(parent,/^RG[A-F0-9]{32}$/);assert.notEqual(teacher,parent);assert.equal(await count(),before);
  actualOwner=true;const tv=node('panel');await ctx.avTemporaryIntake(tv,f,ownerDb,'Teacher');assert.ok(flatten(tv).some(n=>n.text==='Synthetic TV'));assert.ok(!flatten(tv).some(n=>n.text==='Synthetic PV'));
  const button=flatten(tv).find(n=>n.text==='Delete temporary application');await button.fn();
  const target=db.doc(ownerDb,'advanceTemporaryVisitorIntake',teacher);assert.equal((await db.getDocFromServer(target)).exists(),false);
  const pv=node('panel');await ctx.avTemporaryIntake(pv,f,ownerDb,'Admission');assert.ok(flatten(pv).some(n=>n.text==='Synthetic PV'));
  assert.equal(await count(),before);
 }finally{await env.cleanup();await appSdk.deleteApp(guestApp);await appSdk.deleteApp(a)}
});
