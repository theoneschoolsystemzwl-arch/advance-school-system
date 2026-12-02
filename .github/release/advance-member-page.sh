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
p.write_text(s)
PY
node --check role-accounts.js
cat >> compact.css <<'CSS'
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
vm.runInNewContext(section('function leaveMemberPage()','function formField(')+section('async function openWorkspace(','function dashboard(')+section("document.querySelector('#dialog').addEventListener('close'","async function syncExistingAdmins("),c);
(async()=>{const p={role:'Teacher',id:'T1',permissions:{1:'read'}};await c.openWorkspace({}, {auth:c.portalAuth},p,1);a.equal(profile,p);a.equal(root.style.display,'none');a.equal(closes,1);a.equal(signouts,0);a.ok(c.portalPage.isConnected);await c.logout();a.equal(signouts,1);a.equal(root.style.display,'');a.equal(c.portalPage,null);a.equal(c.portalAuth,null)})().catch(e=>{console.error(e);process.exitCode=1});
JS
