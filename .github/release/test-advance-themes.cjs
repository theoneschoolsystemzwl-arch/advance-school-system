const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'advance-theme-ui.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'advance-theme.css'),'utf8');
let isOwner=true, click, saves=0, renders=0;
const dataset={language:'en'},state={school:{}},context={document:{documentElement:{dataset},addEventListener:(name,fn)=>{if(name==='click')click=fn;}},owner:()=>isOwner,ownerSettingsOpen:true,S:state,render:()=>{renders++},save:()=>{saves++;return true},BOOT:{cloud:true,flush:async()=>{}},WORKSPACE:'owner',toast:()=>{}};
vm.createContext(context);
vm.runInContext(source,context);
const exec=s=>vm.runInContext(s,context);
assert.equal(exec('advanceThemePresets.length'),24);
assert.equal(exec('new Set(advanceThemePresets.map(p=>p.id)).size'),24);
const palettes=JSON.parse(fs.readFileSync(path.join(__dirname,'advance-theme-palettes.json'),'utf8'));
const math=require('./advance-contrast.js');
const rgb=h=>[...h.slice(1).matchAll(/../g)].map(x=>parseInt(x[0],16)).concat(1);
for(const p of palettes){assert.equal(css.includes('data-advance-theme="'+p.id+'"'),true);assert.ok(math.ratio(rgb(p.accent),rgb(p.surface))>=4.5,p.id);assert.ok(math.ratio(rgb(p.accent),rgb(p.raised))>=4.5,p.id);assert.notEqual(p.paper,p.surface);assert.notEqual(p.raised,p.surface);}
assert.equal(palettes.filter(p=>p.mode==='light').length,12);assert.equal(palettes.filter(p=>p.mode==='dark').length,12);for(const p of palettes){assert.equal(p.colors.length,6);assert.equal(new Set(p.colors).size,6);assert.ok(math.ratio(rgb(p.onAccent),rgb(p.accent))>=4.5,p.id);}
assert.deepEqual(JSON.parse(exec('JSON.stringify(advanceThemePresets.map(p=>p.id))')),palettes.map(p=>p.id));
assert.equal(exec('advanceThemeSaved()'),'ocean-blue');
assert.equal(exec('advanceThemePanel().match(/data-theme-choice=/g).length'),24);
assert.ok(css.includes('@media screen'));
assert.ok(css.includes('data-advance-theme="mint-green"'));
const event=(attr,v)=>({target:{closest:()=>({disabled:false,hasAttribute:k=>k===attr,dataset:{themeChoice:v}})}});
(async()=>{
 await click(event('data-theme-choice','mint-green'));assert.equal(saves,0);
 exec('advanceThemeRefresh()');assert.equal(dataset.advanceTheme,'mint-green');
 await click(event('data-advance-theme-cancel'));exec('advanceThemeRefresh()');assert.equal(dataset.advanceTheme,'ocean-blue');
 await click(event('data-theme-choice','dark-ruby'));await click(event('data-advance-theme-save'));
 assert.equal(saves,1);assert.equal(state.school.uiTheme,'dark-ruby');exec('advanceThemeRefresh()');assert.equal(dataset.advanceTheme,'dark-ruby');
 isOwner=false;assert.equal(exec('advanceThemePanel()'),'');await click(event('data-theme-choice','mint-green'));assert.equal(saves,1);
 isOwner=true;await click(event('data-theme-choice','ocean-blue'));await click(event('data-advance-theme-save'));assert.equal(state.school.uiTheme,'ocean-blue');exec('advanceThemeRefresh()');assert.equal(dataset.advanceTheme,'ocean-blue');
 console.log('24 themes, preview without writes, owner save, non-owner gate and legacy fallback verified.');
})().catch(e=>{console.error(e);process.exitCode=1});
