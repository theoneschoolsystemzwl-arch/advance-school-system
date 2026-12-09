"""Hosting-only S17 permanent deletion preview. Reuse every unchanged asset hash and config.
No Firebase Auth, Firestore, project creation, billing, or other school operations.
"""
from pathlib import Path
import gzip, hashlib, json, os, re, subprocess, sys, time
import urllib.request, urllib.parse, urllib.error
SITE='toss-school-seventeen'
SP='sites/'+SITE
API='https://firebasehosting.googleapis.com/v1beta1/'
ORIGIN='https://'+SITE+'.web.app'
TOKEN=os.environ['HOSTING_TOKEN']
HERE=Path(__file__).resolve().parent
WORK=Path('preview-hosting-build')
FILES=['bootstrap.js','academic.js','advance-syllabus.js','service-worker.js','release-version.json']
CHANGED=FILES[:-1]
def api(path,method='GET',body=None,**query):
    assert path.startswith(SP+'/'),path
    req=urllib.request.Request(API+path+('?' + urllib.parse.urlencode(query) if query else ''),
        data=None if body is None else json.dumps(body).encode(),method=method,
        headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req,timeout=90) as r:return json.load(r)
    except urllib.error.HTTPError as e:
        raise RuntimeError(f'Hosting API {method} {path}: HTTP {e.code}') from None
def fetch(file):
    # Public static assets only; never send the Hosting token to the live site.
    url=ORIGIN+'/'+file+'?studio='+str(time.time_ns())
    req=urllib.request.Request(url,headers={'Accept-Encoding':'identity','Cache-Control':'no-cache'})
    with urllib.request.urlopen(req,timeout=45) as r:
        data=r.read()
        return gzip.decompress(data) if r.headers.get('Content-Encoding')=='gzip' else data
def current():
    v=api(SP+'/releases',pageSize=1)['releases'][0]['version']['name']
    assert re.fullmatch(re.escape(SP)+r'/versions/[A-Za-z0-9_-]+',v),v
    return v
def inventory(version):
    found={};token=''
    while True:
        q={'pageSize':1000}
        if token:q['pageToken']=token
        r=api(version+'/files',**q)
        for f in r.get('files',[]):
            path='/'+f['path'].lstrip('/')
            assert path not in found and re.fullmatch('[a-f0-9]{64}',f['hash']),path
            found[path]=f['hash']
        token=r.get('nextPageToken','')
        if not token:return found
def sha(data):return hashlib.sha256(data).hexdigest()
def upload(version,digest,url,data):
    assert url=='https://upload-firebasehosting.googleapis.com/upload/'+version+'/files'
    req=urllib.request.Request(url+'/'+digest,data=data,method='POST',
        headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'application/octet-stream'})
    with urllib.request.urlopen(req,timeout=90) as r:assert 200<=r.status<300
def run():
    WORK.mkdir(exist_ok=True)
    old=current();original=api(old);files=inventory(old)
    assert original['status']=='FINALIZED' and len(files)==int(original['fileCount'])
    assert all('/'+f in files for f in FILES)
    assert all('/'+f in files for f in CHANGED),'Required live assets missing'
    from concurrent.futures import ThreadPoolExecutor
    assets=sorted(p.lstrip('/') for p in files if p.endswith(('.js','.mjs','.html')))
    with ThreadPoolExecutor(max_workers=5) as pool:rows=list(pool.map(lambda p:(p,sha(fetch(p))),assets))
    assert sha(json.dumps(rows).encode())=='307b06a5696cbbb56a91d65e88ebb868aa0e21dbd26335eeb3a7bde9a5e4529a','Live code changed since reviewed audit'
    try:
        urllib.request.urlopen('https://firestore.googleapis.com/v1/projects/toss-school-seventeen/databases/(default)/documents/advancePermanentDeleteEpoch/state',timeout=20)
        raise RuntimeError('Active epoch not expected')
    except urllib.error.HTTPError as exc:
        if exc.code!=404:raise
    original_bytes={file:fetch(file) for file in FILES}
    for file,data in original_bytes.items():(WORK/file).write_bytes(data)
    d=json.loads(original_bytes['release-version.json'])
    assert d.get('edition')=='school' and d.get('schoolId')=='S17'
    assert current()==old,'Another release changed School 17'
    subprocess.run([sys.executable,str(HERE/'stage-cache-epoch.py'),str(WORK)],check=True)
    for file in CHANGED:subprocess.run(['node','--check',str(WORK/file)],check=True)
    subprocess.run(['node',str(HERE/'cache-epoch-test.cjs'),str(WORK)],check=True)
    assert (WORK/'release-version.json').read_bytes()==original_bytes['release-version.json']
    wanted=dict(files);uploads={};changed={}
    for file in CHANGED:
        raw=(WORK/file).read_bytes()
        assert raw!=original_bytes.get(file)
        zipped=gzip.compress(raw,compresslevel=9,mtime=0);digest=sha(zipped)
        wanted['/'+file]=digest;uploads[digest]=zipped;changed[file]=raw
    assert set(wanted)==set(files)
    assert {p for p in wanted if wanted[p]!=files.get(p)}=={'/'+f for f in CHANGED}
    assert current()==old,'Another release changed School 17'
    new=api(SP+'/versions','POST',{'config':original.get('config',{})})['name']
    assert re.fullmatch(re.escape(SP)+r'/versions/[A-Za-z0-9_-]+',new) and new!=old
    rows=list(wanted.items())
    for i in range(0,len(rows),1000):
        r=api(new+':populateFiles','POST',{'files':dict(rows[i:i+1000])})
        for digest in r.get('uploadRequiredHashes',[]):
            assert digest in uploads,'Unchanged file unexpectedly missing'
            upload(new,digest,r['uploadUrl'],uploads[digest])
    final=api(new,'PATCH',{'status':'FINALIZED'},updateMask='status')
    assert final['status']=='FINALIZED' and inventory(new)==wanted
    assert final.get('config',{})==original.get('config',{}),'Hosting configuration changed'
    assert current()==old,'Concurrent release; no publish'
    api(SP+'/releases','POST',{},versionName=new)
    try:
        assert current()==new
        for attempt in range(15):
            try:
                for file,data in {**original_bytes,**changed}.items():assert fetch(file)==data,file
                assert current()==new
                break
            except Exception:
                if attempt==14:raise
                time.sleep(3)
    except Exception:
        if current()==new:
            api(SP+'/releases','POST',{},versionName=old)
            print('Previous Hosting restored after verification failure.')
        raise
    print('PASS: School 17 local cache epoch protection live; four changed assets, '+str(len(files)-4)+' original hashes preserved; no real deletion enabled.')
if __name__=='__main__':run()
