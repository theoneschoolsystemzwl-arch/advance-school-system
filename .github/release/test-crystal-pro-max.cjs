const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
const root=process.argv[2],src=fs.readFileSync(path.join(root,'app.js'),'utf8'),css=fs.readFileSync(path.join(root,'compact.css'),'utf8');
const start=src.indexOf('/* Owner-only school theme selection;'),end=src.indexOf('/* TOSS Studio quick-launch',start);
assert.ok(start>=0&&end>start);
let writes=0,flushes=0,publications=0;
const c={S:{school:{}},BOOT:{mode:'owner',cloud:true,publicBranding:{},flush:async()=>{flushes++},adminProfile:{fullOwnerAuthority:true}},WORKSPACE:'owner',ownerSettingsOpen:true,auth:{role:'Owner',id:'O1'},document:{documentElement:{dataset:{language:'en'}},addEventListener(){}},window:{AdvanceApplyStartupTheme(){},AdvanceApplyStartupDesign(){},AdvancePublishPublicSchool:async()=>{publications++}},save:()=>{writes++;return true},render(){},toast(){},esc:String};
c.owner=()=>c.auth.role==='Owner';c.advanceSchoolOwnerAuthority=()=>c.owner()||(c.auth.role==='Admin'&&c.BOOT.adminProfile.fullOwnerAuthority===true);
vm.createContext(c);vm.runInContext(src.slice(start,end),c);const get=x=>vm.runInContext(x,c);
(async()=>{
 assert.equal(get('advanceDesignStyles.length'),12);assert.equal(get('advanceThemePresets.length'),12);
 assert.equal(get('advanceDesignPanel().match(/data-design-style=/g).length'),12);
 assert.equal(get('advanceDesignPanel().match(/data-design-theme=/g).length'),12);
 assert.equal(get('advanceDesignSaved().id'),'luxe');
 assert.equal(get('advanceDesignParse("premium:prism-ocean").id'),'luxe');
 assert.equal(get('advanceThemePresets[0].name'),'Champagne Noir');
 assert.equal(get('advanceThemePresets[11].name'),'Indigo Ink');
 assert.equal(get('new Set(advanceThemePresets.map(p=>p.name)).size'),12);
 assert.equal(get('advanceThemePresets.filter(p=>p.mode==="light").length'),5);
 assert.match(css,/--school-theme-columns:4/);
 assert.match(css,/--appearance-scheme:light/);
 for(const id of JSON.parse(get('JSON.stringify(advanceDesignStyles.map(s=>s.id))'))){
  for(const color of JSON.parse(get('JSON.stringify(advanceDesignIds)'))){assert.equal(get('advanceDesignParse('+JSON.stringify(id+':'+color)+').id'),id);assert.ok(css.includes('data-toss-design-theme="'+color+'"'));}
 }
 for(const id of ['A2','A3']){
  c.auth={role:'Admin',id};c.BOOT.mode='admin';c.BOOT.adminProfile.fullOwnerAuthority=true;
  assert.match(get('advanceDesignPanel()'),/Crystal Design Studio/);
  assert.equal(await get('advanceDesignSelect("luxe","prism-ocean")'),true);
  assert.equal(c.S.school.uiDesign,'luxe:prism-ocean');assert.equal(c.S.school.uiTheme,'prism-ocean');
 }
 c.BOOT.adminProfile.fullOwnerAuthority=false;
 assert.equal(await get('advanceDesignSelect("luxe","garden-studio")'),false);
 c.auth.role='Teacher';c.BOOT.adminProfile.fullOwnerAuthority=true;
 assert.equal(await get('advanceDesignSelect("luxe","garden-studio")'),false);
 c.auth.role='Owner';c.BOOT.mode='owner';assert.equal(await get('advanceDesignSelect("premium","prism-ocean")'),false);
 for(const id of ['horizon','editorial','gallery','ledger','focus','command']){
  assert.equal(await get('advanceDesignSelect('+JSON.stringify(id)+',"garden-studio")'),true);
  assert.match(c.S.school.uiDesign,/^premium:/);
  assert.equal(c.S.school.uiTheme,'garden-studio');
  assert.equal(get('advanceDesignSaved().id'),id);
  assert.equal(get('advanceDesignSaved().theme'),'garden-studio');
  c.WORKSPACE='public';
  assert.equal(get('advanceDesignSaved().id'),id);
  assert.equal(get('advanceDesignSaved().theme'),'garden-studio');
  c.WORKSPACE='owner';
  assert.ok(css.includes('data-toss-design='+id));
 }
 assert.equal(writes,8);assert.equal(flushes,8);assert.equal(publications,8);
 assert.match(css,/repeat\(2,minmax\(0,1fr\)\)/);assert.match(css,/repeat\(4,minmax\(0,1fr\)\)/);
 console.log('PASS twelve layouts x twelve colors, legacy migration, Owner and verified Admin A2/A3 cloud save, denied other roles; responsive CSS present.');
})().catch(e=>{console.error(e);process.exitCode=1});
