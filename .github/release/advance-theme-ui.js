/* Owner-only school theme selection; previews never write workspace data. */
const advanceThemePresets=[{"id":"prism-ocean","name":"Prism Ocean","ur":"پرزم اوشن","mode":"light","font":"Segoe UI","family":"'Segoe UI',Roboto,Arial,sans-serif","style":"crystal","colors":["#f3fcfe","#fbf1d1","#92f7e1","#b9defa","#e2b5f9","#f3a261","#0eb37c","#ed399f","#1466d8","#0a5b69","#0e2b9c","#2b0646"]},{"id":"royal-mosaic","name":"Royal Mosaic","ur":"رائل موزیک","mode":"light","font":"Georgia","family":"Georgia,'Times New Roman',serif","style":"heritage","colors":["#fefaf2","#feedf9","#dce5fc","#4cf1c8","#f4bc67","#f69f8d","#d279f5","#158add","#d2143a","#4a21ea","#0c367e","#330539"]},{"id":"garden-studio","name":"Garden Studio","ur":"گارڈن اسٹوڈیو","mode":"light","font":"Verdana","family":"Verdana,Arial,sans-serif","style":"soft","colors":["#fcfce0","#cbfbf0","#c7eafb","#f2ccfb","#f3bc5f","#10cf63","#f37c5b","#0f93a4","#8041ed","#095f35","#093c63","#330537"]},{"id":"sunset-gallery","name":"Sunset Gallery","ur":"سن سیٹ گیلری","mode":"light","font":"Trebuchet MS","family":"'Trebuchet MS',Arial,sans-serif","style":"satin","colors":["#fefaf4","#feedf0","#cbeafb","#f4d767","#e1b5f9","#f59f7e","#0db38c","#ed3f8e","#b54811","#0b587c","#3e10a8","#3c060f"]},{"id":"nordic-canvas","name":"Nordic Canvas","ur":"نارڈک کینوس","mode":"light","font":"Tahoma","family":"Tahoma,'Segoe UI',sans-serif","style":"clean","colors":["#f7fbfe","#fbf1d1","#8ef6e7","#e0d3fc","#75d1f5","#f2a54c","#0eb37c","#d738ed","#126ac3","#3e27eb","#064045","#071646"]},{"id":"candy-boutique","name":"Candy Boutique","ur":"کینڈی بوتیک","mode":"light","font":"Arial","family":"Arial,Helvetica,sans-serif","style":"gloss","colors":["#fff9fb","#fbf1cf","#d2e7fc","#59f2b0","#e8b2f9","#f5a076","#f46eba","#0f93a1","#7c44ee","#962e0e","#6d0a5c","#07144e"]},{"id":"desert-atlas","name":"Desert Atlas","ur":"ڈیزرٹ اٹلس","mode":"light","font":"Palatino","family":"'Palatino Linotype','Book Antiqua',Georgia,serif","style":"matte","colors":["#fefaf2","#cafbf4","#fcdbf4","#ace1f9","#f5b97e","#10cf70","#f37a65","#b858f0","#91600d","#0e5297","#642709","#1c0856"]},{"id":"alpine-paper","name":"Alpine Paper","ur":"الپائن پیپر","mode":"light","font":"Inter","family":"Inter,system-ui,Arial,sans-serif","style":"outline","colors":["#effef8","#fcf0d8","#dae5fc","#fbcae9","#11dec6","#caa4f8","#ee811c","#1190ba","#d21346","#095f38","#40238e","#2e0640"]},{"id":"midnight-jewel","name":"Midnight Jewel","ur":"مڈنائٹ جیول","mode":"dark","font":"Roboto","family":"Roboto,'Segoe UI',Arial,sans-serif","style":"jewel","colors":["#fefbee","#dbf5fc","#fcd9ee","#24efb5","#f4b16f","#c089f6","#0f68c8","#b51155","#08595b","#3611bb","#072f4c","#290531"]},{"id":"noir-aurora","name":"Noir Aurora","ur":"نوائر اورورا","mode":"dark","font":"Century Gothic","family":"'Century Gothic',Futura,Arial,sans-serif","style":"aurora","colors":["#effefa","#fdebf6","#f6e28e","#b4d6f9","#f4b16b","#db7bf5","#097676","#b5115a","#0f4ca2","#07482f","#210d90","#03191e"]},{"id":"velvet-lounge","name":"Velvet Lounge","ur":"ویلویٹ لاؤنج","mode":"dark","font":"Cambria","family":"Cambria,Georgia,serif","style":"velvet","colors":["#fefaf3","#fdecf6","#7ff5ee","#e1c9fb","#f7ae8f","#15aced","#b110d1","#7c560b","#085b45","#1220bd","#5c0925","#1f0640"]},{"id":"cosmic-onyx","name":"Cosmic Onyx","ur":"کاسمک اونکس","mode":"dark","font":"Gill Sans","family":"'Gill Sans','Gill Sans MT',Calibri,Arial,sans-serif","style":"onyx","colors":["#f7fbfe","#faf0c5","#88f6d7","#fbc3df","#cfb2f9","#f1863e","#0b738f","#9c11b7","#674b0a","#0e3596","#053521","#180746"]}];
let advanceThemeDraft=null,advanceThemeSaving=false,advanceThemeUnconfirmed=false;
function advanceThemeValid(v){return typeof v==='string'&&advanceThemePresets.some(t=>t.id===v)}
function advanceThemeSaved(){const v=S?.school?.uiTheme;return advanceThemeValid(v)?v:'prism-ocean'}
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
  const tiles=()=>advanceThemePresets.map(p=>'<button type="button" class="adv-theme-demo" data-theme-choice="'+p.id+'" aria-pressed="'+(p.id===selected)+'" '+(advanceThemeSaving?'disabled':'')+'><span class="adv-theme-swatches" aria-hidden="true">'+p.colors.map(c=>'<i style="--swatch:'+c+'"></i>').join('')+'</span><span class="adv-theme-name">'+advanceThemeLabel(p.name,p.ur)+'</span><span class="adv-theme-font">'+p.font+' · '+p.style+'</span>'+(p.id===S?.school?.uiTheme&&!advanceThemeUnconfirmed?'<span class="adv-theme-current">'+advanceThemeLabel('Saved','محفوظ')+'</span>':'')+'</button>').join('');
  return '<section class="panel adv-theme-panel" id="advance-theme-settings"><h2>'+advanceThemeLabel('Appearance & Themes','ڈیزائن اور تھیمز')+'</h2><p>'+advanceThemeLabel('Preview a theme on every tab. Save to use it in this school. 12 glossy multicolor styles, each progressing from the lightest to the darkest of 12 shades.','تمام ٹیبز پر تھیم دیکھیں۔ اسکول کے لیے پسند کی تھیم محفوظ کریں۔ بارہ چمکدار انداز، ہر تھیم کے بارہ مختلف رنگ ہلکے سے گہرے کی ترتیب میں۔')+'</p><h3>'+advanceThemeLabel('12 Multicolor Themes','12 ملٹی کلر تھیمز')+'</h3><div class="adv-theme-grid">'+tiles()+'</div><div class="actions adv-theme-actions"><button type="button" data-advance-theme-cancel '+(advanceThemeSaving?'disabled':'')+'>'+advanceThemeLabel('Cancel preview','پری ویو بند کریں')+'</button><button type="button" class="primary" data-advance-theme-save '+(advanceThemeSaving||(selected===S?.school?.uiTheme&&!advanceThemeUnconfirmed)?'disabled':'')+'>'+advanceThemeLabel(advanceThemeSaving?'Saving…':'Save Theme',advanceThemeSaving?'محفوظ ہو رہا ہے…':'تھیم محفوظ کریں')+'</button></div></section>';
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
