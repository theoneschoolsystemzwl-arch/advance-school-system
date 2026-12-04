from pathlib import Path

def edit(file, changes):
    p=Path(file)
    s=p.read_text()
    for a,b in changes:
        assert s.count(a)==1,(file,a[:150],s.count(a))
        s=s.replace(a,b,1)
    p.write_text(s)

edit('app.js',[
    ("function advanceDisplayTab(n){", """function advanceNumberedLabel(n,label){return '<span class="advance-tab-number">'+String(n).padStart(2,'0')+'</span><span class="advance-tab-label">'+esc(label)+'</span>';}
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
