"""Publish only the already-tested School 17 dormant rules/client foundation.
Requires an independent live read of absent control/mirror state.
No user data, Auth, IAM, allocator, control, billing or other project mutations.
Roll back both releases if publication/readback fails.
"""
from pathlib import Path
import os,sys,json,hashlib,subprocess,tempfile,re,time,gzip,urllib.request,urllib.error
import importlib.util
spec=importlib.util.spec_from_file_location('hosting',Path(__file__).with_name('preview-hosting-deploy.py'))
hosting=importlib.util.module_from_spec(spec);spec.loader.exec_module(hosting)
PROJECT='toss-school-seventeen'
PREFIX='projects/'+PROJECT
RELEASE=PREFIX+'/releases/cloud.firestore'
HERE=Path(__file__).resolve().parent
TESTED=Path(sys.argv[1]).resolve()
TOKEN=os.environ['RULES_ACCESS_TOKEN']
if os.environ.get('TOSS_DORMANT_CONFIRMED')!='true':raise SystemExit('Independent inactive control-state confirmation required')
def rreq(path,method='GET',body=None):
 if not path.startswith(PREFIX+'/'):raise RuntimeError('Cross-project rule path refused')
 req=urllib.request.Request('https://firebaserules.googleapis.com/v1/'+path,headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'},data=None if body is None else json.dumps(body).encode(),method=method)
 with urllib.request.urlopen(req,timeout=60) as r:return json.load(r)
def live_rules():
 name=rreq(RELEASE)['rulesetName']
 if not name.startswith(PREFIX+'/rulesets/'):raise RuntimeError('Invalid ruleset identity')
 src=rreq(name)['source']['files']
 if len(src)!=1 or not src[0]['name'].endswith('.rules'):raise RuntimeError('Unexpected rules source')
 return name,src[0]['content']
def switch_rules(name):
 rreq(RELEASE+'?updateMask=rulesetName','PATCH',{'release':{'name':RELEASE,'rulesetName':name}})
def run(script,*args):
 subprocess.run([sys.executable,str(HERE/script),*map(str,args)],check=True)
def stage_rules(base,out):
 run('patch-write-fence.py',base,out/'atomic.rules','--atomic-stamp')
 run('patch-client-allocator.py',out/'atomic.rules',out/'pool.rules')
 run('patch-visitor-allocator.py',out/'pool.rules',out/'candidate.rules')
def stage_host(root):
 run('stage-backup-envelope.py',root/'developer-release.js')
 run('stage-epoch-ui.py',root,PROJECT)
 run('stage-client-allocation.py',root)
 run('stage-visitor-allocation.py',root/'employee.js')
def check_mirror_absent():
 # Public metadata endpoint must be readable but absent after dormant rules.
 url='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents/advancePermanentDeleteEpoch/state'
 try:
  with urllib.request.urlopen(url,timeout=15) as r:
   raise RuntimeError('Unexpected epoch mirror exists.')
 except urllib.error.HTTPError as e:
  if e.code!=404:raise RuntimeError('Dormant epoch read not verified: HTTP '+str(e.code))
def main():
 old_rules,base=live_rules();old_host=hosting.current()
 original=hosting.api(old_host);inventory=hosting.inventory(old_host)
 if original['status']!='FINALIZED' or len(inventory)!=int(original['fileCount']):raise RuntimeError('Unknown Hosting layout')
 source=['bootstrap.js','academic.js','employee.js','developer-release.js','release-version.json']
 added=['owner-permanent-delete-client-epoch.mjs','owner-permanent-delete-client-allocator.mjs']
 changed=source[:-1]+added
 if not all('/'+f in inventory for f in source) or any('/'+f in inventory for f in added):raise RuntimeError('Unexpected existing assets')
 if 'tossPermanentWriteGate' in base:raise RuntimeError('Foundation already present; review rather than redeploy')
 if 'advancePermanentDeleteRequests/' not in base:raise RuntimeError('Existing preview rules missing')
 with tempfile.TemporaryDirectory() as tmp:
  root=Path(tmp);original_bytes={f:hosting.fetch(f) for f in source}
  for f,b in original_bytes.items():(root/f).write_bytes(b)
  release=json.loads(original_bytes['release-version.json'])
  if release.get('edition')!='school' or release.get('schoolId')!='S17':raise RuntimeError('School mismatch')
  owner=re.findall(r"const OWNER_UID='([A-Za-z0-9_-]{10,128})';",(root/'bootstrap.js').read_text())
  if len(owner)!=1 or not re.search(r'function\s+owner\s*\(\)\s*\{[^}]*'+re.escape(owner[0]),base):raise RuntimeError('Owner rules mismatch')
  (root/'original.rules').write_text(base)
  stage_rules(root/'original.rules',root);stage_host(root)
  desired=(root/'candidate.rules').read_text()
  if desired.replace(owner[0],'synthetic-toss-owner')!=(TESTED/'firestore.rules').read_text():raise RuntimeError('Live candidate rules differ from tested rules')
  for file in changed:
   if (root/file).read_bytes()!=(TESTED/file).read_bytes():raise RuntimeError('Live candidate asset differs from tested bytes: '+file)
   subprocess.run(['node','--check',str(root/file)],check=True)
  if hosting.current()!=old_host or live_rules()!=(old_rules,base):raise RuntimeError('Concurrent release')
  wanted=dict(inventory);uploads={};new_bytes={}
  for f in changed:
   raw=(root/f).read_bytes();z=gzip.compress(raw,compresslevel=9,mtime=0);digest=hosting.sha(z)
   wanted['/'+f]=digest;uploads[digest]=z;new_bytes[f]=raw
  if set(wanted)-set(inventory)!={'/'+f for f in added}:raise RuntimeError('Unexpected added asset')
  if {p for p in wanted if wanted[p]!=inventory.get(p)}!={'/'+f for f in changed}:raise RuntimeError('Unexpected changed asset')
  new_host=hosting.api(hosting.SP+'/versions','POST',{'config':original.get('config',{})})['name']
  if not new_host.startswith(hosting.SP+'/versions/') or new_host==old_host:raise RuntimeError('Hosting scope')
  rows=list(wanted.items())
  for i in range(0,len(rows),1000):
   response=hosting.api(new_host+':populateFiles','POST',{'files':dict(rows[i:i+1000])})
   for digest in response.get('uploadRequiredHashes',[]):
    if digest not in uploads:raise RuntimeError('Unchanged asset missing')
    hosting.upload(new_host,digest,response['uploadUrl'],uploads[digest])
  final=hosting.api(new_host,'PATCH',{'status':'FINALIZED'},updateMask='status')
  if final['status']!='FINALIZED' or hosting.inventory(new_host)!=wanted or final.get('config',{})!=original.get('config',{}):raise RuntimeError('Candidate Hosting verification failed')
  new_rules=rreq(PREFIX+'/rulesets','POST',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})['name']
  if not new_rules.startswith(PREFIX+'/rulesets/') or new_rules==old_rules:raise RuntimeError('Ruleset scope')
  if hosting.current()!=old_host or live_rules()!=(old_rules,base):raise RuntimeError('Concurrent release; no change')
  try:
   switch_rules(new_rules)
   if live_rules()!=(new_rules,desired):raise RuntimeError('New rules readback failed')
   check_mirror_absent()
   if hosting.current()!=old_host:raise RuntimeError('Concurrent Hosting release')
   hosting.api(hosting.SP+'/releases','POST',{},versionName=new_host)
   for i in range(15):
    try:
     if hosting.current()!=new_host:raise RuntimeError('Hosting current release mismatch')
     for f,data in {**original_bytes,**new_bytes}.items():
      if hosting.fetch(f)!=data:raise RuntimeError('Asset readback mismatch: '+f)
     break
    except Exception:
     if i==14:raise
     time.sleep(3)
   check_mirror_absent()
   if live_rules()!=(new_rules,desired) or hosting.inventory(new_host)!=wanted:raise RuntimeError('Final verification failed')
  except Exception:
   if hosting.current()==new_host:hosting.api(hosting.SP+'/releases','POST',{},versionName=old_host)
   if live_rules()[0]==new_rules:switch_rules(old_rules)
   print('Previous School 17 rules and Hosting restored.')
   raise
  print('PASS: School 17 dormant deletion protection foundation is live. Six exact changed assets; '+str(len(inventory)-4)+' unchanged original assets. Control/mirror absent, execution remains disabled, original release metadata retained.')
  print('Verified rules SHA256:',hashlib.sha256(desired.encode()).hexdigest())
if __name__=='__main__':main()

