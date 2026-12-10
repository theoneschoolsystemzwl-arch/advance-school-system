function freshEmployeeWorkspace(){
 if(!owner()||!BOOT.cloud)throw Error('Actual Owner only');
 if(!Array.isArray(S.academic?.sessions)||S.academic.sessions.length)throw Error('This designation transfer is verified only for a fresh-start school with no academic sessions. Existing school records require reviewed migration.');
}
function basicEmployeeRegistration(){
 guard();if(!owner())throw Error('Only Owner can register a new Employee');
 const box=panel('Employee Registration'),f=E('form');f.className='form';box.append(E('p','Designation and authorities are assigned separately by Owner after registration.'),f);
 for(const [name,label,type,required] of fields.filter(([k])=>!['designation','salary','hours','subject'].includes(k)))
  input(f,label,name,type,['name','phone','joiningDate'].includes(name));
 const photo=input(f,'Profile photo','photo','file');photo.accept='image/*';
 submit(f,'Save Employee',async(fd,m)=>{
  guard();if(!owner())throw Error('Actual Owner only');
  const profile=Object.fromEntries(fields.filter(([k])=>!['designation','salary','hours','subject'].includes(k)).map(([k])=>[k,String(fd.get(k)||'').trim()]));
  if(!profile.name||!profile.phone||!profile.joiningDate||profile.dob&&profile.dob>today())throw Error('Check name, phone and dates');
  const image=await imageFile(fd.get('photo')),reserved=await unifiedStaffAllocate('Employee',null),d=data();
  if(d.records[reserved.id])throw Error('Employee record already exists');
  d.records[reserved.id]={...profile,id:reserved.id,employeeId:reserved.employeeId,role:'Employee',designation:'',photo:image||'',status:'Agreement pending',authStatus:'Not provisioned',permissions:{},attendance:{},createdAt:new Date().toISOString()};
  d.next.Employee=Math.max(d.next.Employee||1,Number(reserved.id.slice(1))+1);
  await persist();
  unifiedStaffRegistration={role:'',existing:null,source:null};selectedFolder='Employee';selectedProfile=reserved.id;
  ensureDirectory();profileView(reserved.id);
 });
}
function employeeDesignationControls(box,r){
 if(!owner()||!/^EMP[1-9][0-9]{0,8}$/.test(r.employeeId||'')||r.employeeId==='EMP1')return;
 const section=E('section');section.className='panel';section.append(E('h3','Owner · Change designation'),E('p','Employee number stays the same. Prior role access is revoked and historic records remain attached to the prior role key. New agreement and login activation are required.'));
 const select=E('select');for(const role of ['Admin','Teacher','Employee'].filter(v=>v!==r.role))select.append(E('option',role));section.append(select);
 const status=E('p');status.setAttribute('role','status');
 const finish=async result=>{
  await reconcileEmployeeDesignation(()=>data().records,v=>{data().records=v},result,persist);
  // Never display the activation code if cloud save failed.
  status.textContent='Designation saved: '+result.loginId+' · '+result.role;
  if(result.password)window.AdvanceRoles.employeeCredentials(section,result);
  else section.append(E('p','Recovered record. Open the new profile and generate a fresh activation code.'));
  section.append(B('Open new profile',()=>{selectedFolder=result.role;selectedProfile=result.id;ensureDirectory();profileView(result.id)}));
 };
 const action=B('Save new designation',async()=>{
  freshEmployeeWorkspace();
  if(!confirm('Change '+r.employeeId+' to '+select.value+'? Old login will be immediately blocked.'))return;
  action.disabled=true;
  try{
   await BOOT.flush();
   const existing=await window.AdvanceRoles.ownerCall({action:'employeeRoleTransitionStatus',id:r.id});
   if(existing){await finish(existing);return}
   const current=await window.AdvanceRoles.ownerCall({action:'status',id:r.id});
   if(current.status==='not-provisioned'){
    // No Firebase principal is created until a code is actually redeemed.
    await window.AdvanceRoles.ownerCall({action:'create',id:r.id,name:r.name,photo:r.photo||'',designation:r.designation||''});
   }else if(current.status==='active'&&current.loginId!==r.employeeId){
    await window.AdvanceRoles.ownerCall({action:'employeeLoginAlias',id:r.id});
   }
   const result=await window.AdvanceRoles.ownerCall({action:'employeeRoleTransition',id:r.id,role:select.value});
   await finish(result);
  }catch(e){status.textContent='Designation not fully saved: '+e.message+'. Do not share any code. Retry or reopen the previous profile to recover.';action.disabled=false;}
 });
 section.append(action,status);box.append(section);
}

function employeeIdentitySettings(){
 guard();if(!owner())throw Error('Actual Owner only');
 const box=panel('Owner Settings · Employee IDs',false),list=E('section'),detail=E('section');
 const employees=Object.values(data().records).filter(r=>r.status!=='Deleted'&&!r.identityRetired&&/^EMP[1-9][0-9]{0,8}$/.test(r.employeeId||'')&&r.employeeId!=='EMP1')
  .sort((a,b)=>Number(a.employeeId.slice(3))-Number(b.employeeId.slice(3)));
 box.append(E('p','Each Employee has one EMP login. Assign designation and permissions here.'),list,detail);
 if(!employees.length)list.append(E('p','No Employee records yet.'));
 for(const r of employees){
  const row=E('section');row.className='panel';row.append(E('strong',r.employeeId+' · '+r.name),E('p',r.designation||'Designation not assigned'));
  row.append(B('Manage designation',()=>{detail.replaceChildren();employeeDesignationControls(detail,r)}),
   B('Permissions & login',()=>{selectedFolder=r.role;selectedProfile=r.id;ensureDirectory();profileView(r.id)}));
  list.append(row);
 }
}
