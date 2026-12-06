from pathlib import Path

def edit(file, changes):
    p=Path(file)
    s=p.read_text()
    for a,b in changes:
        assert s.count(a)==1,(file,a[:150],s.count(a))
        s=s.replace(a,b,1)
    p.write_text(s)

edit('app.js',[
    ("function advanceDisplayTab(n){", """function advanceNumberedLabel(n,label){let alpha='',i=n;while(Number.isInteger(i)&&i>0){i--;alpha=String.fromCharCode(65+i%26)+alpha;i=Math.floor(i/26);}return '<span class="advance-tab-number">'+(alpha?alpha+' · ':'')+String(n).padStart(2,'0')+'</span><span class="advance-tab-label">'+esc(label)+'</span>';}
function advanceNumberedTab(n){return '<button type="button" class="advance-compact-subtab '+(n===tab?'active':'')+'" data-action="tab" data-i="'+n+'" aria-current="'+(n===tab?'page':'false')+'">'+advanceNumberedLabel(advanceDisplayTab(n),NAMES[n-1]||'')+'</button>';}
function advanceDisplayTab(n){"""),
    (".map(n=>button('tab',String(advanceDisplayTab(n)).padStart(2,'0')+(NAMES[n-1]?' · '+NAMES[n-1]:''),n===tab?'active':'','data-i=\"'+n+'\"')).join('')", ".map(advanceNumberedTab).join('')"),
    ("(owner()&&globalFamilySearch&&(group===0||group===1)?globalFamilySearch():owner()&&group>=2&&group<=3?advanceModuleSearchForm(group):'')", "(owner()&&group>=2&&group<=3?advanceModuleSearchForm(group):owner()&&globalFamilySearch&&allowed(7)?globalFamilySearch():'')"),
    ("'<h2 class=\"module-strip\">'+esc(GROUPS[group])+'</h2>'", "'<h2 class=\"module-strip\"><span class=\"advance-module-title\">'+esc(GROUPS[group])+'</span>'+(tab>0&&academicContentOpen?'<span class=\"pill advance-module-access\">'+(editor(tab)?'Edit access':'View only')+'</span>':'')+'</h2>'"),
    ("(tab>0&&academicContentOpen?'<div class=\"page-head\"><div><span class=\"eyebrow\">'+esc(GROUPS[group])+'</span><h2>'+String(advanceDisplayTab(tab)).padStart(2,'0')+(NAMES[tab-1]?' · '+esc(NAMES[tab-1]):'')+'</h2></div><span class=\"pill\">'+(editor(tab)?'Edit access':'View only')+'</span></div>'+page(tab):'')", "(tab>0&&academicContentOpen?page(tab):'')"),
])
edit('academic.js',[
    ("""function picker(x){return A.sessions.length?'<div class="row ac-session"><div><strong>'+esc(x?.name||'')+'</strong> <span class="pill">'+esc(x?.status||'')+'</span></div><label>Selected session<select data-ac-change="session">'+A.sessions.map(t=>opt(t.id,t.name+' · '+t.status,x?.id)).join('')+'</select></label></div>':''}""", """// Session selection now lives exclusively in the existing top session control.
function picker(x){return '';}"""),
    ("""window.AdvanceActiveSessionCard=function(){const s=active();if(!s)return '';const card=wizardActiveCard(s);return allowed(1)?card:card.replace('<button ','<button disabled ');};""", """window.AdvanceActiveSessionCard=function(){
 const s=current();if(!s)return '';
 const status=wizardSessionStatus(s);
 if(!advanceDashboardAccess()){const card=wizardActiveCard(s);return allowed(1)?card:card.replace('<button ','<button disabled ');}
 return '<button type="button" class="advance-active-session-card advance-owner-session-line" data-advance-session-chooser data-session-status="'+esc(status)+'" aria-label="Select session"><strong class="advance-owner-session-year">'+esc(s.name||s.year)+'</strong><span class="advance-owner-session-state">'+(status==='Active'?'<i aria-hidden="true"></i>':'')+esc(status)+'</span><small dir="ltr">'+esc(s.start+' — '+s.end)+'</small></button>';
};
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-advance-session-chooser],[data-advance-session-select]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();if(!advanceDashboardAccess())return;
 if(b.hasAttribute('data-advance-session-chooser')){
  if(advanceIdleDirty||document.querySelector('#root [data-dirty],#root [data-session-step-dirty]')){if(!confirm('Switch session? Unsaved changes may be lost.'))return;}
  const selectedId=current()?.id;
  showDialog('Select session','<div class="advance-session-choices">'+A.sessions.map(t=>'<button type="button" class="'+(t.id===selectedId?'primary':'')+'" data-advance-session-select="'+esc(t.id)+'" aria-pressed="'+String(t.id===selectedId)+'"><strong>'+esc(t.name)+'</strong><span>'+esc(wizardSessionStatus(t))+'</span><small>'+esc(t.start+' — '+t.end)+'</small></button>').join('')+'</div>');
  return;
 }
 const next=A.sessions.find(t=>String(t.id)===b.dataset.advanceSessionSelect);if(!next)return;
 document.querySelector('#dialog')?.close();
 if(next.id===current()?.id)return;
 selected=next.id;classId='';bookClass='';sheetTerm=0;
 if(group===0&&allowed(1)){await wizardOpenLive(next);return;}
 wizardLiveEditId='';wizardLiveStep=1;render();
},true);"""),
    ("function advanceExamButton(kind,value,label,on){return '<button type=\"button\" class=\"'+(on?'primary':'')+'\"", "function advanceExamButton(kind,value,label,on){return '<button type=\"button\" class=\"'+(kind==='mode'?'advance-compact-subtab ':'')+(on?'primary':'')+'\"" ),
    ("aria-pressed=\"'+String(!!on)+'\">'+esc(label)+'</button>'}", "aria-pressed=\"'+String(!!on)+'\">'+(kind==='mode'?advanceNumberedLabel(31+['term','friday','report','class-result'].indexOf(value),label):esc(label))+'</button>'}"),
    ("class=\"'+(on?'primary':'')+'\">'+esc(label)+'</button>'}", "class=\"'+(k==='mode'?'advance-compact-subtab ':'')+(on?'primary':'')+'\">'+(k==='mode'?advanceNumberedLabel(v==='teacher'?26:27,label):esc(label))+'</button>'}"),
])

