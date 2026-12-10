'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createServer}=require('node:http');
const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const appSdk=require('firebase/app'),authSdk=require('firebase/auth'),dbSdk=require('firebase/firestore');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');

test('actual EMP login and activation forms authenticate through synthetic Firebase in Chromium',async()=>{
 const projectId='demo-spark-alias-test';
 const authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST,dbHost=process.env.FIRESTORE_EMULATOR_HOST;
 for(const host of [authHost,dbHost])assert.match(host||'',/^127\.0\.0\.1:\d+$/);
 const config={projectId,apiKey:'fixture-key',authDomain:projectId+'.firebaseapp.com'};
 const a=appSdk.initializeApp(config,'browser-owner-fixture'),auth=authSdk.getAuth(a);
 authSdk.connectAuthEmulator(auth,'http://'+authHost,{disableWarnings:true});
 const password='fixture owner password';
 const ownerUser=(await authSdk.createUserWithEmailAndPassword(auth,'owner-browser@example.test',password)).user;
 const rules=fs.readFileSync(process.env.TOSS_SPARK_FULL_RULES,'utf8').replace(/function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '[^']+'; \}/,
  "function owner() { return request.auth != null && request.auth.uid == '"+ownerUser.uid+"'; }");
 const env=await initializeTestEnvironment({projectId,firestore:{rules}});
 let browser,server;
 try{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c=>dbSdk.setDoc(dbSdk.doc(c.firestore(),'advanceStaffRegistry/identity'),{ids:{O1:'EMP1',T1:'EMP2'},nextEmp:3,nextRole:{A:1,T:2,E:1},revision:1}));
  const source=fs.readFileSync(__dirname+'/stage/role-accounts.js','utf8').replace('@advance-school-system-zwl-2026.firebaseapp.com','@'+projectId+'.firebaseapp.com');
  const segment=(start,end)=>{const i=source.indexOf(start),j=source.indexOf(end,i+1);assert.ok(i>=0&&j>i);return source.slice(i,j)};
  const browserCode=`
   import * as App from 'firebase/app';import * as Auth from 'firebase/auth';import * as DB from 'firebase/firestore';
   const config=${JSON.stringify(config)},ownerUid=${JSON.stringify(ownerUser.uid)};
   const auths=new WeakSet(),dbs=new WeakSet();
   const authSDK={...Auth,getAuth(a){const u=Auth.getAuth(a);if(!auths.has(u)){Auth.connectAuthEmulator(u,${JSON.stringify('http://'+authHost)},{disableWarnings:true});auths.add(u)}return u}};
   const dbSDK={...DB,getFirestore(a){const d=DB.getFirestore(a);if(!dbs.has(d)){DB.connectFirestoreEmulator(d,${JSON.stringify(dbHost.split(':')[0])},${Number(dbHost.split(':')[1])});dbs.add(d)}return d}};
   const f={app:App,auth:authSDK,db:dbSDK,config,ownerUid,authentication:authSDK.getAuth(App.initializeApp(config,'owner-browser'))};
   let actualOwner=true;const owner=()=>actualOwner,BOOT={cloud:true},S={employeeDirectory:{records:{T1:{employeeId:'EMP2'}}}};
   const advanceAdminGatePermissions=()=>({}),advanceSchoolOwnerAuthority=()=>true,toast=()=>{};
   window.AdvanceFirebase={employeeContext:async()=>f,prepareLogin:async()=>{}};
   window.AdvanceVersionBadge=()=>document.createElement('span');
   function showDialog(title,html){const d=document.querySelector('#dialog');d.innerHTML=html;if(!d.open)d.showModal()}
   async function openWorkspace(box,x,p){box.replaceChildren(E('h3','Verified session: '+p.loginId),E('p',p.name))}
  `+segment('const E=','function credential(')+segment('async function memberApp(','function advanceCanOpenShared(')+`
   window.issue=async()=>{await authSDK.signInWithEmailAndPassword(f.authentication,'owner-browser@example.test',${JSON.stringify(password)});return ownerCall({action:'create',id:'T1',name:'Synthetic Browser Teacher'})};
   window.openLogin=async()=>{actualOwner=false;await logout();await login()};
   window.reset=async()=>{actualOwner=true;try{return await ownerCall({action:'reset',id:'T1'})}finally{actualOwner=false}};
   window.protectedAccess=()=>call(portalAuth.app,{action:'me'});
  `;
  const bundle=buildSync({stdin:{contents:browserCode,resolveDir:__dirname,loader:'js'},bundle:true,write:false,platform:'browser',format:'iife'}).outputFiles[0].text;
  server=createServer((req,res)=>{if(req.url==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle)}else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><body><main id="root"></main><dialog id="dialog"></dialog><script src="/fixture.js"></script></body></html>')}});
  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
  browser=await chromium.launch({executablePath:process.env.TOSS_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();page.setDefaultTimeout(20000);await page.goto('http://127.0.0.1:'+server.address().port);
  const issued=await page.evaluate(()=>window.issue());assert.equal(issued.loginId,'EMP2');
  await page.evaluate(()=>window.openLogin());
  await page.getByLabel('Username / ID',{exact:true}).fill('EMP2');await page.locator('input[type=password]').fill(issued.password);
  await page.getByRole('button',{name:'Login',exact:true}).click();await page.getByText('Set new password',{exact:true}).waitFor();
  await page.getByLabel('New password (minimum 8 characters)',{exact:true}).fill('synthetic browser password');
  await page.getByLabel('Confirm new password',{exact:true}).fill('synthetic browser password');
  await page.getByRole('button',{name:'Save New Password',exact:true}).click();await page.getByText('Verified session: EMP2',{exact:true}).waitFor();
  await page.evaluate(()=>window.openLogin());
  await page.getByLabel('Username / ID',{exact:true}).fill('EMP2');await page.locator('input[type=password]').fill('synthetic browser password');
  await page.getByRole('button',{name:'Login',exact:true}).click();await page.getByText('Verified session: EMP2',{exact:true}).waitFor();
  await page.evaluate(()=>window.reset());
  await assert.rejects(page.evaluate(()=>window.protectedAccess()));
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));await env.cleanup();await appSdk.deleteApp(a)}
});
