"""Use one canonical AC credential per family; preserve ST academic identifiers."""
from pathlib import Path

def apply(root):
    root=Path(root)
    p=root/'role-accounts.js';s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:160],s.count(a))
        s=s.replace(a,b,1)
    once("const validId=id=>/^(?:[ATE]|ST)[1-9]\\d{0,8}$|^AC[1-9]\\d{0,8}-[FM]$/.test(id);", "const familyId=id=>/^AC[1-9]\\d{0,8}$/.test(id);\nconst validId=id=>familyId(id)||/^(?:[ATE]|ST)[1-9]\\d{0,8}$|^AC[1-9]\\d{0,8}-[FM]$/.test(id);")
    once("function parseLogin(value){const m=", "function parseLogin(value){const canonical=String(value||'').trim().toUpperCase();if(familyId(canonical))return {id:canonical,loginId:canonical};const m=")
    once("function suggestedLogin(id,name){const suffix=", "function suggestedLogin(id,name){if(familyId(id))return id;const suffix=")
    once("input.value=existing||suggestedLogin(r.id,r.name);label.append(input);box.append(label);return ()=>{", "input.value=familyId(r.id)?r.id:existing||suggestedLogin(r.id,r.name);input.readOnly=familyId(r.id);label.append(input);box.append(label);return ()=>{if(familyId(r.id))return r.id;")
    once("if(selected.id!==id||selected.loginId===id)throw Error('Login ID must start with account number followed by a name');", "if(selected.id!==id||(familyId(id)?selected.loginId!==id:selected.loginId===id))throw Error('Invalid login ID for this account');")
    once("if(!validId(id))throw Error('Invalid account number');", "if(!validId(id))throw Error('Invalid account number');if(familyId(id)&&!advanceSchoolOwnerAuthority())throw Error('Family login requires Owner authority');")
    # Atomic issue + retirement when the Owner explicitly migrates legacy profiles.
    once("const prev=old.exists()?old.data():{};if(prev.status", """const prev=old.exists()?old.data():{};const legacy=[];
if(familyId(id)&&Array.isArray(payload.retireLegacy)){
 for(const key of [...new Set(payload.retireLegacy)]){
  if(key!==id+'-F'&&key!==id+'-M'&&!/^ST[1-9][0-9]{0,8}$/.test(key))throw Error('Invalid legacy family identifier');
  const ref=refs(f,f.authentication.app,key).account;const snap=await tx.get(ref);
  if(snap.exists()&&!['blocked','deleted'].includes(snap.data().status))legacy.push(ref);
 }
}
if(prev.status""")
    once("tx.set(route,{alias:email})});return {id,loginId:issuedLogin", "tx.set(route,{alias:email});for(const ref of legacy)tx.update(ref,{status:'blocked',updatedAt:f.db.serverTimestamp()})});return {id,loginId:issuedLogin")
    start=s.index('async function family(rows){');end=s.index('\nasync function memberApp()',start)
    s=s[:start]+"""async function family(r){
 if(!familyId(r.id))throw Error('Invalid family account number');
 const box=dialog('Family Login · '+r.id);
 box.append(E('p','One ID and password for both parents and all children. Student numbers remain admission records only.'));
 const card=E('section');card.className='panel';card.append(E('h3','Login ID: '+r.id));box.append(card);
 const status=E('p','Checking family login…');card.append(status);
 try{
  const info=await ownerCall({action:'status',id:r.id});
  const legacy=[...new Set(r.legacy||[])],old=[];
  for(const id of legacy){const s=await ownerCall({action:'status',id});if(!['not-provisioned','deleted','blocked'].includes(s.status))old.push(id)}
  if(!box.isConnected)return;
  status.textContent='Login status: '+info.status;
  if(info.status==='deleted'){status.textContent='Account disabled permanently. Contact the Owner.';return}
  const issue=async(reset)=>{
   if(old.length&&!confirm('Replace the old individual logins with '+r.id+'? Their passwords will stop working. Share the new activation code privately.'))return;
   if(reset&&!old.length&&!confirm('Invalidate the previous family password and issue a new one?'))return;
   const result=await ownerCall({action:reset?'reset':'create',...data(r),loginId:r.id,restore:info.status==='blocked',retireLegacy:old});
   credential(box,result);status.textContent='Login status: pending activation';actions.replaceChildren(B('Generate new code',async()=>{if(!confirm('Expire the previous family code?'))return;credential(box,await ownerCall({action:'reset',id:r.id,loginId:r.id}))}));
  };
  const actions=E('div');card.append(actions);
  if(info.status==='not-provisioned'){
   if(!old.length&&r.auto){await issue(false);return}
   actions.append(B(old.length?'Migrate to one family login':'Generate one-time password',()=>issue(false)));
  }else{
   actions.append(B(old.length?'Replace old individual logins':'Reset family password',()=>issue(true)));
  }
 }catch(e){status.textContent='Family login unavailable: '+(e.message||e.code);card.append(B('Retry',()=>family(r)))}
}
"""+s[end:]
    once("p.role==='Parent'?'Parent Panel':'Student Panel'", "p.role==='Parent'?(familyId(p.id)?'Family Dashboard':'Parent Panel'):'Student Panel'")
    p.write_text(s)
    p=root/'academic.js';s=p.read_text()
    once("loginIds:{father:z.account+'-F',mother:z.account+'-M'},loginStatus:'Not provisioned'","loginId:z.account,loginStatus:'Not provisioned'")
    once("child.p.loginId=child.p.ad;child.p.loginStatus='Not provisioned';","child.p.loginId=z.account;")
    once("if(!r){profile.loginId=id;profile.loginStatus='Not provisioned';}","profile.loginId=a;delete profile.loginStatus;")
    once("if(advanceSchoolOwnerAuthority()&&WORKSPACE==='owner'&&typeof window!=='undefined'&&window.AdvanceRoles){let added=z.children.filter(c=>!oldStudents[c.p.ad]);if(added.length)await window.AdvanceRoles.family(added.map(c=>({id:c.p.ad,name:c.p.name,photo:photos[c.p.ad]||'',status:c.e.status})));}","")
    start=s.index("await window.AdvanceRoles.family([{id:z.account+'-F'");end=s.index(']);}',start)+3
    s=s[:start]+"await window.AdvanceRoles.family({id:z.account,name:z.people.father.name||z.people.mother.name||z.account,role:'Parent',auto:true})"+s[end:]
    start=s.index("const rows=[{id:p.number+'-F'",s.index("if(k==='ad-login-ids')"));end=s.index('return true}',start)
    s=s[:start]+"""const legacy=[p.number+'-F',p.number+'-M',...Object.values(registry.students).filter(c=>c.account===p.number).map(c=>c.ad)];void window.AdvanceRoles.family({id:p.number,name:profile.father?.name||profile.mother?.name||p.name||p.number,role:'Parent',legacy});"""+s[end:]
    once("Manage Family Login IDs","Family Login · Password")
    # A single family section, not repeated under each person or in exported records.
    # Promote the credential action to the family form above both parent cards.
    old="profileTools(p.number,'family','')+'<div class=\"ad-golden-profiles ad-tree-parents\">'"
    new="profileTools(p.number,'family','')+(advanceSchoolOwnerAuthority()?'<section class=\"panel\"><h3>Family Login</h3><p>Login ID: <strong>'+esc(p.number)+'</strong> · Shared by all family members</p>'+ac('ad-login-ids','Family Login · Password','data-id=\"'+esc(p.number)+'\"')+'</section>':'')+'<div class=\"ad-golden-profiles ad-tree-parents\">'"
    once(old,new)
    once("+(advanceSchoolOwnerAuthority()?ac('ad-login-ids','Family Login · Password','data-id=\"'+p.number+'\"'):'')+ledgerParentButton", "+ledgerParentButton")
    p.write_text(s)
    apply_visibility(root)

