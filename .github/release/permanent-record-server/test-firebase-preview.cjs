'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readWorkspace,scanSchoolDocuments,createFirebasePreview}=require('./firebase-preview.cjs');
const ws={academic:{familyRegistry:{parents:{AC1:{name:'Synthetic'}},students:{ST1:{account:'AC1'}}},sessions:[{id:'2025',familyAccounts:{AC1:{}},familyEnrollments:{ST1:{account:'AC1'}}}]}};
const owner='owner-test',root='advanceOwnerWorkspace/'+owner,txt=JSON.stringify(ws);
const chunk='g'+createHash('sha256').update(txt).digest('hex').slice(0,32)+'-0';
const rows=new Map([
 [root,{revision:7,format:3,chunkIds:[chunk]}],[root+'/chunks/'+chunk,{content:txt}],
 ['advanceSparkAccounts/AC1',{uid:'family-test',alias:'synthetic@example.invalid'}],['advanceSparkRoutes/AC1',{alias:'synthetic@example.invalid'}],
 ['advanceFamilyMessages/AC1/messages/m1',{senderId:'AC1'}]
]);
function children(prefix){
 const depth=prefix?prefix.split('/').length:0,found=new Set();
 for(const p of rows.keys()){const parts=p.split('/');if((!prefix||p.startsWith(prefix+'/'))&&parts.length>depth)found.add(parts.slice(0,depth+1).join('/'))}
 return [...found].sort();
}
const col=path=>({listDocuments:async()=>children(path).map(ref)});
const ref=path=>({path,get:async()=>({exists:rows.has(path),data:()=>rows.get(path)}),listCollections:async()=>children(path).map(col)});
const db={doc:ref,listCollections:async()=>children('').map(col)};
const auth={getUserByEmail:async(email)=>({uid:'family-test',email}),getUser:async()=>({uid:'family-test',email:'synthetic@example.invalid'})};
(async()=>{
 assert.deepEqual((await readWorkspace(db,owner)).data,ws);
 assert((await scanSchoolDocuments(db)).some(d=>d.path==='advanceFamilyMessages/AC1/messages/m1'));
 assert(!(await scanSchoolDocuments(db)).some(d=>d.path.startsWith(root)));
 await assert.rejects(scanSchoolDocuments(db,{max:1}));
 const p=await createFirebasePreview({db,auth,projectId:'school-test',ownerUid:owner})('school-test','AC1');
 assert.deepEqual(p.linkedIds,['AC1','ST1']);assert.equal(p.counts.cloudDocuments,3);assert.equal(p.counts.authAccounts,1);assert.equal(p.complete,false);
 await assert.rejects(createFirebasePreview({db,auth,projectId:'school-test',ownerUid:owner})('another-school','AC1'));
 rows.set(root+'/chunks/'+chunk,{content:'{}'});await assert.rejects(readWorkspace(db,owner));
 console.log('PASS Admin SDK-shaped read-only preview, verified chunk integrity, orphaned child collection inventory, scan cap and school isolation.');
})().catch(e=>{console.error(e);process.exitCode=1});
