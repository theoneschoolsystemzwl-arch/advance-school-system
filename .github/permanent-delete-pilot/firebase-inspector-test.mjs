import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containsReference, createFirebaseReadOnlyAdapter } from './firebase-inspector.mjs';
import { PILOT_PROJECT } from './core.mjs';
test('nested and serialized references are exact, not prefixes',()=>{
 assert.equal(containsReference({payload:'{"student":"ST10","account":"AC10"}'},new Set(['ST1','AC1'])),false);
 assert.equal(containsReference({payload:'{"student":"ST1"}'},new Set(['ST1'])),true);
 assert.equal(containsReference({records:{tv1:{}}},new Set(['TV1'])),true);
 assert.equal(containsReference({path:'folder/AC1-F/file'},new Set(['AC1'])),true);
 assert.equal(containsReference('prefix school-a@siteXtest suffix',new Set(['school-a@site.test'])),false);
});
test('adapter rejects cross-project or malformed server configuration',()=>{
 assert.throws(()=>createFirebaseReadOnlyAdapter({db:{},auth:{},projectId:'not-a-toss-project',ownerUid:'owner'}));
 assert.throws(()=>createFirebaseReadOnlyAdapter({db:{},auth:{},projectId:PILOT_PROJECT,ownerUid:'a/b'}));
});
test('read-only adapter cannot acquire a write fence or expose a deletion method',()=>{
 const a=createFirebaseReadOnlyAdapter({db:{},auth:{},projectId:PILOT_PROJECT,ownerUid:'owner'});
 assert.equal(a.execute,undefined);assert.equal(a.acquireFence,undefined);assert.equal(a.purgeExternalRecords,undefined);
});
