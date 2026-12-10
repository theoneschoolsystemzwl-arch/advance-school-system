"""Hosting-only S17 AI pilot. Reuse every unchanged asset hash and config.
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
WORK=Path('s17-demo-build')
FILES=['index.html','bootstrap.js','academic.js','release-version.json']
AI_ASSETS=['advance-ai-language.mjs','advance-ai-language-license.txt']
FIXTURE=[]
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
    before={}
    for file in FILES:
        assert '/'+file in files
        before[file]=fetch(file)
        (WORK/file).write_bytes(before[file])
    meta=json.loads(before['release-version.json'])
    assert meta['edition']=='school' and meta['schoolId']=='S17' and meta.get('demoImportPilot')=='s17-demo-import-v1'
    assert current()==old
    for file,data in before.items():assert fetch(file)==data,'Unstable live baseline '+file
    assert current()==old
    p=WORK/'academic.js';s=p.read_text()
    for sym in ['function afrDates(', 'function afrSaved(', 'function taAuto(', 'function taStatus(', 'function feeStructureValues(', 'const registry=A.familyRegistry;', 'const sync=']:
        assert sym in s, 'Missing native schema anchor '+sym
    assert s.rstrip().endswith('})();') and s.count('/* S17 owner-only synthetic data pilot.')==1
    i=s.index('/* S17 owner-only synthetic data pilot.');j=s.rfind('})();')
    assert 's17DemoPilotVersion' in s[i:j];p.write_text(s[:i]+(HERE/'pilot.js').read_text()+'\n'+s[j:])
    pilot='s17-demo-import-v2'
    def bust(file,asset):
        p=WORK/file;s=p.read_text()
        pattern=r'(/'+re.escape(asset)+r'\?v=)([A-Za-z0-9_.-]+)'
        s,n=re.subn(pattern,lambda m:m[0]+'-'+pilot,s)
        assert n==1,(file,asset,n)
        p.write_text(s)
    bust('bootstrap.js','academic.js');bust('index.html','bootstrap.js')
    p=WORK/'index.html';s=p.read_text()
    m=re.search(r'(<script[^>]+id="advance-installed-release"[^>]*>)([\s\S]*?)(</script>)',s);assert m
    inline=json.loads(m[2]);assert inline['schoolId']=='S17' and inline['version']==meta['version']
    inline['demoImportPilot']=pilot;meta['demoImportPilot']=pilot
    p.write_text(s[:m.start(2)]+json.dumps(inline,separators=(',',':'))+s[m.end(2):])
    (WORK/'release-version.json').write_text(json.dumps(meta,indent=2)+'\n')
    for file in ['academic.js','bootstrap.js']:
        subprocess.run(['node','--check',str(WORK/file)],check=True)
    subprocess.run(['node',str(HERE/'test.cjs')],check=True)
    wanted=dict(files);uploads={};changed={}
    for file in FILES:
        raw=(WORK/file).read_bytes();assert raw!=before[file]
        zipped=gzip.compress(raw,compresslevel=9,mtime=0);digest=sha(zipped)
        wanted['/'+file]=digest;uploads[digest]=zipped;changed[file]=raw
    assert {p for p in files if wanted[p]!=files[p]}=={'/'+f for f in FILES}
    assert current()==old
    new=api(SP+'/versions','POST',{'config':original.get('config',{})})['name']
    assert re.fullmatch(re.escape(SP)+r'/versions/[A-Za-z0-9_-]+',new) and new!=old
    rows=list(wanted.items())
    for i in range(0,len(rows),1000):
        r=api(new+':populateFiles','POST',{'files':dict(rows[i:i+1000])})
        for digest in r.get('uploadRequiredHashes',[]):
            assert digest in uploads,'Unchanged asset missing'
            upload(new,digest,r['uploadUrl'],uploads[digest])
    final=api(new,'PATCH',{'status':'FINALIZED'},updateMask='status')
    assert final['status']=='FINALIZED' and inventory(new)==wanted
    assert final.get('config',{})==original.get('config',{})
    assert current()==old
    print('Previous rollback version:',old,flush=True)
    api(SP+'/releases','POST',{},versionName=new)
    try:
        for attempt in range(15):
            try:
                assert current()==new
                for file,data in changed.items():assert fetch(file)==data,file
                break
            except Exception:
                if attempt==14:raise
                time.sleep(3)
    except Exception:
        if current()==new:api(SP+'/releases','POST',{},versionName=old)
        raise
    print('LIVE VERIFIED S17:',ORIGIN,new,flush=True)
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
        out.write('### S17 Owner Demo Import live verified\n\nFour hosting assets updated; all other asset hashes retained. No cloud data written by deployment. Previous version: '+old+'\n')
if __name__=='__main__':run()
