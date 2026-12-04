/* Owner-only school theme selection; previews never write workspace data. */
const advanceThemePresets=[{"id":"basic","name":"Basic","ur":"اصل ڈیزائن"},{"id":"dark-navy","name":"Dark Navy & Gold","ur":"ڈارک نیوی گولڈ"},{"id":"dark-emerald","name":"Dark Emerald","ur":"ڈارک ایمرلڈ"},{"id":"dark-ruby","name":"Dark Ruby","ur":"ڈارک روبی"},{"id":"dark-purple","name":"Dark Royal Purple","ur":"ڈارک رائل پرپل"},{"id":"dark-graphite","name":"Dark Graphite","ur":"ڈارک گریفائٹ"},{"id":"light-sapphire","name":"Royal Sapphire","ur":"رائل سفائر"},{"id":"light-rose","name":"Ruby Rose","ur":"روبی روز"},{"id":"light-purple","name":"Imperial Purple","ur":"امپیریل پرپل"},{"id":"light-orange","name":"Sunset Orange","ur":"سن سیٹ اورنج"},{"id":"light-ocean","name":"Ocean Diamond","ur":"اوشن ڈائمنڈ"}];
let advanceThemeDraft=null,advanceThemeSaving=false,advanceThemeUnconfirmed=false;
function advanceThemeValid(v){return typeof v==='string'&&advanceThemePresets.some(t=>t.id===v)}
function advanceThemeSaved(){const v=S?.school?.uiTheme;return advanceThemeValid(v)?v:'basic'}
function advanceThemeRefresh(){
  if(!owner()||!ownerSettingsOpen)advanceThemeDraft=null;
  const selected=advanceThemeDraft||advanceThemeSaved();
  if(selected==='basic')delete document.documentElement.dataset.advanceTheme;
  else document.documentElement.dataset.advanceTheme=selected;
}
function advanceThemeLabel(en,ur){return document.documentElement.dataset.language==='ur'?ur:en}
function advanceThemePanel(){
  if(!owner())return '';
  const saved=advanceThemeSaved(),selected=advanceThemeDraft||saved;
  const tiles=advanceThemePresets.map(p=>'<button type="button" class="adv-theme-demo" data-theme-choice="'+p.id+'" aria-pressed="'+(p.id===selected)+'" '+(advanceThemeSaving?'disabled':'')+'><span class="adv-theme-mini" aria-hidden="true"><i></i><span><i></i><i></i></span></span><span class="adv-theme-name">'+advanceThemeLabel(p.name,p.ur)+'</span>'+(p.id===saved&&!advanceThemeUnconfirmed?'<span class="adv-theme-current">'+advanceThemeLabel('Saved','محفوظ')+'</span>':'')+'</button>').join('');
  return '<section class="panel adv-theme-panel" id="advance-theme-settings"><h2>'+advanceThemeLabel('Appearance & Themes','ڈیزائن اور تھیمز')+'</h2><p>'+advanceThemeLabel('Preview a theme on every tab. Save to use it in this school. Basic retains the original design.','تمام ٹیبز پر تھیم دیکھیں۔ اسکول کے لیے پسند کی تھیم محفوظ کریں۔ بنیادی انتخاب اصل ڈیزائن برقرار رکھتا ہے۔')+'</p><div class="adv-theme-grid">'+tiles+'</div><div class="actions adv-theme-actions"><button type="button" data-advance-theme-cancel '+(advanceThemeSaving?'disabled':'')+'>'+advanceThemeLabel('Cancel preview','پری ویو بند کریں')+'</button><button type="button" class="primary" data-advance-theme-save '+(advanceThemeSaving||(selected===saved&&!advanceThemeUnconfirmed)?'disabled':'')+'>'+advanceThemeLabel(advanceThemeSaving?'Saving…':'Save Theme',advanceThemeSaving?'محفوظ ہو رہا ہے…':'تھیم محفوظ کریں')+'</button></div></section>';
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-theme-choice],[data-advance-theme-cancel],[data-advance-theme-save]');
  if(!b||b.disabled||!owner()||!ownerSettingsOpen||advanceThemeSaving)return;
  if(b.hasAttribute('data-theme-choice')){
    if(!advanceThemeValid(b.dataset.themeChoice))return;
    advanceThemeDraft=b.dataset.themeChoice;render();return;
  }
  if(b.hasAttribute('data-advance-theme-cancel')){advanceThemeDraft=null;render();return;}
  if(!advanceThemeValid(advanceThemeDraft)||(advanceThemeDraft===advanceThemeSaved()&&!advanceThemeUnconfirmed))return;
  if(WORKSPACE!=='owner'||!BOOT.cloud){toast('Theme preview only. Sign in as Owner to save.');return;}
  const next=advanceThemeDraft,previous=S.school.uiTheme;advanceThemeSaving=true;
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
