const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'advance-theme-ui.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'advance-theme.css'),'utf8');
let isOwner=true, click, saves=0, renders=0, published=[];
const dataset={language:'en'},state={school:{}},context={document:{documentElement:{dataset},addEventListener:(name,fn)=>{if(name==='click')click=fn;}},owner:()=>isOwner,ownerSettingsOpen:true,S:state,render:()=>{renders++},save:()=>{saves++;return true},BOOT:{cloud:true,flush:async()=>{}},WORKSPACE:'owner',toast:()=>{},window:{AdvanceApplyStartupTheme:()=>{},AdvancePublishPublicSchool:async p=>published.push(p.uiTheme)}};
vm.createContext(context);
vm.runInContext(source,context);
const exec=s=>vm.runInContext(s,context);
assert.equal(exec('advanceThemePresets.length'),12);
assert.equal(exec('new Set(advanceThemePresets.map(p=>p.id)).size'),12);
const palettes=JSON.parse(fs.readFileSync(path.join(__dirname,'advance-theme-palettes.json'),'utf8'));
const math=require('./advance-contrast.js');
const rgb=h=>[...h.slice(1).matchAll(/../g)].map(x=>parseInt(x[0],16)).concat(1);
for(const p of palettes){assert.equal(css.includes('data-advance-theme="'+p.id+'"'),true);assert.ok(math.ratio(rgb(p.accent),rgb(p.surface))>=4.5,p.id);assert.ok(math.ratio(rgb(p.accent),rgb(p.raised))>=4.5,p.id);assert.notEqual(p.paper,p.surface);assert.notEqual(p.raised,p.surface);}
assert.equal(palettes.filter(p=>p.mode==='dark').length,12);assert.equal(palettes.filter(p=>p.style==='luminous').length,6);assert.equal(palettes.filter(p=>p.style==='glass').length,6);assert.equal(new Set(palettes.map(p=>p.font)).size,12);assert.equal(new Set(palettes.map(p=>p.accent)).size,12);for(const p of palettes){for(const bg of ['paper','surface','raised','nav','ribbon','field'])for(const fg of ['ink','accent'])assert.ok(math.ratio(rgb(p[bg]),rgb(p[fg]))>=4.5,p.id+' '+bg+' '+fg);assert.ok(math.ratio(rgb(p.header),rgb(p.headerInk))>=4.5,p.id);assert.equal(p.colors.length,12);assert.equal(new Set(p.colors).size,12);const lum=h=>{const v=rgb(h).slice(0,3).map(x=>x/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);return v[0]*0.2126+v[1]*0.7152+v[2]*0.0722};assert.ok(p.colors.every((c,i)=>i===0||lum(c)<lum(p.colors[i-1])),p.id+' light to dark');assert.ok(math.ratio(rgb(p.surface),rgb(p.headerInk))>=4.5,p.id+' header gradient');assert.ok(math.ratio(rgb(p.secondary),rgb(p.onAccent))>=4.5,p.id+' selected gradient');assert.ok(math.ratio(rgb(p.detail),rgb(p.onAccent))>=4.5,p.id+' vivid selection');assert.ok(math.ratio(rgb(p.onAccent),rgb(p.accent))>=4.5,p.id);}
assert.deepEqual(JSON.parse(exec('JSON.stringify(advanceThemePresets.map(p=>p.id))')),palettes.map(p=>p.id));
assert.equal(exec('advanceThemeSaved()'),'prism-ocean');
assert.equal(exec('advanceThemePanel().match(/data-theme-choice=/g).length'),12);assert.equal(exec('advanceThemePanel().match(/adv-theme-visual/g).length'),12);
assert.ok(css.includes('@media screen'));
assert.ok(css.includes('data-advance-theme="royal-mosaic"'));
const event=(attr,v)=>({target:{closest:()=>({disabled:false,hasAttribute:k=>k===attr,dataset:{themeChoice:v}})}});
(async()=>{
 await click(event('data-theme-choice','royal-mosaic'));assert.equal(saves,0);
 exec('advanceThemeRefresh()');assert.equal(dataset.advanceTheme,'royal-mosaic');assert.equal(dataset.advanceFamily,'luminous');
 await click(event('data-advance-theme-cancel'));exec('advanceThemeRefresh()');assert.equal(dataset.advanceTheme,'prism-ocean');
 await click(event('data-theme-choice','midnight-jewel'));await click(event('data-advance-theme-save'));
 assert.equal(saves,1);assert.deepEqual(published,['midnight-jewel']);assert.equal(state.school.uiTheme,'midnight-jewel');exec('advanceThemeRefresh()');assert.equal(dataset.advanceTheme,'midnight-jewel');assert.equal(dataset.advanceFamily,'glass');
 isOwner=false;assert.equal(exec('advanceThemePanel()'),'');await click(event('data-theme-choice','royal-mosaic'));assert.equal(saves,1);
 isOwner=true;await click(event('data-theme-choice','prism-ocean'));await click(event('data-advance-theme-save'));assert.equal(state.school.uiTheme,'prism-ocean');exec('advanceThemeRefresh()');assert.equal(dataset.advanceTheme,'prism-ocean');
 context.WORKSPACE='public';context.BOOT.publicBranding={uiTheme:'cosmic-onyx'};assert.equal(exec('advanceThemeSaved()'),'cosmic-onyx');context.BOOT.publicBranding={uiTheme:'bad-theme'};assert.equal(exec('advanceThemeSaved()'),'prism-ocean');
 console.log('12 themes, preview without writes, owner save, non-owner gate and legacy fallback verified.');
})().catch(e=>{console.error(e);process.exitCode=1});
