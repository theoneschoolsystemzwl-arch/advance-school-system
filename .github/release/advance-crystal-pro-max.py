"""Final shared appearance layer: 12 layouts, 12 new colors, existing authorization."""
from pathlib import Path
import json, re, subprocess
HERE=Path(__file__).resolve().parent
# Stable storage keys preserve the existing school-specific saved selections.
# Name, Urdu name, mode, background, text, accent, glow, columns and corner radius.
THEMES=[
 ('Champagne Noir','شیمپین نوآر','dark','#151211','#f5ece3','#efc39b','#80533f',3,14),
 ('Sapphire Glass','سیفائر گلاس','dark','#09182b','#eff7ff','#80ccff','#2a5a9e',2,20),
 ('Opal Studio','اوپل اسٹوڈیو','light','#f0f5f4','#1d3637','#1e6665','#8dcfc3',4,18),
 ('Emerald Court','ایمرلڈ کورٹ','dark','#0b1b15','#edf8ee','#85dca9','#27674d',2,12),
 ('Velvet Plum','ویلویٹ پلم','dark','#1b1020','#fbecfc','#eab4f2','#713e83',3,24),
 ('Ivory Atelier','آئیوری آتیلیے','light','#f9f4ea','#372d23','#805022','#d9b982',2,4),
 ('Graphite Grid','گریفائٹ گرڈ','dark','#131820','#f3f5f8','#bbd2ee','#505f77',4,4),
 ('Coral Horizon','کورل ہورائزن','light','#fff4f0','#45292a','#a83d46','#eea193',3,20),
 ('Jade Frost','جیڈ فراسٹ','light','#ebf6f0','#183a30','#17674e','#9bc9ae',2,24),
 ('Burnished Copper','برنشڈ کاپر','dark','#201411','#fff0e6','#ffb48b','#944628',3,8),
 ('Lavender Print','لیونڈر پرنٹ','light','#f4effd','#33264e','#663e9d','#baa3e7',4,22),
 ('Indigo Ink','انڈیگو اِنک','dark','#11132d','#eef0ff','#adb6ff','#5448a6',2,16),
]
STYLES=[('classic','Master Crystal Classic','ماسٹر کرسٹل کلاسک'),('seventeen','School 17 Crystal Studio','سکول سترہ کرسٹل'),('erp','Executive ERP Crystal','ایگزیکٹو ای آر پی'),('bento','Crystal Bento Grid','کرسٹل بینٹو گرڈ'),('crystal','Digital Crystal Glass','ڈیجیٹل کرسٹل گلاس'),('luxe','Crystal Pro Max 2026','کرسٹل پرو میکس 2026')]
# The retired Premium design codes are already accepted in every live school.
# Store the extra layout in uiDesign and its independent palette in uiTheme.
EXTRA_STYLES=[
 ('horizon','Horizon Split','ہورائزن اسپلٹ','desert-atlas'),
 ('editorial','Editorial Stack','ایڈیٹوریل اسٹیک','alpine-paper'),
 ('gallery','Gallery Mosaic','گیلری موزیک','midnight-jewel'),
 ('ledger','Ledger Rows','لیجر قطاریں','noir-aurora'),
 ('focus','Focus Board','فوکس بورڈ','velvet-lounge'),
 ('command','Command Console','کمانڈ کنسول','cosmic-onyx'),
]
STYLES += [entry[:3] for entry in EXTRA_STYLES]
LAYOUT_CODES={style:code for style,_,_,code in EXTRA_STYLES}

def mix(base, tint, amount):
    return '#'+''.join(
        f'{round(int(base[i:i+2],16)*(1-amount)+int(tint[i:i+2],16)*amount):02x}'
        for i in (1,3,5)
    )

def presets(previous):
    out=[]
    for old,theme in zip(previous,THEMES,strict=True):
        name,ur,mode,paper,ink,accent,glow,columns,radius=theme
        tint=(lambda fraction:mix(paper,ink,fraction)) if mode=='dark' else (lambda fraction:mix('#ffffff',paper,fraction))
        surface,raised,nav,ribbon,field=(tint(n) for n in (.07,.15,.11,.18,.09))
        on_accent=paper if mode=='dark' else '#ffffff'
        edge=mix(paper,accent,.5)
        detail=mix(accent,ink,.12)
        secondary=mix(accent,ink,.21)
        swatches=[ink,accent,detail,secondary,glow,edge,raised,ribbon,nav,field,surface,paper]
        out.append(dict(old,name=name,ur=ur,mode=mode,colors=swatches,paper=paper,
                        surface=surface,raised=raised,edge=edge,accent=accent,ink=ink,
                        onAccent=on_accent,header=raised,detail=detail,nav=nav,ribbon=ribbon,
                        field=field,muted=mix(ink,paper,.22),headerInk=ink,secondary=secondary,
                        glow=glow,columns=columns,radius=radius))
    return out

