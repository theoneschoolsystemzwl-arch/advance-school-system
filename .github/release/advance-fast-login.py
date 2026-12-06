"""Keep authentication authoritative while removing startup network waterfalls."""
import re, sys
from pathlib import Path

def replace(s, old, new):
    assert s.count(old)==1, f'Fast login anchor not unique: {old[:100]}'
    return s.replace(old,new,1)

def apply(root):
    p=root/'bootstrap.js'
    s=p.read_text()
    s=replace(s,'async function verifyWorkspaceLogin(f){','async function verifyWorkspaceLogin(f,deferManifest=false){')
    anchor="if(!user||user.uid!==OWNER_UID)throw Error('This account is not authorized for the school workspace.');"
    s=replace(s,anchor,anchor+'\n if(deferManifest)return; // loadCloud validates the server manifest before any workspace is rendered.')
    s=replace(s,'await verifyWorkspaceLogin(f);','await verifyWorkspaceLogin(f,true);')
    s=replace(s,'window.AdvanceFirebase={','window.AdvanceFirebase={prepareLogin:()=>firebase().catch(()=>{}),')
    # Verify permissions before reload; resumeAdmin performs the binding once.
    s=replace(s,'async function adminContext(base,authentication,id){','async function adminContext(base,authentication,id,bind=true){')
    s=replace(s,"await f.db.setDoc(f.db.doc(db,snap.data().role==='Teacher'?'advanceTeacherBindings':'advanceAdminBindings',authentication.currentUser.uid),{id});","if(bind)await f.db.setDoc(f.db.doc(db,snap.data().role==='Teacher'?'advanceTeacherBindings':'advanceAdminBindings',authentication.currentUser.uid),{id});")
    s=replace(s,'const x=await adminContext(base,authentication,id);await base.auth.setPersistence','const x=await adminContext(base,authentication,id,false);await base.auth.setPersistence')
    script_chain=re.search(r"await splashMinimum;((?:await script\('[^']+'\);)+)",s)
    assert script_chain
    paths=re.findall(r"await script\('([^']+)'\);",script_chain[1])
    assert len(paths)==5
    s=replace(s,script_chain[0],"advanceStartupStatus('Opening dashboard…');for(const src of advanceStartupScripts)await script(src);")
    start=s.index('async function main(){')
    end=s.index('let raw=sessionStorage.getItem(TICKET);',start)
    s=s[:start]+'''const advanceStartupScripts=['''+','.join(repr(x) for x in paths)+'''];
function advanceStartupStatus(text){const e=document.getElementById('developer-status');if(e)e.textContent=text;}
function advancePreloadScripts(){for(const src of advanceStartupScripts){const link=document.createElement('link');link.rel='preload';link.as='script';link.href=src;document.head.append(link);}}
async function advanceStartupWait(fn){
 let warning,timer;
 try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{
  warning=setTimeout(()=>advanceStartupStatus('Slow connection. Still loading securely…'),12000);
  timer=setTimeout(()=>{const e=Error('School data is taking too long to load.');e.code='deadline-exceeded';reject(e)},60000);
 })]);}finally{clearTimeout(warning);clearTimeout(timer);}
}
function advanceStartupFailure(e,session){
 const root=document.getElementById('root');root.textContent='Workspace could not load: '+(e.code||e.message)+'. Existing data unchanged. ';
 const retry=document.createElement('button');retry.textContent='Retry loading';retry.onclick=()=>location.reload();root.append(retry);
 const back=document.createElement('button');back.textContent='Return to login';back.onclick=()=>{sessionStorage.removeItem(session);location.reload()};root.append(back);
}
async function main(){
 advancePaintStartup(advanceCachedBranding());advancePreloadScripts();
 const adminSession=sessionStorage.getItem(ADMIN_SESSION),ownerSession=sessionStorage.getItem('advance-cloud-owner-v1')==='1';
 const resuming=!!(adminSession||ownerSession);
 const publicRead=resuming?Promise.resolve():advanceReadPublicSchool();
 let publicPageRead=resuming?null:advanceReadPublicPage();
 if(adminSession){try{advanceStartupStatus('Checking login…');await advanceStartupWait(async()=>{const f=await firebase();advanceStartupStatus('Loading school data…');await resumeAdmin(f,adminSession)})}catch(e){advanceStartupFailure(e,ADMIN_SESSION);return}}
 else if(ownerSession){try{advanceStartupStatus('Checking login…');await advanceStartupWait(async()=>{const f=await firebase();advanceStartupStatus('Loading school data…');await loadCloud(f)})}catch(e){advanceStartupFailure(e,'advance-cloud-owner-v1');return}}
 '''+s[end:]
    s=replace(s,"await publicRead;","await publicRead;\nif(!publicPageRead)publicPageRead=advanceReadPublicPage();\nconst needsPublicPageBeforeRender=!resuming||(config.projectId==='advance-school-system-zwl-2026'&&mode==='owner'&&!initial?.publicCalendarSetupV1&&!initial?.publicPageConfig);")
    s=replace(s,"publicBranding:advanceCachedBranding(),publicPage:await publicPageRead,","publicBranding:initial?.school?publicSchoolFields(initial.school):advanceCachedBranding(),publicPage:needsPublicPageBeforeRender?await publicPageRead:false,")
    s=replace(s,"window.AdvanceUpdateReady=async()=>","if(!needsPublicPageBeforeRender){const boot=window.__advanceBoot;boot.publicPageReady=publicPageRead.then(page=>{boot.publicPage=page;return page;});}\nwindow.AdvanceUpdateReady=async()=>")
    p.write_text(s)
    p=root/'app.js';s=p.read_text()
    s=replace(s,'advancePublicRefreshBusy=true;try{await BOOT.flush();','advancePublicRefreshBusy=true;try{await BOOT.publicPageReady;await BOOT.flush();')
    p.write_text(s)
    p=root/'role-accounts.js';s=p.read_text()
    s=replace(s,"const box=dialog('Welcome to Advance School');","const box=dialog('Welcome to Advance School');void window.AdvanceFirebase.prepareLogin();")
    s=replace(s,"b.disabled=true;try{await fn(m)}catch(e){m.textContent=e.message||'Operation failed'}finally{b.disabled=false}","b.disabled=true;let loginTimer;if(label==='Login'){m.textContent='Checking login…';loginTimer=setTimeout(()=>{m.textContent='Slow connection. Still checking securely…'},12000)}try{await fn(m)}catch(e){m.textContent=e.message||'Operation failed'}finally{clearTimeout(loginTimer);b.disabled=false}")
    s=replace(s,"submit(f,'Login',async()=>{","submit(f,'Login',async m=>{")
    s=replace(s,"await openWorkspace(box,x,v.profile,epoch);","m.textContent='Opening dashboard…';await openWorkspace(box,x,v.profile,epoch);")
    p.write_text(s)

if __name__=='__main__': apply(Path(sys.argv[1]))
