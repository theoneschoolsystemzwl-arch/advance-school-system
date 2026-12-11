'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync(process.env.TOSS_ACADEMIC_SRC,'utf8'),a=s.indexOf('function freeId('),b=s.indexOf('\n',s.indexOf('function normalizeId(',a));assert.ok(a>=0&&b>a);
test('existing AC manual selector allows AC5 without losing AC1, AC2 and rejects duplicate',()=>{
 const c=vm.createContext({idsForMode:{parent:'AC',student:'ST'},registry:{parents:{},students:{}}});
 vm.runInContext(s.slice(a,b),c);assert.equal(c.freeId('parent'),'AC1');assert.equal(c.normalizeId('parent','AC5',c.registry.parents),'AC5');c.registry.parents.AC5={identityKey:'synthetic'};assert.equal(c.freeId('parent'),'AC1');assert.throws(()=>c.normalizeId('parent','AC5',c.registry.parents),/already permanently assigned/);
});
