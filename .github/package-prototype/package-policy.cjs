'use strict';
// Policy kernel for an authenticated service/rules adapter, not a UI-only
// restriction. The caller MUST supply trusted tenant and actor grants.
const tiers=Object.freeze({
 silver:Object.freeze(['Session','Admission','Fees','Attendance']),
 gold:Object.freeze(['Session','Admission','Fees','Attendance','Staff','Examination','Syllabus']),
 platinum:Object.freeze(['Session','Admission','Fees','Attendance','Staff','Examination','Syllabus','Pay','Reports','School Shop'])
});
const known=new Set(tiers.platinum);
const prices=Object.freeze({silver:2500,gold:5000,platinum:10000});
function contractModules(tenant,contract){
 if(!tenant||typeof tenant.schoolId!=='string')throw Error('Trusted tenant required');
 // Existing contracts have no package policy. Never assume a change in access
 // or billing simply because a proposed plan was selected on Master.
 if(!contract||contract.enforcementEnabled!==true)return null;
 if(contract.schoolId!==tenant.schoolId||!Number.isSafeInteger(contract.revision)||contract.revision<1||!Object.hasOwn(tiers,contract.package))throw Error('Invalid tenant package policy');
 const included=tiers[contract.package];
 const requested=contract.enabledTabs===undefined?included:contract.enabledTabs;
 if(!Array.isArray(requested)||new Set(requested).size!==requested.length||requested.some(n=>!known.has(n)))throw Error('Invalid package modules');
 return new Set(requested.filter(n=>included.includes(n)));
}
function permitted({tenant,contract,actor,module,operation}){
 if(!known.has(module)||!['read','write'].includes(operation)||!actor||actor.schoolId!==tenant?.schoolId||actor.active!==true)return false;
 let packageAllowed;
 try{packageAllowed=contractModules(tenant,contract)}catch{return false}
 if(packageAllowed&&!packageAllowed.has(module))return false;
 // Preserve existing member/role rules; package metadata cannot grant a role
 // or bypass student/class/family ownership checks at the data service.
 const grant=actor.moduleGrants?.[module];
 return grant==='write'||grant==='read'&&operation==='read';
}
module.exports={tiers,prices,contractModules,permitted};