def replace_once(source,old,new):
    assert source.count(old)==1,(old[:100],source.count(old))
    return source.replace(old,new,1)
def markup(source, palettes):
    client=[{k:v for k,v in p.items() if k in ('id','name','ur','mode','font','family','style','colors')} for p in palettes]
    source,n=re.subn(r'const advanceThemePresets=\[.*?\];','const advanceThemePresets='+json.dumps(client,ensure_ascii=False,separators=(',',':'))+';',source,count=1,flags=re.S);assert n==1
    styles=[dict(id=i,name=n,ur=u,names=None) for i,n,u in STYLES]
    source,n=re.subn(r'const advanceDesignStyles=\[.*?\];','const advanceDesignStyles='+json.dumps(styles,ensure_ascii=False,separators=(',',':'))+';',source,count=1,flags=re.S);assert n==1
    source=replace_once(source,'function advanceDesignParse(value){',
        'const advanceLayoutCodes='+json.dumps(LAYOUT_CODES,separators=(',',':'))+';\n'
        'function advanceDesignParse(value,palette){const layouts='+json.dumps({code:style for style,code in LAYOUT_CODES.items()},separators=(',',':'))+';')
    source=replace_once(source,"/^(classic|seventeen|erp|bento|crystal|premium|luxe)$/.test(id||'')",
        "/^(%s|premium)$/.test(id||'')" % "|".join(style for style,_,_ in STYLES))
    source=replace_once(source,"?{id,theme}:null;",
        "?{id:id==='premium'?(layouts[theme]||'luxe'):id,"
        "theme:id==='premium'&&layouts[theme]&&palette&&advanceDesignIds.includes(palette)?palette:theme}:null;")
    source=replace_once(source,"const d=advanceDesignParse(advanceDesignOwn()?S?.school?.uiDesign:BOOT.publicBranding?.uiDesign);",
        "const branding=advanceDesignOwn()?S?.school:BOOT.publicBranding;const d=advanceDesignParse(branding?.uiDesign,branding?.uiTheme);")
    source=replace_once(source,"S.school.uiDesign=id+':'+theme;",
        "S.school.uiDesign=advanceLayoutCodes[id]?'premium:'+advanceLayoutCodes[id]:id+':'+theme;")
    source=replace_once(source,"advanceDesignDefault[id]);","(advanceDesignDefault[id]||advanceLayoutCodes[id]));")
    source=replace_once(source,"return !d||d.id==='classic'?{id:'classic',theme:advanceThemeSaved()}:d;","return !d?{id:'luxe',theme:advanceThemeSaved()}:d.id==='classic'?{id:'classic',theme:advanceThemeSaved()}:d;")
    source=replace_once(source,"Design Studio · 7 Styles","Crystal Design Studio · 12 Layouts")
    source=replace_once(source,"if(id==='classic')S.school.uiTheme=theme;","S.school.uiTheme=theme;")
    source=replace_once(source,"if(!advanceSchoolOwnerAuthority()||!ownerSettingsOpen||advanceDesignBusy||!advanceDesignParse(id+':'+theme))return false;","if(!advanceSchoolOwnerAuthority()||!ownerSettingsOpen||advanceDesignBusy||!advanceDesignStyles.some(s=>s.id===id)||!advanceDesignParse(id+':'+theme))return false;")
    # One picker for all 144 combinations; no separate Classic theme menu.
    source=replace_once(source,'ownerSettingsDashboard()+advanceDesignPanel()+(advanceDesignSaved().id==="classic"?advanceThemePanel():"")','ownerSettingsDashboard()+advanceDesignPanel()')
    # All twelve designs can use the existing scope-checked actions, rather than mock or duplicate destinations.
    old="['seventeen','bento'].includes(advanceDesignSaved().id)"
    assert source.count(old)==2
    source=source.replace(old,"advanceDesignStyles.some(s=>s.id===advanceDesignSaved().id)")
    # The prior 6 direct group shortcuts expand into the genuine existing module tabs on click.
    source=replace_once(source,"<small>12 '+label('themes','تھیمز')+'</small>","<small>12 '+label('colors','رنگ')+'</small>")
    source=replace_once(source,"+' · 12 Themes</h3>","+' · 12 Colors</h3>")
    return source
