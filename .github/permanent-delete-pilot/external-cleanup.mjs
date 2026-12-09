/** Exact server-side cleanup plan for reviewed Master schema. No write API.
 * Unknown/shared records are deliberately blocked, never recursively deleted.
 * Scope must come from the verified workspace + account/UID inventory.
 */
const plain=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const own=(x,k)=>Object.hasOwn(x,k);
export function classifyExternalRecord({path,data,updateTime},scope,containsReference){
  const ids=new Set(scope.ids),uids=new Set(scope.uids),aliases=new Set(scope.aliases||[]);
  if(!plain(data)||typeof path!=='string'||typeof updateTime!=='string'||!updateTime||ids.has('O1')||ids.has('EMP1')||uids.has(scope.ownerUid))throw Error('Invalid or protected cleanup scope.');
  const p=path.split('/'),[root,key,sub,leaf]=p;
  if(p.length%2||p.some(x=>!x))throw Error('Malformed document path.');
  const is=(value)=>typeof value==='string'&&ids.has(value);
  const visitor=(value)=>typeof value==='string'&&ids.has(value.toUpperCase())&&/^(?:TV|PV|AV|V)[1-9]\d*$/.test(value.toUpperCase());
  const exactUid=value=>typeof value==='string'&&uids.has(value);
  const hit=containsReference(path,new Set([...ids,...uids,...aliases]))||containsReference(data,new Set([...ids,...uids,...aliases]));
  const result=(action,reason)=>({action,path,updateTime,reason});
  const block=reason=>result('block',reason),remove=reason=>result('delete',reason);
  const field=(k,v)=>!own(data,k)||data[k]===v;
  const uidConsistent=()=>!data.uid||exactUid(data.uid);
  if(root==='advanceOwnerWorkspace')return result('separate','Workspace manifest/chunk transaction');
  // Operational metadata created by this feature must not become an
  // unclassified root forever. Only exact server-owned schemas are recognized.
  if(root.startsWith('advancePermanentDelete')){
    const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
    if(p.length!==2)return hit?block('Unknown deletion metadata child'):result('keep','No target reference');
    if(root==='advancePermanentDeleteRequests'&&uuid.test(key)){
      if(!hit)return result('keep','Unrelated preview request');
      if(data.projectId!==scope.projectId||data.ownerUid!==scope.ownerUid||
        !['preview-requested','preview-running','preview-rejected','preview-ready'].includes(data.status)||
        !is(data.id)&&!Array.isArray(data.result?.serials))return block('Unverified preview request ownership');
      // A request containing a linked serial belongs to the same earlier
      // identity generation; a stale preview must never authorize reuse.
      if(!is(data.id)&&!data.result.serials.some(is))return block('Ambiguous preview reference');
      return remove('Exact stale or target preview request metadata');
    }
    if(root==='advancePermanentDeleteConfirmations'&&uuid.test(key)){
      if(!hit)return result('keep','Unrelated confirmation');
      if(data.projectId!==scope.projectId||data.ownerUid!==scope.ownerUid||data.previewId!==key||!is(data.id)||!['execute-requested','executing','execution-unverified'].includes(data.status)||data.confirmation!=='DELETE '+data.id)
        return block('Unverified target confirmation metadata');
      return remove('Erase exact old identity confirmation metadata');
    }
    if(root==='advancePermanentDeleteReceipts'&&uuid.test(key)){
      return hit?block('Unexpected identifying data in receipt'):result('keep','Non-identifying operation receipt');
    }
    if(root==='advancePermanentDeleteReservations'&&uuid.test(key)&&hit){
      if(data.projectId!==scope.projectId||!Number.isSafeInteger(data.epoch)||!Array.isArray(data.ids)||!data.ids.some(is))return block('Unverified allocator receipt');
      return remove('Invalidate exact old allocation receipt');
    }
    if(root==='advancePermanentDeleteWriteStamps'&&exactUid(key))return remove('Former UID write stamp');
    if(root==='advancePermanentDeleteOperations'&&hit){
      if(data.projectId!==scope.projectId)return block('Unverified operation project');
      if(key===scope.activeOperationId&&data.status==='locked')return result('separate','Current verified operation lock');
      if(data.status==='verified-deleted'&&Array.isArray(data.ids)&&data.ids.some(is))return remove('Obsolete verified-deletion operation metadata');
      return block('Outstanding deletion operation requires separate reconciliation');
    }
    return hit?block('Unexpected reference in private operation metadata'):result('keep','No target reference');
  }

  if(root==='advanceStaffRegistry'&&key==='identity'&&p.length===2&&hit){
    if(!plain(data.ids)||data.ids.O1!=='EMP1'||!Number.isSafeInteger(data.revision)||data.revision<1)return block('Unverified staff registry');
    const matches=Object.entries(data.ids).filter(([k,v])=>is(k)||is(v));
    if(matches.length!==1||!is(matches[0][0])||!is(matches[0][1]))return block('Conflicting employee/role mapping');
    const next={...data.ids};delete next[matches[0][0]];
    return {...result('patch','Remove one exact role-to-employee link; preserve high-water counters'),patch:{ids:next,revision:data.revision+1}};
  }
  if(root==='advanceVisitorCounters'&&hit)return block('Shared visitor counter must be migrated, not deleted');
  if(p.length===2&&['advanceSparkAccounts','advanceSparkRoutes','advanceRoleAuthority','advanceRolePanels','advanceTeacherBasicProfiles','advanceFamilyDashboards','advanceFamilyProfileEdits','advanceDiaryFamilies'].includes(root)&&is(key)){
    if(!field('id',key)||!uidConsistent()||own(data,'alias')&&!aliases.has(data.alias))return block('Conflicting account/alias ownership');
    return remove('Exact verified role or family record');
  }
  if(p.length===2&&['advanceTeacherBindings','advanceAdminBindings','advanceDiaryIdentity','advanceVisitorUids'].includes(root)&&exactUid(key)){
    if(!is(data.id)&&!visitor(data.id))return block('UID binding references a different or unknown identity');
    return remove('Verified former UID binding');
  }
  if(root==='advanceDiaryTeacherBindings'&&p.length===6&&sub==='sessions'&&p[4]==='classes'&&exactUid(key))return is(data.id)?remove('Verified former teacher UID class binding'):block('Teacher diary binding identity mismatch');
  if(root==='advanceTeacherAgreementPrivate'&&p.length===4&&sub==='teachers'&&is(leaf)){
    return data.teacherId===leaf&&data.sessionId===key?remove('Exact session teacher agreement'):block('Agreement identity mismatch');
  }
  if(['advanceStaffPayroll','advanceTeacherPayroll'].includes(root)&&p.length===4&&sub==='months'){
    const id=data[root==='advanceStaffPayroll'?'staffId':'teacherId'];
    if(is(id))return data.sessionId===key&&typeof data.month==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(data.month)&&leaf===id+'_'+data.month?remove('Exact session payroll'):block('Payroll identity mismatch');
  }
  if(root==='advanceEmploymentPrivate'&&p.length===4&&sub==='records'&&is(key))return data.employeeId===key&&data.recordKey===leaf?remove('Exact private employment record'):block('Employment identity mismatch');
  if(root==='advanceMonthlyPayPolicies'&&p.length===2&&is(key))return data.employeeId===key?remove('Exact monthly pay policy'):block('Monthly pay identity mismatch');
  if(root==='advanceSalaryAssessments'&&is(key)){
    if(p.length===2)return data.employeeId===key?remove('Exact salary assessment'):block('Assessment identity mismatch');
    if(p.length===4&&sub==='evidence')return remove('Exact assessment attachment');
  }
  if(root==='advanceAnnualIncentive'&&is(key)&&((p.length===2)||(p.length===4&&sub==='months')))return field('employeeId',key)&&field('staffId',key)?remove('Exact annual incentive record'):block('Annual incentive identity mismatch');
  if(root==='advanceClassGrants'&&is(key)){
    if(p.length===2||p.length===4&&['classes','edits'].includes(sub))return field('id',key)?remove('Exact role grants'):block('Grant identity mismatch');
  }
  if(root==='advanceTeacherPunches'&&p.length===4&&sub==='days'&&is(key))return field('id',key)&&field('teacherId',key)?remove('Exact teacher attendance'):block('Attendance identity mismatch');
  if(root==='advanceFamilyMessages'&&p.length===4&&sub==='messages'&&is(key))return remove('Exact deleted family conversation');
  if(['advanceVisitorLogins','advanceVisitorProfiles'].includes(root)&&visitor(key)){
    if(p.length===2)return (field('id',key)||field('id',key.toUpperCase()))&&uidConsistent()&&(!own(data,'alias')||aliases.has(data.alias))?remove('Exact visitor identity'):block('Visitor identity mismatch');
    if(root==='advanceVisitorProfiles'&&p.length===4&&['applications','documents','messages'].includes(sub))return remove('Exact visitor child record');
  }
  if(root==='advanceVisitorRequests'&&[...uids].some(uid=>key===uid+'-Teacher'||key===uid+'-Admission')&&(p.length===2||p.length===4&&sub==='messages'))return remove('Exact legacy anonymous visitor record');
  return hit?block('Shared or unreviewed reference requires a separate verified rewrite'):result('keep','No exact scoped reference');
}
