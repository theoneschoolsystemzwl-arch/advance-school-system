/**
 * School-17 permanent deletion pilot. Pure workspace planner, with a fail-closed
 * worker protocol. NOT connected to production IAM or deployed by existing jobs.
 * No Firebase credentials, record payloads, or client-supplied paths are accepted.
 */
import { createHash } from 'node:crypto';
import { assertScopedProject } from './project-scope.mjs';
export const PILOT_PROJECT = 'toss-school-seventeen';
const own = (o,k) => !!o && Object.hasOwn(o,k);
const entries = o => Object.entries(o || {});
const copy = x => structuredClone(x);
const rolePatterns = Object.freeze({
  Admin:/^A[1-9]\d{0,8}$/, Teacher:/^T[1-9]\d{0,8}$/,
  Employee:/^EMP[1-9]\d{0,8}$/, Worker:/^E[1-9]\d{0,8}$/,
  Parent:/^AC[1-9]\d{0,8}$/, Student:/^ST[1-9]\d{0,8}$/,
  Visitor:/^(?:V|TV|PV|AV)[1-9]\d{0,8}$/,
  'Visitor Parent':/^(?:PV|AV)[1-9]\d{0,8}$/,
  'Visitor Teacher':/^TV[1-9]\d{0,8}$/
});
export const roles = Object.freeze(Object.keys(rolePatterns));
function fail(msg) { throw new Error(msg); }
export function validateTarget({projectId,role,id},boundProject=PILOT_PROJECT) {
  assertScopedProject(projectId,boundProject);
  if(typeof id!=='string'||!own(rolePatterns,role)||!rolePatterns[role].test(id)||id==='EMP1')
    fail('Invalid target or protected Owner identity.');
}
const digest = data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const pathGet=(o,p)=>p.reduce((v,k)=>v?.[k],o);
function sameRef(value,ids){
  if(typeof value!=='string')return false;
  return [...ids].some(id=>{const token=id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return new RegExp('(^|[^A-Za-z0-9])'+token+'($|[^A-Za-z0-9])','i').test(value)});
}
function scan(root,ids,max=1000000){
  const hits=[];let seen=0;
  function visit(v,path){
    if(++seen>max)fail('Workspace scan limit exceeded; no writes permitted.');
    if(typeof v==='string'){if(sameRef(v,ids))hits.push(path);return;}
    if(!v||typeof v!=='object')return;
    for(const [k,c] of entries(v)){
      if(sameRef(k,ids))hits.push([...path,k]);
      visit(c,[...path,k]);
    }
  }
  visit(root,[]);return hits;
}
const studentMaps = ['familyEnrollments','yearResults','students'];
const staffMaps = ['teacherMembership'];
const nestedAttendance = ['tossAttendance','advanceAttendance'];
/**
 * Plans only reviewed workspace fields. Any remaining reference becomes a
 * blocker rather than guessing how to remove it. Family deletion requires an
 * explicit cascade when children exist, even across closed/archived sessions.
 * This is a non-mutating plan: applying the clone to Firestore is a later,
 * revision-checked server action.
 */
