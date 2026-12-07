/* Design Studio: presentation only. Master Classic remains the default. */
const advanceDesignStyles=[
 {id:'classic',name:'Current Master Classic',ur:'موجودہ ماسٹر کلاسک',names:null},
 {id:'seventeen',name:'School Seventeen — TOSS Studio',ur:'سکول سترہ',names:null},
 {id:'erp',name:'Professional ERP',ur:'پروفیشنل ای آر پی',names:['Royal Campus Blue','Midnight Executive','Emerald Academy','Imperial Purple','Minimalist Slate','Warm Sunset Coral','Ocean Teal','Obsidian Gold','Nordic Frost','Crimson Scholar','Forest Sage','Cyber Indigo']},
 {id:'bento',name:'Bento Grid 2.0',ur:'بینٹو گرڈ',names:['Obsidian Dark','Nordic Frost','Emerald Executive','Royal Indigo','Sunset Amber','Midnight Cyber','Classic Navy','Slate Minimal','Crimson Prestige','Teal Horizon','Warm Sand','Violet Neon']},
 {id:'crystal',name:'Crystal Glass',ur:'کرسٹل گلاس',names:['Amethyst Night','Glacier Blue','Jade Crystal','Lavender Mist','Golden Crystal','Aurora Night','Sapphire Glass','Silver Cloud','Rose Quartz','Mint Glass','Champagne Pearl','Violet Aurora']},
 {id:'luxe',name:'Crystal Luxe 2026',ur:'کرسٹل لکس 2026',names:['Ocean Sapphire','Emerald Pearl','Royal Amethyst','Rose Quartz','Amber Champagne','Glacier Silver','Midnight Sapphire','Jade Noir','Violet Velvet','Burgundy Ruby','Bronze Onyx','Graphite Diamond']},
 {id:'premium',name:'Premium Executive',ur:'پریمیم ایگزیکٹو',names:['Black Onyx','Platinum Blue','Imperial Emerald','Royal Amethyst','Amber Luxe','Midnight Platinum','Navy Executive','Silver Executive','Ruby Prestige','Jade Gold','Champagne Gold','Black Violet']}
];
const advanceDesignIds=advanceThemePresets.map(p=>p.id);
const advanceDesignDefault={classic:advanceDesignIds[0],seventeen:advanceDesignIds[0],erp:advanceDesignIds[0],bento:advanceDesignIds[1],crystal:advanceDesignIds[3],premium:advanceDesignIds[0],luxe:advanceDesignIds[0]};
let advanceDesignBusy=false;
function advanceDesignParse(value){
 const [id,theme,...extra]=typeof value==='string'?value.split(':'):[];
 // Public branding is sanitized before the Design Studio constants initialize.
 // Keep this parser independent of all module-level state.
 return !extra.length&&/^(classic|seventeen|erp|bento|crystal|premium|luxe)$/.test(id||'')&&/^(prism-ocean|royal-mosaic|garden-studio|sunset-gallery|nordic-canvas|candy-boutique|desert-atlas|alpine-paper|midnight-jewel|noir-aurora|velvet-lounge|cosmic-onyx)$/.test(theme||'')?{id,theme}:null;
}
function advanceDesignOwn(){return typeof WORKSPACE!=='undefined'&&WORKSPACE==='owner'&&BOOT.mode!=='admin';}
function advanceDesignSaved(){
 const d=advanceDesignParse(advanceDesignOwn()?S?.school?.uiDesign:BOOT.publicBranding?.uiDesign);
 return !d||d.id==='classic'?{id:'classic',theme:advanceThemeSaved()}:d;
}
function advanceDesignRefresh(){
 const d=advanceDesignSaved(),root=document.documentElement.dataset;
 root.tossDesign=d.id;root.tossDesignTheme=d.theme;
 if(d.id!=='classic'){
  if(window.AdvanceApplyStartupDesign)window.AdvanceApplyStartupDesign(d.id+':'+d.theme);
  else window.AdvanceApplyStartupTheme?.(d.theme);
  root.advanceTheme=d.theme;
 }
}
function advanceDesignPanel(){
 if(!owner())return '';
 const current=advanceDesignSaved(), chosen=advanceDesignStyles.find(s=>s.id===current.id);
 const label=(en,ur)=>advanceThemeLabel(en,ur);
 const styles=advanceDesignStyles.map((s,i)=>'<button type="button" class="design-tile" data-design-style="'+s.id+'" aria-pressed="'+(s.id===current.id)+'" '+(advanceDesignBusy?'disabled':'')+'><span class="design-mini" data-mini="'+s.id+'" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><strong>'+String(i+1).padStart(2,'0')+' · '+label(s.name,s.ur)+'</strong><small>12 '+label('themes','تھیمز')+'</small><span class="design-check">'+(s.id===current.id?'✓':'○')+'</span></button>').join('');
 const themes=advanceDesignIds.map((t,i)=>'<button type="button" class="design-theme" data-design-theme="'+t+'" data-preview-style="'+chosen.id+'" aria-pressed="'+(current.theme===t)+'" '+(advanceDesignBusy?'disabled':'')+'><span class="design-dot" aria-hidden="true"></span>'+esc(chosen.names?chosen.names[i]:label(advanceThemePresets[i].name,advanceThemePresets[i].ur))+(current.theme===t?' ✓':'')+'</button>').join('');
 return '<section class="panel" id="toss-design-studio"><h2>Design Studio · 7 Styles</h2><p>'+label('Select a design to apply it to this school only. Each design remembers its own theme. School records and permissions stay unchanged.','صرف اس سکول کے لیے ڈیزائن منتخب کریں۔ ہر ڈیزائن اپنی منتخب تھیم یاد رکھتا ہے۔ سکول ریکارڈ اور اختیارات تبدیل نہیں ہوں گے۔')+'</p><div class="design-grid">'+styles+'</div><h3>'+label(chosen.name,chosen.ur)+' · 12 Themes</h3><div class="design-theme-grid">'+themes+'</div><p role="status" class="muted">'+(advanceDesignBusy?label('Saving…','محفوظ ہو رہا ہے…'):label('Active: ','فعال: ')+label(chosen.name,chosen.ur))+'</p></section>';
}
async function advanceDesignSelect(id,theme){
 if(!owner()||!ownerSettingsOpen||advanceDesignBusy||!advanceDesignParse(id+':'+theme))return false;
 if(!advanceDesignOwn()||!BOOT.cloud){toast('Sign in as Owner to save the school design.');return false;}
 const previous={uiDesign:S.school.uiDesign,uiDesignThemes:S.school.uiDesignThemes,uiTheme:S.school.uiTheme};
 const last=advanceDesignSaved(), remembered={};
 for(const s of advanceDesignStyles){const v=previous.uiDesignThemes?.[s.id];if(advanceDesignIds.includes(v))remembered[s.id]=v;}
 remembered[last.id]=last.theme;remembered[id]=theme;
 S.school.uiDesign=id+':'+theme;S.school.uiDesignThemes=remembered;
 if(id==='classic')S.school.uiTheme=theme;
 advanceDesignBusy=true;
 let queued=false,confirmed=false;
 try{
  if(!save())throw Error('Design could not be queued.');
  queued=true;render();await BOOT.flush();confirmed=true;
  await window.AdvancePublishPublicSchool?.(S.school);
  BOOT.publicBranding={...(BOOT.publicBranding||{}),uiDesign:S.school.uiDesign,uiTheme:S.school.uiTheme};
  if(typeof advanceRememberBranding==='function')advanceRememberBranding();
  toast(advanceThemeLabel('Design saved for this school','اس سکول کا ڈیزائن محفوظ ہو گیا'));return true;
 }catch(e){
  if(!queued)for(const k of Object.keys(previous)){if(previous[k]===undefined)delete S.school[k];else S.school[k]=previous[k];}
  toast(confirmed?'Design saved privately. Public appearance sync pending; select again to retry.':'Design save not confirmed. Retry before leaving.');return false;
 }finally{advanceDesignBusy=false;render();}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-design-style],[data-design-theme]');
 if(!b||b.disabled||!owner()||!ownerSettingsOpen||advanceDesignBusy)return;
 const current=advanceDesignSaved();
 if(b.dataset.designStyle){
  const id=b.dataset.designStyle;
  if(!advanceDesignStyles.some(s=>s.id===id))return;
  const theme=id==='classic'?advanceThemeSaved():id===current.id?current.theme:S.school.uiDesignThemes?.[id];
  void advanceDesignSelect(id,advanceDesignIds.includes(theme)?theme:advanceDesignDefault[id]);
 }else if(advanceDesignIds.includes(b.dataset.designTheme))void advanceDesignSelect(current.id,b.dataset.designTheme);
});

