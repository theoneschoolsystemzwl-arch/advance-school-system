"""Apply the saved school appearance before the first rendered frame."""
from pathlib import Path
import json, re, subprocess
HERE=Path(__file__).resolve().parent

def once(s, old, new):
    assert s.count(old)==1, 'Startup baseline changed: '+old[:100]
    return s.replace(old,new,1)

def apply(root):
    root=Path(root)
    presets=json.loads((HERE/'advance-theme-palettes.json').read_text())
    data={p['id']:{'mode':p['mode'],'style':p['style'],'paper':p['paper']} for p in presets}
    early="""<script id="advance-startup-appearance">(function(){
      const themes=THEMES;
      window.AdvanceApplyStartupTheme=function(id){
        if(!Object.prototype.hasOwnProperty.call(themes,id))return false;
        const d=document.documentElement.dataset,t=themes[id];
        d.advanceTheme=id;d.advanceMode=t.mode;d.advanceFamily=t.style;
        if(!d.language)d.language='en';
        const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=t.paper;
        return true;
      };
      let saved;try{saved=JSON.parse(localStorage.getItem('toss-public-branding-v1')||'null')?.uiTheme}catch{}
      if(!window.AdvanceApplyStartupTheme(saved))window.AdvanceApplyStartupTheme('prism-ocean');
      document.addEventListener('DOMContentLoaded',()=>window.AdvanceApplyStartupTheme(document.documentElement.dataset.advanceTheme),{once:true});
    })();</script>""".replace('THEMES',json.dumps(data,separators=(',',':')))
    p=root/'index.html';s=p.read_text()
    # The metadata may be declared before the stylesheet; reapply when the DOM is ready.
    s,n=re.subn(r'(<head(?:\s[^>]*)?>)',lambda m:m.group(1)+early,s,count=1)
    assert n==1
    s=once(s,'<img id="startup-school-logo" alt="School logo" hidden>','<img id="startup-school-logo" src="/app-icon-baby.jpg" alt="School logo">')
    s=once(s,'<div class="startup-progress"><div id="developer-status"','<div class="startup-progress"><div class="startup-connection-track" role="progressbar" aria-label="Connecting to school"><span></span></div><div id="developer-status"')
    # Keep the progress indicator below the school and developer identity.
    s,n=re.subn(r'(<div class="startup-progress">.*?</button></div>)(<footer class="startup-developer">.*?</footer>)',lambda m:m.group(2)+m.group(1),s,count=1,flags=re.S)
    assert n==1
    p.write_text(s)
    p=root/'bootstrap.js';s=p.read_text()
    s=once(s,"if(!p)return;const put=(id,value)=>{const e=document.getElementById(id);if(e)e.textContent=String(value||'')};","if(!p)return;window.AdvanceApplyStartupTheme?.(p.uiTheme);const put=(id,value)=>{const e=document.getElementById(id);if(e)e.textContent=String(value||'')};")
    s=once(s,"put('startup-school-name',p.name);","if(p.name)put('startup-school-name',p.name);")
    p.write_text(s)
    p=root/'app.js';s=p.read_text()
    old="function advancePublicBranding(p){const out={};for(const k of ['name','owner','phone','address','logo','photo'])if(typeof p?.[k]==='string')out[k]=p[k];return out;}"
    new=old.replace('return out;', 'if(["prism-ocean","royal-mosaic","garden-studio","sunset-gallery","nordic-canvas","candy-boutique","desert-atlas","alpine-paper","midnight-jewel","noir-aurora","velvet-lounge","cosmic-onyx"].includes(p?.uiTheme))out.uiTheme=p.uiTheme;return out;')
    s=once(s,old,new)
    # A public page loads the saved public theme; Owner uses the authenticated private selection.
    p.write_text(s)
    p=root/'compact.css';p.write_text(p.read_text()+'\n'+(HERE/'advance-startup.css').read_text()+'\n')
    subprocess.run(['node', '--check', str(root/'bootstrap.js')],check=True)
