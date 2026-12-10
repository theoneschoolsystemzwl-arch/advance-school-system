"""Remove only S17's experimental AI files and restore its verified pre-AI assets.
Preserves the current non-AI hashes, WhatsApp index additions, Hosting config and all school data.
"""
from pathlib import Path
import gzip,hashlib,json,os,re,sys,time
import urllib.request,urllib.parse,urllib.error
SITE='toss-school-seventeen'; SP='sites/'+SITE
API='https://firebasehosting.googleapis.com/v1beta1/'; ORIGIN='https://'+SITE+'.web.app'
TOKEN=os.environ['HOSTING_TOKEN']; BASE=SP+'/versions/f6c0a30a3941d105'
RESTORE=['/bootstrap.js','/app.js','/academic.js','/advance-syllabus.js','/compact.css']
REMOVE_META=['/index.html','/release-version.json']
def api(path,method='GET',body=None,**query):
 assert path.startswith(SP+'/')
 req=urllib.request.Request(API+path+('?' + urllib.parse.urlencode(query) if query else ''),data=None if body is None else json.dumps(body).encode(),method=method,headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'})
 try:
  with urllib.request.urlopen(req,timeout=90) as r:return json.load(r)
 except urllib.error.HTTPError as e:raise RuntimeError(f'Hosting API {method} {path}: HTTP {e.code}') from None
def fetch(path):
 req=urllib.request.Request(ORIGIN+path+'?verify='+str(time.time_ns()),headers={'Accept-Encoding':'identity','Cache-Control':'no-cache'})
 with urllib.request.urlopen(req,timeout=45) as r:
  d=r.read();return gzip.decompress(d) if r.headers.get('Content-Encoding')=='gzip' else d
def current():
 v=api(SP+'/releases',pageSize=1)['releases'][0]['version']['name']
 assert re.fullmatch(re.escape(SP)+r'/versions/[A-Za-z0-9_-]+',v)
 return v
def inventory(version):
 found={};token=''
 while True:
  q={'pageSize':1000}
  if token:q['pageToken']=token
  r=api(version+'/files',**q)
  for f in r.get('files',[]):
   path='/'+f['path'].lstrip('/'); assert path not in found and re.fullmatch('[a-f0-9]{64}',f['hash'])
   found[path]=f['hash']
  token=r.get('nextPageToken','')
  if not token:return found
def run():
 latest=current();old=api(latest);files=inventory(latest)
 meta=json.loads(fetch('/release-version.json'))
 assert meta['edition']=='school' and meta['schoolId']=='S17'
 if not meta.get('aiPilot'):
  assert b'data-toss-gemini-slot' not in fetch('/app.js') and b'data-toss-ai-open' not in fetch('/app.js')
  print('Already removed. No release needed.');return
 assert meta['aiPilot']=='gemini-free-agent-v1' and latest==SP+'/versions/fbe35bb5e7776194', 'Unexpected live baseline; stop before changes.'
 base=inventory(BASE);base_info=api(BASE);assert base_info['status']=='FINALIZED' and old['status']=='FINALIZED'
 # Reject unrelated changes to any pre-existing assets to be reverted; other live assets stay untouched.
 diff={p for p in files.keys()&base.keys() if files[p]!=base[p]}
 allowed=set(RESTORE+REMOVE_META)
 assert diff<=allowed, ('Unexpected differences in pre-existing assets', sorted(diff-allowed))
 assert all(p in files and p in base for p in RESTORE+REMOVE_META)
 # Remove only AI/OCR files newly added by the experimental assistant, never any original OCR.
 added=set(files)-set(base)
 remove={p for p in added if p.startswith('/ocr/') or p in ['/advance-ai-language.mjs','/advance-ai-language-license.txt']}
 wanted={p:h for p,h in files.items() if p not in remove}
 for p in RESTORE:wanted[p]=base[p]
 # Preserve independently applied WhatsApp/public-page code in index rather than reverting its contents.
 index=fetch('/index.html').decode()
 assert index.count('-gemini-free-agent-v1')==2
 index=index.replace('-gemini-free-agent-v1','')
 m=re.search(r'(<script[^>]+id="advance-installed-release"[^>]*>)([\s\S]*?)(</script>)',index);assert m
 head=json.loads(m[2]);assert head['aiPilot']==meta['aiPilot'] and head['schoolId']=='S17'
 head.pop('aiPilot')
 index=index[:m.start(2)]+json.dumps(head,ensure_ascii=False,separators=(',',':'))+index[m.end(2):]
 meta.pop('aiPilot')
 changed={'/index.html':index.encode(),'/release-version.json':(json.dumps(meta,ensure_ascii=False,indent=2)+'\n').encode()}
 uploads={}
 for p,data in changed.items():
  b=gzip.compress(data,compresslevel=9,mtime=0);h=hashlib.sha256(b).hexdigest();wanted[p]=h;uploads[h]=b
 assert current()==latest
 print('S17 AI-only removal; restoring exact pre-AI code hashes; deleting',len(remove),'AI-only assets; preserving',len(set(files)-set(RESTORE+REMOVE_META)-remove),'other assets.',flush=True)
 if os.environ.get('REMOVE_PUBLISH')!='true':print('DRY RUN VERIFIED');return
 new=api(SP+'/versions','POST',{'config':old.get('config',{})})['name']
 assert new.startswith(SP+'/versions/') and new!=latest
 r=api(new+':populateFiles','POST',{'files':wanted})
 for h in r.get('uploadRequiredHashes',[]):
  assert h in uploads,'Historical pre-AI asset unavailable; stopping before release'
  url=r['uploadUrl'];assert url=='https://upload-firebasehosting.googleapis.com/upload/'+new+'/files'
  req=urllib.request.Request(url+'/'+h,data=uploads[h],method='POST',headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/octet-stream'})
  with urllib.request.urlopen(req,timeout=90) as z:assert 200<=z.status<300
 final=api(new,'PATCH',{'status':'FINALIZED'},updateMask='status')
 assert final['status']=='FINALIZED' and inventory(new)==wanted and final.get('config',{})==old.get('config',{})
 assert current()==latest
 api(SP+'/releases','POST',{},versionName=new)
 for attempt in range(15):
  try:
   assert current()==new
   meta=json.loads(fetch('/release-version.json')); assert 'aiPilot' not in meta
   for p,data in changed.items(): assert fetch(p)==data
   app=fetch('/app.js');academic=fetch('/academic.js');boot=fetch('/bootstrap.js')
   assert b'data-toss-gemini-slot' not in app and b'data-toss-ai-open' not in app
   assert b'tossGemini' not in academic and b'tossAI' not in academic and b'geminiOwnerToken' not in boot
   print('LIVE VERIFIED: AI REMOVED FROM SCHOOL 17',new,flush=True);return
  except Exception:
   if attempt==14:raise
   time.sleep(3)
if __name__=='__main__':run()
