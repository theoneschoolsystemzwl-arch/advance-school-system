const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.argv[2],get=f=>fs.readFileSync(path.join(root,f),'utf8');
const app=get('app.js'),release=JSON.parse(get('release-version.json')),css=get('school-theme.css');
assert.equal(release.designPilot,'toss-studio-v1');assert.equal(release.schoolId,'S17');
assert.ok(css.includes('TOSS Studio · S17 design pilot'));
assert.ok(!css.includes('S17-only Dark Navy & Gold'));
assert.ok(css.includes('S17-only Futuristic LED executive dashboard'));
assert.ok(get('index.html').includes('school-theme.css?v='+release.version+'-studio-v1'));
assert.ok(get('index.html').includes('bootstrap.js?v='+release.version+'-studio-v1'));
assert.ok(get('bootstrap.js').includes('app.js?v='+release.version+'-studio-v1'));
const s=app.slice(app.indexOf('function studioGroupIcon('),app.indexOf('let bottomNavObserver=null;'));
const own='<section class="hero smallhero advance-compact-owner"><div class="owner"><img class="avatar" alt="Owner photo" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><div><div class="advance-school-title"><h1>Example School System</h1></div><small class="advance-owner-id">Owner · O1</small><strong>Example Owner</strong><small>School Owner</small><small>example@example.com</small><div class="advance-owner-settings"><button>Owner Settings</button></div></div></div></section>';
const c={window:{AdvanceActiveSessionCard:()=>'<button class="advance-active-session-card">2026 · Active</button>',AdvanceRoyalDashboard:()=>'<section class="royal-dashboard"><div class="panel">Dashboard data</div></section>',AdvanceDashboardSlides:()=>'<section class="s17-led">Live metrics</section>'},document:{documentElement:{dataset:{language:'en'}}},GROUPS:['Session','Admission','Fees','Staff','Attendance','Exam'],allowed:n=>true,esc:x=>String(x),group:-1,tab:0,ownerSettingsOpen:false,advanceDashboardActivity(){},advanceIdleDirty:false,academicContentOpen:false,advanceDashboardAccess:()=>true,head:()=>'<header class="top compact-top"><div class="actions"><button>Urdu</button><button>Restart</button><button>Public Page</button><button>Logout</button></div></header>',banner:()=>own,button:(a,l,cls='')=>'<button data-action="'+a+'" class="'+cls+'">'+l+'</button>',owner:()=>true,auth:{role:'Owner',name:'Example',id:'O1'},advanceBirthdayAccess:()=>true,advanceNumberedTab:n=>'<button class="advance-compact-subtab"><span class="advance-tab-number">'+n+'</span><span class="advance-tab-label">Fee Ledger</span></button>',advanceModuleSearchForm:()=>'<form class="family-global-search"><label><input type="search" placeholder="Search account"></label><button>Search</button></form>',advanceModuleAccessLabel:()=> 'Edit access',globalFamilySearch:null,academicTabNav:null};
const run=vm.runInNewContext(s+';({dashboard,studioWorkspace})',c);
const full=run.dashboard();assert.equal((full.match(/class="studio-launch"/g)||[]).length,6);assert.equal((full.match(/class="studio-icon"/g)||[]).length,12);assert.ok(full.includes('Dashboard data'));assert.ok(full.includes('Live metrics'));
c.allowed=n=>n>=11&&n<=15;assert.equal((run.studioWorkspace().match(/class="studio-launch"/g)||[]).length,1);
assert.ok(run.studioWorkspace().includes('data-i="2"'));assert.ok(!run.studioWorkspace().includes('data-i="0"'));
c.allowed=()=>false;assert.equal(run.studioWorkspace(),'');
c.allowed=()=>true;c.group=2;const fee=run.dashboard();assert.ok(!fee.includes('studio-workspace'));assert.ok(fee.includes('Search account'));assert.ok(fee.includes('Fee Ledger'));
c.group=-1;c.document.documentElement.dataset.language='ur';const ur=run.dashboard();assert.ok(ur.includes('سکول ماڈیولز'));assert.ok(ur.includes('حاضری'));
console.log('PASS original group permission logic, English/Urdu quick launch, existing dashboard and module search preserved');
if(process.env.STUDIO_BROWSER_TEST==='1'){
 (async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({executablePath:process.env.STUDIO_CHROME||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const styles=['styles.css','academic.css','language.css','admission.css','compact.css','school-theme.css'].map(get).join('\n');
  try{
   for(const [width,content,lang,theme] of [[360,full,'en','prism-ocean'],[390,ur,'ur','garden-studio'],[390,fee,'en','prism-ocean'],[768,full,'en','royal-mosaic'],[1200,fee,'en','nordic-canvas']]){
    const page=await browser.newPage({viewport:{width,height:850}});
    await page.setContent('<html data-toss-school-theme="S17" data-language="'+lang+'" data-advance-theme="'+theme+'"><head><style>'+styles+'</style></head><body><div id="root">'+content+'</div></body></html>');
    const measured=await page.evaluate(()=>{const root=document.querySelector('#root'),bottom=document.querySelector('.bottom'),targets=[...document.querySelectorAll('.studio-launch,.bottom button,.advance-compact-subtab')];return{rootWidth:root.scrollWidth,viewport:window.innerWidth,navHeight:bottom.getBoundingClientRect().height,minTouch:Math.min(...targets.map(x=>x.getBoundingClientRect().height)),count:targets.length}});
    console.log('Viewport',width,lang,theme,JSON.stringify(measured));
    assert.ok(measured.rootWidth<=measured.viewport+2,'horizontal overflow');
    assert.ok(measured.minTouch>=44,'touch target is too small');
    assert.ok(measured.navHeight>=50&&measured.navHeight<110,'nav layout');
    await page.close();
   }
  }finally{await browser.close()}
  console.log('PASS responsive mobile / tablet / desktop design at five viewport and language states');
 })().catch(e=>{console.error(e);process.exitCode=1});
}
