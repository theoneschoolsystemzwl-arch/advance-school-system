"""Separate public presentation controls; never copy private dashboard records."""
from pathlib import Path
def patch(file,a,b):
 p=Path(file);s=p.read_text();assert s.count(a)==1,(file,a[:100],s.count(a));p.write_text(s.replace(a,b,1))
p=Path('app.js')
s=p.read_text()
start=s.index('function banners(){')
end=s.index('\n',start)
assert 'Public Page · 10 Banners' in s[start:end]
s=s[:start]+'function banners(){advancePublicPageSettings();}'+s[end:]
p.write_text(s)
p=Path('app.js')
s=p.read_text().replace("'Public Banners & News'","'Public Page Settings'")
p.write_text(s)
patch('app.js','function publicPage(){',r'''
/* BEGIN TOSS PUBLIC PRESENTATION */
const advancePublicCategoriesFallback=['EXAM RESULT','FRIDAY TEST','TALENT TEST','SCHOOL TEST','TODAY FEE COLLECTION','MONTHLY PENDING FEES','OVERDUE ACCOUNTS','ADMISSION UPDATE','TEACHER ATTENDANCE','ADMIN ATTENDANCE','EMPLOYEE ATTENDANCE','STUDENT ATTENDANCE','ATTENDANCE ACHIEVEMENT','STUDENT LATE ARRIVAL','VISITOR RECORD','SCHOOL NOTICE','STUDENT BIRTHDAY','UPCOMING EXAM','SCHOOL ACTIVITIES','SCHOOL OVERVIEW'];
function advancePublicCategories(){
 const shared=typeof window.AdvanceRoyalDashboardCategories==='function'?window.AdvanceRoyalDashboardCategories():window.AdvanceRoyalDashboardCategories;
 return [...new Set([...advancePublicCategoriesFallback,...(Array.isArray(shared)?shared.map(v=>typeof v==='string'?v:v?.label||v?.name||'').filter(Boolean):[])])];
}
const advancePublicDefaultImage=i=>'/school-gallery/banner-'+String(i+1).padStart(2,'0')+'.jpg';
function advancePublicImage(src, fallback=''){
 return typeof src==='string'&&(/^\x2fschool-gallery\x2f(?:main-trio|banner-(?:0[1-9]|10))\.jpg$/.test(src)||/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src))?src:fallback;
}
function advancePublicDefaults(privateDraft=false){
 const categories=advancePublicCategories();
 return {title:'',subtitle:'',gallery:true,interval:5,jobs:privateDraft?S.jobs:'',admission:privateDraft?S.admission:'',
  photos:[{active:true,image:'/school-gallery/main-trio.jpg'},{active:true,image:advancePublicDefaultImage(0)},{active:true,image:advancePublicDefaultImage(1)}],
  slides:Array.from({length:10},(_,i)=>{const b=privateDraft?S.banners[i]||{}:{};return {active:true,mode:'auto',category:categories[i]||'SCHOOL NOTICE',title:b.title||'',text:b.text||'',image:advancePublicImage(b.image,advancePublicDefaultImage(i))};})};
}
function advancePublicDisplayConfig(){if(BOOT.publicPage===false){const c=advancePublicDefaults();return {...c,gallery:false,slides:c.slides.map(s=>({...s,active:false}))};}return BOOT.publicPage||advancePublicDefaults();}
function advancePublicDraft(){return S.publicPageConfig||advancePublicDefaults(true);}
function advancePublicCard(s){
 const img=advancePublicImage(s.image);
 return '<article class="royal-motion advance-public-card" data-tone="gold"><div class="royal-ribbon">'+esc(s.category)+'</div><div class="royal-face"><div class="royal-portrait">'+(img?'<img alt="School gallery" src="'+esc(img)+'">':'<span>✦</span>')+'</div><div class="royal-text"><strong>'+esc(s.title||s.category)+'</strong><small>'+esc(s.text||'')+'</small></div></div><div class="royal-result">SCHOOL UPDATE</div><div class="royal-progress"></div></article>';
}
function advancePublicHeader(){
 const photos=advancePublicDisplayConfig().photos.filter(p=>p.active&&advancePublicImage(p.image));
 return photos.length?'<img id="advance-public-header-photo" class="public-title-portrait" src="'+esc(photos[0].image)+'" alt="School gallery" width="640" height="480" fetchpriority="high">':'';
}
function advancePublicGallery(){
 const cfg=advancePublicDisplayConfig(),slides=cfg.slides.filter(s=>s.active&&s.mode==='auto');
 if(!cfg.gallery||!slides.length)return '';
 return '<section class="royal-dashboard advance-public-gallery"><div class="royal-gallery"><div class="royal-gallery-head"><b>✦ SCHOOL GALLERY</b><span>● AUTO PLAY</span></div><div id="advance-public-motion-stage">'+advancePublicCard(slides[0])+'</div></div></section>';
}
function advancePublicNews(){
 const rows=advancePublicDisplayConfig().slides.filter(s=>s.active);
 return '<section id="news" class="section"><div class="section-head"><h2>School News & Announcements</h2></div><div class="royal-dashboard advance-public-news">'+rows.map(advancePublicCard).join('')+'</div></section>';
}
let advancePublicTimer=null;
function advancePublicMount(){
 clearInterval(advancePublicTimer);advancePublicTimer=null;
 if(auth)return;
 const c=advancePublicDisplayConfig(),slides=c.slides.filter(s=>s.active&&s.mode==='auto'),photos=c.photos.filter(p=>p.active&&advancePublicImage(p.image));
 let i=0,j=0;
 if((!c.gallery||slides.length<2)&&photos.length<2)return;
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 advancePublicTimer=setInterval(()=>{
  if(auth){clearInterval(advancePublicTimer);advancePublicTimer=null;return;}
  const stage=document.getElementById('advance-public-motion-stage'),pic=document.getElementById('advance-public-header-photo');
  if(stage&&slides.length>1){i=(i+1)%slides.length;stage.innerHTML=advancePublicCard(slides[i]);}
  if(pic&&photos.length>1){j=(j+1)%photos.length;pic.src=photos[j].image;}
 },Math.max(3,Math.min(15,Number(c.interval)||5))*1000);
}
function advancePublicPageSettings(){
 if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud)return;
 const c=advancePublicDraft(),categories=advancePublicCategories(),ck=x=>x?' checked':'';
 const input=(name,label,value,max)=>'<label>'+esc(label)+'<input name="'+name+'" maxlength="'+max+'" value="'+esc(value||'')+'"></label>';
 const photo=(p,i)=>'<section class="advance-public-setting"><strong>Title picture '+(i+1)+'</strong><label><input type="checkbox" name="photoOn'+i+'"'+ck(p.active)+'> Active</label><img class="advance-public-preview" src="'+esc(advancePublicImage(p.image,'/school-gallery/main-trio.jpg'))+'" alt=""><label>Replace picture<input type="file" name="photo'+i+'" accept="image/jpeg,image/png,image/webp"></label></section>';
 const slide=(b,i)=>'<section class="advance-public-setting"><strong>Slide '+(i+1)+'</strong><label><input type="checkbox" name="active'+i+'"'+ck(b.active)+'> Active / Show on public page</label><label>Category<select name="category'+i+'">'+[...new Set([...categories,b.category])].filter(Boolean).map(v=>'<option value="'+esc(v)+'"'+(v===b.category?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label><label>Playback<select name="mode'+i+'"><option value="auto"'+(b.mode==='auto'?' selected':'')+'>Auto slideshow + public list</option><option value="static"'+(b.mode==='static'?' selected':'')+'>Public list only</option></select></label>'+input('title'+i,'Public headline',b.title,120)+'<label>Public description<textarea name="text'+i+'" maxlength="500" rows="2">'+esc(b.text||'')+'</textarea></label><img class="advance-public-preview" src="'+esc(advancePublicImage(b.image,advancePublicDefaultImage(i)))+'" alt=""><label>Replace slide picture<input type="file" name="image'+i+'" accept="image/jpeg,image/png,image/webp"></label></section>';
 showDialog('Public Page Settings','<form class="form advance-public-settings" data-public-page-form><p>Choose the same dashboard categories for up to ten public slides. Only explicitly enabled public content is published. Do not upload private student or fee records.</p><h3>Main Title & Pictures</h3>'+input('title','Public heading (blank = school name)',c.title,150)+input('subtitle','Public subtitle',c.subtitle,300)+'<label><input type="checkbox" name="gallery"'+ck(c.gallery)+'> Run slideshow under main banner</label><label>Seconds per slide / picture<select name="interval">'+[3,5,8,10,15].map(n=>'<option value="'+n+'"'+(n===c.interval?' selected':'')+'>'+n+' seconds</option>').join('')+'</select></label><div class="advance-public-settings-grid">'+c.photos.map(photo).join('')+'</div>'+input('jobs','Job advertisement',c.jobs,500)+input('admission','Admission advertisement',c.admission,500)+'<h3>10 Public Slides</h3><div class="advance-public-settings-grid">'+c.slides.map(slide).join('')+'</div><p data-public-settings-status role="status"></p><button class="primary" type="submit">Save & Publish Public Page</button></form>',true);
}
async function advancePublicCompress(file,previous){
 if(!file?.size){if(!previous?.startsWith('data:')||previous.length<=60000)return advancePublicImage(previous);file=await (await fetch(previous)).blob();}
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('Choose a JPG, PNG or WebP up to 8 MB.');
 const img=await createImageBitmap(file);
 try{const canvas=document.createElement('canvas');for(const side of [700,500,360,250]){const scale=Math.min(1,side/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const q of [.75,.6,.45,.3]){const data=canvas.toDataURL('image/jpeg',q);if(data.length<=60000)return data;}}throw Error('Picture could not be resized.');}finally{img.close();}
}
function advancePublicPublishable(c){
 return {...c,photos:c.photos.map(p=>p.active?p:{active:false,image:''}),slides:c.slides.map(s=>s.active?s:{active:false,mode:'static',category:'',title:'',text:'',image:''})};
}
document.addEventListener('submit',async e=>{
 const f=e.target.closest?.('[data-public-page-form]');if(!f)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(!owner()||WORKSPACE!=='owner'||!BOOT.cloud||f.dataset.busy)return;
 f.dataset.busy='1';const b=f.querySelector('button[type=submit]'),status=f.querySelector('[data-public-settings-status]');b.disabled=true;status.textContent='Preparing public slides…';
 try{
 const old=advancePublicDraft(),d=new FormData(f),v=(k,n)=>String(d.get(k)||'').trim().slice(0,n);
 const next={title:v('title',150),subtitle:v('subtitle',300),gallery:d.has('gallery'),interval:[3,5,8,10,15].includes(Number(d.get('interval')))?Number(d.get('interval')):5,jobs:v('jobs',500),admission:v('admission',500),photos:[],slides:[]};
 for(let i=0;i<3;i++)next.photos.push({active:d.has('photoOn'+i),image:await advancePublicCompress(d.get('photo'+i),old.photos[i].image)});
 for(let i=0;i<10;i++){const category=v('category'+i,100);if(!advancePublicCategories().includes(category)&&category!==old.slides[i].category)throw Error('Invalid slide category');next.slides.push({active:d.has('active'+i),mode:d.get('mode'+i)==='auto'?'auto':'static',category,title:v('title'+i,120),text:v('text'+i,500),image:await advancePublicCompress(d.get('image'+i),old.slides[i].image)});}
 if(!owner()||!BOOT.cloud)throw Error('Owner session changed.');
 const previous=S.publicPageConfig;S.publicPageConfig=next;
 if(!save()){if(previous===undefined)delete S.publicPageConfig;else S.publicPageConfig=previous;throw Error('Settings could not be queued.');}
 await BOOT.flush();
 status.textContent='Publishing selected public slides…';
 await window.AdvancePublishPublicPage(advancePublicPublishable(next));BOOT.publicPage=advancePublicPublishable(next);
 status.textContent='Public page published ✓';toast('Public page settings published successfully.');
 }catch(err){status.textContent=err?.message||'Could not publish public page. Please retry.';}finally{delete f.dataset.busy;b.disabled=false;}
},true);
/* END TOSS PUBLIC PRESENTATION */
function publicPage(){''')
patch('app.js',"banner()+'<div class=\"icon-strip\">'","banner()+advancePublicGallery()+'<div class=\"icon-strip\">'")
patch('app.js','<img class="public-title-portrait" src="/school-gallery/main-trio.jpg" alt="Three children in school uniforms" width="640" height="480" fetchpriority="high">',"""'+advancePublicHeader()+'""")
patch('app.js',"""<div class="advance-public-brand-title">'+advanceSchoolLogo(p)+'<h1 dir="auto">'+esc(p.name)+'</h1>""","""<div class="advance-public-brand-title">'+advanceSchoolLogo(p)+'<h1 dir="auto">'+esc(advancePublicDisplayConfig().title||p.name)+'</h1>""")
patch('app.js',"esc(p.vision)+'</p><p dir=\"auto\">'","esc(advancePublicDisplayConfig().subtitle||p.vision)+'</p><p dir=\"auto\">'")
p=Path('app.js');s=p.read_text()
a=s.index('<section id="news"',s.index('function publicPage(){'))
b=s.index('<section id="public-calendar"',a)
s=s[:a]+"'+advancePublicNews()+'"+s[b:]
s=s.replace("esc(S.jobs)", "esc(advancePublicDisplayConfig().jobs||S.jobs)",1).replace("esc(S.admission)", "esc(advancePublicDisplayConfig().admission||S.admission)",1)
# Mount timer following normal app rendering; no changes to authenticated dashboard layouts.
a="$('#root').innerHTML=auth?dashboard():publicPage();"
assert s.count(a)==1
s=s.replace(a,a+"advancePublicMount();",1)
p.write_text(s)
patch('bootstrap.js','function advanceCachedBranding(){',r'''async function advanceReadPublicPage(){
 try{
 const base='https://firestore.googleapis.com/v1/projects/'+config.projectId+'/databases/(default)/documents/advancePublicSchool/';
 const decode=v=>v?.stringValue??v?.booleanValue??(v?.integerValue!==undefined?Number(v.integerValue):v?.arrayValue?(v.arrayValue.values||[]).map(decode):v?.mapValue?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,decode(x)])):null);
 const read=async name=>{const r=await fetch(base+name+'?key='+encodeURIComponent(config.apiKey),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(3000)});if(!r.ok)return r.status===404?null:false;return Object.fromEntries(Object.entries((await r.json()).fields||{}).map(([k,v])=>[k,decode(v)]));};
 const [header,first,second]=await Promise.all(['page','page-slides-1','page-slides-2'].map(read));
 if(header===null)return null;
 if(!header||!first||!second||first.slides?.length!==5||second.slides?.length!==5)return false;
 return {...header,slides:[...first.slides,...second.slides]};
 }catch{return false;}
}
window.AdvancePublishPublicPage=async page=>{
 if(mode!=='owner'||!cloud||cloud.authentication.currentUser?.uid!==OWNER_UID)throw Error('Verified Owner required');
 const db=database(cloud),ref=name=>cloud.db.doc(db,'advancePublicSchool',name),{slides,...header}=page,batch=cloud.db.writeBatch(db);
 batch.set(ref('page'),header);batch.set(ref('page-slides-1'),{slides:slides.slice(0,5)});batch.set(ref('page-slides-2'),{slides:slides.slice(5,10)});await batch.commit();
};
function advanceCachedBranding(){''')
patch('bootstrap.js','const publicRead=advanceReadPublicSchool();','const publicRead=advanceReadPublicSchool(),publicPageRead=advanceReadPublicPage();')
patch('bootstrap.js','publicBranding:advanceCachedBranding(),logout:', 'publicBranding:advanceCachedBranding(),publicPage:await publicPageRead,logout:')
with Path('compact.css').open('a') as f:f.write(r'''
/* Public page slide deck uses same Royal card dimensions as the internal gallery. */
.advance-public-gallery,.advance-public-news{width:100%;box-sizing:border-box}
.advance-public-news{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:8px!important}
.advance-public-card{width:100%;min-width:0;box-sizing:border-box}
.advance-public-card .royal-text small{white-space:normal;overflow-wrap:anywhere}
.advance-public-setting{display:grid;gap:6px;padding:9px;border:1px solid #bc9c50;border-radius:9px;min-width:0}
.advance-public-setting label{display:grid;gap:4px}
.advance-public-setting label:has(input[type=checkbox]){display:flex;align-items:center;gap:7px}
.advance-public-settings-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
.advance-public-preview{max-width:100%;width:110px;height:75px;object-fit:contain;border-radius:6px}
#advance-public-header-photo{object-fit:cover}
@media(min-width:800px){.advance-public-settings-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
''')

