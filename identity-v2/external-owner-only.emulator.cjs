'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {getAuth}=require('firebase-admin/auth');
const {createServer}=require('./server.cjs');
const projectId='demo-toss-owner-only-render';
const origin='https://advance-school-system-zwl-2026.web.app';
const authHost=process.env.FIREBASE_AUTH_EMULATOR_HOST;
if (![authHost,process.env.FIRESTORE_EMULATOR_HOST].every(v=>/^127\.0\.0\.1:\d+$/.test(v||''))) throw Error('Only local Auth and Firestore emulators are permitted');

test('keyless external API rehearsal uses only one Firebase Auth owner and revokes all recycled identities',async()=>{
 const app=initializeApp({projectId},'external-owner-only');
 const db=getFirestore(app),auth=getAuth(app);
 const ownerEmail='owner-fixture@example.test',ownerPassword='synthetic owner password';
 const owner=await auth.createUser({email:ownerEmail,password:ownerPassword});
 await db.doc('advanceOwnerWorkspace/'+owner.uid).set({revision:1,snapshot:JSON.stringify({academic:{familyRegistry:{parents:{},students:{}},sessions:[]}})});
 const server=createServer({db,auth,projectId,ownerUid:owner.uid,origin,permissions:[],proxyHops:0,rateKey:'synthetic-only-rate-key-32-characters',externalSession:true});
 const listener=await new Promise(resolve=>{const s=server.listen(0,'127.0.0.1',()=>resolve(s));});
 const base='http://127.0.0.1:'+listener.address().port+'/identity-v2-api';
 const tokenResponse=await fetch('http://'+authHost+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:ownerEmail,password:ownerPassword,returnSecureToken:true})});
 const {idToken}=await tokenResponse.json();assert(idToken);
 const ownerHeaders={Authorization:'Bearer '+idToken};
 const password='synthetic member password';
 async function request(path,body={},headers={},expected=200) {
  const r=await fetch(base+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  const data=await r.json();assert.equal(r.status,expected,JSON.stringify(data));assert.equal(r.headers.get('set-cookie'),null);return data;
 }
 const create=(kind,name,extras={})=>request('/owner/create',{kind,name,...extras},ownerHeaders);
 const remove=internalId=>request('/owner/delete',{internalId},ownerHeaders);
 const login=async id=>(await request('/login',{id,password})).session;
 async function reset(row){
  const {link}=await request('/owner/reset',{internalId:row.internalId},ownerHeaders);
  const url=new URL(link);assert.equal(url.origin,origin);
  const params=new URLSearchParams(url.hash.slice(1));
  await request('/reset',{internalId:params.get('internalId'),token:params.get('token'),password});
  return login(row.id);
 }
 const profile=(session,expected=200)=>request('/profile',{}, {'X-TOSS-Session':session},expected);
 try{
  await request('/owner/list',{}, {...ownerHeaders,Origin:'https://toss-school-one.web.app'},403);
  const emp=await create('EMP','Synthetic employee');
  assert.equal(emp.id,'EMP1');assert.equal(emp.designation,'');
  let es=await reset(emp);
  await request('/owner/access',{internalId:emp.internalId,designation:'Admin',permissions:[],adminEqualToOwner:true},ownerHeaders);
  await profile(es,401);es=await login(emp.id);
  assert.equal((await profile(es)).user.adminEqualToOwner,true);
  await request('/owner/list',{}, {'X-TOSS-Session':es},400);
  await remove(emp.internalId);await profile(es,401);
  const replacement=await create('EMP','Replacement employee');assert.equal(replacement.id,emp.id);assert.notEqual(replacement.internalId,emp.internalId);
  assert.equal(replacement.adminEqualToOwner,false);
  const family=await create('AC','Synthetic family'),student=await create('ST','Synthetic child',{familyInternalId:family.internalId});
  let fs=await reset(family);assert.deepEqual((await profile(fs)).children.map(x=>x.id),[student.id]);
  await remove(family.internalId);await profile(fs,401);
  const f2=await create('AC','Replacement family'),s2=await create('ST','Replacement child',{familyInternalId:f2.internalId});
  assert.equal(f2.id,family.id);assert.notEqual(f2.internalId,family.internalId);
  assert.equal(s2.id,student.id);assert.notEqual(s2.internalId,student.internalId);
  const tv=await request('/visitor/register',{kind:'TV',name:'Synthetic visitor',password});
  const pv=await request('/visitor/register',{kind:'PV',name:'Synthetic parent visitor',password});
  assert.equal(tv.id,'TV1');assert.equal(pv.id,'PV1');
  let vs=await login(tv.id);await request('/school/record',{id:s2.id},{'X-TOSS-Session':vs},403);
  const tvRow=(await request('/owner/list',{},ownerHeaders)).find(x=>x.id===tv.id);
  await remove(tvRow.internalId);await profile(vs,401);
  const tv2=await request('/visitor/register',{kind:'TV',name:'Replacement visitor',password});
  assert.equal(tv2.id,tv.id);
  const tv2Row=(await request('/owner/list',{},ownerHeaders)).find(x=>x.id===tv.id);
  assert.notEqual(tv2Row.internalId,tvRow.internalId);
  const ps=await login(pv.id);await request('/school/record',{id:s2.id},{'X-TOSS-Session':ps},403);
  const pvRow=(await request('/owner/list',{},ownerHeaders)).find(x=>x.id===pv.id);
  await remove(pvRow.internalId);await profile(ps,401);
  const pv2=await request('/visitor/register',{kind:'PV',name:'Replacement parent visitor',password});
  assert.equal(pv2.id,pv.id);
  const pv2Row=(await request('/owner/list',{},ownerHeaders)).find(x=>x.id===pv.id);
  assert.notEqual(pv2Row.internalId,pvRow.internalId);
  const users=await auth.listUsers();assert.deepEqual(users.users.map(u=>u.uid),[owner.uid]);
 }finally{await new Promise(resolve=>listener.close(resolve));await db.terminate();await deleteApp(app);}
});

