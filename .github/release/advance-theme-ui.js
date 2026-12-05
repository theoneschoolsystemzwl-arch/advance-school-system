/* Owner-only school theme selection; previews never write workspace data. */
const advanceThemePresets=[{"id":"ocean-blue","name":"Crystal Ocean","ur":"کرسٹل اوشن","mode":"light","colors":["#edf5f8","#cddfe8","#a0becd","#6e9eb2","#3f6c88","#193b53"]},{"id":"mint-green","name":"Crystal Emerald","ur":"کرسٹل ایمرلڈ","mode":"light","colors":["#eef5ef","#cfdfd2","#a8c6b2","#749e91","#426c64","#23433f"]},{"id":"lavender","name":"Crystal Royal","ur":"کرسٹل رائل","mode":"light","colors":["#f1ecf6","#dfd3eb","#bfb0d7","#9582b6","#66588c","#3f315f"]},{"id":"rose","name":"Crystal Rose","ur":"کرسٹل روز","mode":"light","colors":["#f8eef0","#ead6dd","#d2b2c0","#ba829d","#8b567c","#50314d"]},{"id":"sunshine","name":"Crystal Champagne","ur":"کرسٹل شیمپین","mode":"light","colors":["#f6f2e9","#e7ddc8","#d2c09d","#ad9875","#846848","#4d3927"]},{"id":"slate","name":"Crystal Titanium","ur":"کرسٹل ٹائٹینیم","mode":"light","colors":["#eff2f4","#dbe1e5","#b2c0ca","#8699a8","#536c7d","#2a3b49"]},{"id":"turquoise","name":"Crystal Aqua","ur":"کرسٹل ایکوا","mode":"light","colors":["#edf6f5","#cde9e4","#a2cfc9","#6eafa8","#367e7c","#204d57"]},{"id":"coral","name":"Crystal Sunset","ur":"کرسٹل سن سیٹ","mode":"light","colors":["#faf0e8","#ecd6c6","#dab69c","#be907b","#946259","#5b393b"]},{"id":"olive","name":"Crystal Olive","ur":"کرسٹل آلیو","mode":"light","colors":["#f1f2e8","#e1e3cc","#c4cba7","#a0ad82","#657b58","#3e4c37"]},{"id":"sky-blue","name":"Crystal Sapphire","ur":"کرسٹل سیفائر","mode":"light","colors":["#edf0f9","#d2dcee","#a5b5db","#768fc0","#4d64a0","#2b3969"]},{"id":"terracotta","name":"Crystal Mocha","ur":"کرسٹل موکا","mode":"light","colors":["#f4eeea","#e4d6cc","#c7afa2","#a38a81","#78625f","#483a3b"]},{"id":"crystal-nordic","name":"Crystal Nordic","ur":"کرسٹل نارڈک","mode":"light","colors":["#f1f4f2","#dbe5df","#b5cdc8","#899eae","#5c7486","#344656"]},{"id":"midnight-ocean","name":"Midnight Ocean","ur":"مڈنائٹ اوشن","mode":"dark","colors":["#c8e2ef","#91baca","#53869e","#31556c","#20384b","#102332"]},{"id":"black-emerald","name":"Black Emerald","ur":"بلیک ایمرلڈ","mode":"dark","colors":["#c4e3d2","#92bea9","#528d79","#2d5f52","#173d35","#0e2723"]},{"id":"royal-amethyst","name":"Royal Amethyst","ur":"رائل ایمیتھسٹ","mode":"dark","colors":["#dfd0ee","#b8a0d3","#8a6caf","#5b467b","#392b50","#23192f"]},{"id":"dark-ruby","name":"Dark Ruby","ur":"ڈارک روبی","mode":"dark","colors":["#efd4df","#d4a2b7","#a96886","#74445c","#4c2b3d","#301b27"]},{"id":"antique-gold","name":"Antique Gold","ur":"اینٹیک گولڈ","mode":"dark","colors":["#eee0bb","#d0b47d","#ae8d50","#755c33","#493b26","#29231b"]},{"id":"black-titanium","name":"Black Titanium","ur":"بلیک ٹائٹینیم","mode":"dark","colors":["#dfe6ec","#aab9c6","#7a909f","#4d616f","#303f4c","#1c2730"]},{"id":"deep-aqua","name":"Deep Aqua","ur":"ڈیپ ایکوا","mode":"dark","colors":["#c9e9e4","#88c3b9","#479b92","#296763","#194541","#102c2e"]},{"id":"dark-sunset","name":"Dark Sunset","ur":"ڈارک سن سیٹ","mode":"dark","colors":["#eddbce","#d0a38b","#ab7966","#774f45","#503833","#302322"]},{"id":"forest-olive","name":"Forest Olive","ur":"فاریسٹ آلیو","mode":"dark","colors":["#dce5bf","#b0be90","#82995c","#52683f","#35472d","#202e1e"]},{"id":"midnight-sapphire","name":"Midnight Sapphire","ur":"مڈنائٹ سیفائر","mode":"dark","colors":["#d5def4","#9bafdf","#647fbb","#3c558f","#25365e","#17243f"]},{"id":"dark-mocha","name":"Dark Mocha","ur":"ڈارک موکا","mode":"dark","colors":["#ebd9cb","#bda89a","#987d70","#685047","#44352f","#2a2321"]},{"id":"nordic-graphite","name":"Nordic Graphite","ur":"نارڈک گریفائٹ","mode":"dark","colors":["#d7e0dd","#a3b7b8","#748d94","#4d666e","#30454e","#1b2a31"]}];
let advanceThemeDraft=null,advanceThemeSaving=false,advanceThemeUnconfirmed=false;
function advanceThemeValid(v){return typeof v==='string'&&advanceThemePresets.some(t=>t.id===v)}
function advanceThemeSaved(){const v=S?.school?.uiTheme;return advanceThemeValid(v)?v:v==='royal-violet'?'lavender':'ocean-blue'}
function advanceThemeRefresh(){
  if(!owner()||!ownerSettingsOpen)advanceThemeDraft=null;
  const selected=advanceThemeDraft||advanceThemeSaved();
  document.documentElement.dataset.advanceTheme=selected;
  document.documentElement.dataset.advanceMode=advanceThemePresets.find(p=>p.id===selected).mode;
}
function advanceThemeLabel(en,ur){return document.documentElement.dataset.language==='ur'?ur:en}
function advanceThemePanel(){
  if(!owner())return '';
  const saved=advanceThemeSaved(),selected=advanceThemeDraft||saved;
  const tiles=mode=>advanceThemePresets.filter(p=>p.mode===mode).map(p=>'<button type="button" class="adv-theme-demo" data-theme-choice="'+p.id+'" aria-pressed="'+(p.id===selected)+'" '+(advanceThemeSaving?'disabled':'')+'><span class="adv-theme-swatches" aria-hidden="true">'+p.colors.map(c=>'<i style="--swatch:'+c+'"></i>').join('')+'</span><span class="adv-theme-name">'+advanceThemeLabel(p.name,p.ur)+'</span>'+(p.id===S?.school?.uiTheme&&!advanceThemeUnconfirmed?'<span class="adv-theme-current">'+advanceThemeLabel('Saved','محفوظ')+'</span>':'')+'</button>').join('');
  return '<section class="panel adv-theme-panel" id="advance-theme-settings"><h2>'+advanceThemeLabel('Appearance & Themes','ڈیزائن اور تھیمز')+'</h2><p>'+advanceThemeLabel('Preview a theme on every tab. Save to use it in this school. 24 six-color crystal themes: 12 Light and 12 Dark.','تمام ٹیبز پر تھیم دیکھیں۔ اسکول کے لیے پسند کی تھیم محفوظ کریں۔ چھ رنگوں کی چوبیس کرسٹل تھیمز: بارہ لائٹ اور بارہ ڈارک۔')+'</p><h3>'+advanceThemeLabel('12 Light Crystal Themes','12 لائٹ کرسٹل تھیمز')+'</h3><div class="adv-theme-grid">'+tiles('light')+'</div><h3>'+advanceThemeLabel('12 Dark Crystal Themes','12 ڈارک کرسٹل تھیمز')+'</h3><div class="adv-theme-grid">'+tiles('dark')+'</div><div class="actions adv-theme-actions"><button type="button" data-advance-theme-cancel '+(advanceThemeSaving?'disabled':'')+'>'+advanceThemeLabel('Cancel preview','پری ویو بند کریں')+'</button><button type="button" class="primary" data-advance-theme-save '+(advanceThemeSaving||(selected===S?.school?.uiTheme&&!advanceThemeUnconfirmed)?'disabled':'')+'>'+advanceThemeLabel(advanceThemeSaving?'Saving…':'Save Theme',advanceThemeSaving?'محفوظ ہو رہا ہے…':'تھیم محفوظ کریں')+'</button></div></section>';
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-theme-choice],[data-advance-theme-cancel],[data-advance-theme-save]');
  if(!b||b.disabled||!owner()||!ownerSettingsOpen||advanceThemeSaving)return;
  if(b.hasAttribute('data-theme-choice')){
    if(!advanceThemeValid(b.dataset.themeChoice))return;
    advanceThemeDraft=b.dataset.themeChoice;render();return;
  }
  if(b.hasAttribute('data-advance-theme-cancel')){advanceThemeDraft=null;render();return;}
  if(!advanceThemeValid(advanceThemeDraft||advanceThemeSaved())||(advanceThemeDraft===S?.school?.uiTheme&&!advanceThemeUnconfirmed))return;
  if(WORKSPACE!=='owner'||!BOOT.cloud){toast('Theme preview only. Sign in as Owner to save.');return;}
  const next=advanceThemeDraft||advanceThemeSaved(),previous=S.school.uiTheme;advanceThemeSaving=true;
  S.school.uiTheme=next;
  let queued=false;
  try{
    if(!save())throw Error('Theme could not be queued for saving.');
    queued=true;await BOOT.flush();advanceThemeDraft=null;advanceThemeUnconfirmed=false;
    toast(advanceThemeLabel('Theme saved','تھیم محفوظ ہو گئی'));
  }catch(error){
    advanceThemeUnconfirmed=queued;if(!queued){if(previous===undefined)delete S.school.uiTheme;else S.school.uiTheme=previous;}
    toast(advanceThemeLabel('Theme save not confirmed. Retry or reload.','تھیم محفوظ ہونے کی تصدیق نہیں ہوئی۔ دوبارہ کوشش کریں۔'));
  }finally{advanceThemeSaving=false;render();}
});
