/* Owner-only school theme selection; previews never write workspace data. */
const advanceThemePresets=[{"id":"prism-ocean","name":"Prism Ocean","ur":"پرزم اوشن","mode":"light","font":"Segoe UI","family":"'Segoe UI',Roboto,Arial,sans-serif","style":"crystal","colors":["#edf5fa","#fff9ed","#d5eae4","#aa8050","#184e80","#243143","#fffdf8","#28365d","#98618d","#e3e0f5","#f8e1cf","#f0f9fc"]},{"id":"royal-mosaic","name":"Royal Mosaic","ur":"رائل موزیک","mode":"light","font":"Georgia","family":"Georgia,'Times New Roman',serif","style":"heritage","colors":["#f5f0e8","#fffdf7","#e5e2f1","#b18a42","#59376e","#28394b","#fff7e8","#253e59","#a45062","#dcebe3","#f5dfc4","#f3f6ff"]},{"id":"garden-studio","name":"Garden Studio","ur":"گارڈن اسٹوڈیو","mode":"light","font":"Verdana","family":"Verdana,Arial,sans-serif","style":"soft","colors":["#f1f6ea","#fffaf4","#dcebe8","#75937b","#26554e","#382e42","#fffff7","#4c3560","#c18256","#e9e0f4","#f7e6c8","#f2f5ff"]},{"id":"sunset-gallery","name":"Sunset Gallery","ur":"سن سیٹ گیلری","mode":"light","font":"Trebuchet MS","family":"'Trebuchet MS',Arial,sans-serif","style":"satin","colors":["#fff0e6","#fefbf3","#f0e0ed","#b68a65","#713c45","#2d394c","#fffaf0","#294e63","#477a75","#e2eee6","#f6d8c9","#f3f2ff"]},{"id":"nordic-canvas","name":"Nordic Canvas","ur":"نارڈک کینوس","mode":"light","font":"Tahoma","family":"Tahoma,'Segoe UI',sans-serif","style":"clean","colors":["#f0f3f6","#fffdf9","#dee9f0","#809b9b","#30566a","#263044","#fff8ed","#433e56","#a56a59","#e4eddb","#f4e7db","#f8edf6"]},{"id":"candy-boutique","name":"Candy Boutique","ur":"کینڈی بوتیک","mode":"light","font":"Arial","family":"Arial,Helvetica,sans-serif","style":"gloss","colors":["#fff0f4","#fffaf0","#e0e9f8","#b38a9f","#64365f","#303d47","#fffcf4","#3d536e","#b77949","#dceee4","#f8ded0","#f5f0ff"]},{"id":"desert-atlas","name":"Desert Atlas","ur":"ڈیزرٹ اٹلس","mode":"light","font":"Palatino","family":"'Palatino Linotype','Book Antiqua',Georgia,serif","style":"matte","colors":["#f8f1e2","#fffdf6","#dde9e7","#a88961","#694829","#293947","#fffff2","#304d65","#865779","#eae0f1","#f5ddcc","#eff6f0"]},{"id":"alpine-paper","name":"Alpine Paper","ur":"الپائن پیپر","mode":"light","font":"Inter","family":"Inter,system-ui,Arial,sans-serif","style":"outline","colors":["#eef5f2","#fffdf8","#e3e9f7","#8a9b70","#344c75","#2c3744","#fff8e9","#3c4f50","#a26276","#f0e1d5","#e5edd9","#f7ecf5"]},{"id":"midnight-jewel","name":"Midnight Jewel","ur":"مڈنائٹ جیول","mode":"dark","font":"Roboto","family":"Roboto,'Segoe UI',Arial,sans-serif","style":"jewel","colors":["#16253b","#26374c","#34423b","#9e8657","#f2cf83","#f3edf8","#17212d","#3d2949","#bc89b3","#29364a","#463741","#203e43"]},{"id":"noir-aurora","name":"Noir Aurora","ur":"نوائر اورورا","mode":"dark","font":"Century Gothic","family":"'Century Gothic',Futura,Arial,sans-serif","style":"aurora","colors":["#172b30","#283743","#303e53","#769a9d","#a6e0d2","#f9ede3","#14252b","#443449","#d4a675","#373d2d","#49313c","#26343c"]},{"id":"velvet-lounge","name":"Velvet Lounge","ur":"ویلویٹ لاؤنج","mode":"dark","font":"Cambria","family":"Cambria,Georgia,serif","style":"velvet","colors":["#241f30","#353048","#3c4146","#bd9670","#f7d0a4","#f8edf5","#28202c","#26434a","#a5bda0","#3d3240","#473a31","#273646"]},{"id":"cosmic-onyx","name":"Cosmic Onyx","ur":"کاسمک اونکس","mode":"dark","font":"Gill Sans","family":"'Gill Sans','Gill Sans MT',Calibri,Arial,sans-serif","style":"onyx","colors":["#1c222c","#2c3546","#373e37","#a88ea9","#c7d9fb","#fff2de","#1e2935","#46342a","#8dbbb8","#3a3047","#343d50","#293942"]}];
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
  return '<section class="panel adv-theme-panel" id="advance-theme-settings"><h2>'+advanceThemeLabel('Appearance & Themes','ڈیزائن اور تھیمز')+'</h2><p>'+advanceThemeLabel('Preview a theme on every tab. Save to use it in this school. 12 distinct styles, each with 12 coordinated colors and its own font.','تمام ٹیبز پر تھیم دیکھیں۔ اسکول کے لیے پسند کی تھیم محفوظ کریں۔ بارہ مختلف انداز، ہر تھیم میں بارہ رنگ اور الگ فونٹ۔')+'</p><h3>'+advanceThemeLabel('12 Multicolor Themes','12 ملٹی کلر تھیمز')+'</h3><div class="adv-theme-grid">'+tiles()+'</div><div class="actions adv-theme-actions"><button type="button" data-advance-theme-cancel '+(advanceThemeSaving?'disabled':'')+'>'+advanceThemeLabel('Cancel preview','پری ویو بند کریں')+'</button><button type="button" class="primary" data-advance-theme-save '+(advanceThemeSaving||(selected===S?.school?.uiTheme&&!advanceThemeUnconfirmed)?'disabled':'')+'>'+advanceThemeLabel(advanceThemeSaving?'Saving…':'Save Theme',advanceThemeSaving?'محفوظ ہو رہا ہے…':'تھیم محفوظ کریں')+'</button></div></section>';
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
