"""Hosting-only S17 fee auto-save pilot. Reuse every unchanged asset hash and config.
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
WORK=Path('s17-fee-autosave-build')
FILES=['index.html','bootstrap.js','academic.js','compact.css','release-version.json']
PILOT='s17-fee-autosave-3sec-v1'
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
    before={}
    for file in FILES:
        assert '/'+file in files
        before[file]=fetch(file)
        (WORK/file).write_bytes(before[file])
    d=json.loads(before['release-version.json'])
    assert d['edition']=='school' and d['schoolId']=='S17' and d['version']=='596be17f9ab5a9f4028d3094e61ff10940f618cd', 'Unexpected release; no publishing'
    assert not d.get('feeAutoSavePilot'), 'Already patched; stop rather than duplicate'
    assert current()==old, 'Another release changed S17 during snapshot; no publish.'
    for file,data in before.items():assert fetch(file)==data,'Unstable live baseline '+file
    assert current()==old
    subprocess.run([sys.executable,str(HERE/'patch.py')],cwd=WORK,check=True)
    def bust(file,asset):
        p=WORK/file;s=p.read_text()
        pattern=r'(/'+re.escape(asset)+r'\?v=)([A-Za-z0-9_.-]+)'
        s,n=re.subn(pattern,lambda m:m[0]+'-'+PILOT,s)
        assert n==1,(file,asset,n)
        p.write_text(s)
    bust('bootstrap.js','academic.js');bust('index.html','bootstrap.js')
    p=WORK/'index.html';s=p.read_text()
    css_pattern=r'(/compact\.css\?v=)([A-Za-z0-9_.-]+)'
    s,n=re.subn(css_pattern,lambda m:m[0]+'-'+PILOT,s)
    assert n<=1
    m=re.search(r'(<script[^>]+id="advance-installed-release"[^>]*>)([\s\S]*?)(</script>)',s);assert m
    inline=json.loads(m[2]);assert inline['schoolId']=='S17' and inline['version']==d['version']
    inline['feeAutoSavePilot']=PILOT;d['feeAutoSavePilot']=PILOT
    p.write_text(s[:m.start(2)]+json.dumps(inline,separators=(',',':'))+s[m.end(2):])
    (WORK/'release-version.json').write_text(json.dumps(d,indent=2)+'\n')
    for file in ['academic.js','bootstrap.js']:subprocess.run(['node','--check',str(WORK/file)],check=True)
    subprocess.run(['node',str(HERE/'test.cjs'),str(WORK)],check=True)
    wanted=dict(files);uploads={};changed={}
    for file in FILES:
        raw=(WORK/file).read_bytes()
        assert raw!=before[file]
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
        out.write(f'### School 17 fee auto-save pilot · live verified\n\n{ORIGIN}\n\n5 changed hosting assets; {len(files)-5} original file hashes retained. Prior Hosting version: `{old}`. No database or account writes.\n')
if __name__=='__main__':run()
