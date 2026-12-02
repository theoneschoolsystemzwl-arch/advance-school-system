/* Permission Manager v2 — isolated authorization reference, NOT connected to production.
 * Trusted backend must resolve actor/target/authority from verified identity and server records.
 * Never accept actor, role, uid, authority, or audit timestamps from untrusted clients.
 * Current shared JSON snapshot cannot enforce per-module rules. Migrate to segregated module documents
 * and validated transactional permission updates before activating. Anonymous visitor requests need a
 * distinct registered identity model; current visitor request access is not an account grant.
 * Catalog below is a proposed stable ID map, not an exhaustive migration of existing numbered tabs.
 * Owner grants/revokes delegation; delegates cannot edit themselves or Owner or appoint delegates.
 * Run: node .github/release/permission-policy-v2.cjs
 */
'use strict';
function buildPolicy(){
 const roles=["Admin","Teacher","Employee","Parent","Student","Visitor"];
 const modes=["none","read","write"];
 const keys=["settings.session","settings.vacations","settings.terms","settings.term-exams","settings.date-sheets","settings.school-timing","settings.fee-structure","settings.classes","settings.book-prices","settings.holidays","settings.calendar","settings.help","admission","fees","staff","attendance.teacher","attendance.student","exam.term","exam.friday"];
 function active(x){return !!x&&x.status==="active"&&typeof x.id==="string"&&typeof x.uid==="string"&&x.uid.length>0;}
 function isOwner(x){return active(x)&&x.role==="Owner";}
 function defaults(role){return Object.fromEntries(keys.map(k=>[k,role==="Admin"?"write":"none"]));}
 function validMap(p){return !!p&&typeof p==="object"&&!Array.isArray(p)&&Object.keys(p).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(p,k)&&modes.includes(p[k]));}
 function canAccess(actor,key,mode){if(!active(actor)||!keys.includes(key)||!["read","write"].includes(mode))return false;if(isOwner(actor))return true;const p=actor.permissions?.[key];return mode==="write"?p==="write":p==="read"||p==="write";}
 function canManage(actor,target,authority){if(!active(actor)||!target||!roles.includes(target.role)||!["active","pending","blocked"].includes(target.status)||actor.id===target.id||(target.uid&&actor.uid===target.uid))return false;if(isOwner(actor))return true;return actor.role==="Admin"&&authority?.enabled===true&&authority.adminId===actor.id&&authority.adminUid===actor.uid&&Array.isArray(authority.roles)&&authority.roles.includes(target.role);}
 function changePermissions(actor,target,authority,next,serverTime){if(!canManage(actor,target,authority)||!validMap(next))throw Error("Permission management denied");return {permissions:{...next},audit:{actorId:actor.id,targetId:target.id,action:"permissions.changed",before:{...(target.permissions||{})},after:{...next},at:serverTime}};}
 function setAuthority(actor,target,enabled,scopes,serverTime){if(!isOwner(actor)||!active(target)||target.role!=="Admin"||actor.uid===target.uid||typeof enabled!=="boolean"||!Array.isArray(scopes)||scopes.some(r=>!roles.includes(r)))throw Error("Only Owner can change manager authority");return {authority:{adminId:target.id,adminUid:target.uid,enabled,roles:enabled?[...new Set(scopes)]:[]},audit:{actorId:actor.id,targetId:target.id,action:enabled?"authority.granted":"authority.revoked",at:serverTime}};}
 return {roles,keys,defaults,validMap,canAccess,canManage,changePermissions,setAuthority};
}
function runTests(p){
 let count=0;const ok=(v)=>{if(!v)throw Error("Policy check failed: "+count);count++};const denied=(f)=>{let x=false;try{f()}catch{x=true}ok(x)};
 const owner={id:"O1",uid:"owner-test",role:"Owner",status:"active"};
 const a={id:"A1",uid:"admin1-test",role:"Admin",status:"active",permissions:p.defaults("Admin")};
 const b={id:"A2",uid:"admin2-test",role:"Admin",status:"active",permissions:p.defaults("Admin")};
 const scope=p.setAuthority(owner,a,true,p.roles,"test-time").authority;
 ok(p.keys.every(k=>p.canAccess(a,k,"write")));ok(!p.canManage(a,b,null));ok(p.canManage(owner,b,null));ok(p.canManage(a,b,scope));ok(!p.canManage(a,a,scope));ok(!p.canManage(a,owner,scope));
 for(const role of p.roles)ok(p.canManage(a,{id:"target-"+role,uid:"uid-"+role,role,status:"active"},scope));
 const next={...b.permissions,fees:"read",admission:"none"};
 const change=p.changePermissions(a,b,scope,next,"test-time");
 const restricted={...b,permissions:change.permissions};
 ok(p.canAccess(restricted,"fees","read"));ok(!p.canAccess(restricted,"fees","write"));ok(!p.canAccess(restricted,"admission","read"));ok(p.canAccess(restricted,"exam.term","write"));
 ok(change.audit.actorId==="A1"&&change.audit.targetId==="A2");
 denied(()=>p.setAuthority(a,b,true,p.roles,"test-time"));denied(()=>p.changePermissions(a,a,scope,next,"test-time"));denied(()=>p.changePermissions(a,b,scope,{fees:"write"},"test-time"));
 const revoked=p.setAuthority(owner,a,false,[],"test-time").authority;
 ok(!p.canManage(a,b,revoked));ok(!p.canManage({...a,status:"blocked"},b,scope));ok(!p.canManage({...a,uid:"new-uid"},b,scope));
 ok(!p.canManage(a,b,{...scope,roles:["Teacher"]}));ok(!p.canAccess({...a,status:"blocked"},"fees","read"));ok(p.keys.every(k=>p.defaults("Teacher")[k]==="none"));
 return count;
}
module.exports=buildPolicy();
if(require.main===module)console.log('Policy checks passed:',runTests(module.exports));
