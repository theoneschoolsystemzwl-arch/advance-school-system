"""Prepare (do not publish) School-17 Gemini pilot from verified Gemini v1 hosting snapshot."""
from pathlib import Path
import json,re,sys,subprocess
root=Path(sys.argv[1]);endpoint=sys.argv[2];here=Path(__file__).resolve().parent
assert re.fullmatch(r'https://[a-z0-9.-]+\.workers\.dev/intent',endpoint),'Configure the verified HTTPS Worker endpoint first'
meta=root/'release-version.json';d=json.loads(meta.read_text())
assert d['schoolId']=='S17' and d['edition']=='school' and d['aiPilot']=='gemini-free-owner-test-v1'
old='gemini-free-owner-test-v1';new='gemini-free-owner-test-v2'
def replace(p,a,b):
 s=p.read_text();assert s.count(a)==1,(str(p),s.count(a));p.write_text(s.replace(a,b,1))
# Change only the existing event handler and visible owner button. Keep non-owner behavior.
replace(root/'academic.js',"e.stopImmediatePropagation();(owner()&&new URLSearchParams(location.search).get('gemini-test')==='1'?tossGeminiOpen:tossAIOpen)()},true);","e.stopImmediatePropagation();(owner()?tossGeminiOpen:tossAIOpen)()},true);")
replace(root/'app.js',"data-toss-ai-open>✨ AI <small>FREE</small></button>","data-toss-ai-open>'+ (owner()?'✦ GEMINI AI <small>FREE · TEST</small>':'✨ AI <small>FREE</small>') +'</button>")
for file,names in [('index.html',['bootstrap.js','compact.css']),('bootstrap.js',['app.js','academic.js'])]:
 for name in names:replace(root/file,'/'+name+'?v='+d['version']+'-'+old,'/'+name+'?v='+d['version']+'-'+new)
replace(root/'index.html','"aiPilot":"'+old+'"','"aiPilot":"'+new+'"')
d['aiPilot']=new;meta.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
for f in ['academic.js','bootstrap.js','app.js']:subprocess.run(['node','--check',str(root/f)],check=True)
assert "owner()?tossGeminiOpen:tossAIOpen" in (root/'academic.js').read_text()
assert "GEMINI AI <small>FREE · TEST</small>" in (root/'app.js').read_text()
