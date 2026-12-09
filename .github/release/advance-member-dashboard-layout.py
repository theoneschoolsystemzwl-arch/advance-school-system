from pathlib import Path
HERE=Path(__file__).parent

def apply(root):
    root=Path(root)
    p=root/'role-accounts.js';s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:120],s.count(a))
        s=s.replace(a,b,1)
    start=s.index('function teacherSelfPanel(');end=s.index('async function familyRolePanel(',start)
    s=s[:start]+(HERE/'advance-member-dashboard-layout.js').read_text()+'\n'+s[end:]
    once('scopePortal(x,p,box,nav,sub,panel,epoch);teacherSelfPanel(box,x,p);return}', 'teacherSelfPanel(box,x,p,nav,sub,panel);scopePortal(x,p,box,nav,sub,panel,epoch);return}')
    once('function teacherRosterDashboard(panel,data){','function teacherRosterDashboard(panel,data,showRoster=true){')
    once(" card.append(E('h4','Class roster'));"," if(!showRoster){panel.append(card);return}\n card.append(E('h4','Class roster'));")
    once("const refresh=async()=>{view='home';const n=++request;","const refresh=async()=>{view='home';const n=++request;")
    once("teacherRosterDashboard(panel,data);nav.append(B(data.name,()=>{view='class';sub.replaceChildren();panel.replaceChildren();teacherRosterDashboard(panel,data);","teacherRosterDashboard(panel,data,false);const classButton=B(data.name,()=>{view='class';box.teacherClassView?.();for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===classButton));sub.replaceChildren();sub.hidden=false;panel.replaceChildren();teacherRosterDashboard(panel,data);")
    once("   }}))}\n  nav.prepend(B('Dashboard',refresh));nav.append(B('Refresh',refresh));","   }});classButton.setAttribute('aria-pressed','false');nav.append(classButton)}\n  nav.append(B('Refresh classes',()=>{box.teacherHomeView?.();return refresh()}));")
    once(" await refresh();clearInterval(portalTimer);"," box.teacherRefreshClasses=refresh;await refresh();clearInterval(portalTimer);")
    once("if(g?.revision!==lastRevision||(view==='home'&&g?.enabled))","if(g?.revision!==lastRevision||(view==='home'&&g?.enabled&&box.teacherView?.()==='home'))")
    once("top.className='panel';profiles.className='family-profile-grid';nav.className='family-toolbar';childCard.className='panel';children.className='family-toolbar';chat.className='panel';","top.className='panel member-family-card';profiles.className='family-profile-grid';nav.className='family-toolbar';childCard.className='panel';children.className='member-family-child-tabs';chat.className='panel';chat.hidden=true;")
    once("top.append(E('h2','Family Dashboard · '+p.id),E('p',p.name),nav,status,profiles);childCard.append(E('h2','Students'),children,detail);box.append(top,childCard,chat);","top.append(E('h2','Family Dashboard · '+p.id),E('p',p.name),status,profiles,nav);childCard.append(E('h2','Student tabs'),children,detail);box.append(top,childCard,chat);")
    once("let d=null,selected='',tab='Profile',editing=false,busy=false,last='';","let d=null,selected='',tab='Profile',section='home',editing=false,busy=false,last='';")
    once("nav.append(B('Profile / File',()=>{editing=false;showParents()}),","nav.append(B('Dashboard',()=>{editing=false;section='home';showParents();showChildren()}),B('Profile / File',()=>{editing=false;section='file';showChildren()}),")
    once("B('Edit Profile',async()=>{editing=true;await familyEditProfile(profiles,x,p,d)})","B('Edit Profile',async()=>{editing=true;section='edit';showChildren();await familyEditProfile(detail,x,p,d)})")
    once("function showParents(){profiles.replaceChildren();if(d?.parents?.length)d.parents.forEach(v=>familyPerson(profiles,v));else profiles.append(E('p','Waiting for school profile synchronization.'))}","""function showParents(){
     profiles.replaceChildren();if(!d?.parents?.length){profiles.append(E('p','Waiting for school profile synchronization.'));return}
     for(const kind of ['father','mother']){
      const person=d.parents.find(v=>v.kind===kind)||{kind,name:kind};const card=E('article');card.className='member-family-parent';
      card.append(memberDashboardPortrait(person,true),E('small',kind==='father'?'Father':'Mother'),E('strong',person.name||'—'));profiles.append(card)
     }
     const childRow=E('div');childRow.className='member-family-portraits';
     for(const c of d.children||[])childRow.append(memberFamilyChildTile(c,()=>{editing=false;selected=c.id;section='child';tab='Profile';showChildren()},section==='child'&&selected===c.id));
     profiles.append(childRow);
    }""")
    once("function showChildren(){children.replaceChildren();const rows=d?.children||[];if(!rows.length){detail.replaceChildren(E('p','No active children synchronized yet. School can open Owner dashboard to publish the records.'));return}if(!rows.some(c=>c.id===selected))selected=rows[0].id;rows.forEach((c,i)=>{const b=B((i+1)+'. '+c.name,()=>{selected=c.id;tab='Profile';showChildren()});b.setAttribute('aria-pressed',String(c.id===selected));children.append(b)});showChild(rows.find(c=>c.id===selected))}","""function showChildren(){
     children.replaceChildren();const rows=d?.children||[];
     if(!rows.some(c=>c.id===selected)&&section==='child'){selected='';section='home'}
     showParents();
     const overview=B('Dashboard',()=>{editing=false;section='home';showChildren()});overview.setAttribute('aria-pressed',String(section==='home'));children.append(overview);
     for(const c of rows)children.append(memberFamilyChildTile(c,()=>{editing=false;selected=c.id;section='child';tab='Profile';showChildren()},section==='child'&&selected===c.id));
     const messages=B('Messages',()=>{editing=false;section='messages';showChildren()});messages.setAttribute('aria-pressed',String(section==='messages'));children.append(messages);
     chat.hidden=section!=='messages';detail.hidden=section==='messages';
     if(section==='messages'||section==='edit')return;
     if(section==='file'){detail.replaceChildren(E('h3','Parents profile / file'));for(const person of d?.parents||[])familyPerson(detail,person);return}
     if(section==='home'){memberFamilyOverview(detail,d);if(!rows.length)detail.append(E('p','No active children synchronized yet.'));return}
     showChild(rows.find(c=>c.id===selected));
    }""")
    once("detail.replaceChildren(E('h3',c.name+' · '+c.id+' · '+c.className));","detail.replaceChildren(E('h3',c.name+' · '+c.id+' · '+c.className),E('p','Roll '+(c.roll||'—')+' · Section '+(c.section||'—')));")
    p.write_text(s)
    p=root/'compact.css';p.write_text(p.read_text()+'\n'+(HERE/'advance-member-dashboard-layout.css').read_text())