def apply_visibility(root):
    """Expose the shared credential control on the Parents card and each profile."""
    root=Path(root)
    p=root/'academic.js';s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:160],s.count(a))
        s=s.replace(a,b,1)
    once("function parentList(x,leaveOnly=false){", """function familyPasswordButton(account){
 if(!advanceSchoolOwnerAuthority())return '<small class="muted">Family password: Owner / authorized Admin only</small>';
 return ac('ad-login-ids','Family ID / Password','data-id="'+esc(account)+'" aria-label="Manage family login '+esc(account)+'"','primary');
}
function parentList(x,leaveOnly=false){""")
    once("+(m.s.id===x.id?editAdmissionButton(x,p.number)+ledgerParentButton(x,p.number):'')+'</div>'", "+(m.status==='ACTIVE'?familyPasswordButton(p.number):'')+(m.s.id===x.id?editAdmissionButton(x,p.number)+ledgerParentButton(x,p.number):'')+'</div>'")
    once("profileTools(a,kind,id)+editablePersonCard(x,a,q)", "profileTools(a,kind,id)+'<div class=\"ad-family-actions\">'+familyPasswordButton(a)+'</div>'+editablePersonCard(x,a,q)")
    once("af('account','Account Number','text',a,'readonly')+af('admission'", "af('account','Account Number','text',a,'readonly')+familyPasswordButton(a)+af('admission'")
    once("void window.AdvanceRoles.family({id:p.number", "if(!window.AdvanceRoles?.family)throw Error('Family login service is still loading. Please refresh and try again.');void window.AdvanceRoles.family({id:p.number")
    p.write_text(s)
    p=root/'role-accounts.js';s=p.read_text()
    once("for(const id of legacy){const s=await ownerCall({action:'status',id});if(!['not-provisioned','deleted','blocked'].includes(s.status))old.push(id)}","const checks=await Promise.all(legacy.map(async id=>({id,...await ownerCall({action:'status',id})})));for(const check of checks)if(!['not-provisioned','deleted','blocked'].includes(check.status))old.push(check.id)")
    once("old.length?'Migrate to one family login':'Generate one-time password'","old.length?'Generate Family Password (replace old logins)':'Generate Family Password'")
    once("old.length?'Replace old individual logins':'Reset family password'","old.length?'Reset Family Password (replace old logins)':'Reset Family Password'")
    p.write_text(s)
