"""Update S17 inline assistant to local-first school actions; preserve existing dashboard layout."""
from pathlib import Path
import json,re,sys,subprocess
root=Path(sys.argv[1]);endpoint=sys.argv[2];here=Path(__file__).resolve().parent
assert re.fullmatch(r'https://[a-z0-9.-]+\.workers\.dev/intent',endpoint)
meta=root/'release-version.json';d=json.loads(meta.read_text())
assert d['schoolId']=='S17' and d['edition']=='school' and d['aiPilot']=='gemini-free-owner-focus-v3'
old='gemini-free-owner-focus-v3';new='gemini-free-agent-v1'
def replace(p,a,b):
 s=p.read_text();assert s.count(a)==1,(str(p),s.count(a));p.write_text(s.replace(a,b,1))
p=root/'academic.js';s=p.read_text()
start='/* Gemini owner-only S17 inline assistant. The real model supplies intents, native TOSS applies them locally. */'
end="document.addEventListener('click',e=>{const b=e.target.closest?.('[data-toss-ai-open]');"
assert s.count(start)==s.count(end)==1 and s.index(start)<s.index(end)
code=(here/'browser.js').read_text().replace('__CONFIGURED_GEMINI_BACKEND__',endpoint)
p.write_text(s[:s.index(start)]+code+'\n'+s[s.index(end):])
# The existing exact account/month native render guards must survive the browser replacement.
live=p.read_text()
assert "const focused=tossSchoolFocusAccount(x,'fees')" in live
assert "r.monthKey!==tossSchoolFocusMonth(x)" in live
for file,names in [('index.html',['bootstrap.js','compact.css']),('bootstrap.js',['app.js','academic.js'])]:
 for name in names:replace(root/file,'/'+name+'?v='+d['version']+'-'+old,'/'+name+'?v='+d['version']+'-'+new)
replace(root/'index.html','"aiPilot":"'+old+'"','"aiPilot":"'+new+'"')
d['aiPilot']=new;meta.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
for f in ['academic.js','bootstrap.js']:subprocess.run(['node','--check',str(root/f)],check=True)
