import test from 'node:test';
import assert from 'node:assert/strict';
import {takeClientSerials,reserveClientSerials} from './client-allocator.mjs';
const projectId='toss-school-seventeen',epoch=2;
test('only certified free numbers are reused; ordinary missing numbers never reused',()=>{
 const p={projectId,next:20,released:[4,1]};const r=takeClientSerials(p,'A',3,projectId,epoch);
 assert.deepEqual(r.ids,['A1','A4','A20']);assert.deepEqual(r.pool,{projectId,next:21,released:[],epoch});assert.deepEqual(p.released,[4,1]);
});
test('owner EMP1, other school, corrupt pools and visitors are refused',()=>{
 for(const [p,prefix] of [[{projectId,next:3,released:[1]},'EMP'],[{projectId:'toss-school-one',next:3,released:[]},'A'],[{projectId,next:3,released:[3]},'A'],[{projectId,next:3,released:[1,1]},'A'],[{projectId,next:3,released:[]},'TV']])assert.throws(()=>takeClientSerials(p,prefix,1,projectId,epoch));
});
test('AC + ST reservation is atomic, handles repeat pupils and never chooses an ordinary gap',async()=>{
 const pools={AC:{projectId,next:20,released:[1]},ST:{projectId,next:50,released:[5]}},writes=[];
 const db={app:{options:{projectId}}};
 const sdk={tossPinnedEpoch:epoch,doc:(db,col,p)=>p,runTransaction:async(db,fn)=>fn({get:async p=>({exists:()=>true,data:()=>pools[p]}),set:(p,v)=>writes.push([p,v])})};
 assert.deepEqual(await reserveClientSerials({sdk,db,projectId,prefixes:['AC','ST','ST']}),['AC1','ST5','ST50']);
 assert.deepEqual(writes,[['AC',{projectId,next:20,released:[],epoch}],['ST',{projectId,next:51,released:[],epoch}]]);
});