export function planWorkspace(state,request,boundProject=PILOT_PROJECT) {
  validateTarget(request,boundProject);
  if(!state||typeof state!=='object'||!state.academic||!state.academic.familyRegistry)fail('Unknown workspace format.');
  const input=copy(state),a=input.academic,r=a.familyRegistry,staff=input.employeeDirectory?.records||{};
  const {role,id}=request,ids=new Set([id]),studentIds=new Set(),staffIds=new Set();
  const sessions=[...(a.sessions||[]),...(a.archivedSessions||[])];
  if(role==='Parent'){
    if(!own(r.parents,id)&&!sessions.some(s=>own(s.familyAccounts,id)||own(s.transferLeaves?.parents,id))&&!(r.transfers||[]).some(x=>x.account===id))fail('Parent is not present in current or reviewed historical registry.');
    for(const [k,v] of entries(r.students))if(v.account===id)studentIds.add(k);
    for(const s of sessions){for(const [k,v] of entries(s.familyEnrollments))if(v.account===id)studentIds.add(k);for(const [k,v] of entries(s.transferLeaves?.students))if(v.account===id)studentIds.add(k);}
    for(const row of r.transfers||[])if(row.account===id)for(const k of [...(row.children||[]),...(row.leaves||[])])studentIds.add(k);
    if(studentIds.size&&!request.cascadeChildren)fail('Explicit child-deletion confirmation is required.');
    for(const k of studentIds){
      if(!rolePatterns.Student.test(k))fail('Unexpected child identifier.');
      const parentIds=new Set([r.students?.[k]?.account,...sessions.flatMap(s=>[s.familyEnrollments?.[k]?.account,s.transferLeaves?.students?.[k]?.account]),...(r.transfers||[]).filter(row=>[...(row.children||[]),...(row.leaves||[])].includes(k)).map(row=>row.account)].filter(Boolean));
      if(parentIds.size!==1||!parentIds.has(id))fail('Conflicting family ownership; no deletion.');
      ids.add(k);
    }
    ids.add(id+'-F');ids.add(id+'-M');
    delete r.parents[id];
  }else if(role==='Student'){
    if(!own(r.students,id)&&!sessions.some(s=>own(s.familyEnrollments,id)||own(s.transferLeaves?.students,id))&&!(r.transfers||[]).some(row=>[...(row.children||[]),...(row.leaves||[])].includes(id)))fail('Student is not present in current or reviewed historical registry.');
    studentIds.add(id);
  }else if(['Admin','Teacher','Employee','Worker'].includes(role)){
    const candidates=entries(staff).filter(([k,v])=>role==='Employee'?v.employeeId===id:k===id);
    if(candidates.length!==1)fail('Staff identity is missing or ambiguous.');
    const [k,v]=candidates[0];
    if(k==='O1'||v.role==='Owner'||v.employeeId==='EMP1')fail('Owner cannot be deleted.');
    if(!/^[ATE][1-9]\d{0,8}$/.test(k)||!/^EMP[1-9]\d{0,8}$/.test(v.employeeId||''))fail('Unverified staff identity.');
    if(role==='Worker'&&v.role!=='Employee'||['Admin','Teacher'].includes(role)&&v.role!==role)fail('Staff role mismatch.');
    staffIds.add(k);ids.add(k);ids.add(v.employeeId);delete staff[k];
  }
  for(const k of studentIds)delete r.students[k];
  let sessionsAffected=0;
  for(const s of sessions){
    const previous=digest(s);
    if(role==='Parent'&&s.familyAccounts)delete s.familyAccounts[id];
    if(role==='Parent'&&s.transferLeaves?.parents)delete s.transferLeaves.parents[id];
    for(const k of studentIds){
      if(s.transferLeaves?.students)delete s.transferLeaves.students[k];
      for(const map of studentMaps)if(s[map])delete s[map][k];
      for(const rows of Object.values(s.fridayExamResults||{}))if(rows&&typeof rows==='object')delete rows[k];
      for(const map of nestedAttendance)if(s[map]?.student)delete s[map].student[k];
    }
    for(const k of staffIds){
      if(s.advanceTeacherPunchReceipts)for(const receipt of Object.keys(s.advanceTeacherPunchReceipts))if(receipt.startsWith(k+'|')&&/^\d{4}-\d{2}-\d{2}$/.test(receipt.slice(k.length+1)))delete s.advanceTeacherPunchReceipts[receipt];
      for(const map of staffMaps)if(s[map])delete s[map][k];
      for(const map of nestedAttendance)for(const sub of ['teacher','admin','employee','worker'])if(s[map]?.[sub])delete s[map][sub][k];
    }
    if(role==='Parent'&&Array.isArray(s.openingLedger))s.openingLedger=s.openingLedger.filter(row=>row.account!==id);
    if(previous!==digest(s))sessionsAffected++;
  }
  if(Array.isArray(r.transfers)){
    if(role==='Parent')r.transfers=r.transfers.filter(row=>row.account!==id);
    if(role==='Student')for(const row of r.transfers)for(const field of ['children','leaves'])if(Array.isArray(row[field]))row[field]=row[field].filter(k=>k!==id);
  }
  // Workspace links for a visitor or any historical fields not yet reviewed
  // are intentionally not removed here. They block serial release.
  const residual=scan(input,ids);
  return {projectId:request.projectId,role,id,ids:[...ids].sort(),studentCount:studentIds.size,
    sessionsAffected,originalHash:digest(state),nextHash:digest(input),nextWorkspace:input,
    blockers:residual.map(p=>p.join('.'))};
}
/**
 * Allocate only a serial whose previous deletion is independently certified.
 * Normal holes in legacy counters are deliberately not assumed safe. A
 * transaction must persist this returned pool and the new reservation together.
 */
export function reserveSerial({prefix,next,released=[],occupied=[]}){
  if(!/^(?:A|T|E|EMP|AC|ST|TV|PV|AV|V)$/.test(prefix)||!Number.isSafeInteger(next)||next<1)fail('Invalid serial state.');
  const used=new Set(occupied);
  // An occupied number contradicts its old release certificate. Remove it
  // permanently from the release pool; a later gap is NOT fresh purge proof.
  const pool=[...new Set(released)].filter(n=>Number.isSafeInteger(n)&&n>=1&&n<=999999999&&!(prefix==='EMP'&&n===1)&&!used.has(prefix+n)).sort((a,b)=>a-b);
  const free=pool.find(n=>!used.has(prefix+n));
  let n=free??Math.max(next,prefix==='EMP'?2:1);
  while(used.has(prefix+n))n++;
  if(n>999999999)fail('Serial limit reached.');
  return {id:prefix+n,next:Math.max(next,n+1),released:pool.filter(v=>v!==n)};
}
/**
 * Invariant checker used by the eventual server worker. Only a complete
 * independently-verified purge can release a serial; a failed/partial attempt
 * stays quarantined. The adapter must attest every proof, never the browser.
 */
const proofKeys=['workspaceClean','oldChunksClean','firestoreClean','authClean','storageClean',
  'noActiveReferences','oldSessionsRevoked','currentRevisionVerified','schoolIsolated'];
export function canReleaseSerial(proof,boundProject=PILOT_PROJECT){
  if(!proof)return false;
  try{assertScopedProject(proof.projectId,boundProject)}catch{return false}
  return proofKeys.every(k=>proof[k]===true);
}
export function releaseVerifiedSerial({prefix,serial,pool,proof},boundProject=PILOT_PROJECT){
  if(!canReleaseSerial(proof,boundProject))fail('Purge verification incomplete; serial remains reserved.');
  if(!/^(?:A|T|E|EMP|AC|ST|TV|PV|AV|V)$/.test(prefix)||!Number.isSafeInteger(serial)||serial<1||serial>999999999||
    prefix==='EMP'&&serial===1||proof.targetId!==prefix+serial)fail('Invalid or mismatched release proof.');
  return [...new Set([...pool,serial])].sort((a,b)=>a-b);
}
