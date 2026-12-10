'use strict';
const {randomUUID}=require('node:crypto');
const prefixes=new Set(['EMP','AC','ST','TV','PV']);
// Pure allocation prototype; caller must persist under a school-scoped transaction.
function allocate(prefix, records){if(!prefixes.has(prefix))throw Error('Invalid prefix');const used=new Set(records.filter(r=>r.status!=='purged').map(r=>r.id));let n=1;while(used.has(prefix+n))n++;return {id:prefix+n,internalId:randomUUID(),status:'active',role:prefix==='EMP'?'unassigned':null};}
function deletionPlan(records,internalId){const target=records.find(r=>r.internalId===internalId&&r.status==='active');if(!target||!prefixes.has(target.id.replace(/\d+$/,'')))throw Error('Invalid target');return [target,...(/^AC\d+$/.test(target.id)?records.filter(r=>/^ST\d+$/.test(r.id)&&r.familyInternalId===internalId&&r.status!=='purged'):[])].map(r=>r.internalId);}
module.exports={allocate,deletionPlan};