def rules(palettes):
    lines=['/* VIP Crystal Pro Max • twelve layouts, twelve coordinated palettes */','@media screen {']
    fields={'paper':'paper','surface':'surface','raised':'raised','edge':'edge','accent':'accent','ink':'ink','on-accent':'onAccent','header':'header','detail':'detail','nav':'nav','ribbon':'ribbon','field':'field','muted':'muted','header-ink':'headerInk','line':'edge','secondary':'secondary','glow':'glow'}
    for p in palettes:
        i=p['id']
        vals=';'.join('--appearance-'+a+':'+p[b] for a,b in fields.items())+(
            f";--appearance-scheme:{p['mode']};--school-theme-columns:{p['columns']};"
            f"--school-theme-radius:{p['radius']}px;--appearance-angle:{p['angle']}deg"
        )
        lines.append('html[data-advance-theme="'+i+'"],html[data-toss-design][data-toss-design-theme="'+i+'"]{'+vals+'}')
        lines.append('html body #toss-design-studio .design-theme[data-design-theme="'+i+'"]{--design-swatch:'+p['edge']+'}')
    lines.append('}')
    return '\n'.join(lines)+'\n'+(HERE/'advance-crystal-pro-max.css').read_text()
def apply(root):
    root=Path(root)
    # All existing production tests and transformations already ran at this point.
    previous=json.loads((HERE/'advance-theme-palettes.json').read_text()); palettes=presets(previous)
    p=root/'app.js';p.write_text(markup(p.read_text(),palettes))
    p=root/'index.html';s=p.read_text()
    # Update palette startup metadata and normalize retired Premium Executive to Pro Max.
    data={k['id']:{'mode':k['mode'],'style':k['style'],'paper':k['paper']} for k in palettes}
    s,n=re.subn(r'const themes=\{.*?\};','const themes='+json.dumps(data,separators=(',',':'))+';',s,count=1,flags=re.S);assert n==1
    startup_codes=json.dumps({code:style for style,code in LAYOUT_CODES.items()},separators=(',',':'))
    s=replace_once(s,"window.AdvanceApplyStartupDesign=function(v){",
        "const layouts="+startup_codes+";window.AdvanceApplyStartupDesign=function(v,palette){")
    s=replace_once(s,"const a=typeof v==='string'?v.split(':'):[];",
        "const a=typeof v==='string'?v.split(':'):[];if(a[0]==='premium'&&a.length===2){"
        "const extra=layouts[a[1]];a[0]=extra||'luxe';if(extra&&valid.themes.includes(palette))a[1]=palette;}")
    s=replace_once(s,"d.tossDesign='classic';delete d.tossDesignTheme;return false;","d.tossDesign='luxe';d.tossDesignTheme=d.advanceTheme||'prism-ocean';return false;")
    s=replace_once(s,"d.advanceMode=(a[0]==='premium'||(a[0]==='luxe'?i>=6:(a[0]==='erp'?[1,7,11]:[0,5,11]).includes(i)))?'dark':'light';","d.advanceMode=document.documentElement.dataset.advanceMode||'dark';")
    s=replace_once(s,'"styles":["classic","seventeen","erp","bento","crystal","premium","luxe"]',
        '"styles":'+json.dumps([style for style,_,_ in STYLES],separators=(',',':')))
    s=replace_once(s,"try{window.AdvanceApplyStartupDesign(JSON.parse(localStorage.getItem('toss-public-branding-v1')||'null')?.uiDesign)}catch{}",
        "try{const branding=JSON.parse(localStorage.getItem('toss-public-branding-v1')||'null');"
        "window.AdvanceApplyStartupDesign(branding?.uiDesign,branding?.uiTheme)}catch{}")
    p.write_text(s)
    p=root/'bootstrap.js';s=p.read_text()
    s=replace_once(s,"window.AdvanceApplyStartupDesign?.(p.uiDesign);","window.AdvanceApplyStartupDesign?.(p.uiDesign,p.uiTheme);")
    p.write_text(s)
    p=root/'compact.css';s=p.read_text()
    # Extend the existing desktop layout to S17 too. No changes to phone layout or printing.
    old=(HERE/'advance-desktop-vip.css').read_text().strip()
    s=replace_once(s,old,old.replace('html:not([data-toss-school-theme="S17"])','html'))
    p.write_text(s+'\n'+rules(palettes))
    subprocess.run(['node','--check',str(root/'app.js')],check=True)
    subprocess.run(['node',str(HERE/'test-crystal-pro-max.cjs'),str(root)],check=True)
