// Production UI integration for a non-destructive preview; execute is fail-closed.
(function(){
 'use strict';
 const allowed=()=>WORKSPACE==='owner'&&BOOT.cloud&&typeof advanceSchoolOwnerAuthority==='function'&&advanceSchoolOwnerAuthority();
 const E=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 async function open(){
  if(!allowed()||!(await window.AdvanceRefreshOwnerAuthority?.()))throw Error('Verified Owner authority required.');
  showDialog('Permanent Record Delete · Preview','<div id="advance-record-delete-preview"></div>',true);
  const host=document.getElementById('advance-record-delete-preview');
  host.append(E('p','Read-only preview. Search an exact AC, ST, A, T, EMP, E, TV, PV or AV number. No record will be deleted.'));
  const input=E('input');input.placeholder='e.g. AC5 / ST2 / A3';input.setAttribute('aria-label','Record number');input.autocomplete='off';host.append(input);
  const b=E('button','Preview record');b.type='button';b.className='primary';host.append(b);
  const status=E('div');status.setAttribute('role','status');host.append(status);
  b.onclick=async()=>{
   b.disabled=true;status.replaceChildren(E('p','Checking school workspace…'));
   try{
    if(!allowed()||!(await window.AdvanceRefreshOwnerAuthority?.()))throw Error('Verified Owner authority required.');
    await BOOT.flush();
    if(!window.AdvanceWorkspaceBackup?.capture)throw Error('Saved workspace verification unavailable.');
    const saved=await window.AdvanceWorkspaceBackup.capture();
    const id=window.AdvancePermanentRecordInventory.normalize(input.value);
    const f=await window.AdvanceFirebase.employeeContext(),db=f.db.getFirestore(f.authentication.app);
    let staff={};
    try{const snap=await f.db.getDocFromServer(f.db.doc(db,'advanceStaffRegistry','identity'));staff=snap.data()?.ids||{}}catch(e){if(/^EMP/.test(id))throw Error('Cannot verify employee identity registry. Retry.');}
    const p=window.AdvancePermanentRecordInventory.inventory(JSON.parse(saved.snapshot),id,staff);
    const cloudChecks=[];
    for(const loginId of p.authIds){
     const visitor=/^(tv|pv|av)/.test(loginId),collections=visitor?['advanceVisitorProfiles','advanceVisitorLogins']:['advanceSparkAccounts','advanceSparkRoutes'];
     for(const collection of collections){
      try{const snap=await f.db.getDocFromServer(f.db.doc(db,collection,loginId));cloudChecks.push(collection+' / '+loginId+': '+(snap.exists()?'Found':'Not found'))}
      catch(e){cloudChecks.push(collection+' / '+loginId+': Not verified (access or connection)')}
     }
    }
    status.replaceChildren(E('h3',p.id+' · '+p.category),E('p',p.names.join(' · ')||'No name in workspace'),E('p','Related identifiers: '+p.linkedIds.join(', ')),E('p','Sessions: '+(p.affected.map(x=>x.label).join(', ')||'None found in loaded workspace')),E('p','Exact reference locations: '+p.occurrences.length),E('p','School project: '+saved.projectId+' · saved revision '+saved.revision));
    const checks=E('details');checks.append(E('summary','Firebase account / login route checks'));for(const line of cloudChecks)checks.append(E('p',line));status.append(checks);
    const heading=E('details');heading.append(E('summary','Review matching record paths'));
    const list=E('ul');for(const hit of p.occurrences.slice(0,200))list.append(E('li',hit.path.join(' / ')));heading.append(list);status.append(heading);
    for(const note of p.blockers)status.append(E('p',note));
    status.append(E('p','Firebase Authentication, separate cloud collections and old workspace chunks have not been fully verified. No IDs are released. Permanent deletion is unavailable until the server-side cleanup and safety checks are deployed.'));
   }catch(e){status.replaceChildren(E('p',e.message||'Preview failed. No data changed.'))}finally{b.disabled=false}
  };
 }
 window.AdvancePermanentRecordPanel=function(){
  return allowed()?'<details class="panel" id="owner-permanent-record-delete"><summary style="font-weight:800;color:#a52030">Permanent Record Delete — Preview</summary><p>Review a family, student, staff or visitor across all sessions before permanent deletion.</p><button type="button" data-permanent-record-preview>Find Record</button></details>':'';
 };
 document.addEventListener('click',e=>{
  if(e.target.closest?.('[data-permanent-record-preview]'))void open().catch(e=>toast(e.message||'Preview unavailable'));
 });
})();
