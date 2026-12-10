"""Update S17 inline assistant to local-first school actions; preserve existing dashboard layout."""
from pathlib import Path
import json,re,sys,subprocess
root=Path(sys.argv[1]);endpoint=sys.argv[2];here=Path(__file__).resolve().parent
assert re.fullmatch(r'https://[a-z0-9.-]+\.workers\.dev/intent',endpoint)
meta=root/'release-version.json';d=json.loads(meta.read_text())
assert d['schoolId']=='S17' and d['edition']=='school' and d['aiPilot']=='gemini-free-owner-local-v2'
old='gemini-free-owner-local-v2';new='gemini-free-owner-focus-v3'
def replace(p,a,b):
 s=p.read_text();assert s.count(a)==1,(str(p),s.count(a));p.write_text(s.replace(a,b,1))
p=root/'academic.js';s=p.read_text()
start='/* Gemini owner-only S17 inline assistant. The real model supplies intents, native TOSS applies them locally. */'
end="document.addEventListener('click',e=>{const b=e.target.closest?.('[data-toss-ai-open]');"
assert s.count(start)==s.count(end)==1 and s.index(start)<s.index(end)
code=(here/'browser.js').read_text().replace('__CONFIGURED_GEMINI_BACKEND__',endpoint)
p.write_text(s[:s.index(start)]+code+'\n'+s[s.index(end):])
# Restrict only the AI-focused view. The ordinary browse/search experience is unchanged.
replace(p,"const matches=accounts.filter(p=>{const a=ledgerParentProfile(x,p);","const matches=accounts.filter(p=>{const focused=tossSchoolFocusAccount(x,'fees');if(focused&&p.number!==focused)return false;const a=ledgerParentProfile(x,p);")
replace(p,"function parentList(x,leaveOnly=false){let rows=Object.values(registry.parents).map(","function parentList(x,leaveOnly=false){const focused=tossSchoolFocusAccount(x,'parents');let rows=Object.values(registry.parents).filter(p=>!focused||p.number===focused).map(")
replace(p,"q.months.map((r,j)=>","q.months.map((r,j)=>tossSchoolFocusMonth(x)&&r.monthKey!==tossSchoolFocusMonth(x)?'':")
replace(p,"ledgerAccount=id;ledgerSearch='';ledgerMonthKey='';group=2;tab=12;academicContentOpen=true;render()}","ledgerAccount=id;ledgerSearch='';ledgerMonthKey=tossSchoolFocusAccount(x,'fees')===id?tossSchoolFocusMonth(x):'';group=2;tab=12;academicContentOpen=true;render()}")
for file,names in [('index.html',['bootstrap.js','compact.css']),('bootstrap.js',['app.js','academic.js'])]:
 for name in names:replace(root/file,'/'+name+'?v='+d['version']+'-'+old,'/'+name+'?v='+d['version']+'-'+new)
replace(root/'index.html','"aiPilot":"'+old+'"','"aiPilot":"'+new+'"')
d['aiPilot']=new;meta.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
for f in ['academic.js','bootstrap.js']:subprocess.run(['node','--check',str(root/f)],check=True)
