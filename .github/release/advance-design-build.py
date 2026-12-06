"""Add selectable presentation layers without changing student or role data."""
from pathlib import Path
import colorsys, json, re, subprocess
HERE=Path(__file__).resolve().parent
STYLES=('classic','seventeen','erp','bento','crystal','premium')
IDS=[p['id'] for p in json.loads((HERE/'advance-theme-palettes.json').read_text())]
def once(s,a,b):
    assert s.count(a)==1,(a[:100],s.count(a))
    return s.replace(a,b,1)
def palette_rules():
    # Independent palettes for the four new designs; classic and S17 keep verified colors.
    def color(h,s,l): return '#'+''.join(f'{round(c*255):02x}' for c in colorsys.hls_to_rgb(h%1,l,s))
    hues=[.61,.60,.41,.73,.09,.53,.55,.59,.97,.46,.13,.80]
    out=['@media screen {']
    for st in STYLES[2:]:
        for i,(h,t) in enumerate(zip(hues,IDS)):
            shift={'erp':0,'bento':.025,'crystal':.065,'premium':-.035}[st]
            h+=shift
            dark=(i in (1,7,11) if st=='erp' else i in (0,5,11)) or st=='premium'
            ink='#f7f8fc' if dark else '#192638'
            paper=color(h,.32,.09 if dark else .94)
            surface=color(h,.25,.15 if dark else .99)
            raised=color(h,.30,.21 if dark else .90)
            accent=color(h,.75,.77 if dark else .23)
            vivid=color(h,.65,.73 if dark else .23)
            edge=color(h,.45,.46 if dark else .70)
            vals={'paper':paper,'surface':surface,'raised':raised,'edge':edge,'accent':accent,'ink':ink,'on-accent':'#111827' if dark else '#fff','header':raised,'detail':vivid,'nav':raised,'ribbon':raised,'field':surface,'muted':ink,'header-ink':ink,'line':edge,'scheme':'dark' if dark else 'light','font':'system-ui,Arial,sans-serif','secondary':vivid,'glow':edge}
            out.append(f'html[data-toss-design="{st}"][data-toss-design-theme="{t}"]'+'{'+''.join('--appearance-'+k+':'+v+';' for k,v in vals.items())+'}')
            out.append(f'.design-theme[data-preview-style="{st}"][data-design-theme="{t}"]'+'{--design-swatch:'+accent+'}')
    for p in json.loads((HERE/'advance-theme-palettes.json').read_text()):
        out.append(f'.design-theme[data-design-theme="{p["id"]}"]:is([data-preview-style="classic"],[data-preview-style="seventeen"])'+'{--design-swatch:'+p['accent']+'}')
    return '\n'.join(out+['}'])
def apply(root):
    root=Path(root)
    app=root/'app.js';s=app.read_text()
    s=once(s,'function render(){advanceThemeRefresh();',(HERE/'advance-design-studio.js').read_text()+'\nfunction render(){advanceThemeRefresh();advanceDesignRefresh();')
    # The existing appearance controls remain available in Classic only.
    s=once(s,'ownerSettingsDashboard()+advanceThemePanel()','ownerSettingsDashboard()+advanceDesignPanel()+(advanceDesignSaved().id==="classic"?advanceThemePanel():"")')
    a="+((group<0&&!ownerSettingsOpen&&window.AdvanceRoyalDashboard)?window.AdvanceRoyalDashboard():'')"
    s=once(s,a,"+((group<0&&!ownerSettingsOpen&&advanceDashboardAccess()&&['seventeen','bento'].includes(advanceDesignSaved().id))?studioWorkspace():'')"+a)
    # Preserve original menu buttons in Classic and retain all existing action/permission attributes.
    a="+'><b>'+['⚙','✚','₨','♙','◉','▤'][i]+'</b>'+g+'</button>'"
    s=once(s,a,"+'><b>'+(['seventeen','bento'].includes(advanceDesignSaved().id)?studioGroupIcon(i):['⚙','✚','₨','♙','◉','▤'][i])+'</b>'+g+'</button>'")
    # Expose only validated design identifier in cached/public school branding.
    a='out.uiTheme=p.uiTheme;return out;}'
    s=once(s,a,'out.uiTheme=p.uiTheme;if(advanceDesignParse(p?.uiDesign))out.uiDesign=p.uiDesign;return out;}')
    app.write_text(s)
    p=root/'compact.css';p.write_text(p.read_text()+'\n'+(HERE/'advance-design-studio.css').read_text()+'\n'+palette_rules()+'\n')
    p=root/'index.html';s=p.read_text()
    data=json.dumps({'styles':STYLES,'themes':IDS},separators=(',',':'))
    early='''<script id="toss-design-startup">(function(){
      const valid=DATA;
      window.AdvanceApplyStartupDesign=function(v){
       const a=typeof v==='string'?v.split(':'):[];
       const d=document.documentElement.dataset;
       if(a.length!==2||!valid.styles.includes(a[0])||!valid.themes.includes(a[1])){d.tossDesign='classic';delete d.tossDesignTheme;return false;}
       d.tossDesign=a[0];d.tossDesignTheme=a[1];
       if(a[0]!=='classic'){
        window.AdvanceApplyStartupTheme?.(a[1]);
        if(a[0]!=='seventeen'){const i=valid.themes.indexOf(a[1]);d.advanceMode=(a[0]==='premium'||(a[0]==='erp'?[1,7,11]:[0,5,11]).includes(i))?'dark':'light';d.advanceFamily=a[0]==='crystal'?'glass':'luminous';}
        const meta=document.querySelector('meta[name="theme-color"]'),paper=getComputedStyle(document.documentElement).getPropertyValue('--appearance-paper').trim();if(meta&&/^#[0-9a-f]{6}$/i.test(paper))meta.content=paper;
       }
       return true;
      };
      try{window.AdvanceApplyStartupDesign(JSON.parse(localStorage.getItem('toss-public-branding-v1')||'null')?.uiDesign)}catch{}
      document.addEventListener('DOMContentLoaded',()=>{const d=document.documentElement.dataset;if(d.tossDesign&&d.tossDesignTheme)window.AdvanceApplyStartupDesign(d.tossDesign+':'+d.tossDesignTheme);},{once:true});
    })();</script>'''.replace('DATA',data)
    s=once(s,'</head>',early+'</head>');p.write_text(s)
    p=root/'bootstrap.js';s=p.read_text()
    s=once(s,'window.AdvanceApplyStartupTheme?.(p.uiTheme);','window.AdvanceApplyStartupTheme?.(p.uiTheme);window.AdvanceApplyStartupDesign?.(p.uiDesign);')
    p.write_text(s)
    for f in ('app.js','bootstrap.js'):subprocess.run(['node','--check',str(root/f)],check=True)
    subprocess.run(['node',str(HERE/'test-advance-design-studio.cjs')],check=True)
