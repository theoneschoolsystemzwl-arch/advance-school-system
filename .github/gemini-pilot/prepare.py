"""Prepare live owner-only Gemini inline UI from confirmed S17 v2 hosting."""
from pathlib import Path
import json,re,sys,subprocess
root=Path(sys.argv[1]);endpoint=sys.argv[2];here=Path(__file__).resolve().parent
assert re.fullmatch(r'https://[a-z0-9.-]+\.workers\.dev/intent',endpoint)
meta=root/'release-version.json';d=json.loads(meta.read_text())
assert d['schoolId']=='S17' and d['edition']=='school' and d['aiPilot']=='gemini-free-owner-test-v2'
old='gemini-free-owner-test-v2';new='gemini-free-owner-inline-v1'
def replace(p,a,b):
 s=p.read_text();assert s.count(a)==1,(str(p),s.count(a));p.write_text(s.replace(a,b,1))
p=root/'academic.js';s=p.read_text()
start='/* Gemini owner-only S17 pilot. The real model supplies intents, native TOSS applies them locally. */'
end="document.addEventListener('click',e=>{const b=e.target.closest?.('[data-toss-ai-open]');"
assert s.count(start)==s.count(end)==1 and s.index(start)<s.index(end)
code=(here/'browser.js').read_text().replace('__CONFIGURED_GEMINI_BACKEND__',endpoint)
s=s[:s.index(start)]+code+'\n'+s[s.index(end):]
p.write_text(s)
# The same dashboard row becomes the inline assistant; non-owner AI button is unchanged.
replace(root/'app.js',"""'<button type="button" class="toss-ai-tab" data-toss-ai-open>'+ (owner()?'✦ GEMINI AI <small>FREE · TEST</small>':'✨ AI <small>FREE</small>') +'</button>'""","""(owner()?'<div class="toss-gemini-slot" data-toss-gemini-slot></div>':'<button type="button" class="toss-ai-tab" data-toss-ai-open>✨ AI <small>FREE</small></button>')""")
for file,names in [('index.html',['bootstrap.js','compact.css']),('bootstrap.js',['app.js','academic.js'])]:
 for name in names:replace(root/file,'/'+name+'?v='+d['version']+'-'+old,'/'+name+'?v='+d['version']+'-'+new)
replace(root/'index.html','"aiPilot":"'+old+'"','"aiPilot":"'+new+'"')
d['aiPilot']=new;meta.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
with (root/'compact.css').open('a') as f:f.write("""
/* School-17 inline Gemini bar: compact native dashboard row, not a modal. */
.toss-gemini-slot{width:100%;min-width:0;grid-column:1/-1}
.toss-gemini-inline{box-sizing:border-box;width:100%;min-width:0;padding:5px 6px;border:1px solid #38c9c9;border-radius:12px;background:rgba(16,113,116,.13);color:inherit}
.toss-gemini-inline .gemini-line{display:flex;align-items:center;gap:4px;min-width:0;flex-wrap:nowrap}
.toss-gemini-inline .gemini-line>strong{flex:none;font-size:12px;white-space:nowrap}
.toss-gemini-inline .gemini-line>button{flex:0 0 32px;width:32px;height:34px;min-height:0;min-width:0;padding:0;border-radius:7px;font-size:15px;line-height:1}
.toss-gemini-inline .gemini-line>input[data-g-command]{flex:1 1 0;min-width:0;width:0;height:34px;padding:3px 6px;font-size:14px}
.toss-gemini-inline .gemini-line>select{flex:0 0 50px;width:50px;min-width:0;height:34px;padding:0 2px;font-size:12px}
.toss-gemini-inline .gemini-info{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-top:3px;font-size:10px;line-height:1.25}
.toss-gemini-inline .gemini-info label{display:flex;align-items:center;gap:3px;white-space:nowrap}
.toss-gemini-inline .gemini-info input{width:13px;height:13px;min-height:0;padding:0}
.toss-gemini-inline [data-g-status]{flex:1;min-width:80px;overflow-wrap:anywhere;border:0!important;padding:0!important}
.toss-gemini-inline [data-g-chat]:not([hidden]){display:block!important;max-height:30vh;overflow:auto;white-space:pre-wrap;padding:6px}
.toss-gemini-inline [hidden]{display:none!important}
@media(max-width:380px){.toss-gemini-inline .gemini-line{gap:2px}.toss-gemini-inline .gemini-line>button{flex-basis:29px;width:29px}.toss-gemini-inline .gemini-line>select{flex-basis:44px;width:44px}.toss-gemini-inline .gemini-line>strong{font-size:10px}}
""")
for f in ['academic.js','bootstrap.js','app.js']:subprocess.run(['node','--check',str(root/f)],check=True)
assert 'data-toss-gemini-slot' in (root/'app.js').read_text()
