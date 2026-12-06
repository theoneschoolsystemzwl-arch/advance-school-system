from pathlib import Path
def patch(file,a,b):
 p=Path(file);s=p.read_text();assert s.count(a)==1,(file,a[:80],s.count(a));p.write_text(s.replace(a,b,1))
# Only these explicitly public fields ever leave the private workspace.
patch('bootstrap.js','function advanceCachedBranding(){',"""const publicSchoolKeys=['name','owner','phone','address','logo','photo','uiTheme','uiDesign'];
const publicSchoolThemeIds=["prism-ocean","royal-mosaic","garden-studio","sunset-gallery","nordic-canvas","candy-boutique","desert-atlas","alpine-paper","midnight-jewel","noir-aurora","velvet-lounge","cosmic-onyx"];
function publicSchoolFields(source){
 const limits={name:150,owner:150,phone:100,address:500,logo:350000,photo:350000},out={};
 for(const k of publicSchoolKeys){if(k==='uiDesign'){const a=typeof source?.uiDesign==='string'?source.uiDesign.split(':'):[];if(a.length===2&&['classic','seventeen','erp','bento','crystal','premium'].includes(a[0])&&publicSchoolThemeIds.includes(a[1]))out.uiDesign=source.uiDesign;continue;}if(k==='uiTheme'){if(publicSchoolThemeIds.includes(source?.uiTheme))out.uiTheme=source.uiTheme;continue;}let v=typeof source?.[k]==='string'?source[k]:'';out[k]=v.length<=limits[k]?v:'';}
 return out;
}
async function advanceReadPublicSchool(){
 try{
 const url='https://firestore.googleapis.com/v1/projects/'+config.projectId+'/databases/(default)/documents/advancePublicSchool/branding?key='+encodeURIComponent(config.apiKey);
 const r=await fetch(url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(2800)});
 if(!r.ok)return null;const data=(await r.json()).fields||{},profile=publicSchoolFields(Object.fromEntries(publicSchoolKeys.map(k=>[k,data[k]?.stringValue||''])));
 try{localStorage.setItem('toss-public-branding-v1',JSON.stringify(profile))}catch{}advancePaintStartup(profile);return profile;
 }catch{return null;}
}
let lastPublicSchool='';
async function publishPublicSchool(source){
 if(mode!=='owner'||!cloud||cloud.authentication.currentUser?.uid!==OWNER_UID)return;
 const p=publicSchoolFields(source),serialized=JSON.stringify(p);if(serialized===lastPublicSchool)return;
 const ref=cloud.db.doc(database(cloud),'advancePublicSchool','branding');
 await cloud.db.setDoc(ref,p);lastPublicSchool=serialized;try{localStorage.setItem('toss-public-branding-v1',serialized)}catch{}
}
window.AdvancePublishPublicSchool=publishPublicSchool;
function advanceSchoolHeartbeat(){
 if(!cloud||!['owner','admin'].includes(mode)||!cloud.authentication.currentUser)return;
 let last=0,busy=false;
 async function beat(){
  if(document.visibilityState!=='visible'||busy||Date.now()-last<90000||!cloud.authentication.currentUser)return;
  busy=true;try{await cloud.db.setDoc(cloud.db.doc(database(cloud),'advancePublicSchool','presence'),{seenAt:cloud.db.serverTimestamp()});last=Date.now()}catch{}finally{busy=false;}
 }
 void beat();setInterval(beat,120000);document.addEventListener('visibilitychange',beat);
}
function advanceCachedBranding(){""")
patch('bootstrap.js',"async function main(){advancePaintStartup(advanceCachedBranding());const splashMinimum", "async function main(){advancePaintStartup(advanceCachedBranding());const publicRead=advanceReadPublicSchool();const splashMinimum")
patch('bootstrap.js',"window.__advanceBoot={mode,initial,adminProfile,persist,flush,cloud:!!cloud,publicBranding:advanceCachedBranding(),logout:window.AdvanceFirebase.logout};", """await publicRead;
if(initial?.school&&mode==='owner'&&cloud){advancePaintStartup(initial.school);void publishPublicSchool(initial.school).catch(()=>{});}
advanceSchoolHeartbeat();
window.__advanceBoot={mode,initial,adminProfile,persist,flush,cloud:!!cloud,publicBranding:advanceCachedBranding(),logout:window.AdvanceFirebase.logout};""")
patch('app.js', "if(kind==='profile'||kind==='school-profile')advanceRememberBranding();", """if(kind==='profile'||kind==='school-profile'){advanceRememberBranding();try{await window.AdvancePublishPublicSchool?.(S.school)}catch{toast('Profile saved. Public branding synchronization pending; reopen Owner workspace to retry.')}}""")

# Public page presentation is separate from the internal dashboard build.
import runpy
runpy.run_path(str(Path(__file__).with_name('advance-public-page.py')))
