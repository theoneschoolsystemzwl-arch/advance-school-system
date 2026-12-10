"""Prepare (do not publish) School-17 Gemini pilot from verified V3 hosting snapshot."""
from pathlib import Path
import json,re,sys,subprocess
root=Path(sys.argv[1]);endpoint=sys.argv[2];here=Path(__file__).resolve().parent
assert re.fullmatch(r'https://[a-z0-9.-]+\.workers\.dev/intent',endpoint),'Configure the verified HTTPS Worker endpoint first'
meta=root/'release-version.json';d=json.loads(meta.read_text())
assert d['schoolId']=='S17' and d['edition']=='school' and d['aiPilot']=='free-ai-ur-en-ar-v3'
old='free-ai-ur-en-ar-v3';new='gemini-free-owner-test-v1'
def replace(p,a,b):
 s=p.read_text();assert s.count(a)==1,(str(p),s.count(a));p.write_text(s.replace(a,b,1))
code=(here/'browser.js').read_text().replace('__CONFIGURED_GEMINI_BACKEND__',endpoint)
anchor="document.addEventListener('click',e=>{const b=e.target.closest?.('[data-toss-ai-open]');"
replace(root/'academic.js',anchor,code+'\n'+anchor)
replace(root/'academic.js',"e.stopImmediatePropagation();tossAIOpen()},true);","e.stopImmediatePropagation();(owner()&&new URLSearchParams(location.search).get('gemini-test')==='1'?tossGeminiOpen:tossAIOpen)()},true);")
replace(root/'bootstrap.js','window.__advanceBoot={advanceAgreementDraftScope:',"""window.__advanceBoot={geminiOwnerToken:async()=>{const u=cloud?.authentication?.currentUser;if(!u||mode!=='owner'||u.uid!==OWNER_UID||config.projectId!=='toss-school-seventeen')throw Error('Owner only');return u.getIdToken();},advanceAgreementDraftScope:""")
for file,names in [('index.html',['bootstrap.js','compact.css']),('bootstrap.js',['app.js','academic.js'])]:
 for name in names:replace(root/file,'/'+name+'?v='+d['version']+'-'+old,'/'+name+'?v='+d['version']+'-'+new)
replace(root/'index.html','"aiPilot":"'+old+'"','"aiPilot":"'+new+'"')
d['aiPilot']=new;meta.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
with (root/'compact.css').open('a') as f:f.write('\n#toss-gemini [data-g-chat]{max-height:36vh;overflow:auto;text-align:start;display:grid;gap:5px}#toss-gemini [data-g-chat] p{padding:8px;border-radius:10px;background:#143b43;color:white}#toss-gemini [data-g-status]{overflow-wrap:anywhere;padding:7px;border-radius:6px;border:1px solid #2b8e83}\n')
for f in ['academic.js','bootstrap.js']:subprocess.run(['node','--check',str(root/f)],check=True)
