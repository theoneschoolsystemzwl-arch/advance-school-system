import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectStorage} from './storage-inspector.mjs';
const projectId='toss-school-seventeen',name=projectId+'.firebasestorage.app';
const meta=(n,g)=>({metadata:{bucket:name,name:n,generation:g}});
const calls=[];
const bucket={name,async getMetadata(){return [{name,projectNumber:'123',softDeletePolicy:{retentionDurationSeconds:'604800'}}]},async getFiles(q){calls.push(q);return [q.softDeleted?[meta('profiles/A1.png','3')]:q.pageToken?[meta('backup.zip','2')]:[meta('profiles/A10.png','1'),meta('profiles/A1.png','1')],q.softDeleted||q.pageToken?null:{pageToken:'next'}]}};
const params={bucket,projectId,ids:['A1'],uids:[],aliases:[]};
test('inventory includes generations and soft deleted versions without falsely certifying backups',async()=>{
 const r=await inspectStorage(params);
 assert.equal(r.counts.objectVersions,3);assert.equal(r.counts.matchedVersions,1);
 assert.equal(r.counts.softDeletedVersions,1);assert.equal(r.counts.matchedSoftDeletedVersions,1);
 assert.equal(r.coverage,false);assert.ok(calls.some(q=>q.versions)&&calls.some(q=>q.softDeleted));
});
test('wrong project or denied inventory cannot be silently considered clean',async()=>{
 await assert.rejects(inspectStorage({...params,projectId:'toss-school-one'}),/Invalid/);
 await assert.rejects(inspectStorage({...params,bucket:{...bucket,async getFiles(){throw Error('permission denied')}}}),/permission/);
});
