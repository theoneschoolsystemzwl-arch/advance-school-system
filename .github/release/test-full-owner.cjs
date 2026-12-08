const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const root=process.argv[2],read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('app.js'),academic=read('academic.js'),boot=read('bootstrap.js');
const pick=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const ctx={auth:{role:'Admin',id:'A3'},BOOT:{cloud:true,adminProfile:{fullOwnerAuthority:false}},WORKSPACE:'owner',window:{},editor:()=>true,owner:()=>ctx.auth?.role==='Owner',advanceFullAdmin:()=>ctx.WORKSPACE==='owner'&&ctx.BOOT.cloud&&ctx.auth?.role==='Admin',today:()=> '2026-12-06',active:()=>null,A:{sessions:[]},wizardManagerInput:{name:'2027',start:'2027-01-01',end:'2027-12-31'},wizardManagerCreateOpen:false,wizardManagerOpen:false,wizardEditingTemplate:()=>false,wizardLiveSession:()=>null,metrics:()=>'',esc:String,wizardSessionStatus:s=>s.status,wizardSessionProtected:()=>false,wizardManagerChoice:3,wizardManagerUnlocked:0,transferPanelOpen:false,wizardManagerLabel:n=>n+' terms',field:()=>'',wizardManagerInputDefault:()=>({name:'2027',start:'2027-01-01',end:'2027-12-31'}),WIZARD_DEFAULT_REVISION:3};
vm.createContext(ctx);
vm.runInContext(pick(app,'function advanceSchoolOwnerAuthority(){','function advanceAdminGatePermissions()'),ctx);
vm.runInContext(pick(academic,'function transferAuthorized(){',"document.addEventListener('click'"),ctx);
vm.runInContext(pick(academic,'function wizardCanCreateSession(){','function wizardManagerReadForm('),ctx);
const check=(role,grant,allowed)=>{ctx.auth={role,id:'A3'};ctx.BOOT.adminProfile.fullOwnerAuthority=grant;assert.equal(ctx.advanceSchoolOwnerAuthority(),allowed);assert.equal(ctx.transferAuthorized(),allowed);if(role==='Admin'||role==='Owner'){const html=ctx.wizardManagerPage();assert.equal(html.includes('data-transfer-toggle'),allowed);assert.match(html,/data-wizard-create-toggle/)}};
check('Admin',false,false);check('Admin',true,true);check('Teacher',true,false);check('Owner',false,true);check('Admin',false,false);
const proof=vm.runInNewContext(pick(boot,'function verifiedFullOwnerGrant(','function schoolOwnerAuthority(')+';verifiedFullOwnerGrant');
assert.equal(proof({fullOwnerAuthority:true,grantedToUid:'A'},'A'),true);
assert.equal(proof({fullOwnerAuthority:true,grantedToUid:'B'},'A'),false);
assert.equal(proof({canEditRoles:true,grantedToUid:'A'},'A'),false);
assert.equal(proof(undefined,'A'),false);
assert.match(read('role-accounts.js'),/if\(!owner\(\)\|\|roleOf\(id\)!=='Admin'\)/);
assert.match(read('employee.js'),/Full Owner Authority · Admin = Owner/);
assert.match(app,/master=owner\(\)&&advanceIsMaster\(\)/);
assert.match(app,/function profile\(\)\{if\(!owner\(\)\)/);
console.log('PASS A3 full-owner toggle, Create Session, Transfer visibility/handler, revocation, Teacher denial, UID-bound authority, actual Owner and Master separation');

// Exercise real compiled appearance handlers with the UID-verified full-Owner grant.
// A stale public theme must not override an authorized Admin's saved school value.
(async()=>{
 const appearance=pick(app,'/* Owner-only school theme selection;','/* TOSS Studio quick-launch');
 const handlers=[],events=[],saves=[],published=[];
 const c={auth:{role:'Admin',id:'A2'},BOOT:{mode:'admin',cloud:true,adminProfile:{fullOwnerAuthority:true},publicBranding:{uiTheme:'prism-ocean',uiDesign:'classic:prism-ocean'},flush:async()=>events.push('flush')},WORKSPACE:'owner',S:{school:{uiTheme:'desert-atlas',uiDesign:'classic:desert-atlas'}},ownerSettingsOpen:true,window:{AdvancePublishPublicSchool:async s=>published.push({...s})},document:{documentElement:{dataset:{language:'en'}},addEventListener:(name,fn)=>{if(name==='click')handlers.push(fn)}},esc:String,render(){},toast:t=>events.push(t),save:()=>{saves.push({...c.S.school});return true},advanceRememberBranding(){}};
 c.owner=()=>c.auth.role==='Owner';c.advanceFullAdmin=()=>c.auth.role==='Admin'&&c.BOOT.cloud&&c.WORKSPACE==='owner';
 vm.createContext(c);
 vm.runInContext(pick(app,'function advanceSchoolOwnerAuthority(){','function advanceAdminGatePermissions()'),c);
 vm.runInContext(appearance,c);
 assert.equal(handlers.length,2);
 assert.equal(c.advanceThemeSaved(),'desert-atlas');
 assert.equal(c.advanceDesignOwn(),true);
 for(const [id,style,theme] of [['A2','luxe','nordic-canvas'],['A3','erp','midnight-jewel']]){
   c.auth.id=id;assert.match(c.advanceDesignPanel(),/data-design-style/);
   assert.equal(await c.advanceDesignSelect(style,theme),true);
   assert.equal(c.S.school.uiDesign,style+':'+theme);
   assert.equal(c.advanceDesignSaved().id,style);
   assert.equal(c.advanceDesignSaved().theme,theme);
   assert.equal(c.BOOT.publicBranding.uiDesign,style+':'+theme);
 }
 // Switch Classic and save the theme by the real click handler.
 assert.equal(await c.advanceDesignSelect('classic','garden-studio'),true);
 const button=(attr,value)=>({disabled:false,dataset:attr==='data-theme-choice'?{themeChoice:value}:{},hasAttribute:a=>a===attr});
 const click=(attr,value)=>handlers[0]({target:{closest:()=>button(attr,value)}});
 await click('data-theme-choice','sunset-gallery');
 assert.match(c.advanceThemePanel(),/data-advance-theme-save/);
 await click('data-advance-theme-save');
 assert.equal(c.S.school.uiTheme,'sunset-gallery');assert.equal(c.advanceThemeSaved(),'sunset-gallery');
 assert.equal(c.BOOT.publicBranding.uiTheme,'sunset-gallery');
 assert.equal(saves.length,4);assert.equal(published.length,4);
 assert.equal(events.filter(v=>v==='flush').length,4);
 // Revocation and non-admin roles cannot use either appearance write path.
 for(const [role,grant] of [['Admin',false],['Teacher',true],['Parent',true],['Student',true]]){
   c.auth.role=role;c.BOOT.adminProfile.fullOwnerAuthority=grant;
   assert.equal(c.advanceDesignOwn(),false);assert.equal(c.advanceDesignPanel(),'');assert.equal(c.advanceThemePanel(),'');
   assert.equal(await c.advanceDesignSelect('premium','prism-ocean'),false);
   await click('data-theme-choice','prism-ocean');await click('data-advance-theme-save');
 }
 assert.equal(saves.length,4);assert.equal(published.length,4);
 c.auth.role='Owner';c.BOOT.mode='owner';assert.equal(c.advanceDesignOwn(),true);
 assert.equal(await c.advanceDesignSelect('classic','prism-ocean'),true);
 assert.equal(saves.length,5);
 assert.match(boot,/\['classic','seventeen','erp','bento','crystal','premium','luxe'\]\.includes\(a\[0\]\)/);
 console.log('PASS A2/A3 full-Owner appearance selection, Classic theme save, cloud confirmation/public sync, revoked and non-admin denial, Owner unchanged');
})().catch(e=>{console.error(e);process.exitCode=1});
