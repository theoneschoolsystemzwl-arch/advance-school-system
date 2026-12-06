// A single session-aware search, using only the records already available to the user.
function masterSearchNormalize(v){return String(v??'').normalize('NFKC').trim().toLowerCase()}
function masterSearchRank(rows,q){
  q=masterSearchNormalize(q);if(!q)return [];
  const words=q.split(/\s+/), rank=r=>{
    const fields=r.fields.map(masterSearchNormalize),all=fields.join(' ');
    if(masterSearchNormalize(r.id)===q)return 0;
    if(fields.includes(q))return 1;
    if(fields.some(f=>f.startsWith(q)))return 2;
    return words.every(w=>all.includes(w))?3:99;
  };
  return rows.map(r=>({r,score:rank(r)})).filter(z=>z.score<99).sort((a,b)=>a.score-b.score||a.r.title.localeCompare(b.r.title)).map(z=>z.r)
}
function masterSearchRows(){
  if(!auth||!advanceDashboardAccess())return [];
  const x=current(),rows=[],fee=group===2&&ledgerCanView();
  if(x){
    for(const p of Object.values(registry.parents||{})){
      const m=membership(x,'parent',p.number);if(!m)continue;
      const left=m.status!=='ACTIVE',can=left?allowed(10):allowed(7);
      if(!can&&!(fee&&x.familyAccounts?.[p.number]))continue;
      const v=m.r.profile||p,father=v.father?.name||'',mother=v.mother?.name||'';
      rows.push({kind:'parent',id:p.number,account:p.number,title:p.number+' · '+(father||mother||p.number),detail:'Parent · '+m.status,fields:[p.number,father,mother,v.father?.phone,v.mother?.phone],left})
    }
    for(const k of Object.values(registry.students||{})){
      const m=membership(x,'student',k.ad);if(!m)continue;
      const left=m.status!=='ACTIVE',can=left?allowed(10):allowed(8);
      if(!can&&!(fee&&x.familyAccounts?.[k.account]))continue;
      const v=m.r.profile||k,pm=membership(x,'parent',k.account),p=pm?.r.profile||registry.parents[k.account]||{},father=p.father?.name||'';
      rows.push({kind:'student',id:k.ad,account:k.account,title:k.ad+' · '+(v.name||k.name||k.ad),detail:'Student · '+k.account+(father?' · '+father:'')+' · '+m.status,fields:[k.ad,k.account,v.name||k.name,father,p.mother?.name],left})
    }
  }
  if(WORKSPACE==='owner'&&BOOT.cloud&&(owner()||(auth?.role==='Admin'||advanceFullTeacher())&&(editor(16)||editor(17))))for(const [key,r] of Object.entries(S.employeeDirectory?.records||{})){
    const n={Admin:17,Teacher:18,Employee:19}[r.role];
    if(!n||!allowed(n)||r.status==='Deleted')continue;
    const id=r.id||key;
    rows.push({kind:'staff',id,title:id+' · '+(r.name||id),detail:r.role+(r.status?' · '+r.status:''),fields:[id,r.name,r.fatherName,r.phone,r.email],key})
  }
  return rows
}
globalFamilySearch=()=>advanceDashboardAccess()&&(allowed(7)||allowed(8)||allowed(10)||allowed(12)||allowed(17)||allowed(18)||allowed(19)||allowed(20))?'<form class="family-global-search" data-master-search role="search"><label>Master Search<input name="query" type="search" dir="auto" aria-label="Master Search" placeholder="AC / ST / Name / Teacher" autocomplete="off"></label><button class="primary" type="submit">Search</button></form>':'';
function masterSearchShow(form){
  const host=document.querySelector('[data-master-search-results]');if(!host)return [];
  const q=form.elements.query.value,rows=masterSearchRank(masterSearchRows(),q);
  host.hidden=!masterSearchNormalize(q);
  host.innerHTML=host.hidden?'':rows.length?rows.slice(0,40).map(r=>'<button type="button" class="master-search-result" data-master-pick="'+esc(r.kind)+'" data-master-id="'+esc(r.id)+'"><strong>'+esc(r.title)+'</strong><small>'+esc(r.detail)+'</small></button>').join('')+(rows.length>40?'<small>Refine your search to see more results.</small>':''):'<p class="muted">No matching records.</p>';
  return rows
}
function masterSearchOpen(r){
  if(!r)return;
  if((advanceIdleDirty||document.querySelector('[data-dirty="1"]'))&&!confirm('Discard unsaved changes?'))return;
  if(r.kind==='staff'){try{return window.AdvanceEmployee?.profileView(r.key||r.id)}catch(err){toast(err.message||'Profile unavailable');return}}
  const x=current();if(!x)return;
  if(group===2&&ledgerCanView()&&x.familyAccounts?.[r.account])return ledgerOpenParent(x,r.account);
  if(!allowed(r.left?10:r.kind==='parent'?7:8))return;
  admissionQuery='';admissionFilter='';admissionEdit=null;admissionPersonEdit=null;
  admissionFamily=r.kind==='parent'?r.id:'';
  admissionProfile=r.kind==='student'?{session:x.id,account:r.account,kind:'student',id:r.id}:null;
  admissionLeaveTab=r.kind==='student'?'student':'parent';
  ownerSettingsOpen=false;group=1;tab=r.left?10:r.kind==='parent'?7:8;academicContentOpen=true;render();document.querySelector('.ad-individual-profile,.ad-family-expanded')?.scrollIntoView?.({block:'nearest'})
}
document.addEventListener('input',e=>{const f=e.target.closest?.('[data-master-search]');if(f)masterSearchShow(f)});
document.addEventListener('submit',e=>{const f=e.target.closest?.('[data-master-search]');if(!f)return;e.preventDefault();e.stopImmediatePropagation();const rows=masterSearchShow(f),q=masterSearchNormalize(f.elements.query.value),exact=rows.filter(r=>masterSearchNormalize(r.id)===q);if(exact.length===1||rows.length===1)masterSearchOpen(exact[0]||rows[0]);else if(!rows.length&&q&&group===3&&tab===20&&owner())window.AdvanceEmployee?.headerSearch(3,q).catch(err=>toast(err.message));},true);
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-master-pick]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();const f=document.querySelector('[data-master-search]');if(f)masterSearchOpen(masterSearchRank(masterSearchRows(),f.elements.query.value).find(r=>r.kind===b.dataset.masterPick&&r.id===b.dataset.masterId));},true);
document.addEventListener('keydown',e=>{const f=e.target.closest?.('[data-master-search]');if(f&&e.key==='Escape'){e.preventDefault();f.elements.query.value='';masterSearchShow(f)}});
