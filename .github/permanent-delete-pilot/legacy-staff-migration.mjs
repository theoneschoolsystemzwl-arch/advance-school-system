/** Read-only initial staff-registry migration plan for legacy school builds.
 * Existing role IDs remain unchanged. No historical gap is recycled.
 * Existing verified EMP mappings are preserved; new EMP IDs are allocated only
 * above every supplied historical EMP token. Never initialize production state
 * until the complete inventory and all client writers are certified.
 */
import {assertProject} from './project-scope.mjs';
const role=/^(?:O1|[ATE][1-9]\d{0,8})$/;
const emp=/^EMP[1-9]\d{0,8}$/;
const fail=m=>{throw Error(m)};
export function planLegacyStaffMigration({projectId,workspace,historicalIds,accountIds,existingRegistry=null}){
 assertProject(projectId);
 if(existingRegistry!==null||!workspace?.employeeDirectory?.records||!Array.isArray(historicalIds)||!Array.isArray(accountIds))fail('Initial legacy registry inventory required.');
 const records=workspace.employeeDirectory.records;
 const entries=Object.entries(records);
 if(entries.some(([id,r])=>!role.test(id)||!r||r.id&&r.id!==id||r.role!==({O:'Owner',A:'Admin',T:'Teacher',E:'Employee'}[id[0]])))fail('Unreviewed legacy staff identity shape.');
 const next=structuredClone(workspace),ids={O1:'EMP1'},used=new Set(['EMP1']);
 let nextEmp=2;const nextRole={A:1,T:1,E:1};
 for(const raw of [...historicalIds,...accountIds,...entries.map(([id])=>id)]){
  if(typeof raw!=='string')fail('Invalid historical identifier');
  const id=raw.toUpperCase();
  if(emp.test(id))nextEmp=Math.max(nextEmp,Number(id.slice(3))+1);
  if(/^[ATE][1-9]\d{0,8}$/.test(id))nextRole[id[0]]=Math.max(nextRole[id[0]],Number(id.slice(1))+1);
 }
 for(const [id,r] of entries){
  if(id==='O1'){
   if(r.employeeId&&r.employeeId!=='EMP1')fail('Protected Owner employee identity mismatch.');
   continue;
  }
  if(r.employeeId===undefined||r.employeeId===null||r.employeeId==='')continue;
  if(!emp.test(r.employeeId)||used.has(r.employeeId))fail('Conflicting or unknown legacy EMP mapping.');
  ids[id]=r.employeeId;used.add(r.employeeId);nextEmp=Math.max(nextEmp,Number(r.employeeId.slice(3))+1);
 }
 const assigned=[];
 for(const [id,r] of [...entries].sort(([a],[b])=>a.localeCompare(b,undefined,{numeric:true}))){
  if(!ids[id]){
   if(nextEmp>999999999)fail('Employee serial limit reached.');
   ids[id]='EMP'+nextEmp++;used.add(ids[id]);assigned.push(id);
  }
  next.employeeDirectory.records[id]={...r,employeeId:ids[id]};
 }
 return {projectId,workspace:next,registry:{ids,nextEmp,nextRole,revision:1},newMappingCount:assigned.length,
  ownerMapped:true,releasePoolsEmpty:true};
}
