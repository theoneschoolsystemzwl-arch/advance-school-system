"""Publish the already-tested desktop stylesheet to one existing school only.
Copies the live Hosting version's complete path/hash map and serving configuration.
Never changes Auth, Firestore, rules, functions, school data, or software version.
"""
import gzip,hashlib,json,os,re,runpy,sys,time,urllib.parse,urllib.request
from pathlib import Path

SID=sys.argv[1]
WORDS='one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'.split()
assert SID in {f'S{i:02}' for i in range(1,17)}
SITE='toss-school-'+WORDS[int(SID[1:])-1]
BASE='https://firebasehosting.googleapis.com/v1beta1/'
TOKEN=os.environ['ACCESS_TOKEN']
ROOT=Path('.github/release')
gate=runpy.run_path(str(ROOT/'school-update-gate.py'))
master=runpy.run_path(str(ROOT/'master-release.py'))
row=next((x for x in master['registry']()['schools'] if x['id']==SID),None)
# Legacy schools 08–16 are already live independently but not present in the original seven-slot registry.
# Only the exact existing site and school ID may be patched; the owner gate still applies.
if row is None:
    assert 8<=int(SID[1:])<=16
    row={'state':'unprovisioned'}
if row['state']!='unprovisioned':
    if row['state'] not in ('active','pilot') or row.get('approved') is not True:
        print(SID,'explicit registry pause/unapproved; unchanged');sys.exit(0)
    assert row['projectId']==SITE and row['site']==SITE
else:
    assert not row.get('projectId') and not row.get('site') and not row.get('approved')
if not gate['allowed'](SID):
    print(SID,'paused by owner; unchanged');sys.exit(0)

def api(path,method='GET',payload=None):
    assert not path.startswith('http')
    data=None if payload is None else json.dumps(payload,separators=(',',':')).encode()
    req=urllib.request.Request(BASE+path,data=data,method=method,headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=60) as res:
        raw=res.read()
    return json.loads(raw) if raw else {}
def public(domain,path):
    q='?vip-check='+str(time.time_ns())
    req=urllib.request.Request('https://'+domain+'.web.app/'+path+q,headers={'Cache-Control':'no-cache','Accept-Encoding':'identity'})
    with urllib.request.urlopen(req,timeout=45) as res:return res.read()
def latest():
    releases=api('sites/'+SITE+'/releases?pageSize=1')['releases']
    assert len(releases)==1 and releases[0]['version']['name'].startswith('sites/'+SITE+'/versions/')
    return releases[0]['version']['name']
def files(version):
    result={};page=''
    while True:
        data=api(version+'/files?status=ACTIVE&pageSize=1000'+('&pageToken='+urllib.parse.quote(page,safe='') if page else ''))
        for f in data.get('files',[]):
            p=f['path'];h=f['hash'];assert p.startswith('/') and p not in result and re.fullmatch('[0-9a-f]{64}',h)
            assert f.get('status','ACTIVE')=='ACTIVE'
            result[p]=h
        page=data.get('nextPageToken')
        if not page:return result

patch=(ROOT/'advance-desktop-vip.css').read_bytes()
marker=b'TOSS VIP desktop workspace v1'
assert patch.count(marker)==1 and b'S17' in patch
assert patch in public('advance-school-system-zwl-2026','compact.css'), 'Master has not published the exact reviewed CSS'
prior=latest()
before=api(prior)
assert before['name']==prior and before['status']=='FINALIZED'
old_manifest=public(SITE,'release-version.json')
manifest=json.loads(old_manifest)
assert manifest['edition']=='school' and manifest['schoolId']==SID
old_css=public(SITE,'compact.css')
if marker in old_css:
    assert patch in old_css,'Different desktop patch already installed; manual review'
    print(SID,'VIP already live');sys.exit(0)

old_files=files(prior)
assert '/compact.css' in old_files and '/index.html' in old_files and '/release-version.json' in old_files
if 'fileCount' in before:assert int(before['fileCount'])==len(old_files)
assert latest()==prior,'Concurrent Hosting release, retry on latest baseline'
new_css=old_css+b'\n'+patch+b'\n'
z=gzip.compress(new_css,mtime=0);digest=hashlib.sha256(z).hexdigest()
new_files=dict(old_files);new_files['/compact.css']=digest
assert sum(new_files[k]!=v for k,v in old_files.items())==1 and new_files.keys()==old_files.keys()
new=api('sites/'+SITE+'/versions','POST',{'config':before.get('config',{})})
version=new['name'];assert version.startswith('sites/'+SITE+'/versions/') and new['status']=='CREATED'
items=list(new_files.items())
for i in range(0,len(items),1000):
    batch=dict(items[i:i+1000])
    populated=api(version+':populateFiles','POST',{'files':batch})
    need=populated.get('uploadRequiredHashes',[])
    assert set(need)<={digest},'An unchanged file is missing from Hosting; stop without publishing'
    if need:
        u=populated['uploadUrl'];assert u=='https://upload-firebasehosting.googleapis.com/upload/'+version+'/files'
        req=urllib.request.Request(u+'/'+digest,data=z,method='POST',headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/octet-stream'})
        with urllib.request.urlopen(req,timeout=60) as res:assert res.status==200
assert files(version)==new_files,'Staged file map differs'
final=api(version+'?update_mask=status','PATCH',{'status':'FINALIZED'})
assert final['status']=='FINALIZED' and final.get('config',{})==before.get('config',{})
assert files(version)==new_files and latest()==prior
assert public(SITE,'release-version.json')==old_manifest and public(SITE,'compact.css')==old_css
assert gate['allowed'](SID),'Owner paused updates while staging'
release=api('sites/'+SITE+'/releases?versionName='+urllib.parse.quote(version,safe='/'),'POST',{})
assert release['version']['name']==version
for i in range(12):
    if public(SITE,'compact.css')==new_css and public(SITE,'release-version.json')==old_manifest:
        print(SID,'VIP desktop LIVE; same school release metadata and all other Hosting file hashes unchanged')
        break
    time.sleep(5)
else:raise RuntimeError('Hosting read-back could not verify the desktop CSS')
