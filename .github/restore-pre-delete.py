"""Restore only the exact, existing per-school Hosting and Rules releases.
No Firestore document API, authentication accounts, storage, billing, or data writes.
"""
import hashlib,json,os,re,time,urllib.request,urllib.parse,urllib.error
from concurrent.futures import ThreadPoolExecutor
p=os.environ['SCHOOL_PROJECT']; token=os.environ['RELEASE_TOKEN']
schools={'advance-school-system-zwl-2026':'MASTER',**{'toss-school-'+w:f'S{i:02}' for i,w in enumerate('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen'.split(),1)}}
assert p in schools
prefix='projects/'+p+'/';site='sites/'+p+'/'
markers=('advancePermanentDelete','tossPermanentWriteGate','AdvancePermanentUserPanel','AdvancePermanentDeletePilotApi','pinClientEpoch','owner-permanent-delete','toss-delete-dialog-contrast-v1','AdvancePermanentDeleteButton')
def request(base,path,method='GET',data=None,**query):
 assert path.startswith(site if base=='https://firebasehosting.googleapis.com/v1beta1/' else prefix),path
 url=base+path+('?' + urllib.parse.urlencode(query) if query else '')
 req=urllib.request.Request(url,headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'},data=None if data is None else json.dumps(data).encode(),method=method)
 for n in range(7):
  try:
   with urllib.request.urlopen(req,timeout=45) as res:return json.load(res)
  except urllib.error.HTTPError as e:
   if e.code not in (429,500,502,503,504) or method not in ('GET','PATCH') or n==6:raise RuntimeError(f'{method} {path}: HTTP {e.code}') from None
   time.sleep(min(60,8*2**n))
def host(path,method='GET',data=None,**query):return request('https://firebasehosting.googleapis.com/v1beta1/',path,method,data,**query)
def rules(path,method='GET',data=None,**query):return request('https://firebaserules.googleapis.com/v1/',path,method,data,**query)
def pages(api,path,key,**params):
 seen=set()
 for _ in range(40):
  r=api(path,**params)
  yield from r.get(key,[])
  t=r.get('nextPageToken')
  if not t:return
  assert t not in seen;seen.add(t);params['pageToken']=t
 raise RuntimeError('History pagination exceeded')
def inv(v):
 assert v.startswith(site+'versions/')
 return {x['path'].lstrip('/'):x['hash'] for x in pages(host,v+'/files','files',pageSize=1000)}
def current():return host(site+'releases',pageSize=1)['releases'][0]['version']['name']
def public(n):
 req=urllib.request.Request('https://'+p+'.web.app/'+n+'?restore='+str(time.time_ns()),headers={'Cache-Control':'no-cache','Accept-Encoding':'identity'})
 with urllib.request.urlopen(req,timeout=30) as f:
  assert f.geturl().split('/')[2]==p+'.web.app'
  return f.read().decode('utf-8')
def clean_code(s):return not any(m in s for m in markers)
def clean_files(inventory):return not any('permanent-delete' in n or 'delete-epoch' in n or 'delete-allocator' in n for n in inventory)
def source(name):
 assert name.startswith(prefix+'rulesets/')
 files=rules(name)['source']['files']
 assert len(files)==1 and files[0]['name'].endswith('.rules')
 return files[0]['content']
def set_rule(name):
 rules(prefix+'releases/cloud.firestore','PATCH',{'release':{'name':prefix+'releases/cloud.firestore','rulesetName':name}},updateMask='rulesetName')
def publish(v):host(site+'releases','POST',{},versionName=v)
def verify_public():
 names=['index.html','bootstrap.js','app.js','academic.js','employee.js','service-worker.js']
 with ThreadPoolExecutor(max_workers=6) as pool:
  data=dict(zip(names,pool.map(public,names)))
 assert all(clean_code(s) for s in data.values()),'Permanent Delete marker remains in public code'
 assert set(re.findall(r"['\"]?projectId['\"]?\s*:\s*['\"]([^'\"]+)['\"]",data['bootstrap.js']))=={p},'Wrong project in restored bootstrap'
 v=json.loads(public('release-version.json'))
 assert v.get('schoolId')==schools[p], ('Wrong school ID',v.get('schoolId'),schools[p])
 return {'schoolId':schools[p],'softwareVersion':v.get('softwareVersion'),'releaseNumber':v.get('releaseNumber')}
oldh=current();oldr=rules(prefix+'releases/cloud.firestore')['rulesetName'];oldsrc=source(oldr)
# Select latest retained release with no new Delete assets, not arbitrary rebuild.
target_h=None
seen=set()
for rel in pages(host,site+'releases','releases',pageSize=100):
 v=rel.get('version',{}).get('name')
 if not v or v in seen:continue
 seen.add(v)
 if rel.get('type')=='SITE_DISABLE':continue
 try:
  meta=host(v)
  if meta.get('status')!='FINALIZED':continue
  files=inv(v)
 except RuntimeError as e:
  if 'HTTP 404' in str(e):continue
  raise
 if all(n in files for n in ('index.html','bootstrap.js','app.js','academic.js','employee.js','service-worker.js','release-version.json')) and clean_files(files):
  target_h=v;target_inv=files;break
assert target_h,'No retained pre-Delete Hosting release found'
# Restore the last existing ruleset before the new feature, not a reconstructed permissive ruleset.
target_r=None
if clean_code(oldsrc):target_r=oldr
else:
 for item in pages(rules,prefix+'rulesets','rulesets',pageSize=100):
  n=item['name'];s=source(n)
  if clean_code(s):target_r=n;break
assert target_r,'No pre-Delete Firestore rules found'
target_src=source(target_r)
assert clean_code(target_src) and 'service cloud.firestore' in target_src and 'match /databases/' in target_src
assert current()==oldh and rules(prefix+'releases/cloud.firestore')['rulesetName']==oldr,'Concurrent release; aborted'
print('RESTORE_PLAN:',json.dumps({'project':p,'oldHosting':oldh,'targetHosting':target_h,'oldRules':oldr,'targetRules':target_r,'targetRulesHash':hashlib.sha256(target_src.encode()).hexdigest()}),flush=True)
# Restore rules first (blocks new queue paths); then release old client. If either changes
# fail, preserve the already-restored safe rules and report the failure for retry.
if oldr!=target_r:set_rule(target_r)
assert rules(prefix+'releases/cloud.firestore')['rulesetName']==target_r
assert source(target_r)==target_src
if oldh!=target_h:publish(target_h)
for attempt in range(18):
 try:
  assert current()==target_h and inv(target_h)==target_inv
  info=verify_public();break
 except Exception:
  if attempt==17:raise
  time.sleep(3)
print('PRE_DELETE_RESTORED:',json.dumps({'project':p,**info,'hosting':target_h,'rules':target_r,'newDeleteAssets':False,'newDeleteRules':False,'databaseWrites':0}),flush=True)
