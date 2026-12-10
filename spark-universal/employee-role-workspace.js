// Reconcile the completed security transaction with the existing staff workspace.
// Old historical profiles are kept, and no payroll/attendance records are copied
// into a new backing role ID. Safe retry: never overwrite an existing profile.
function employeeRoleWorkspace(records, result){
 const {oldId,id,loginId,role}=result||{};
 if(!/^[ATE][1-9][0-9]{0,8}$/.test(oldId||'')||!/^[ATE][1-9][0-9]{0,8}$/.test(id||'')||oldId===id||
    !/^EMP[1-9][0-9]{0,8}$/.test(loginId||'')||loginId==='EMP1'||({A:'Admin',T:'Teacher',E:'Employee'})[id[0]]!==role)
  throw Error('Invalid verified designation transition');
 const old=records[oldId];
 if(!old||old.id!==oldId||old.employeeId!==loginId)throw Error('Previous staff profile needs review');
 const target=records[id];
 if(target&&(target.id!==id||target.employeeId!==loginId||target.role!==role))throw Error('New staff key already belongs to another profile');
 if(old.identityRetired===true&&old.retiredTo!==id)throw Error('Previous profile has another transfer');
 const prior=old.identityRetired===true?old:{...old,originalStatus:old.status||'',status:'Deleted',identityRetired:true,retiredTo:id};
 if(target)return {...records,[oldId]:prior};
 const common={};
 for(const key of ['name','fatherName','email','phone','cnic','dob','address','qualification','experience','photo','gender','religion','maritalStatus','city','fatherPhone','region','nationality','joiningDate'])
  if(typeof old[key]==='string')common[key]=old[key];
 // Role-specific agreements and historic pay, attendance, class grants and
 // permissions are deliberately kept on the old profile only.
 const newRecord={...common,id,employeeId:loginId,role,designation:role,previousRoleId:oldId,createdAt:old.createdAt||new Date().toISOString(),
  status:'Agreement pending',authStatus:'Pending activation',confirmed:false,permissions:{},attendance:{}};
 return {...records,[oldId]:prior,[id]:newRecord};
}

async function reconcileEmployeeDesignation(getRecords,setRecords,result,saveRecords){
 const previous=getRecords();
 const updated=employeeRoleWorkspace(previous,result);
 setRecords(updated);
 // The caller must not share the activation code before cloud save completes.
 // Do not silently roll back an already committed identity transaction.
 await saveRecords();
 return result;
}