/* TOSS Studio quick-launch presentation only. Existing group permissions and actions. */
function studioGroupIcon(i){
 const paths=[
 '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15h3m3 0h2m-8 3h3"/>',
 '<path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM19 8v6m-3-3h6"/>',
 '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4m5 0h1"/>',
 '<path d="M2 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m3-6a4 4 0 0 1 5 4v2M8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8 0a4 4 0 0 1 0 8"/>',
 '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 4V2m8 2V2M8 12l3 3 5-6"/>',
 '<path d="M6 3h9l3 3v15H6zM14 3v5h4M9 12h6m-6 4h6"/>'
 ];
 return '<svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(paths[i]||paths[0])+'</svg>';
}
function studioWorkspace(){
 const ur=document.documentElement.dataset.language==='ur';
 const details=ur?['سیشن، کیلنڈر','طلبہ اور والدین','فیس اور کھاتے','اساتذہ اور عملہ','حاضری ریکارڈ','امتحانات اور نتائج']:['Plan & calendar','Students & families','Fees & accounts','Teachers & team','Daily records','Tests & results'];
 const titles=ur?['سیشن','داخلہ','فیس','عملہ','حاضری','امتحانات']:GROUPS;
 const cards=GROUPS.map((g,i)=>Array.from({length:5},(_,j)=>i*5+j+1).some(n=>allowed(n))?'<button type="button" class="studio-launch" data-action="group" data-i="'+i+'"><span class="studio-launch-icon">'+studioGroupIcon(i)+'</span><strong>'+esc(titles[i]||g)+'</strong><small>'+esc(details[i]||'')+'</small></button>':'').join('');
 return cards?'<section class="studio-workspace" aria-label="'+(ur?'ماڈیولز':'Workspace')+'"><div class="studio-workspace-heading"><h2>'+ (ur?'سکول ماڈیولز':'School workspace')+'</h2><small>'+ (ur?'ماڈیول منتخب کریں':'Choose a module')+'</small></div><div class="studio-launch-grid">'+cards+'</div></section>':'';
}
