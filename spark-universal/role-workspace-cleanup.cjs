'use strict';
// Pure, revision-bound workspace cleanup candidate; never a production write or
// a proof that external Firestore collections / backups were purged.
const {createHash}=require('node:crypto');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const ac=/^AC[1-9][0-9]{0,8}$/,st=/^ST[1-9][0-9]{0,8}$/,emp=/^EMP[1-9][0-9]{0,8}$/,role=/^[ATE][1-9][0-9]{0,8}$/;
const map=v=>v&&typeof v==='object'&&!Array.isArray(v);
const requireThat=(v,message)=>{if(!v)throw Error(message)};
function remove(dict,id){if(dict==null)return;requireThat(map(dict),'Unsupported workspace shape');delete dict[id]}
function referencePaths(value,targets,path='$',out=[]){
 function hit(text){
  if(targets.has(text))return true;
  if(/^data:[A-Za-z0-9.+/-]+;base64,[A-Za-z0-9+/]*={0,2}$/.test(text))return false;
  return [...targets].some(t=>new RegExp('(^|[^A-Za-z0-9])'+t+'([^A-Za-z0-9]|$)').test(text));
 }
 if(typeof value==='string'){if(hit(value))out.push(path);return out}
 if(!value||typeof value!=='object')return out;
 for(const [k,v] of Object.entries(value)){
  const child=path+'.'+k;if(hit(k))out.push(child);referencePaths(v,targets,child,out);
 }
 return out;
}
function buildRoleWorkspaceCleanup(snapshot,context,approval){
 requireThat(map(snapshot)&&map(context)&&map(approval)&&approval.verifiedDemo===true,'Explicit demo-only approval required');
 const {projectId,ownerUid,revision,workspaceSha256}=context;
 requireThat(typeof projectId==='string'&&projectId.length&&typeof ownerUid==='string'&&ownerUid.length&&Number.isSafeInteger(revision)&&revision>0&&/^[a-f0-9]{64}$/.test(workspaceSha256||''),'Incomplete workspace identity');
 requireThat(createHash('sha256').update(JSON.stringify(snapshot)).digest('hex')===workspaceSha256,'Workspace content differs from reviewed revision');
 requireThat(approval.projectId===projectId&&approval.revision===revision&&approval.workspaceSha256===workspaceSha256,'Stale or wrong-school approval');
 const a=approval.account;requireThat(map(a)&&typeof a.uid==='string'&&a.uid!==ownerUid&&a.uid.length&&uuid.test(a.identityKey||''),'Protected or unverified account');
 const candidate=structuredClone(snapshot),sessions=candidate.academic?.sessions;
 requireThat(Array.isArray(sessions),'Session inventory unavailable');
 const targets=new Set([a.id,a.slot,a.identityKey]),children=[];
 if(emp.test(a.slot||'')){
  requireThat(!approval.children?.length&&a.slot!=='EMP1'&&role.test(a.id||'')&&map(candidate.employeeDirectory?.records),'Protected or invalid employee');
  const records=candidate.employeeDirectory.records,r=records[a.id];
  requireThat(r?.id===a.id&&r.employeeId===a.slot&&r.identityKey===a.identityKey&&r.role===({A:'Admin',T:'Teacher',E:'Employee'})[a.id[0]],'Employee workspace binding changed');
  requireThat(Object.values(records).filter(v=>v.employeeId===a.slot).length===1,'Employee has ambiguous historical profiles');
  delete records[a.id];
  const accepted=candidate.employeeDirectory.accepted;if(accepted!=null){requireThat(map(accepted),'Unsupported accepted visitor map');for(const [id,r] of Object.entries(accepted))if(r?.id===a.id){requireThat(r.type===({A:'Admin',T:'Teacher',E:'Employee'})[a.id[0]],'Visitor link conflicts');delete accepted[id]}}
  for(const x of sessions){
   for(const d of [x.teacherMembership,x.tossAttendance?.teacher,x.advanceAttendance?.teacher])remove(d,a.id);
   for(const d of [x.advanceTeacherPunchReceipts,x.advanceTeacherEditReceipts])if(d!=null){requireThat(map(d),'Unsupported teacher receipt map');for(const k of Object.keys(d))if(k.startsWith(a.id+'|'))delete d[k]}
  }
 }else{
  requireThat(ac.test(a.slot||'')&&a.id===a.slot,'Unsupported family login');
  const reg=candidate.academic?.familyRegistry;
  requireThat(map(reg?.parents)&&map(reg.students),'Family registry unavailable');
  const p=reg.parents[a.id];
  requireThat(p?.number===a.id&&p.identityKey===a.identityKey,'Family workspace identity changed');
  const roster=Object.entries(reg.students).filter(([,r])=>r?.account===a.id).map(([id,r])=>({id,key:r.identityKey}));
  requireThat(Array.isArray(approval.children)&&approval.children.length===roster.length&&new Set(approval.children.map(v=>v.id)).size===roster.length,'Complete family roster approval required');
  for(const r of roster){requireThat(st.test(r.id)&&uuid.test(r.key||'')&&reg.students[r.id].ad===r.id&&approval.children.some(c=>c.id===r.id&&c.identityKey===r.key),'Student identity or roster changed');children.push(r.id);targets.add(r.id);targets.add(r.key)}
  targets.add(a.id+'-F');targets.add(a.id+'-M');delete reg.parents[a.id];for(const id of children)delete reg.students[id];
  for(const x of sessions){
   for(const [id,e] of Object.entries(x.familyEnrollments||{}))if(e?.account===a.id)requireThat(children.includes(id),'Unapproved historical enrollment');
   for(const id of children){
    const e=x.familyEnrollments?.[id],l=x.transferLeaves?.students?.[id];requireThat((!e||e.account===a.id)&&(!l||l.account===a.id),'Historical child is bound to another family');
    for(const d of [x.familyEnrollments,x.transferLeaves?.students,x.tossAttendance?.student,x.advanceAttendance?.student,x.yearResults])remove(d,id);
    if(x.fridayExamResults!=null){requireThat(map(x.fridayExamResults),'Unsupported test results');for(const m of Object.values(x.fridayExamResults))remove(m,id)}
   }
   remove(x.familyAccounts,a.id);remove(x.transferLeaves?.parents,a.id);
   if(x.openingLedger!=null){requireThat(Array.isArray(x.openingLedger),'Unsupported opening ledger');x.openingLedger=x.openingLedger.filter(v=>v?.account!==a.id)}
  }
 }
 const unresolved=referencePaths(candidate,targets);
 requireThat(unresolved.length===0,'Unreviewed identity references remain; cleanup blocked');
 return {candidate,deletedChildren:children.length,slot:a.slot,uid:a.uid,workspaceRevision:revision,scope:'workspace candidate only'};
}
module.exports={buildRoleWorkspaceCleanup};
