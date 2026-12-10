const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict'),path=require('node:path');
const root=process.argv[2],employee=fs.readFileSync(path.join(root,'employee.js'),'utf8'),developer=fs.readFileSync(path.join(root,'developer-release.js'),'utf8');
const source=employee.slice(employee.indexOf('function advanceAgreementSubmit('),employee.indexOf('function advanceAgreementDraftStore('));
a.ok(source.includes("data")&&source.includes('top.disabled'));
const handlers={},buttons=[],status={dataset:{},setAttribute(){},scrollIntoView(){}},form={elements:[],firstChild:{},querySelector(q){return q==='[name=employeeRole]:checked'?{value:role}:null},addEventListener(n,fn){handlers[n]=fn},insertBefore(n){buttons.push(n)},append(...nodes){buttons.push(...nodes)}};
const E=(type,label='')=>type==='p'?status:{type,textContent:label,dataset:{},disabled:false};
let role='Teacher',setupFailure=null,call=0,release;
const c={E,FormData:class{constructor(f){this.form=f}}};
vm.createContext(c);vm.runInContext(source,c);
c.advanceAgreementSubmit(form,()=>setupFailure,async fd=>{a.equal(fd.form,form);call++;await new Promise(r=>release=r)});
const top=buttons.find(b=>b.dataset.staffRecordSave),bottom=buttons.find(b=>b.dataset.agreementSave);
a.ok(top&&bottom);a.equal(top.type,'submit');a.equal(bottom.type,'submit');
for(const [r,label] of [['Owner','Owner'],['Admin','Admin'],['Teacher','Teacher'],['Employee','Worker']]){role=r;handlers.change();a.equal(top.textContent,'Save '+label+' Form · Cloud')}
(async()=>{
 setupFailure='Not ready';await handlers.submit({preventDefault(){}});a.match(status.textContent,/Not ready/);a.equal(call,0);
 setupFailure=null;const p=handlers.submit({preventDefault(){}});a.equal(top.disabled,true);a.equal(bottom.disabled,true);
 await handlers.submit({preventDefault(){}});a.equal(call,1);release();await p;a.equal(top.disabled,false);a.equal(bottom.disabled,false);
 const match=developer.match(/const enforcePackageControls=\(\)=>\{.*?\};/);
 a.ok(match);const data={tossPackages:{silver:{tabs:['Fees']},gold:{tabs:['Fees','Staff']},platinum:{tabs:['Fees','Staff','School Shop']}},packageSelect:{value:'silver'},modules:['Fees','Staff','School Shop'],controls:{Fees:{checked:true},Staff:{checked:true},'School Shop':{checked:true}}};
 vm.createContext(data);vm.runInContext(match[0]+'enforcePackageControls();',data);a.equal(data.controls.Fees.disabled,false);a.equal(data.controls.Staff.disabled,true);a.equal(data.controls.Staff.checked,false);a.equal(data.controls['School Shop'].checked,false);
 data.packageSelect.value='platinum';vm.runInContext('enforcePackageControls()',data);a.equal(data.controls['School Shop'].disabled,false);
 data.packageSelect.value='';vm.runInContext('enforcePackageControls()',data);a.equal(data.controls.Staff.disabled,false);
 a.match(developer,/enabledTabs:modules\.filter\(m=>controls\[m\]\.checked&&\(!tossPackages\[packageSelect\.value\]\|\|tossPackages\[packageSelect\.value\]\.tabs\.includes\(m\)\)\)/);
 console.log('PASS role-specific staff cloud-save form labels; shared validation and duplicate guard; package configuration restricted to chosen tier');
})().catch(e=>{console.error(e);process.exitCode=1});
