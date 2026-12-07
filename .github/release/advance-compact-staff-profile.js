// Compact read-only profile and the print/PDF use the same four sections.
// No conversion of historical pay terms is performed merely by viewing a record.
function advanceCompactStaffGroups(r,details={},assessment=null){
 const a=r.role==='Teacher'?window.AdvanceTeacherAgreement.read(r.id):null;
 const v={...r,...(a||{})},d=details||{},p=v.payPackage||r.payPackage;
 const val=x=>x===undefined||x===null||x===''?'—':String(x);
 let s={};try{s=assessment?.payload?JSON.parse(assessment.payload):{}}catch{}
 const degrees=(s.degrees?.length?s.degrees:d.education)||[];
 const experience=(s.experience?.length?s.experience:d.experienceHistory)||[];
 const rows=(data)=>data.map(([k,x])=>[k,val(x)]);
 const qualification=degrees.map(q=>[q.degree,q.year,q.grade,q.total&&q.obtained!=null?Math.round(q.obtained*100/q.total)+'%':'',({pass:'Pass / clear',ongoing:'Ongoing',unclear:'Not clear'})[q.status]||q.status].filter(Boolean).join(' · ')).join('; ')||v.qualification||v.qualificationLevel;
 const jobs=experience.map(j=>[j.school,j.designation||j.role,j.start||j.joining,j.end||j.leaving,j.certificateVerified?'Certificate verified':''].filter(Boolean).join(' · ')).join('; ')||v.experience;
 const classes=(v.assignedClasses||[]).map(id=>(current()?.classes||[]).find(c=>c.id===id)?.name||id).join(', ')||v.gradeClass;
 return [
 ['A · '+(r.role==='Employee'?'Worker':r.role)+' Information',rows([['Full name',v.name],['CNIC',v.cnic],['Date of birth',v.dob],['Marital status',v.maritalStatus==='Single'?'Unmarried':v.maritalStatus],...(v.maritalStatus==='Engaged'||d.marriageDate?[['Marriage date',d.marriageDate]]:[]),['Mobile number',v.phone],['Email',v.email],['Address',v.address],['Father name',v.fatherName],['Father phone',d.familyFatherPhone||v.fatherPhone],['Mother name',d.motherName],['Brothers',d.brotherCount],['Sisters',d.sisterCount]])],
 ['B · Qualification & Experience',rows([['Qualifications',qualification],['School experience',jobs],...(r.role==='Teacher'?[['Computer skills',s.computer?s.computerYears+' years':s.computer===false?'No':'—'],['Total points',s.model?.points],['Point value (PKR)',assessment?.pointRate],['Generated points pay (PKR)',s.model?.premium],['Adjustment +/- (PKR)',s.adjustment]]:[])])],
 ['C · Agreement Pay',rows([['Agreement pay (PKR)',v.agreementPay??v.salary],['Package',advancePayPackageNames[p]||'Not selected · edit agreement'],['Agreement type',v.agreementType],['Duration',v.agreementDuration],['Effective month',v.payRuleEffectiveMonth],['Payment method',v.payMode],...(v.payMode==='Bank Transfer'?[['Bank / wallet service',d.bankName],['Account number',d.accountNumber]]:[])])],
 ['D · Appointment & Status',rows([['Designation',v.designation],...(r.role==='Teacher'?[['Appointment',v.appointmentDuty||'Teacher'],[v.appointmentDuty==='Coordinator'?'Granted modules':'Assigned classes',v.appointmentDuty==='Coordinator'?(v.requestedModuleAccess||[]).join(', '):classes]]:[]),['Joining date',v.joiningDate],['Employment status',v.employmentStatus||(v.leavingDate||r.status==='Leave / blocked'?'Leave':'Active')],...(v.leavingDate?[['Leave date',v.leavingDate]]:[]),['Employee ID',unifiedStaffId(r.id)],['Account ID',r.id],['Agreement status',r.status],['Agreement notes',r.terms]])]
 ];
}
function advanceCompactStaffProfile(box,r){
 const sheet=E('article');sheet.className='advance-compact-staff-profile';
 const heading=E('header');heading.className='advance-staff-sheet-header';
 if(/^data:image\/(jpeg|png|webp);base64,/.test(r.photo||'')){const img=E('img');img.src=r.photo;img.alt='Profile photo';heading.append(img)}
 const title=E('div');title.append(E('small',S.school.name),E('h3',r.name||r.id),E('small',(unifiedStaffId(r.id)||r.id)+' · '+(r.role==='Employee'?'Worker':r.role)));heading.append(title);sheet.append(heading);
 const content=E('div');sheet.append(content);box.append(sheet);
 const draw=(details,assessment)=>{content.replaceChildren();for(const [title,rows] of advanceCompactStaffGroups(r,details,assessment)){const section=E('section');section.className='advance-staff-sheet-section';section.append(E('h3',title));const grid=E('div');grid.className='advance-staff-sheet-grid';for(const [label,value] of rows){const cell=E('div');cell.append(E('small',label),E('strong',value));grid.append(cell)}section.append(grid);content.append(section)}};
 draw({},null);
 if(REVIEW_PRIVATE)Promise.allSettled([BOOT.advanceEmploymentPrivateRead(r.id,'agreement'),r.role==='Teacher'?BOOT.advanceSalaryAssessmentRead(r.id):Promise.resolve(null),r.role==='Teacher'&&window.AdvanceTeacherAgreement.read(r.id)?.sessionId?BOOT.teacherAgreementPrivateRead(window.AdvanceTeacherAgreement.read(r.id).sessionId,r.id):Promise.resolve(null)]).then(([p,a,b])=>{if(!sheet.isConnected)return;draw({...((p.status==='fulfilled'&&p.value?.details)||{}),...(b.status==='fulfilled'&&b.value?{bankName:b.value.bankName,accountNumber:b.value.accountNumber}:{})},a.status==='fulfilled'?a.value:null);if(p.status==='rejected'||a.status==='rejected'||b.status==='rejected')sheet.append(E('small','Some confidential details could not load. Reopen the profile to retry.'))});
}
