/* Project-scoped Owner-only panel. A server API must be explicitly configured.
 * Without it the panel stays disabled, with zero network calls. */
(()=>{
'use strict';
const PROJECT='__TOSS_BOUND_PROJECT__';
const SCHOOL='__TOSS_BOUND_SCHOOL__';
const roles=['Admin','Teacher','Employee','Worker','Parent','Student','Visitor','Visitor Parent','Visitor Teacher'];
window.AdvancePermanentUserPanel=()=>{
 if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud)return '';
 return '<details class="panel" id="owner-permanent-user-pilot"><summary style="font-weight:800;color:#a52030">Permanent User Management — '+SCHOOL+' pilot</summary>'+
 '<p>All academic years. A serial is released only after the cloud backend verifies that the previous identity and its data are gone.</p>'+
 '<form data-permanent-user-form class="form"><label>User category<select name="role">'+roles.map(r=>'<option>'+r+'</option>').join('')+'</select></label>'+
 '<label>Exact ID<input name="id" required maxlength="16" placeholder="AC1, ST1, A1, T1, EMP2, E1, PV1, TV1" autocomplete="off"></label>'+
 '<label class="inline"><input name="cascade" type="checkbox"> For Parent only: explicitly include all linked children</label>'+
 '<button type="submit">Check deletion preview</button> <button type="button" data-pilot-receipt>Check last deletion status</button><p role="status" data-pilot-status>Preview only. The automatic server may take 15 minutes or longer. Permanent deletion is not enabled.</p>'+
 '<div data-pilot-preview></div></form></details>';
};
document.addEventListener('click',async event=>{
 const button=event.target.closest?.('[data-pilot-receipt]');if(!button)return;
 const form=button.closest('[data-permanent-user-form]'),status=form?.querySelector('[data-pilot-status]');if(!status)return;
 event.preventDefault();event.stopImmediatePropagation();button.disabled=true;
 try{
  const r=await window.AdvancePermanentDeletePilotApi.checkReceipt();
  status.textContent=r.status==='verified-deleted'?'Verified deletion completed. Reload before adding another user.':r.status==='queued'?'Queued; no serial released until verification.':r.status==='execution-unverified'?'Deletion not independently verified. Serial remains reserved.':'No pending receipt in this browser session.';
 }catch(e){status.textContent=e.message||'Receipt unavailable.';}finally{button.disabled=false}
},true);
document.addEventListener('submit',async event=>{
 const form=event.target;
 if(!form.matches('[data-permanent-user-form]'))return;
 event.preventDefault();event.stopImmediatePropagation();
 const status=form.querySelector('[data-pilot-status]'),panel=form.querySelector('[data-pilot-preview]'),submit=form.querySelector('button[type=submit]');
 panel.replaceChildren();submit.disabled=true;
 try{
  if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud)throw Error('Actual Owner login required.');
  const ctx=await window.AdvanceFirebase.employeeContext();
  if(ctx.config.projectId!==PROJECT||ctx.authentication.currentUser?.uid!==ctx.ownerUid)throw Error('Actual project Owner only.');
  const api=window.AdvancePermanentDeletePilotApi;
  if(!api?.inspect)throw Error('School-local backend not connected. No data changed.');
  const fd=new FormData(form),request={projectId:PROJECT,role:String(fd.get('role')),id:String(fd.get('id')).trim().toUpperCase(),cascadeChildren:fd.has('cascade')};
  const token=await ctx.authentication.currentUser.getIdToken();
  const result=await api.inspect(request,token);
  if(result.projectId!==PROJECT||result.id!==request.id||result.role!==request.role)throw Error('Incorrect server response.');
  status.textContent='Preview only — no data deleted.';
  const info=document.createElement('p');info.textContent='Affected sessions: '+result.affectedSessions+' · linked children: '+result.childCount+' · serials: '+result.serials.join(', ');panel.append(info);
  if(result.blockers.length){const p=document.createElement('p');p.textContent='Blocked: '+result.blockers.join('; ');panel.append(p);return;}
  if(!result.executionEnabled||!api.execute)return;
  const confirm=document.createElement('input');confirm.placeholder='Type DELETE '+request.id;confirm.autocomplete='off';
  const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent='Permanently Delete';remove.disabled=true;
  confirm.oninput=()=>{remove.disabled=confirm.value!=='DELETE '+request.id};
  remove.onclick=async()=>{
   if(confirm.value!=='DELETE '+request.id)return;
   // Selection changes invalidate the preview. The backend also verifies a
   // fresh revision, immutable target identity, inventory and Owner token.
   const latest=new FormData(form);
   if(String(latest.get('id')).trim().toUpperCase()!==request.id||latest.get('role')!==request.role||latest.has('cascade')!==request.cascadeChildren){status.textContent='Selection changed. Check the preview again.';panel.replaceChildren();return;}
   remove.disabled=true;
   try{
    if(!owner()||ctx.authentication.currentUser?.uid!==ctx.ownerUid)throw Error('Owner session expired.');
    const response=await api.execute({...request,fingerprint:result.fingerprint,previewId:result.previewId,confirmation:confirm.value},await ctx.authentication.currentUser.getIdToken());
    if(response.status==='queued'&&response.projectId===PROJECT&&response.id===request.id){status.textContent='Deletion request queued for the school server. No serial released until independently verified.';panel.replaceChildren();return;}
    if(response.status!=='verified-deleted'||response.projectId!==PROJECT||response.id!==request.id)throw Error('Deletion not independently verified. Serial remains reserved.');
    status.textContent='Verified deletion completed. Reload before adding another user.';panel.replaceChildren();
   }catch{status.textContent='Deletion not verified. Serial remains reserved. Contact the Owner support.';}
  };
  panel.append(confirm,remove);
 }catch(error){status.textContent=error.message||'Preview unavailable.';}finally{submit.disabled=false;}
},true);
})();
