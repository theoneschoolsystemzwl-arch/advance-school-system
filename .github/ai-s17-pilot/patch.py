import json,re,sys,subprocess
from pathlib import Path
root=Path(sys.argv[1]);here=Path(__file__).resolve().parent
p=root/'release-version.json';d=json.loads(p.read_text())
assert d['edition']=='school' and d['schoolId']=='S17' and d['aiPilot']=='free-ai-ur-en-ar-v1'
old='free-ai-ur-en-ar-v1';new='free-ai-ur-en-ar-v2'
def replace(p,a,b):
 s=p.read_text();assert s.count(a)==1,(str(p),s.count(a));p.write_text(s.replace(a,b,1))
before=(here/'advance-free-ai-v1.js').read_text().replace("import('/advance-ai-language.mjs')","import('/advance-ai-language.mjs?v="+old+"')")
after=(here/'advance-free-ai.js').read_text().replace("import('/advance-ai-language.mjs')","import('/advance-ai-language.mjs?v="+new+"')")
replace(root/'academic.js',before,after)
for file,names in [('index.html',['bootstrap.js','compact.css']),('bootstrap.js',['app.js','academic.js'])]:
 for name in names:replace(root/file,'/'+name+'?v='+d['version']+'-'+old,'/'+name+'?v='+d['version']+'-'+new)
replace(root/'index.html','"aiPilot":"'+old+'"','"aiPilot":"'+new+'"')
d['aiPilot']=new;p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
with (root/'compact.css').open('a') as f:f.write('\n.toss-ai [data-ai-status]{position:sticky;top:0;z-index:2;background:#07302f;color:#dcffef!important;border:1px solid #299b88;padding:8px;border-radius:6px;margin:0}.toss-ai [data-ai-scan-status],.toss-ai [data-ai-files]{font-size:13px;overflow-wrap:anywhere;margin:0}.toss-ai .toss-ai-voice-consent input{width:18px;height:18px;vertical-align:middle;margin:0 5px 0 0}.toss-ai-voice-consent small{font-size:12px}\n')
for file in ('academic.js','bootstrap.js'):subprocess.run(['node','--check',str(root/file)],check=True)
