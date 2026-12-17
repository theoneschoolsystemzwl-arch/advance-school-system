#!/usr/bin/env bash
# Build the verified UID feature slice from the current fully generated release.
# No network, no Firebase data writes, and no deployment performed here.
set -euo pipefail
releaseDir="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "${1:?generated hosting-public}" && pwd)"
python3 - "$(dirname "$0")/release-policy.json" <<'PY'
import json,sys
assert json.load(open(sys.argv[1])).get("masterOnly") is True, "UID candidate requires Master-only rollout"
PY
rules="$(realpath "${2:?reviewed expected Firestore rules}")"
src="$(cd "${3:?UID patch directory}" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/stage"
for f in role-accounts.js bootstrap.js employee.js app.js academic.js; do
  cp "$root/$f" "$tmp/stage/$f"
done
cp "$rules" "$tmp/prior.rules"
cd "$tmp"
python "$src/apply-employee-rules.py" prior.rules e.rules
python "$src/apply-role-transition-rules.py" e.rules transition.rules
python "$src/apply-employee-recycle-rules.py" transition.rules recycle.rules
for patch in employee-login role-transition employee-incarnation employee-recycle retired-role-allocation recycle-allocation employee-role-ui recycle-ui employee-settings employee-intake-navigation fee-marker; do
  python "$src/apply-$patch.py" stage
done
python "$src/apply-family-shared-login.py" stage/role-accounts.js recycle.rules shared
python "$src/apply-owner-reset-links.py" shared/role-accounts.js role-with-links.js
cp role-with-links.js stage/role-accounts.js
python "$src/apply-visitor-incarnation.py" stage/employee.js shared/firestore.rules visitor
cp visitor/employee.js stage/employee.js
python "$src/apply-family-incarnation.py" stage/academic.js stage/role-accounts.js visitor/firestore.rules family
cp family/academic.js stage/academic.js
python "$src/apply-family-projection-fence.py" family/role-accounts.js role-with-family-fence.js
cp role-with-family-fence.js stage/role-accounts.js
python "$src/apply-manual-employee-number.py" stage/bootstrap.js stage/employee.js family/firestore.rules manual
python "$src/apply-reusable-uid-fence.py" manual/firestore.rules fenced.rules
cp manual/bootstrap.js stage/bootstrap.js
python "$src/apply-visitor-slot-lifecycle.py" fenced.rules visitor-reuse.rules
python "$src/apply-visitor-slot-ui.py" manual/employee.js visitor-reuse.rules "$src/reusable-slot-password-reset.cjs" "$src/visitor-slot-lifecycle.cjs" visitor-ui
python "$src/apply-role-recovery-enrollment.py" stage/role-accounts.js visitor-ui/firestore.rules role-recovery
python "$src/apply-role-slot-reset-rules.py" role-recovery/firestore.rules reset.rules
python "$src/apply-role-slot-password-reset.py" role-recovery/role-accounts.js "$src/reusable-slot-password-reset.cjs" "$src/role-slot-password-reset.cjs" roles-with-reset.js
python "$src/apply-workspace-employee-incarnation.py" visitor-ui/employee.js roles-with-reset.js workspace
python "$src/apply-family-message-incarnation.py" workspace/role-accounts.js reset.rules family-message
python "$src/apply-projection-identity-keys.py" family-message/role-accounts.js family-message/firestore.rules projection
python "$src/apply-family-profile-diary-keys.py" projection/role-accounts.js projection/firestore.rules final
cp workspace/employee.js stage/employee.js
python "$releaseDir/apply-full-employee-agreement.py" stage/employee.js
python "$releaseDir/apply-employee-designation-fix.py" stage
python "$releaseDir/apply-worker-conversion.py" stage
python "$releaseDir/apply-inline-employee-designation.py" stage
cp final/role-accounts.js stage/role-accounts.js
python "$releaseDir/apply-pending-worker-designation.py" stage
# Preserve the immutable prior rules file for exact transition comparison.
cp prior.rules "${rules}.pre-universal"
for f in app.js bootstrap.js employee.js role-accounts.js academic.js; do node --check "stage/$f"; done
node "$src/fee-autosave-marker-test.cjs" stage
node "$releaseDir/test-master-legacy-test-cleanup.cjs" "$root/developer-release.js"
for f in app.js bootstrap.js employee.js role-accounts.js academic.js; do cp "stage/$f" "$root/$f"; done
cp final/firestore.rules "$rules"

