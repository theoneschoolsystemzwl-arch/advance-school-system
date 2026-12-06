"""Hosting-only S17 design pilot. Reuse every unchanged asset hash and config.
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
WORK=Path('studio-build')
FILES=['index.html','app.js','bootstrap.js','school-theme.css','release-version.json']
FIXTURE=['styles.css','academic.css','admission.css','language.css','compact.css']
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
    assert original['status']=='FINALIZED'
    assert len(files)==int(original['fileCount'])
    expected=json.loads((HERE/'baseline.json').read_text())
    assert set(expected)==set(FILES)
    for file in FILES+FIXTURE:
        assert '/'+file in files
        data=fetch(file)
        if file in expected:assert sha(data)==expected[file], 'Unexpected live baseline: '+file
        (WORK/file).write_bytes(data)
    d=json.loads((WORK/'release-version.json').read_text())
    assert d['edition']=='school' and d['schoolId']=='S17' and d['version']=='3fff1952710ef57d802fa33947ed1c1f71c16241'
    assert current()==old, 'Another release changed S17 during snapshot; no publish.'
    subprocess.run([sys.executable,str(HERE/'patch.py'),str(WORK)],check=True)
    for file in ['app.js','bootstrap.js']:subprocess.run(['node','--check',str(WORK/file)],check=True)
    subprocess.run(['node',str(HERE/'test.cjs'),str(WORK)],check=True)
    wanted=dict(files);uploads={};changed={}
    for file in FILES:
        raw=(WORK/file).read_bytes()
        assert sha(raw)!=expected[file]
        zipped=gzip.compress(raw,compresslevel=9,mtime=0);digest=sha(zipped)
        wanted['/'+file]=digest;uploads[digest]=zipped;changed[file]=raw
    assert set(wanted)==set(files)
    assert {p for p in wanted if wanted[p]!=files[p]}=={'/'+f for f in FILES}
    assert current()==old, 'Another update was published while tests ran.'
    new=api(SP+'/versions','POST',{'config':original.get('config',{})})['name']
    assert re.fullmatch(re.escape(SP)+r'/versions/[A-Za-z0-9_-]+',new) and new!=old
    rows=list(wanted.items())
    for i in range(0,len(rows),1000):
        r=api(new+':populateFiles','POST',{'files':dict(rows[i:i+1000])})
        for digest in r.get('uploadRequiredHashes',[]):
            assert digest in uploads,'Unchanged file unexpectedly missing; refusing to publish'
            upload(new,digest,r['uploadUrl'],uploads[digest])
    final=api(new,'PATCH',{'status':'FINALIZED'},updateMask='status')
    assert final['status']=='FINALIZED' and inventory(new)==wanted
    assert final.get('config',{})==original.get('config',{}),'Hosting configuration changed'
    assert current()==old, 'Another release changed S17; no publish.'
    print('All unchanged file hashes preserved:',len(files)-len(FILES),flush=True)
    print('Previous rollback version:',old,flush=True)
    api(SP+'/releases','POST',{},versionName=new)
    try:
        assert current()==new
        for attempt in range(15):
            try:
                for file,data in changed.items():assert fetch(file)==data,file
                assert current()==new
                break
            except Exception:
                if attempt==14:raise
                time.sleep(3)
    except Exception:
        if current()==new:
            api(SP+'/releases','POST',{},versionName=old)
            print('Restored previous Hosting version after live verification failed.',flush=True)
        raise
    print('LIVE VERIFIED S17:',ORIGIN,new,flush=True)
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
        out.write(f'### TOSS Studio S17 · live verified\n\n{ORIGIN}\n\n5 changed presentation assets; {len(files)-5} original file hashes retained. Prior Hosting version: `{old}`. No database or account writes.\n')
if __name__=='__main__':run()
