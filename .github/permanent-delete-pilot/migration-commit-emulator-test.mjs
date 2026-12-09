import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {stageInitialMigration} from './migration-commit.mjs';
import {loadWorkspace} from './firebase-inspector.mjs';
const projectId='toss-school-seventeen',ownerUid='synthetic-toss-migration-owner';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Loopback emulator required');
const app=initializeApp({projectId});const db=getFirestore(app);
try{
 const w={employeeDirectory:{records:{A1:{role:'Admin',id:'A1'},T1:{role:'Teacher'}}},academic:{familyRegistry:{parents:{},students:{},nextAccount:1,nextAdmission:1},sessions:[{id:'2023',familyAccounts:{},familyEnrollments:{},students:{},teacherMembership:{}}],archivedSessions:[]},unrelated:{payload:'گ'.repeat(390000)}};
 // Use a real format 3 manifest, exercise Unicode and chunk conversion.
 const s=JSON.stringify(w),split=Math.floor(s.length/2),parts=[s.slice(0,split),s.slice(split)];
 const root=db.doc('advanceOwnerWorkspace/'+ownerUid);
 const ids=[];
 for(const content of parts){const id='g'+createHash('sha256').update(content).digest('hex').slice(0,32)+'-0';ids.push(id);await root.collection('chunks').doc(id).set({content});}
 await root.set({format:3,chunkIds:ids,revision:1,extra:'preserve'});
 const source=await loadWorkspace(db,ownerUid);
 const args={db,projectId,ownerUid,historicalIds:['A12','EMP81'],accountIds:['A1','T1'],visitorIds:[],visitorCounters:{},timestamp:()=>FieldValue.serverTimestamp(),expectedRevision:source.revision,expectedHash:source.manifestHash,inventoryVerified:true};
 const dry=await stageInitialMigration(args);assert.equal(dry.status,'candidate');assert.ok(!(await db.doc('advanceStaffRegistry/identity').get()).exists);
 const r=await stageInitialMigration({...args,commit:true});assert.equal(r.status,'prepared-inactive');assert.equal(r.mapped,2);assert.equal(r.pools,10);
 const after=await loadWorkspace(db,ownerUid);
 assert.equal(after.revision,2);assert.deepEqual(after.workspace.unrelated,w.unrelated);assert.deepEqual(after.workspace.academic,w.academic);
 assert.equal(after.workspace.employeeDirectory.records.A1.employeeId,'EMP82');
 assert.equal(after.workspace.employeeDirectory.records.T1.employeeId,'EMP83');
 assert.equal((await root.get()).data().extra,'preserve');
 assert.ok(!(await db.doc('advancePermanentDeleteControl/state').get()).exists);assert.ok(!(await db.doc('advancePermanentDeleteEpoch/state').get()).exists);
 for(const id of ids)assert.ok((await root.collection('chunks').doc(id).get()).exists);
 for(const pool of (await db.collection('advancePermanentDeleteSerials').get()).docs)assert.deepEqual(pool.data().released,[]);
 await assert.rejects(stageInitialMigration({...args,commit:true}),/changed/);
 console.log('PASS: atomic Firestore migration, format 3 Unicode chunks, unaffected 2023 data preserved, 10 empty pools, no gate/no deletion.');
}finally{await deleteApp(app)}