# Validate actual emitted JavaScript and public-only rendering before deployment.
import subprocess
subprocess.run(['node','--check','app.js'],check=True)
subprocess.run(['node','--check','bootstrap.js'],check=True)
subprocess.run(['node','-e',r'''
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('app.js','utf8').split('/* BEGIN TOSS PUBLIC PRESENTATION */')[1].split('/* END TOSS PUBLIC PRESENTATION */')[0];
const c={window:{AdvanceRoyalDashboardCategories:['OTHER CATEGORY']},document:{addEventListener(){}},BOOT:{},S:{jobs:'',admission:'',banners:[]},auth:null,esc:x=>String(x).replace(/</g,'&lt;').replace(/"/g,'&quot;'),owner:()=>true,WORKSPACE:'owner',showDialog:(t,h)=>c.dialog=h};c.BOOT.cloud=true;vm.createContext(c);vm.runInContext(source,c);
const run=x=>vm.runInContext(x,c);
assert.equal(run('advancePublicDefaults().slides.length'),10);
assert.ok(run('advancePublicCategories().includes("OTHER CATEGORY")'));
run('BOOT.publicPage=advancePublicDefaults(); BOOT.publicPage.slides[0].active=false; BOOT.publicPage.slides[0].title="PRIVATE HIDDEN"; BOOT.publicPage.slides[1].mode="static"; BOOT.publicPage.slides[1].title="VISIBLE STATIC"');
assert.doesNotMatch(run('advancePublicNews()'),/PRIVATE HIDDEN/);assert.match(run('advancePublicNews()'),/VISIBLE STATIC/);assert.doesNotMatch(run('advancePublicGallery()'),/VISIBLE STATIC/);
assert.equal(run('advancePublicPublishable(BOOT.publicPage).slides[0].title'),'');
run('BOOT.publicPage=false');assert.equal(run('advancePublicGallery()'),'');assert.doesNotMatch(run('advancePublicNews()'),/royal-motion/);
run('advancePublicPageSettings()');assert.equal((c.dialog.match(/name="active\d+"/g)||[]).length,10);
console.log('PASS: separate public settings, shared category choices, ten slides, hide inactive content, static and auto modes, fail closed');
'''],check=True)
