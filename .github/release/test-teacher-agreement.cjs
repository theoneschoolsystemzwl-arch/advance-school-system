const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const base=__dirname,src=fs.readFileSync(path.join(base,'advance-teacher-agreement.js'),'utf8');
const S={employeeDirectory:{records:{T1:{id:'T1',role:'Teacher',name:'Teacher One',salary:'24000',joiningDate:'2026-01-01'}}}};
const x={id:'s26',name:'2026',start:'2026-01-01',end:'2026-12-31',status:'Active'},y={id:'s27',name:'2027',start:'2027-01-01',end:'2027-12-31',status:'Upcoming',teacherMembershipInitialized:true};
let selected=x;
const ctx={S,A:{sessions:[x,y]},window:{},document:{addEventListener(){}},current:()=>selected,owner:()=>true,WORKSPACE:'owner',BOOT:{cloud:true},clone:v=>JSON.parse(JSON.stringify(v)),validISO:v=>/^\d{4}-\d{2}-\d{2}$/.test(v)};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(base,'advance-teacher-pay-calc.js'),'utf8')+'\n'+fs.readFileSync(path.join(base,'advance-teacher-pay-ui.js'),'utf8')+'\n'+src,ctx);
const run=s=>vm.runInContext(s,ctx), api=ctx.window.AdvanceTeacherAgreement;
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[0])[0],'2026-01').basic"),24000);
const entry={...S.employeeDirectory.records.T1,agreementPay:'30000',teacherPaySystem:'time',bonusPayRule:'bonus',overtimeRateMode:'double',payRuleEffectiveMonth:'2026-06',agreementStart:'2026-01-01',agreementEnd:'2026-12-31'};
api.save(entry,S.employeeDirectory.records.T1,'s26');
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[0])[0],'2026-05').basic"),24000);
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[0])[0],'2026-06').system"),'time');
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[0])[0],'2026-06').basic"),30000);
assert.throws(()=>api.save({...entry,agreementPay:'35000'},S.employeeDirectory.records.T1,'s26'),/Unlock/);
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[0])[0],'2026-06',{basic:20000,system:'day'}).basic"),20000);
selected=y;assert.throws(()=>api.save({...entry,payRuleEffectiveMonth:'2027-01'},S.employeeDirectory.records.T1,'s27'),/Transfer/);
y.teacherMembership={T1:{profile:{name:'Teacher One'},start:'2027-02-01',status:'Active',source:'s26'}};
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[1])[0],'2027-02')"),null);
api.save({...entry,joiningDate:'2027-02-01',agreementStart:'2027-02-01',agreementEnd:'2027-12-31',payRuleEffectiveMonth:'2027-02'},S.employeeDirectory.records.T1,'s27');
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[1])[0],'2027-02').basic"),30000);
assert.equal(x.teacherMembership.T1.profile.agreementPay,'30000');assert.equal(y.teacherMembership.T1.start,'2027-02-01');
// Regression: joining changes after the form has opened; stale January must
// become December automatically, not block Save or create pre-membership pay.
selected=x;
assert.deepEqual(JSON.parse(JSON.stringify(api.dates(x,'2026-12-06','2026-01'))),{start:'2026-12-06',min:'2026-12',max:'2026-12',month:'2026-12'});
assert.equal(api.dates(x,'2026-04-15','2026-09').month,'2026-09');
assert.equal(api.dates(y,'2026-12-06','2026-12').month,'2027-01');
api.save({...entry,id:'T2',name:'New teacher',joiningDate:'2026-12-06',payRuleEffectiveMonth:'2026-01',agreementStart:'2026-12-06'},null,'s26');
assert.equal(x.teacherMembership.T2.profile.payRuleEffectiveMonth,'2026-12');
assert.equal(x.teacherMembership.T2.start,'2026-12-06');
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[0]).find(r=>r.id==='T2'),'2026-11')"),null);
assert.equal(run("teacherAgreementRule(teacherRoster(A.sessions[0]).find(r=>r.id==='T2'),'2026-12').basic"),30000);
assert.throws(()=>api.save({...entry,payRuleEffectiveMonth:'2026-07'},S.employeeDirectory.records.T1,'s26'),/Unlock/);
assert.equal(x.teacherMembership.T1.profile.payRuleEffectiveMonth,'2026-06');
// Check actual form controls with a small DOM fixture — input/change and final
// FormData both use the same date-normalization function.
class Elem{
 constructor(tag,text=''){this.tag=tag;this.textContent=text;this.children=[];this.value='';this.style={};this.events={};this.options=this.children;}
 append(...a){this.children.push(...a);for(const el of a)if(el&&typeof el==='object')el.parent=this}
 setAttribute(){} closest(){return this.parent||this} addEventListener(k,f){(this.events[k]??=[]).push(f)} removeEventListener(k,f){this.events[k]=(this.events[k]||[]).filter(a=>a!==f)} fire(k){for(const f of this.events[k]||[])f()} querySelector(q){const name=q.match(/\[name=([^\]]+)\]/)?.[1];for(const el of this.children){if(el.name===name)return el;const v=el.querySelector?.(q);if(v)return v}return null}
}
const E=(tag,t)=>new Elem(tag,t),input=(p,l,name,type,req,v)=>{const label=E('label',l),i=E('input');i.name=name;i.value=String(v??'');label.append(i);p.append(label);return i};
const formCtx={E,input,today:()=> '2026-01-01',window:{AdvanceTeacherAgreement:api}};vm.createContext(formCtx);vm.runInContext(fs.readFileSync(path.join(base,'advance-teacher-agreement-form.js'),'utf8')+'\nteacherAgreementPrivateControls=()=>async()=>null;',formCtx);
const form=E('form'),join=input(form,'Joining date','joiningDate','date',true,'2026-01-01');
const ui=formCtx.teacherAgreementControls(form,null,x),month=form.querySelector('[name=payRuleEffectiveMonth]'),startField=form.querySelector('[name=agreementStart]');
assert.equal(month.value,'2026-01');join.value='2026-12-06';join.fire('change');assert.equal(month.min,'2026-12');assert.equal(month.value,'2026-12');assert.equal(startField.value,'2026-12-06');
form.querySelector('[name=agreementPay]').value='28000';assert.equal(ui.values({get:()=>''}).payRuleEffectiveMonth,'2026-12');
ui.cleanup();assert.equal(join.min,'');assert.equal(join.events.change.length,0);
const future=E('form'),futureJoin=input(future,'Joining date','joiningDate','date',true,'2026-12-06');formCtx.teacherAgreementControls(future,null,y);assert.equal(futureJoin.value,'2027-01-01');assert.equal(future.querySelector('[name=payRuleEffectiveMonth]').value,'2027-01');
// Existing agreement dates are editable and persisted, with saved payroll untouched.
const edit=E('form'),editJoin=input(edit,'Joining date','joiningDate','date',true,'2026-01-01');
formCtx.teacherAgreementControls(edit,{...entry,sessionId:'s26',payRuleFrozen:true},x);
assert.equal(editJoin.readOnly,false);const editMonth=edit.querySelector('[name=payRuleEffectiveMonth]');assert.equal(editMonth.readOnly,false);
editJoin.value='2026-02-15';editJoin.fire('change');editMonth.value='2026-07';editMonth.fire('change');
assert.equal(edit.querySelector('[name=payRuleUnlock]').checked,true);
api.save({...entry,joiningDate:'2026-02-15',payRuleEffectiveMonth:'2026-07',payRuleUnlock:true},S.employeeDirectory.records.T1,'s26');
assert.equal(x.teacherMembership.T1.start,'2026-02-15');assert.equal(x.teacherMembership.T1.profile.payRuleEffectiveMonth,'2026-07');
console.log('PASS effective month follows joining date, upcoming session defaults, stale-month save recovery, frozen rule protection');
const root=process.argv[2];if(root){const a=fs.readFileSync(path.join(root,'academic.js'),'utf8'),e=fs.readFileSync(path.join(root,'employee.js'),'utf8');assert.match(a,/Agreement pay rule \(locked\)/);assert.match(a,/Payable Regular Hours/);assert.match(e,/Teacher Agreement/);assert.match(e,/AdvanceTeacherAgreement.openAttendance/);assert.doesNotMatch(a,/number\('basic','Monthly agreement pay'/)}
console.log('PASS original Teacher Agreement, fixed rule history, lock/unlock, saved-month rule and session isolation, linked attendance and payroll.');