# Session landing: the main module reveals tabs, then 01 reveals only the manager.
# Creation is a deliberate third click. No permission or saved-record changes.
edit('app.js',[
    ("GROUPS=['Settings','Admission','Fees','Staff','Attendance']", "GROUPS=['Session','Admission','Fees','Staff','Attendance']"),
    ("function advanceNumberedLabel(n,label){", """function advanceModuleAccessLabel(g){
 if(tab>0&&academicContentOpen&&allowed(tab))return editor(tab)?'Edit access':'View only';
 return Array.from({length:5},(_,i)=>g*5+i+1).some(n=>allowed(n)&&editor(n))?'Edit access':'View only';
}
function advanceNumberedLabel(n,label){"""),
    ("+(tab>0&&academicContentOpen?'<span class=\"pill advance-module-access\">'+(editor(tab)?'Edit access':'View only')+'</span>':'')", "+'<span class=\"pill advance-module-access\">'+advanceModuleAccessLabel(group)+'</span>'"),
    ("tab=group===0&&allowed(1)?1:group===5&&allowed(26)?26:group===4&&allowed(21)?21:0;academicContentOpen=tab===1||tab===26||tab===21;", "tab=group===5&&allowed(26)?26:group===4&&allowed(21)?21:0;academicContentOpen=tab===26||tab===21;if(group===0)window.AdvanceResetSessionLanding?.();"),
])
edit('academic.js',[
    ("window.AdvanceSettingsLabels=['Create a Session',", "window.AdvanceSettingsLabels=['Session',"),
    ("let wizardManagerOpen=false,wizardManagerChoice=3,", """let wizardManagerCreateOpen=false;
window.AdvanceResetSessionLanding=function(){
 wizardManagerCreateOpen=false;wizardManagerOpen=false;wizardManagerUnlocked=0;
 wizardLiveEditId='';wizardLiveStep=1;wizardTemplateEdit=0;
};
let wizardManagerOpen=false,wizardManagerChoice=3,"""),
    ("wizardTemplateEdit=0;wizardManagerOpen=false;wizardManagerUnlocked=0;group=0;tab=1;academicContentOpen=true;ownerSettingsOpen=false;", "wizardTemplateEdit=0;wizardManagerCreateOpen=false;wizardManagerOpen=false;wizardManagerUnlocked=0;group=0;tab=1;academicContentOpen=true;ownerSettingsOpen=false;"),
    ("wizardLiveEditId=s.id;wizardLiveStep=1;selected=s.id;wizardTemplateEdit=0;wizardManagerOpen=false;", "wizardLiveEditId=s.id;wizardLiveStep=1;selected=s.id;wizardTemplateEdit=0;wizardManagerCreateOpen=false;wizardManagerOpen=false;"),
    ("if(editable&&!wizardManagerOpen&&!wizardEditingTemplate()&&!wizardLiveSession())wizardAutoCheckDefaults(one);", "if(editable&&wizardManagerCreateOpen&&!wizardManagerOpen&&!wizardEditingTemplate()&&!wizardLiveSession())wizardAutoCheckDefaults(one);"),
    ("""return '<div class="row" style="padding:6px;border:1px solid #d5c18a;border-radius:8px;margin:4px 0"><div><strong>'+esc(s.name||s.year)+' · '+status+'</strong>""", """return '<div class="row advance-session-manager-row" data-session-status="'+esc(status)+'" style="padding:6px;border:1px solid #d5c18a;border-radius:8px;margin:4px 0"><div><strong>'+esc(s.name||s.year)+' · <span class="advance-session-state"><i aria-hidden="true"></i>'+status+'</span></strong>"""),
    ("+cards+reminder;", "+cards+(wizardManagerCreateOpen?reminder:'');"),
    (""" return header+'</section><section class="panel advance-create-session-card"><h3>Create a New Session</h3>""", """ const createButton='<button type="button" class="primary advance-session-create-toggle" data-wizard-create-toggle aria-expanded="'+String(wizardManagerCreateOpen)+'">'+(wizardManagerCreateOpen?'Close New Session':'Create a New Session')+'</button>';
 if(!wizardManagerCreateOpen)return header+createButton+'</section>';
 return header+createButton+'</section><section class="panel advance-create-session-card"><h3>Create a New Session</h3>"""),
    ("[data-wizard-manager-template],[data-wizard-manager-refresh],[data-wizard-manager-blank],[data-wizard-manager-back],[data-wizard-manager-hide],[data-wizard-template-done]", "[data-wizard-create-toggle],[data-wizard-manager-template],[data-wizard-manager-refresh],[data-wizard-manager-blank],[data-wizard-manager-back],[data-wizard-manager-hide],[data-wizard-template-done]"),
    (" const form=b.closest('[data-wizard-manager-form]');\n if(b.hasAttribute('data-wizard-template-done'))", """ if(b.hasAttribute('data-wizard-create-toggle')){
  wizardManagerCreateOpen=!wizardManagerCreateOpen;wizardManagerUnlocked=0;wizardManagerTap={count:0,key:0,at:0};render();return;
 }
 const form=b.closest('[data-wizard-manager-form]');
 if(b.hasAttribute('data-wizard-template-done'))"""),
    ("if(b.hasAttribute('data-wizard-manager-back')){wizardManagerOpen=false;wizardManagerUnlocked=0;render();return}", "if(b.hasAttribute('data-wizard-manager-back')){wizardManagerCreateOpen=false;wizardManagerOpen=false;wizardManagerUnlocked=0;render();return}"),
    ("wizardManagerOpen=false;wizardManagerUnlocked=0;render();toast('Session created. Existing active session retained.');", "wizardManagerCreateOpen=false;wizardManagerOpen=false;wizardManagerUnlocked=0;render();toast('Session created. Existing active session retained.');"),
])
