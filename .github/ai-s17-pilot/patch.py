import json,sys,subprocess
from pathlib import Path
root=Path(sys.argv[1]);here=Path(__file__).resolve().parent
p=root/'release-version.json';d=json.loads(p.read_text())
assert d['edition']=='school' and d['schoolId']=='S17' and d['aiPilot']=='free-ai-ur-en-ar-v2'
old='free-ai-ur-en-ar-v2';new='free-ai-ur-en-ar-v3'
def replace(p,a,b):
 s=p.read_text();assert s.count(a)==1,(str(p),s.count(a));p.write_text(s.replace(a,b,1))
before=(here/'advance-free-ai-v2.js').read_text().replace("import('/advance-ai-language.mjs')","import('/advance-ai-language.mjs?v="+old+"')")
after=(here/'advance-free-ai.js').read_text().replace("import('/advance-ai-language.mjs')","import('/advance-ai-language.mjs?v="+new+"')")
replace(root/'academic.js',before,after)
replace(root/'academic.js',"ledgerPending=null;render();toast('Fee and discount saved · '+p.number);","ledgerPending=null;render();toast('Fee and discount saved · '+p.number);return true;")
for file,names in [('index.html',['bootstrap.js','compact.css']),('bootstrap.js',['app.js','academic.js'])]:
 for name in names:replace(root/file,'/'+name+'?v='+d['version']+'-'+old,'/'+name+'?v='+d['version']+'-'+new)
replace(root/'index.html','"aiPilot":"'+old+'"','"aiPilot":"'+new+'"')
d['aiPilot']=new;p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
with (root/'compact.css').open('a') as f:f.write('\n.toss-ai-voice{display:grid;gap:9px;text-align:center;max-width:420px;margin:auto}.toss-ai-voice h3,.toss-ai-voice p{margin:0}.toss-ai-orb{width:70px;height:70px;display:grid;place-items:center;margin:auto;border-radius:50%;font-size:39px;color:#fff;background:radial-gradient(circle at 32% 30%,#94f9f0,#117d9a 47%,#102c75 100%);box-shadow:0 0 18px #43dfe595,inset 0 0 9px #a8fff3}.toss-ai-voice-controls{display:flex;justify-content:center;gap:15px}.toss-ai-voice-controls button{width:72px;height:72px;border-radius:50%;font-size:26px;display:grid;place-items:center;align-content:center}.toss-ai-voice-controls small{font-size:11px}.toss-ai-voice textarea,.toss-ai-voice select{max-width:100%;width:100%;box-sizing:border-box}.toss-ai-consent{font-size:12px;display:flex;justify-content:center;align-items:center;gap:5px}.toss-ai-consent input{width:18px;height:18px}.toss-ai-voice [data-voice-status]{padding:8px;border:1px solid #289c91;border-radius:8px;overflow-wrap:anywhere}.toss-ai-voice [data-voice-books]{font-size:12px}\n')
for file in ('academic.js','bootstrap.js'):subprocess.run(['node','--check',str(root/file)],check=True)
subprocess.run(['node',str(here/'test-action.cjs')],check=True)