# Date-based Parent Leave, children and fee consistency. Test the final generated asset.
node - "$root/academic.js" <<'PARENT_LEAVE_JS'
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const path=process.argv[2];let s=fs.readFileSync(path,'utf8');
function replace(old,next){assert.equal(s.split(old).length,2,'Expected exactly one anchor: '+old.slice(0,180));s=s.replace(old,()=>next)}
/* Parent profile: a dated family withdrawal, with no deletion of admissions or fees. */
const familyLeaveUpgrade=String.raw`
function familyLeaveDateAt(x,a){
 const date=registry.parents[a]?.familyLeavingDate||x?.familyAccounts?.[a]?.familyLeavingDate;
 return x&&validISO(date||'')&&date<=x.end?date:'';
}
function familyLeaveCanEdit(x,a){
 return !!(x?.familyAccounts?.[a]&&registry.parents[a]&&WORKSPACE==='owner'&&BOOT.cloud&&editor(6)&&(writable(6,x)||(x.status==='Closed'&&x.end<today()&&transferAuthorized())));
}
function familyLeaveControl(x,a){
 const m=membership(x,'parent',a),date=familyLeaveDateAt(x,a);
 if(!m)return '';
 if(date)return '<section class="panel" role="status"><label><input type="checkbox" checked disabled> Parents Leave</label><p>Leave Date: <strong>'+esc(date)+'</strong> · No new monthly fees from this month.</p></section>';
 if(!familyLeaveCanEdit(x,a))return '';
 const min=[x.start,m.r.admissionDate||registry.parents[a].admissionDate||x.start].sort().at(-1),max=x.end<today()?x.end:today();
 if(min>max)return '';
 return '<section class="ad-block account" data-family-leave-panel data-account="'+esc(a)+'" data-session="'+esc(x.id)+'" style="margin-bottom:10px"><div class="ad-grid"><label>Leave Date<input type="date" data-family-leave-date aria-label="Parents Leave Date" min="'+esc(min)+'" max="'+esc(max)+'" value="'+esc(m.r.leavingDate||'')+'"></label><label style="display:flex;align-items:center;gap:8px;align-self:end;min-height:40px"><input type="checkbox" data-family-leave-confirm aria-label="Parents Leave" '+(validISO(m.r.leavingDate||'')&&m.r.leavingDate>=min&&m.r.leavingDate<=max?'':'disabled')+'> <strong>Parents Leave</strong></label></div><small>Choose the date first, then tick Parents Leave. Linked children will leave together. Existing payments and balances remain.</small><div class="error" data-family-leave-error role="alert"></div></section>';
}
function familyLeavePlan(sessions,sourceId,a,date){
 const source=sessions.find(q=>q.id===sourceId),master=registry.parents[a],parent=source?.familyAccounts?.[a];
 if(!parent||!master)throw Error('Parent account not found in this session.');
 if(!validISO(date)||date<source.start||date>source.end||date>today()||date<(parent.admissionDate||master.admissionDate||source.start))throw Error('Choose a valid Leave Date in this session, on or after admission.');
 if(master.familyLeavingDate)throw Error('Family Leave is already recorded. Refresh the profile.');
 const affected=sessions.filter(q=>q.end>=date),childIds=new Set();
 for(const q of sessions.filter(q=>q.start<=date))for(const e of Object.values(q.familyEnrollments||{}))if(e.account===a&&(!e.admissionDate||e.admissionDate<=date))childIds.add(e.ad);
 for(const q of affected){
  const p=q.familyAccounts?.[a];
  if(p&&validISO(p.admissionDate||'')&&p.admissionDate>date)throw Error('A later parent admission conflicts with this Leave Date.');
  for(const e of Object.values(q.familyEnrollments||{})){
   if(e.account!==a)continue;
   const d=e.admissionDate||registry.students[e.ad]?.admissionDate;
   if(validISO(d||'')&&d>date)throw Error(e.ad+' was admitted after this Leave Date. Correct the session/date before leaving the family.');
   childIds.add(e.ad);
  }
 }
 // A student already withdrawn earlier is not reactivated or given extra fee months.
 const leaveStudent=e=>{
  const earlier=e.status==='Leave'&&validISO(e.leavingDate||'')&&e.leavingDate<date;
  const by=earlier?e.leavingDate:date;
  return {...e,status:'Leave',leavingDate:by,reactivationDate:'',familyLeavingDate:date,...(e.reactivationDate?{familyLeavePreviousReactivationDate:e.reactivationDate}:{})};
 };
 const next=sessions.map(q=>{
  if(q.end<date)return q;
  const p=q.familyAccounts?.[a],members=Object.values(q.familyEnrollments||{}).filter(e=>e.account===a);
  if(!p&&!members.length)return q;
  const accounts={...q.familyAccounts},enrollments={...q.familyEnrollments};
  if(p)accounts[a]={...p,status:'Leave',leavingDate:date,familyLeavingDate:date};
  for(const e of members)enrollments[e.ad]=leaveStudent(e);
  return {...q,familyAccounts:accounts,familyEnrollments:enrollments};
 });
 // Registry marker prevents a later transfer/backfill from restoring this family.
 return {next,master:{...master,familyLeavingDate:date,familyLeaveSessionId:sourceId},count:childIds.size};
}
let familyLeaveSaving=false;
async function familyLeaveSubmit(panel,checkbox){
 const a=panel.dataset.account,session=panel.dataset.session,date=panel.querySelector('[data-family-leave-date]').value,error=panel.querySelector('[data-family-leave-error]');
 if(familyLeaveSaving||admissionPersonSaving||ledgerSaving||ledgerPending||transferBusy){checkbox.checked=false;error.textContent='Another save is pending. Please wait.';return;}
 const x=current();if(x?.id!==session||!familyLeaveCanEdit(x,a)){checkbox.checked=false;error.textContent='Profile changed or is read-only. Reopen it.';return;}
 try{familyLeavePlan(A.sessions,session,a,date);}catch(e){checkbox.checked=false;error.textContent=e.message;return;}
 if(!confirm('Mark '+a+' and all linked children Leave from '+date+'? New monthly fees stop from this month. Existing payment records are retained.')){checkbox.checked=false;return;}
 familyLeaveSaving=true;admissionPersonSaving=true;checkbox.disabled=true;panel.querySelector('[data-family-leave-date]').disabled=true;error.textContent='Saving family Leave…';
 let queued=false;
 try{
  await BOOT.flush();
  if(current()?.id!==session||!familyLeaveCanEdit(current(),a))throw Error('Session or permissions changed.');
  const plan=familyLeavePlan(A.sessions,session,a,date),before=A.sessions,old=registry.parents[a];
  A.sessions=plan.next;registry.parents[a]=plan.master;
  try{if(!sync())throw Error('Leave could not be queued. No changes saved.');queued=true;}catch(e){A.sessions=before;registry.parents[a]=old;throw e;}
  await BOOT.flush();
  admissionEdit=null;admissionPersonEdit=null;admissionProfile=null;admissionFamily=a;admissionLeaveTab='parent';admissionQuery=a;admissionFilter='';group=1;tab=10;academicContentOpen=true;render();toast('✓ Parents Leave saved · '+a+' · '+date+' · '+plan.count+' students');
 }catch(e){
  error.textContent=queued?'Leave is queued but cloud confirmation failed. Do not submit again; retry cloud save. '+e.message:e.message;
  if(!queued){checkbox.checked=false;checkbox.disabled=false;panel.querySelector('[data-family-leave-date]').disabled=false;}
 }finally{familyLeaveSaving=false;admissionPersonSaving=false;}
}
function familyLeaveDateInput(e){
 const input=e.target;if(!input?.matches?.('[data-family-leave-date]'))return;
 const panel=input.closest('[data-family-leave-panel]'),box=panel?.querySelector('[data-family-leave-confirm]');
 if(box&&!familyLeaveSaving){box.checked=false;box.disabled=!input.value||!input.validity.valid;panel.querySelector('[data-family-leave-error]').textContent='';}
}
document.addEventListener('input',familyLeaveDateInput,true);
document.addEventListener('change',e=>{
 familyLeaveDateInput(e);
 const input=e.target;if(!input?.matches?.('[data-family-leave-confirm]')||!input.checked)return;
 const panel=input.closest('[data-family-leave-panel]');if(!panel)return;e.stopImmediatePropagation();void familyLeaveSubmit(panel,input);
},true);
// Preserve older, explicit session records; surface the actual leave date in later sessions
// even if the family was never transferred into that session.
function familyLeaveMembership(s,kind,id,key){
 const a=kind==='parent'?id:registry.students[id]?.account,date=familyLeaveDateAt(s,a);
 if(!date)return null;
 const prior=A.sessions.filter(q=>q.start<=s.end&&q[key]?.[id]).sort((a,b)=>b.start.localeCompare(a.start)).find(q=>q[key][id].admissionDate<=date||!q[key][id].admissionDate);
 if(!prior)return null;
 const r=prior[key][id],leavingDate=r.status==='Leave'&&validISO(r.leavingDate||'')&&r.leavingDate<date?r.leavingDate:date;
 return {s:prior,r:{...r,status:'Leave',leavingDate,reactivationDate:''},status:'LEAVE — BLOCKED'};
}
`;
replace('function membership(s,kind,id){',familyLeaveUpgrade+'\nfunction membership(s,kind,id){');
replace("r=s[key]?.[id];if(r)return {s,r,status:r.status==='Leave'?'LEAVE — BLOCKED':'ACTIVE'};","r=s[key]?.[id];if(r)return {s,r,status:r.status==='Leave'?'LEAVE — BLOCKED':'ACTIVE'};const familyLeft=familyLeaveMembership(s,kind,id,key);if(familyLeft)return familyLeft;");
replace("<h3>Parent Account</h3><div class=\"ad-grid\">'+af('account','Account Number','text',a,'readonly')","<h3>Parent Account</h3>'+familyLeaveControl(x,a)+'<div class=\"ad-grid\">'+af('account','Account Number','text',a,'readonly')");
replace("afselect('parentStatus','Parent Account Status',['Active','Leave'],m.status||'Active')","af('parentStatus','Parent Account Status','text',m.status||'Active','readonly')");
replace("+profileTools(p.number,'family','')","+familyLeaveControl(x,p.number)+profileTools(p.number,'family','')");
replace("+profileTools(a,kind,id)+", "+(kind==='student'?'':familyLeaveControl(x,a))+profileTools(a,kind,id)+");
replace("['Account',account],['Admission Date',m.r.admissionDate||p.admissionDate]", "['Account',account],['Status',m.status],['Leave Date',m.r.leavingDate],['Admission Date',m.r.admissionDate||p.admissionDate]");
replace("if(!['Active','Leave'].includes(status))throw Error('Choose valid parent status.');","if(status!==(m.status||'Active'))throw Error('Use the dated Parents Leave checkbox to change family status.');");
replace("if(!m||!master||!validISO(date)||date>x.end||date>today())throw Error('Enter a valid parent Admission Date on or before session end.');","if(!m||!master||!validISO(date)||date>x.end||date>today())throw Error('Enter a valid parent Admission Date on or before session end.');if(master.familyLeavingDate&&date>master.familyLeavingDate)throw Error('Admission Date cannot follow Family Leave.');");
replace("if(k==='ad-add-child'){need(6,x);let f=b.closest('form');","if(k==='ad-add-child'){need(6,x);let f=b.closest('form');if(familyLeaveDateAt(x,f.dataset.editAccount))throw Error('This family has left school.');");
replace("if(newOnly&&old)continue;let id=", "if(newOnly&&old)continue;if(edit&&familyLeaveDateAt(x,account)&&!old)throw Error('This family has left school.');let id=");
replace("let leavingDate=v('leave_'+i),reactivationDate=v('reactivate_'+i);for(let dt", "let leavingDate=v('leave_'+i),reactivationDate=v('reactivate_'+i);if(familyLeaveDateAt(x,a)&&(status!=='Leave'||leavingDate!==oldE.leavingDate||reactivationDate))throw Error('Family Leave is locked; update the family record first.');for(let dt");
replace("const t=clone(target);t.familyAccounts??={};", "if(familyLeaveDateAt(target,no))throw Error('Family has left school; cannot transfer to this session.');\n const t=clone(target);t.familyAccounts??={};");
replace("const complete=(!!done||!!leave)&&!eligible.length;", "const familyLeave=familyLeaveDateAt(t,no);if(familyLeave)return '<article class=\"panel\"><strong>'+esc(no)+' · '+esc(p.father?.name||p.name||'Parent')+'</strong><p>Leave recorded · '+esc(familyLeave)+'</p></article>';\n const complete=(!!done||!!leave)&&!eligible.length;");
replace("if(!validISO(d)||d>s.end||s.familyAccounts?.[p.number]||s.transferLeaves?.parents?.[p.number])continue;", "if(!validISO(d)||d>s.end||familyLeaveDateAt(s,p.number)||s.familyAccounts?.[p.number]||s.transferLeaves?.parents?.[p.number])continue;");
replace("if(t.familyEnrollments?.[p.ad]||!t.familyAccounts?.[p.account]||!validISO(d)||d>s.end||s.transferLeaves?.students?.[p.ad]||s.transferLeaves?.parents?.[p.account])continue;", "if(t.familyEnrollments?.[p.ad]||!t.familyAccounts?.[p.account]||!validISO(d)||d>s.end||familyLeaveDateAt(s,p.account)||s.transferLeaves?.students?.[p.ad]||s.transferLeaves?.parents?.[p.account])continue;");
// The existing ledger already stops automatically scheduled dues in the Leave month.
replace("const series=advanceLedgerMonths(x),schedule={admissionDuesByStudent:dues,", "const series=advanceLedgerMonths(x),schedule={familyLeavingDate:familyLeaveDateAt(x,account),admissionDuesByStudent:dues,");
replace("const aggregationSignature = String(feeSchedule?.aggregationSignature || '').trim();", "const aggregationSignature = String(feeSchedule?.aggregationSignature || '').trim();\n  const familyLeaveMonth=String(feeSchedule?.familyLeavingDate||'').slice(0,7);");
replace("const monthIsActiveForStudent = (student, month) => {", "const monthIsActiveForStudent = (student, month) => {\n    if(familyLeaveMonth&&String(month.key)>=familyLeaveMonth)return false;");
replace("if(!kids.length&&!parent.transferDebtOnly)return {kids,months:[],opening};","if(!kids.length&&!parent.transferDebtOnly&&!familyLeaveDateAt(x,account))return {kids,months:[],opening};");
replace("const manualDueFields = !aggregationChanged && saved?._manualDueFields", "const preserveFamilyHistory=!!familyLeaveMonth&&month.key<familyLeaveMonth;\n    const manualDueFields = (!aggregationChanged||preserveFamilyHistory) && saved?._manualDueFields");
replace("      const expectedAmount = feeLedgerAmount(expectedValue);", "      const expectedAmount = feeLedgerAmount(expectedValue);\n      if(preserveFamilyHistory)return savedAmount;\n      if(familyLeaveMonth&&month.key>=familyLeaveMonth)return 0;");
replace("const firstMonthOneTimeActive = Object.values(oneTime).some(v=>v>0);", "const firstMonthOneTimeActive = Object.values(oneTime).some(v=>v>0)&&!(familyLeaveMonth&&month.key<familyLeaveMonth&&Object.prototype.hasOwnProperty.call(saved,'total'));");
// Preserve all manually recorded charges, payments and historic fee references. The fee card
// monthly amount is zero for a family whose scheduled fee connection ended.
replace("monthly=Object.values(q.dues||{}).reduce((sum,a)=>sum+Number(a.monthlyFee||0),0);","monthly=familyLeaveDateAt(x,p.number)?0:Object.values(q.dues||{}).reduce((sum,a)=>sum+Number(a.monthlyFee||0),0);");
replace("<small>Children: <b>'+q.kids.length+'</b></small>", "<small>Children: <b>'+q.kids.length+'</b></small>'+(familyLeaveDateAt(x,p.number)?'<small><strong>Leave · '+esc(familyLeaveDateAt(x,p.number))+'</strong></small>':'')+'");
new vm.Script(s,{filename:path});fs.writeFileSync(path,s);
console.log('PASS: dated parent-profile Leave, inherited children status, protected session transfers and dated fee cut-off');
const leaveTestCode=s.slice(s.indexOf('function familyLeaveDateAt('),s.indexOf('function membership(s,kind,id){'));
const memberCode=s.match(/^function membership\(s,kind,id\)\{[^\n]+/m)[0];
const transferCode=s.slice(s.indexOf('function historicalTransferPair('),s.indexOf('function historicalSessionEligible('));
const ledgerCode=s.split('/* BEGIN TOSS FEE LEDGER CALCULATOR */')[1].split('/* END TOSS FEE LEDGER CALCULATOR */')[0];
const ctx=vm.createContext({assert,console,process});
vm.runInContext(`
const registry={parents:{AC1:{number:'AC1',admissionDate:'2012-01-01'},AC2:{number:'AC2',admissionDate:'2012-01-01'}},students:{ST1:{ad:'ST1',account:'AC1',admissionDate:'2012-01-01'},ST2:{ad:'ST2',account:'AC1',admissionDate:'2012-01-01'},ST3:{ad:'ST3',account:'AC1',admissionDate:'2015-01-01'},ST4:{ad:'ST4',account:'AC2',admissionDate:'2012-01-01'}}};
const validISO=d=>typeof d==='string'&&/^\\d{4}-\\d{2}-\\d{2}$/.test(d)&&new Date(d+'T12:00Z').toISOString().slice(0,10)===d;
const today=()=> '2026-12-16',clone=o=>JSON.parse(JSON.stringify(o)),document={addEventListener(){}},esc=String,WORKSPACE='owner',BOOT={cloud:true,flush:async()=>{}},editor=()=>true,writable=()=>true,transferAuthorized=()=>true;
let allowEdit=true;const current=()=>A.sessions.find(s=>s.id==='2019');
const s=(y,empty=false)=>({id:String(y),name:String(y),start:y+'-01-01',end:y+'-12-31',status:'Historical',classes:[],familyAccounts:empty?{}:{AC1:{number:'AC1',admissionDate:'2012-01-01',status:'Active',previousBalanceCents:7500,feeLedgerPayments:[{id:'keep'}],feeLedgerMonths:{'2019-01':{tuitionFee:110000,tuitionFeePaid:110000,total:110000}}},AC2:{number:'AC2',status:'Active'}},familyEnrollments:empty?{}:{ST1:{ad:'ST1',account:'AC1',admissionDate:'2012-01-01',status:'Active',feeReferences:{monthlyFee:60000}},ST2:{ad:'ST2',account:'AC1',admissionDate:'2012-01-01',status:'Leave',leavingDate:'2019-02-01',feeReferences:{monthlyFee:50000}},ST3:{ad:'ST3',account:'AC1',admissionDate:'2015-01-01',status:'Active',reactivationDate:'2019-05-01',feeReferences:{monthlyFee:60000}},ST4:{ad:'ST4',account:'AC2',status:'Active'}},rollSequences:{}});
const A={sessions:[s(2018),s(2019),s(2020),s(2021,true)]};const before=JSON.stringify(A.sessions),oldMaster=registry.parents.AC1;
let admissionPersonSaving=false,ledgerSaving=false,ledgerPending=null,transferBusy=false;
let admissionEdit,admissionPersonEdit,admissionProfile,admissionFamily,admissionLeaveTab,admissionQuery,admissionFilter,group,tab,academicContentOpen;
let syncOK=true,rendered=0;const sync=()=>syncOK,render=()=>rendered++,toast=()=>{},confirm=()=>true;
`+leaveTestCode+'\n'+memberCode+'\n'+transferCode+'\n'+ledgerCode+`
(async()=>{
 assert.throws(()=>familyLeavePlan(A.sessions,'2019','AC1','2018-12-01'),/valid Leave Date/);
 assert.throws(()=>familyLeavePlan(A.sessions,'2019','AC1','2019-02-30'),/valid Leave Date/);
 const plan=familyLeavePlan(A.sessions,'2019','AC1','2019-03-01');
 assert.equal(JSON.stringify(A.sessions),before);assert.equal(plan.count,3);
 assert.equal(plan.next[0],A.sessions[0]);assert.equal(plan.next[3],A.sessions[3]);
 assert.equal(plan.next[1].familyAccounts.AC1.status,'Leave');assert.equal(plan.next[1].familyAccounts.AC1.leavingDate,'2019-03-01');
 assert.equal(plan.next[1].familyEnrollments.ST1.leavingDate,'2019-03-01');
 assert.equal(plan.next[1].familyEnrollments.ST2.leavingDate,'2019-02-01');
 assert.equal(plan.next[1].familyEnrollments.ST3.reactivationDate,'');
 assert.equal(plan.next[1].familyEnrollments.ST3.familyLeavePreviousReactivationDate,'2019-05-01');
 assert.equal(plan.next[2].familyAccounts.AC1.status,'Leave');
 assert.equal(plan.next[2].familyEnrollments.ST1.status,'Leave');
 assert.equal(plan.next[1].familyAccounts.AC2,A.sessions[1].familyAccounts.AC2);
 assert.equal(plan.next[1].familyEnrollments.ST4,A.sessions[1].familyEnrollments.ST4);
 assert.equal(plan.next[1].familyAccounts.AC1.feeLedgerMonths,A.sessions[1].familyAccounts.AC1.feeLedgerMonths);
 assert.equal(plan.next[1].familyAccounts.AC1.feeLedgerPayments,A.sessions[1].familyAccounts.AC1.feeLedgerPayments);
 assert.equal(plan.next[1].familyAccounts.AC1.previousBalanceCents,7500);
 const input={value:'2019-03-01',disabled:false},checkbox={checked:true,disabled:false},error={textContent:''},panel={dataset:{account:'AC1',session:'2019'},querySelector(s){return s.includes('error')?error:input}};
 assert.match(familyLeaveControl(current(),'AC1'),/data-family-leave-confirm[^>]*disabled/);
 syncOK=false; await familyLeaveSubmit(panel,checkbox);
 assert.equal(JSON.stringify(A.sessions),before);assert.equal(registry.parents.AC1,oldMaster);assert.equal(checkbox.checked,false);
 syncOK=true;checkbox.checked=true;await familyLeaveSubmit(panel,checkbox);
 assert.equal(rendered,1);assert.equal(tab,10);assert.equal(registry.parents.AC1.familyLeavingDate,'2019-03-01');
 assert.equal(membership(A.sessions[3],'parent','AC1').status,'LEAVE — BLOCKED');
 assert.equal(membership(A.sessions[3],'student','ST1').r.leavingDate,'2019-03-01');
 assert.equal(membership(A.sessions[0],'parent','AC1').status,'ACTIVE');
 assert.match(familyLeaveControl(current(),'AC1'),/checked disabled/);
 assert.throws(()=>familyLeavePlan(A.sessions,'2019','AC1','2019-03-01'),/already recorded/);
 const future={...A.sessions[3],end:'2021-12-31'};
 // Date guard runs before a later transfer can create a new active family.
 assert.throws(()=>transferBuild(A.sessions[0],future,'AC1',{has:()=>true}),/Family has left school/);
 registry.parents.AC1.familyLeavingDate='';registry.parents.AC1.familyLeaveSessionId='';
 const bad=clone(A.sessions);bad[2].familyEnrollments.ST3.admissionDate='2020-01-01';assert.throws(()=>familyLeavePlan(bad,'2019','AC1','2019-03-01'),/admitted after/);
 registry.parents.AC1.familyLeavingDate='2019-03-01';
 const months=['01','02','03','04'].map((m,i)=>({key:'2019-'+m,label:m,order:i+1,startDate:'2019-'+m+'-01',endDate:'2019-'+m+'-28'}));
 const dues={ST1:{admissionDate:'2012-01-01',status:'Leave',leavingDate:'2019-03-01',monthlyFee:60000},ST2:{admissionDate:'2012-01-01',status:'Leave',leavingDate:'2019-02-01',monthlyFee:50000},ST3:{admissionDate:'2015-01-01',status:'Active',monthlyFee:60000}};
 const saved={'2019-01':{tuitionFee:145000,tuitionFeePaid:100000,total:145000,discount:10000},'2019-03':{tuitionFee:120000,tuitionFeePaid:10000,total:120000}};
 const rows=recalculateFeeLedgerMonths(months,saved,0,7500,{admissionDuesByStudent:dues,familyLeavingDate:'2019-03-01',aggregationSignature:'family left'});
 assert.equal(rows['2019-01'].tuitionFee,145000);assert.equal(rows['2019-01'].tuitionFeePaid,100000);assert.equal(rows['2019-01'].discount,10000);
 assert.equal(rows['2019-02'].tuitionFee,120000);
 assert.equal(rows['2019-03'].tuitionFee,0);assert.equal(rows['2019-03'].tuitionFeePaid,10000);
 assert.equal(rows['2019-04'].tuitionFee,0);assert.notEqual(rows['2019-04'].previousDue,0);
 console.log('PASS: three-child leave, prior-year immutability, earlier individual withdrawal, future-session blocking, failed-save rollback, saved fees/payments and arrears preserved, monthly dues cut off.');
})().catch(e=>{console.error(e);process.exitCode=1});
`,ctx);
PARENT_LEAVE_JS
# Master-only monthly report and navigation, validated on the generated assets.
python3 "$releaseDir/advance-student-monthly-build.py" "$root"
node --check "$root/academic.js"
node --check "$root/role-accounts.js"
node "$releaseDir/test-student-monthly.cjs" "$root"
# Run the exact generated EMP form against a synthetic browser workspace before deployment.
npm install --prefix "$tmp/agreement-test" --no-save --package-lock=false playwright@1.51.1
NODE_PATH="$tmp/agreement-test/node_modules" node "$releaseDir/test-neutral-full-agreement.cjs" "$root"
NODE_PATH="$tmp/agreement-test/node_modules" node "$releaseDir/test-student-monthly-mobile.cjs" "$root"
TOSS_MANUAL_BOOTSTRAP="$root/bootstrap.js" node --test "$src/manual-employee-number.test.cjs"
# Reuse the passed synthetic authorization suite on the actual final build.
cd "$src"
npm install --no-save --package-lock=false firebase@12.9.0 @firebase/rules-unit-testing@5.0.0
export TOSS_ROLE_RECOVERY_SOURCE="$root/role-accounts.js"
export TOSS_ROLE_RECOVERY_RULES="$rules" TOSS_WORKSPACE_KEY_TEST=1
export TOSS_VISITOR_REUSE_RULES="$rules" TOSS_FAMILY_MESSAGE_RULES="$rules" TOSS_PROFILE_DIARY_RULES="$rules"
npx --yes firebase-tools@14.27.0 emulators:exec --only auth,firestore --project demo-spark-alias-test --config firebase.emulator.json 'node --test --test-concurrency=1 role-slot-password-reset.emulator.cjs visitor-slot-lifecycle.emulator.cjs projection-identity-keys.rules.test.cjs family-profile-diary-keys.rules.test.cjs'
printf '%s\n' 'Prepared UID integration assets; no deployment performed.'
