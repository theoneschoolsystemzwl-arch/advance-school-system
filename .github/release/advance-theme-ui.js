/* Owner-only school theme selection; previews never write workspace data. */
const advanceThemePresets=[{"id":"prism-ocean","name":"Aurora Blue","ur":"اورورا بلو","mode":"dark","font":"Segoe UI","family":"'Segoe UI',Roboto,Arial,sans-serif","style":"luminous","colors":["#f7f9fc","#abedfa","#dac3fb","#1ab4f0","#4d81f4","#a03bf2","#2c4494","#223f72","#282986","#1e2a64","#142044","#100d2d"]},{"id":"royal-mosaic","name":"Violet Pulse","ur":"وائلٹ پلس","mode":"dark","font":"Georgia","family":"Georgia,'Times New Roman',serif","style":"luminous","colors":["#fbf9fd","#f7d9fd","#80d9f7","#f77ece","#976cf6","#0f6cee","#602e9b","#3c2e99","#531f68","#3c1e65","#25184f","#1b0b26"]},{"id":"garden-studio","name":"Arctic Cyan","ur":"آرکٹک سیان","mode":"dark","font":"Verdana","family":"Verdana,Arial,sans-serif","style":"luminous","colors":["#f6fbfb","#7af7e0","#acd1fa","#0db8d2","#0c90bd","#7357f4","#234b76","#1a4558","#20346d","#143143","#11223a","#0a1222"]},{"id":"sunset-gallery","name":"Ruby Cosmos","ur":"روبی کازموس","mode":"dark","font":"Trebuchet MS","family":"'Trebuchet MS',Arial,sans-serif","style":"luminous","colors":["#fdf9fb","#fdd9e8","#f7c57e","#c990f8","#f23b90","#5c5ff5","#81265b","#6d2163","#651e24","#52193d","#351341","#210a1a"]},{"id":"nordic-canvas","name":"Amber Orbit","ur":"ایمبر آربٹ","mode":"dark","font":"Tahoma","family":"Tahoma,'Segoe UI',sans-serif","style":"luminous","colors":["#fbf9f5","#f9e0a4","#0fe7ca","#f38e4b","#ce6d0d","#9147f3","#5d461c","#2c3594","#4f2f18","#1e2965","#1e1954","#0e0e2e"]},{"id":"candy-boutique","name":"Indigo Prism","ur":"انڈیگو پرزم","mode":"dark","font":"Arial","family":"Arial,Helvetica,sans-serif","style":"luminous","colors":["#faf9fd","#d4e3fc","#e9bdfb","#0cbe8f","#677df5","#d00db3","#3537b3","#482b92","#1c385e","#21266d","#27174e","#100d2d"]},{"id":"desert-atlas","name":"Emerald Gold","ur":"ایمرلڈ گولڈ","mode":"dark","font":"Palatino","family":"'Palatino Linotype','Book Antiqua',Georgia,serif","style":"glass","colors":["#f3fbf8","#7ff7d7","#f3c848","#0cbcad","#0a9a4d","#a4640a","#235241","#1f4742","#1a3e31","#16342e","#10261d","#091411"]},{"id":"alpine-paper","name":"Jade Copper","ur":"جیڈ کاپر","mode":"dark","font":"Inter","family":"Inter,system-ui,Arial,sans-serif","style":"glass","colors":["#f3fbf9","#8bf8b5","#f9c29f","#0cbabf","#0a9962","#d03e0d","#235240","#1e4745","#1a3e28","#16342e","#10261f","#091410"]},{"id":"midnight-jewel","name":"Teal Pearl","ur":"ٹیل پرل","mode":"dark","font":"Roboto","family":"Roboto,'Segoe UI',Arial,sans-serif","style":"glass","colors":["#f6fafc","#6ff6f6","#f0ca10","#76a9f6","#0a94a4","#d10db1","#245154","#224650","#203a4a","#173235","#122429","#0a1417"]},{"id":"noir-aurora","name":"Plum Brass","ur":"پلم براس","mode":"dark","font":"Century Gothic","family":"'Century Gothic',Futura,Arial,sans-serif","style":"glass","colors":["#fdf8fc","#fcd8f6","#f3c848","#0cbe92","#e12af1","#bb550c","#71316f","#672c4f","#4a285d","#4a2040","#351735","#1d0d18"]},{"id":"velvet-lounge","name":"Ocean Amber","ur":"اوشن ایمبر","mode":"dark","font":"Cambria","family":"Cambria,Georgia,serif","style":"glass","colors":["#f6fafc","#bae9fb","#f6c66c","#0cbe92","#3386f2","#bd530c","#2d4c68","#21464d","#253756","#1b3140","#12242a","#0b121b"]},{"id":"cosmic-onyx","name":"Olive Ruby","ur":"آلیو روبی","mode":"dark","font":"Gill Sans","family":"'Gill Sans','Gill Sans MT',Calibri,Arial,sans-serif","style":"glass","colors":["#f8faf3","#bbf459","#fbbcc7","#d2a00d","#4e980a","#de260e","#434f22","#2d471f","#363a19","#263316","#192510","#101408"]}];
let advanceThemeDraft=null,advanceThemeSaving=false,advanceThemeUnconfirmed=false;
function advanceThemeValid(v){return typeof v==='string'&&advanceThemePresets.some(t=>t.id===v)}
function advanceThemeSaved(){const own=S?.school?.uiTheme,pub=typeof BOOT!=='undefined'?BOOT.publicBranding?.uiTheme:undefined;const v=typeof WORKSPACE!=='undefined'&&WORKSPACE==='owner'&&BOOT.mode!=='admin'?own:advanceThemeValid(pub)?pub:own;return advanceThemeValid(v)?v:'prism-ocean'}
function advanceThemeRefresh(){
  if(!owner()||!ownerSettingsOpen)advanceThemeDraft=null;
  const selected=advanceThemeDraft||advanceThemeSaved();
  document.documentElement.dataset.advanceTheme=selected;
  const preset=advanceThemePresets.find(p=>p.id===selected);
  document.documentElement.dataset.advanceMode=preset.mode;
  document.documentElement.dataset.advanceFamily=preset.style;
  if(typeof window!=='undefined')window.AdvanceApplyStartupTheme?.(selected);
}
function advanceThemeLabel(en,ur){return document.documentElement.dataset.language==='ur'?ur:en}
function advanceThemePanel(){
  if(!owner())return '';
  const saved=advanceThemeSaved(),selected=advanceThemeDraft||saved;
  const tiles=style=>advanceThemePresets.filter(p=>p.style===style).map(p=>'<button type="button" class="adv-theme-demo" data-theme-choice="'+p.id+'" aria-pressed="'+(p.id===selected)+'" '+(advanceThemeSaving?'disabled':'')+'><span class="adv-theme-visual" aria-hidden="true"><i></i><span><b></b><b></b><b></b></span><em><i></i><i></i><i></i><i></i><i></i></em></span><span class="adv-theme-swatches" aria-hidden="true">'+p.colors.map(c=>'<i style="--swatch:'+c+'"></i>').join('')+'</span><span class="adv-theme-name">'+advanceThemeLabel(p.name,p.ur)+'</span><span class="adv-theme-font">'+p.font+' · '+p.style+'</span>'+(p.id===S?.school?.uiTheme&&!advanceThemeUnconfirmed?'<span class="adv-theme-current">'+advanceThemeLabel('Saved','محفوظ')+'</span>':'')+'</button>').join('');
  return '<section class="panel adv-theme-panel" id="advance-theme-settings"><h2>'+advanceThemeLabel('Appearance & Themes','ڈیزائن اور تھیمز')+'</h2><p>'+advanceThemeLabel('Preview a theme on every tab. Save to use it in this school. 12 glass designs, each with twelve coordinated colors and a full-school preview.','تمام ٹیبز پر تھیم دیکھیں۔ اسکول کے لیے پسند کی تھیم محفوظ کریں۔ بارہ گلاس ڈیزائن، ہر تھیم کے بارہ مختلف رنگ اور پورے سکول کا پری ویو۔')+'</p><h3>'+advanceThemeLabel('Luminous Glass · 6 Themes','چمکدار گلاس · 6 تھیمز')+'</h3><div class="adv-theme-grid">'+tiles('luminous')+'</div><h3>'+advanceThemeLabel('Crystal Glass · 6 Themes','کرسٹل گلاس · 6 تھیمز')+'</h3><div class="adv-theme-grid">'+tiles('glass')+'</div><div class="actions adv-theme-actions"><button type="button" data-advance-theme-cancel '+(advanceThemeSaving?'disabled':'')+'>'+advanceThemeLabel('Cancel preview','پری ویو بند کریں')+'</button><button type="button" class="primary" data-advance-theme-save '+(advanceThemeSaving||(selected===S?.school?.uiTheme&&!advanceThemeUnconfirmed)?'disabled':'')+'>'+advanceThemeLabel(advanceThemeSaving?'Saving…':'Save Theme',advanceThemeSaving?'محفوظ ہو رہا ہے…':'تھیم محفوظ کریں')+'</button></div></section>';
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
    queued=true;await BOOT.flush();advanceThemeDraft=null;
    if(typeof advanceRememberBranding==='function')advanceRememberBranding();
    if(typeof window!=='undefined'&&typeof window.AdvancePublishPublicSchool==='function')await window.AdvancePublishPublicSchool(S.school);
    BOOT.publicBranding={...(BOOT.publicBranding||{}),uiTheme:next};advanceThemeUnconfirmed=false;
    toast(advanceThemeLabel('Theme saved','تھیم محفوظ ہو گئی'));
  }catch(error){
    advanceThemeUnconfirmed=queued;if(!queued){if(previous===undefined)delete S.school.uiTheme;else S.school.uiTheme=previous;}
    toast(advanceThemeLabel('Theme save not confirmed. Retry or reload.','تھیم محفوظ ہونے کی تصدیق نہیں ہوئی۔ دوبارہ کوشش کریں۔'));
  }finally{advanceThemeSaving=false;render();}
});
