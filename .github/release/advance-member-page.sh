#!/usr/bin/env bash
set -euo pipefail
python3 - <<'PY'
from pathlib import Path
p=Path('role-accounts.js')
s=p.read_text()
def once(old,new):
    global s
    assert s.count(old)==1, (old[:100],s.count(old))
    s=s.replace(old,new,1)
once("let ctxPromise,portalAuth,portalTimer,portalEpoch=0,portalId='';","let ctxPromise,portalAuth,portalTimer,portalEpoch=0,portalId='',portalPage=null,portalRootDisplay='';")
once("async function logout(){portalEpoch++;portalId='';clearInterval(portalTimer);if(portalAuth){const {f}=await context();await f.auth.signOut(portalAuth).catch(()=>{});}document.querySelector('#dialog').close()}","""function leaveMemberPage(){
 if(!portalPage)return;
 portalPage.remove();portalPage=null;
 document.querySelector('#root').style.display=portalRootDisplay;
}
async function logout(){
 portalEpoch++;portalId='';clearInterval(portalTimer);
 const oldAuth=portalAuth;portalAuth=null;
 try{if(oldAuth){const {f}=await context();await f.auth.signOut(oldAuth)}}finally{leaveMemberPage();const d=document.querySelector('#dialog');if(d.open)d.close()}
}""")
once("return}dashboard(box,x,p,epoch)}","""return}mountMemberPage(x,p,epoch)}
function mountMemberPage(x,p,epoch){
 const root=document.querySelector('#root'),d=document.querySelector('#dialog');
 const page=E('main');page.id='advance-member-page';page.className='wrap advance-member-page';
 const header=E('header');header.className='member-page-heading';
 header.append(E('h2','Advance School System'),B('اردو / English',()=>window.AdvanceLanguage?.toggle()));
 const content=E('div');content.className='member-page-content';page.append(header,content);
 dashboard(content,x,p,epoch);
 portalRootDisplay=root.style.display;root.after(page);portalPage=page;root.style.display='none';
 if(d.open)d.close();
}""")
once("if(document.querySelector('#dialog').open)return;if(portalAuth){","if(document.querySelector('#dialog').open||portalPage?.isConnected)return;if(portalAuth){")
once("function dashboard(box,x,p,epoch){box.replaceChildren();","""function teacherDashboard(box,x,p,epoch){
 box.replaceChildren();
 const school=E('section');school.className='hero smallhero advance-compact-owner';
 const title=E('div');title.className='advance-school-title';title.append(E('h1','The One School System Zafarwal Center'));
 const profile=E('div');profile.className='owner';
 const photo=E(/^data:image\\/(jpeg|png|webp);base64,/.test(p.photo||'')?'img':'span');
 photo.className='avatar';if(photo.tagName==='IMG'){photo.src=p.photo;photo.alt='Teacher photo'}else{photo.classList.add('advance-admin-avatar-placeholder');photo.textContent=String(p.name||p.id||'T').slice(0,1)}
 const info=E('div');const id=E('small','Teacher · '+p.id);id.className='advance-owner-id';info.append(id,E('strong',p.name||p.id),E('small',p.designation||'Teacher'),E('small',p.loginId||p.id),B('Logout',logout));
 profile.append(photo,info);school.append(title,profile);box.append(school);
 const nav=E('div');nav.className='navgroups member-teacher-nav';const sub=E('div');sub.className='subnav numbered-tabs member-teacher-nav';const panel=E('section');panel.className='panel';
 const home=()=>{sub.replaceChildren();panel.replaceChildren(E('h2','Dashboard'),E('p','Your assigned classes, attendance and results require a class-scoped school data connection. No live school records are available in this Teacher session.'))};
 const groups=new Map();
 for(const [key,label] of advancePermissionRows(false)){
  const grant=p.permissions?.[key];if(!['read','write'].includes(grant))continue;
  const group=String(label).split(' · ')[0];if(!groups.has(group))groups.set(group,[]);groups.get(group).push({label});
 }
 const dash=B('Dashboard',home);dash.className='primary';box.append(dash,nav,sub,panel);
 for(const [group,rows] of groups){nav.append(B(group,()=>{sub.replaceChildren();for(const item of rows){sub.append(B(item.label,()=>panel.replaceChildren(E('h2',item.label),E('p','This authorized module is not connected to the secure Teacher workspace yet. No records can be viewed or changed here.'))))}panel.replaceChildren(E('h2',group),E('p','Select an authorized tab.'))}))}
 home();
 clearInterval(portalTimer);portalTimer=setInterval(async()=>{if(epoch!==portalEpoch||!box.isConnected){clearInterval(portalTimer);return}try{const m=await call(x.app,{action:'me'});if(m.mustChange||m.profile.role!=='Teacher')throw Error('Account access ended');if(JSON.stringify(m.profile)!==JSON.stringify(p))teacherDashboard(box,x,m.profile,epoch)}catch(e){await logout();toast('Account access ended. Login again.')}},30000);
}
function dashboard(box,x,p,epoch){if(p.role==='Teacher')return teacherDashboard(box,x,p,epoch);box.replaceChildren();""")
once("Owner authorization is required to change another Admin’s roles","Owner authorization is required to change another account permissions")
p.write_text(s)
p=Path('employee.js')
s=p.read_text()
once("!owner()&&r.role==='Admin'&&auth.id!==id","!owner()&&['Admin','Teacher'].includes(r.role)&&auth.id!==id")
once("View only · Only Owner or an authorized Admin can edit another Admin’s roles.","View only · Only Owner or an authorized Admin can edit account permissions.")
once("Read = view, Edit = view and change. Partial permissions currently disable shared workspace access.","Read = view, Edit = view and change. Teacher module data access requires a secure module connection.")
once("const next=Object.fromEntries(controls.map(({k,read,edit})=>[k,edit.checked?'write':read.checked?'read':'none']));","const next={...Object.fromEntries(Array.from({length:25},(_,i)=>[String(i+1),'none'])),...Object.fromEntries(controls.map(({k,read,edit})=>[k,edit.checked?'write':read.checked?'read':'none']))};")
p.write_text(s)
PY
node --check employee.js
node --check role-accounts.js
cat >> compact.css <<'CSS'
.member-teacher-nav{display:flex;flex-wrap:wrap;gap:6px}.member-teacher-nav button{flex:1 1 100px;min-width:0;white-space:normal}.advance-member-page .advance-compact-owner .owner{display:flex;align-items:center;gap:10px}.advance-member-page .advance-compact-owner .owner strong{display:block}.advance-member-page .advance-compact-owner .owner small{display:block}
.advance-member-page{max-width:1050px;margin:0 auto;padding:12px 10px calc(18px + env(safe-area-inset-bottom));min-height:100dvh;box-sizing:border-box}
.member-page-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#174d43;color:white;padding:10px 12px;border-radius:10px;margin-bottom:10px}
.member-page-heading h2{margin:0;font-size:1.1rem}.member-page-heading button{flex-shrink:0}
.member-page-content{display:grid;gap:10px}.member-page-content .member-permission-row{overflow-wrap:anywhere}
CSS
node <<'JS'
const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const s=fs.readFileSync('role-accounts.js','utf8');
const section=(start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)+start.length));
let closes=0,signouts=0,profile=null,handler;
const root={style:{display:''},after(p){p.isConnected=true}};
const d={open:true,close(){this.open=false;closes++;handler?.()},addEventListener(_,fn){handler=fn}};
const E=()=>({append(){},remove(){this.isConnected=false}});
const c={E,B:()=>({}),document:{querySelector:q=>q==='#root'?root:d},window:{AdvanceFirebase:{enterAdmin:async()=>{throw Error('unexpected Admin routing')}}},dashboard:(box,x,p)=>{profile=p},portalPage:null,portalRootDisplay:'',portalAuth:{currentUser:{uid:'teacher'}},portalEpoch:1,portalId:'T1',portalTimer:null,clearInterval(){},context:async()=>({f:{auth:{signOut:async()=>{signouts++}}}})};
vm.runInNewContext(section('function leaveMemberPage()','function formField(')+section('async function openWorkspace(','function teacherDashboard(')+section("document.querySelector('#dialog').addEventListener('close'","async function syncExistingAdmins("),c);
(async()=>{const p={role:'Teacher',id:'T1',permissions:{1:'read'}};await c.openWorkspace({}, {auth:c.portalAuth},p,1);a.equal(profile,p);a.equal(root.style.display,'none');a.equal(closes,1);a.equal(signouts,0);a.ok(c.portalPage.isConnected);await c.logout();a.equal(signouts,1);a.equal(root.style.display,'');a.equal(c.portalPage,null);a.equal(c.portalAuth,null)})().catch(e=>{console.error(e);process.exitCode=1});
JS
