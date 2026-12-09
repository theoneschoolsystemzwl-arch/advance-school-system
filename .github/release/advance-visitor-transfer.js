// Manager-only handoff to the existing agreement / admission saving paths.
async function avFinishTransfer(id,kind,official){
 const f=await window.AdvanceFirebase.employeeContext(),db=f.db.getFirestore(f.authentication.app),ref=avForm(f,db,id,kind);
 const status=kind==='Teacher'?'Appointed successful':'Admission successful';
 await f.db.runTransaction(db,async tx=>{const a=await tx.get(ref);if(!a.exists())throw Error('Visitor application not found.');if(a.data().status===status)return;tx.update(ref,{status,schoolNote:status+' · '+official,updatedAt:avServer(f)})});
}
async function avTransferFiles(f,db,id,docs){
 const files={};for(const d of docs||[]){const s=await f.db.getDocFromServer(f.db.doc(db,'advanceVisitorProfiles',id,'documents',d.id));if(!s.exists())throw Error('Application document missing: '+d.name);const v=s.data();files[d.slot]=new File([Uint8Array.from(atob(v.base64),c=>c.charCodeAt(0))],v.name,{type:v.mime})}return files;
}
async function avTransfer(f,db,id,p,r,payload,kind){
 guard();if(!advanceSchoolOwnerAuthority()&&!advanceFullAdmin())throw Error('Owner/Admin access required.');
 if(['Appointed successful','Admission successful'].includes(r.status))throw Error('Already transferred.');
 const files=await avTransferFiles(f,db,id,r.documents);
 if(kind==='Teacher'){
  const requestId='visitor-teacher-'+id,existing=data().accepted[requestId]?.id;
  if(existing&&data().records[existing]){const entry=data().records[existing];await avFinishTransfer(id,kind,[entry.employeeId||unifiedStaffId(entry.id),entry.id].filter(Boolean).join(' · '));toast('Visitor status updated');return}
  const stages=advancePointSkillMigrate({stages:payload.stages},{});for(const [i,d] of stages.entries()){d.proof=null;d.file=files['degree-'+i];d.certificate=false;for(const j of d.jobs){j.proof=null;j.file=files['experience-'+i+'-'+j.key];j.cert=false}}
  const source={...payload,name:p.name,phone:p.phone,photo:p.photo,subject:payload.subjects||'',agreementType:'Permanent',agreementDuration:'Permanent',maritalStatus:payload.maritalStatus==='Unmarried'?'Single':payload.maritalStatus,qualification:stages.filter(d=>d.degree).map(d=>d.degree).join(', '),brotherCount:payload.brothers||'',sisterCount:payload.sisters||'',familyFatherPhone:payload.fatherPhone||'',avStages:stages,requestId,avVisitor:id};
  agreement('Teacher',null,source);return;
 }
 if(!window.AdvanceVisitorAdmissionTransfer)throw Error('Admission workspace is unavailable.');
 await window.AdvanceVisitorAdmissionTransfer({id,payload:{...payload,name:p.name,phone:p.phone},files},async(account,students)=>{await avFinishTransfer(id,kind,[account,...students].join(' · '));toast('Admission visitor status updated')});
}
