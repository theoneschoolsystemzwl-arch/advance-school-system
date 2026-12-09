"""School 17 only: stage & publish admission allocator permission parity rules.
Uses the existing authorized Hosting/rules deployment service identity.
No application document, Auth, IAM, billing, or other project changes.
"""
import hashlib,json,os,re,sys,subprocess
from pathlib import Path
import urllib.request,urllib.error
PROJECT='toss-school-seventeen'
ROOT='https://firebaserules.googleapis.com/v1/'
PREFIX='projects/'+PROJECT
RELEASE=PREFIX+'/releases/cloud.firestore'
DIR=Path(sys.argv[2]).resolve()
TOKEN=os.environ.get('RULES_ACCESS_TOKEN')
if not TOKEN:raise SystemExit('Rules-only deployment identity required')
def req(path,method='GET',body=None):
 if not path.startswith(PREFIX+'/'):raise RuntimeError('Cross-project path refused')
 r=urllib.request.Request(ROOT+path,data=None if body is None else json.dumps(body).encode(),method=method,headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'})
 try:
  with urllib.request.urlopen(r,timeout=30) as resp:return json.load(resp)
 except urllib.error.HTTPError as e:raise RuntimeError('Rules API HTTP '+str(e.code)) from None
def current():
 name=req(RELEASE)['rulesetName']
 if not name.startswith(PREFIX+'/rulesets/'):raise RuntimeError('Ruleset scope mismatch')
 files=req(name)['source']['files']
 if len(files)!=1 or not files[0]['name'].endswith('.rules'):raise RuntimeError('Unexpected rules layout')
 return name,files[0]['content']
def digest(s):return hashlib.sha256(s.encode()).hexdigest()
def owner_from_hosting():
 with urllib.request.urlopen('https://toss-school-seventeen.web.app/bootstrap.js',timeout=30) as r:s=r.read().decode()
 if not re.search(r'"projectId"\s*:\s*"toss-school-seventeen"',s):raise RuntimeError('Hosting project mismatch')
 u=re.findall(r"const OWNER_UID='([A-Za-z0-9_-]{10,128})';",s)
 if len(u)!=1:raise RuntimeError('Cannot verify Owner identity')
 return u[0]
def prep():
 DIR.mkdir(parents=True,exist_ok=True)
 old,base=current();owner=owner_from_hosting()
 if not re.search(r"function\s+owner\s*\(\)\s*\{[^}]*"+re.escape(owner),base):raise RuntimeError('Rules and live Owner identity mismatch')
 if digest(base)!='bc320085779e02d23382f6ca5e6ff9369b03dea0d77fb69f2cbc73307273c8cc':raise RuntimeError('Current rules changed')
 (DIR/'baseline.rules').write_text(base)
 subprocess.run([sys.executable,str(Path(__file__).with_name('patch-family-allocator-access.py')),str(DIR/'baseline.rules'),str(DIR/'candidate.rules')],check=True)
 desired=(DIR/'candidate.rules').read_text()
 if desired.count('advancePermanentDeleteRequests/{requestId}')!=1 or 'allow list, update, delete: if false;' not in desired:raise RuntimeError('Preview-only rule guard missing')
 (DIR/'metadata.json').write_text(json.dumps({'old':old,'baseHash':digest(base),'candidateHash':digest(desired)}))
 emu=DIR/'emulator';emu.mkdir(exist_ok=True)
 (emu/'firestore.rules').write_text(desired.replace(owner,'synthetic-toss-owner'))
 (emu/'firebase.json').write_text(json.dumps({'emulators':{'firestore':{'host':'127.0.0.1','port':8988},'auth':{'host':'127.0.0.1','port':8999},'ui':{'enabled':False}},'firestore':{'rules':'firestore.rules'}}))
 print('Exact current School 17 rules staged; no live changes.')
def publish():
 m=json.loads((DIR/'metadata.json').read_text());old,base=current();desired=(DIR/'candidate.rules').read_text()
 if old!=m['old'] or digest(base)!=m['baseHash'] or digest(desired)!=m['candidateHash']:raise RuntimeError('Live rules or candidate changed; refuse update')
 # Rebuild from original; compare exact bytes, no user-supplied rule modifications.
 p=DIR/'recheck.rules'
 subprocess.run([sys.executable,str(Path(__file__).with_name('patch-family-allocator-access.py')),str(DIR/'baseline.rules'),str(p)],check=True)
 if p.read_text()!=desired:raise RuntimeError('Candidate is not the exact additive patch')
 try:
  urllib.request.urlopen('https://firestore.googleapis.com/v1/projects/toss-school-seventeen/databases/(default)/documents/advancePermanentDeleteEpoch/state',timeout=20)
  raise RuntimeError('Active epoch not expected')
 except urllib.error.HTTPError as e:
  if e.code!=404:raise
 new=req(PREFIX+'/rulesets','POST',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})['name']
 if not new.startswith(PREFIX+'/rulesets/') or new==old:raise RuntimeError('Ruleset identity invalid')
 if current()[0]!=old:raise RuntimeError('Rules changed while preparing; do not publish')
 try:
  req(RELEASE+'?updateMask=rulesetName','PATCH',{'release':{'name':RELEASE,'rulesetName':new}})
  after,text=current()
  if after!=new or text!=desired:raise RuntimeError('Published rules verification failed')
 except Exception:
  try:
   if current()[0]==new:
    req(RELEASE+'?updateMask=rulesetName','PATCH',{'release':{'name':RELEASE,'rulesetName':old}})
    print('Previous rules restored.')
  finally:raise
 print('PASS: School 17 family allocation permission parity live; existing Owner-only deletion confirmation unchanged.')
 print('Verified rules SHA256:',digest(desired))
if sys.argv[1]=='prepare':prep()
elif sys.argv[1]=='publish':publish()
else:raise SystemExit('Unknown command')
