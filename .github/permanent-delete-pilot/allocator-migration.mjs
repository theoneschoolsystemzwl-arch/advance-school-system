/** Initial migration from reviewed TOSS allocation schemas.
 * Never treats gaps or existing deleted-account tombstones as reusable.
 * Arrays must be supplied by verified, school-wide server inventory.
 * Pure staging plan only; all existing client allocation paths must switch
 * before the control state may become migrationReady.
 */
import {assertProject} from './project-scope.mjs';
const prefixes=['A','T','E','EMP','AC','ST','TV','PV','AV','V'];
const pattern=/^(EMP|AC|ST|TV|PV|AV|[ATEV])([1-9]\d{0,8})(?:-[FM])?$/;
const fail=m=>{throw Error(m)};
function integer(n,min=1){return Number.isSafeInteger(n)&&n>=min&&n<=1000000000}
export function stageAllocatorMigration({projectId,workspace,registry,visitorCounters,accountIds,visitorIds,extraHistoricalIds}){
 assertProject(projectId);
 const family=workspace?.academic?.familyRegistry, staff=workspace?.employeeDirectory?.records;
 if(!family||!staff||!registry||registry.ids?.O1!=='EMP1'||!integer(registry.nextEmp,2)||!registry.nextRole||['A','T','E'].some(k=>!integer(registry.nextRole[k]))||!integer(family.nextAccount)||!integer(family.nextAdmission)||!Array.isArray(accountIds)||!Array.isArray(visitorIds)||!Array.isArray(extraHistoricalIds)||!visitorCounters||typeof visitorCounters!=='object')fail('Complete reviewed migration inventory required.');
 const high=Object.fromEntries(prefixes.map(k=>[k,k==='EMP'?2:1]));
 const occupied=new Set();
 function consume(value){
  if(typeof value!=='string')fail('Unknown ID in migration inventory.');
  const id=value.toUpperCase();
  if(id==='O1')return;
  // Old random V-prefixed legacy applicant IDs are never recycled.
  if(/^V[A-F0-9]{20}$/.test(id))return;
  const m=id.match(pattern);
  if(!m||/-[FM]$/.test(id)&&m[1]!=='AC')fail('Unrecognized historical ID; migration blocked.');
  high[m[1]]=Math.max(high[m[1]],Number(m[2])+1);
  occupied.add(m[1]+m[2]);
 }
 for(const v of [...accountIds,...visitorIds,...extraHistoricalIds,...Object.keys(family.parents||{}),...Object.keys(family.students||{}),...Object.keys(staff),...Object.keys(registry.ids),...Object.values(registry.ids)])consume(v);
 for(const staffRecord of Object.values(staff))if(staffRecord.employeeId)consume(staffRecord.employeeId);
 for(const s of [...(workspace.academic.sessions||[]),...(workspace.academic.archivedSessions||[])]){
  for(const k of Object.keys(s.familyAccounts||{}))consume(k);
  for(const k of Object.keys(s.familyEnrollments||{}))consume(k);
  for(const k of Object.keys(s.students||{}))consume(k);
  for(const k of Object.keys(s.teacherMembership||{}))consume(k);
 }
 high.EMP=Math.max(high.EMP,registry.nextEmp);
 for(const p of ['A','T','E'])high[p]=Math.max(high[p],registry.nextRole[p]);
 high.AC=Math.max(high.AC,family.nextAccount);
 high.ST=Math.max(high.ST,family.nextAdmission);
 for(const [type,v] of Object.entries(visitorCounters)){
  const p={Teacher:'TV',Parent:'PV',Admission:'AV'}[type];
  // Actual rules persist the most recently issued number, not the next free.
  if(!p||!integer(v?.next)||typeof v.issuedId!=='string'||v.issuedId.toUpperCase()!==p+v.next)fail('Unverified visitor counter.');
  consume(v.issuedId);high[p]=Math.max(high[p],v.next+1);
 }
 return {projectId,occupied:[...occupied].sort(),pools:Object.fromEntries(prefixes.map(p=>[p,{projectId,next:high[p],released:[]}]))};
}
