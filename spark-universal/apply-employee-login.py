"""Stage the Spark EMP login alias path against the reviewed role-accounts.js.
Does not publish, change existing records, or change the underlying Firebase Auth provider.
"""
from pathlib import Path
import sys

def apply(root):
    p=Path(root)/'role-accounts.js';s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:100],s.count(a))
        s=s.replace(a,b,1)
    once("const familyId=id=>", """const universalEmployeeId=id=>/^EMP[1-9][0-9]{0,8}$/.test(id)&&id!=='EMP1';
function employeeLoginId(roleId){const emp=S.employeeDirectory?.records?.[roleId]?.employeeId;return /^[ATE][1-9][0-9]{0,8}$/.test(roleId)&&universalEmployeeId(emp)?emp:''}
function employeeLoginRefs(f,app,emp){
 if(!universalEmployeeId(emp))throw Error('Invalid employee ID');
 const db=f.db.getFirestore(app);
 return {publicRoute:f.db.doc(db,'advanceEmployeeLoginRoutes',emp),binding:f.db.doc(db,'advanceEmployeeLoginBindings',emp)};
}
async function employeeRoleKey(x,emp){
 const record=(await x.f.db.getDocFromServer(employeeLoginRefs(x.f,x.app,emp).binding)).data();
 if(!/^[ATE][1-9][0-9]{0,8}$/.test(record?.roleId||'')||record.alias!==x.auth.currentUser?.email)throw Error('Invalid employee login binding');
 return record.roleId;
}
const familyId=id=>""")
    once("const token=()=>{let code;do{code=Array.from(crypto.getRandomValues(new Uint8Array(6))", "const token=(length=6)=>{let code;do{code=Array.from(crypto.getRandomValues(new Uint8Array(length))")
    once("if(familyId(canonical))return {id:canonical,loginId:canonical};","if(familyId(canonical)||universalEmployeeId(canonical))return {id:canonical,loginId:canonical};")
    once("function suggestedLogin(id,name){if(familyId(id))return id;","function suggestedLogin(id,name){if(familyId(id))return id;if(owner()&&employeeLoginId(id))return employeeLoginId(id);")
    once("input.value=familyId(r.id)?r.id:existing||suggestedLogin(r.id,r.name);input.readOnly=familyId(r.id);",
         "const emp=owner()?employeeLoginId(r.id):'';input.value=emp||(familyId(r.id)?r.id:existing||suggestedLogin(r.id,r.name));input.readOnly=familyId(r.id)||!!emp;")
    once("if(familyId(r.id))return r.id;const p=parseLogin(input.value);","if(emp)return emp;if(familyId(r.id))return r.id;const p=parseLogin(input.value);")
    once("action=payload.action;\nif(action==='authority'", """action=payload.action;
if(action==='employeeLoginAlias'){
 if(!owner())throw Error('Only the actual Owner can publish an Employee login');
 return f.db.runTransaction(db,async tx=>{
  const reg=await tx.get(f.db.doc(db,'advanceStaffRegistry','identity')),snap=await tx.get(account),a=snap.data(),emp=reg.data()?.ids?.[id];
  if(!universalEmployeeId(emp)||emp!==employeeLoginId(id)||Object.entries(reg.data().ids).some(([k,v])=>k!==id&&v===emp)||
     !a||a.status!=='active'||a.id!==id||a.role!==roleOf(id)||!a.uid||typeof a.alias!=='string')throw Error('Employee login binding needs review');
  const refs=employeeLoginRefs(f,f.authentication.app,emp);
  tx.set(refs.publicRoute,{alias:a.alias});tx.set(refs.binding,{roleId:id,alias:a.alias});
  tx.update(account,{profile:{...a.profile,loginId:emp},updatedAt:f.db.serverTimestamp()});
  return {loginId:emp};
 });
}
if(action==='authority'""")
    once("const prev=old.exists()?old.data():{};const legacy=[];", """const prev=old.exists()?old.data():{};const legacy=[];
let emp='';
if(owner()&&/^[ATE][1-9][0-9]{0,8}$/.test(id)&&employeeLoginId(id)){
 const registry=(await tx.get(f.db.doc(db,'advanceStaffRegistry','identity'))).data();
 emp=registry?.ids?.[id];
 if(!universalEmployeeId(emp)||emp!==employeeLoginId(id)||Object.entries(registry.ids).some(([k,v])=>k!==id&&v===emp))throw Error('Employee ID mapping needs review');
}""")
    once("const selected=parseLogin(payload.loginId||suggestedLogin(id,profile.name));if(selected.id!==id||(familyId(id)?selected.loginId!==id:selected.loginId===id))throw Error('Invalid login ID for this account');issuedLogin=selected.loginId;",
        "const selected=parseLogin(emp||payload.loginId||suggestedLogin(id,profile.name));if(emp?selected.id!==emp:selected.id!==id||(familyId(id)?selected.loginId!==id:selected.loginId===id))throw Error('Invalid login ID for this account');issuedLogin=selected.loginId;")
    once("const next=token(),candidate=await alias(id,next),named=await alias(issuedLogin,next)", "const next=token(emp?18:6),candidate=await alias(emp||id,next),named=await alias(issuedLogin,next)")
    once("tx.set(route,{alias:email});for(const ref of legacy)", "tx.set(route,{alias:email});if(emp){const er=employeeLoginRefs(f,f.authentication.app,emp);tx.set(er.publicRoute,{alias:email});tx.set(er.binding,{roleId:id,alias:email})}for(const ref of legacy)")
    once("const getLogin=loginField(box,r,existing&&existing!==r.id?existing:'');box.append(B(",
         "if(owner()&&s==='active'&&employeeLoginId(r.id)&&existing!==employeeLoginId(r.id))box.append(B('Enable EMP login (keep current password)',async()=>{const result=await ownerCall({action:'employeeLoginAlias',id:r.id});status.textContent='Login ID: '+result.loginId+' · Active';}));const getLogin=loginField(box,r,existing&&existing!==r.id?existing:'');box.append(B(")
    once("E('p','Account number: '+r.id)","E('p','Account number: '+(universalEmployeeId(r.loginId)?r.loginId:r.id))")
    once("function acceptedLogin(entered,profile){return entered.loginId===entered.id||", "function acceptedLogin(entered,profile){if(universalEmployeeId(profile.loginId)||universalEmployeeId(entered.id))return entered.id===profile.loginId;return entered.loginId===entered.id||")
    once("const {route}=refs(x.f,x.app,i);const address=", "const route=universalEmployeeId(i)?employeeLoginRefs(x.f,x.app,i).publicRoute:refs(x.f,x.app,i).route;const address=")
    once("portalId=i;const v=await call(x.app,{action:'me'});if(!acceptedLogin(entered,v.profile))throw Error('Incorrect login ID');",
         "portalId=universalEmployeeId(i)?await employeeRoleKey(x,i):i;const v=await call(x.app,{action:'me'});if(!acceptedLogin(entered,v.profile))throw Error('Incorrect login ID');")
    once("try{readCode(secret)}catch{throw Error('Login failed. Check ID/password or contact the Owner.')}activate",
        "try{const read=readCode(secret);if(universalEmployeeId(i)&&(read.legacy||read.code.length!==18))throw Error('Invalid employee activation code')}catch{throw Error('Login failed. Check ID/password or contact the Owner.')}activate")
    once("async function claimAccount(x,entered,parsed,password){const i=entered.id,c=parsed.code,{account}=refs(x.f,x.app,i);",
          """async function claimAccount(x,entered,parsed,password){const i=entered.id,c=parsed.code;
if(universalEmployeeId(i)){
 if(parsed.legacy||c.length!==18)throw Error('Invalid employee activation code');
 const address=await alias(i,c);let created=false;
 try{
  try{await x.f.auth.createUserWithEmailAndPassword(x.auth,address,password);created=true}catch(e){if(e.code!=='auth/email-already-in-use')throw e;await x.f.auth.signInWithEmailAndPassword(x.auth,address,password)}
  const roleId=await employeeRoleKey(x,i),{account}=refs(x.f,x.app,roleId);
  try{await x.f.db.updateDoc(account,{status:'active',uid:x.auth.currentUser.uid,activatedAt:x.f.db.serverTimestamp()})}catch(e){
   const check=await x.f.db.getDocFromServer(account).catch(()=>null);
   if(!(check?.exists()&&check.data().status==='active'&&check.data().uid===x.auth.currentUser.uid))throw e;
  }
  return roleId;
 }catch(e){if(created&&e.code==='permission-denied')await x.f.auth.deleteUser(x.auth.currentUser).catch(()=>{});await x.f.auth.signOut(x.auth).catch(()=>{});throw e}
}
const {account}=refs(x.f,x.app,i);""")
    once("await claimAccount(x,entered,parsed,p);portalId=i;","const claimedRole=await claimAccount(x,entered,parsed,p);portalId=universalEmployeeId(i)?claimedRole:i;")
    p.write_text(s)

if __name__=='__main__': apply(sys.argv[1])
