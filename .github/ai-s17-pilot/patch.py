import json,re,sys,subprocess,gzip,urllib.request
from pathlib import Path
root=Path(sys.argv[1])
here=Path(__file__).resolve().parent
p=root/'release-version.json';d=json.loads(p.read_text())
assert d['edition']=='school' and d['schoolId']=='S17'
assert d['version']=='596be17f9ab5a9f4028d3094e61ff10940f618cd' and 'aiPilot' not in d
version=d['version'];pilot='free-ai-ur-en-ar-v1'
subprocess.run([sys.executable,str(here/'advance-free-ai-build.py'),str(root)],check=True)
def replace(p,pairs):
 s=p.read_text()
 for old,new in pairs:
  assert s.count(old)==1,(p,old,s.count(old));s=s.replace(old,new,1)
 p.write_text(s)
replace(root/'bootstrap.js',[(f'/{name}.js?v={version}',f'/{name}.js?v={version}-{pilot}') for name in ('app','academic')])
replace(root/'academic.js',[("load('/advance-syllabus.js')","load('/advance-syllabus.js?v="+pilot+"')"),("import('/advance-ai-language.mjs')","import('/advance-ai-language.mjs?v="+pilot+"')")])
pindex=root/'index.html'
replace(pindex,[(f'/{name}?v={version}',f'/{name}?v={version}-{pilot}') for name in ('bootstrap.js','compact.css')])
s=pindex.read_text();pattern=r'(<script[^>]+id="advance-installed-release"[^>]*>)([\s\S]*?)(</script>)'
m=re.search(pattern,s);assert m
meta=json.loads(m[2]);assert meta['schoolId']=='S17' and meta['version']==version
meta['aiPilot']=pilot
pindex.write_text(s[:m.start(2)]+json.dumps(meta,ensure_ascii=False,separators=(',',':'))+s[m.end(2):])
d['aiPilot']=pilot;p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
subprocess.run(['bash',str(here/'advance-ai-language-build.sh'),str(root)],check=True)
path=root/'ocr/lang/ara.traineddata.gz';path.parent.mkdir(parents=True,exist_ok=True)
request=urllib.request.Request('https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/ara.traineddata')
with urllib.request.urlopen(request,timeout=60) as response:raw=response.read(5*1024*1024)
assert 100000<len(raw)<5*1024*1024
path.write_bytes(gzip.compress(raw,mtime=0))
for file in ('app.js','academic.js','bootstrap.js','advance-syllabus.js'):
 subprocess.run(['node','--check',str(root/file)],check=True)
subprocess.run(['node',str(here/'test-advance-free-ai.cjs'),str(root)],check=True)
