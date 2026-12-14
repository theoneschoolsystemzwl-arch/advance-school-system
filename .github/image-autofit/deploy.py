"""Hosting-only patch; preserve every unrelated asset, Hosting config and app data."""
from pathlib import Path
import gzip,hashlib,json,os,re,sys,time
import urllib.request,urllib.parse,urllib.error
from patch import OLD_TAG,CSS_NAME
WORDS=('one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen')
SITES={f'S{i:02}':'toss-school-'+word for i,word in enumerate(WORDS,1)}
SITES['MASTER']='advance-school-system-zwl-2026'
slot=sys.argv[1]
assert slot in SITES
site=SITES[slot]; sp='sites/'+site
origin='https://'+site+'.web.app'
token=os.environ['HOSTING_TOKEN']
api_base='https://firebasehosting.googleapis.com/v1beta1/'
def api(path,method='GET',body=None,**query):
    assert path.startswith(sp+'/'),path
    req=urllib.request.Request(api_base+path+('?' + urllib.parse.urlencode(query) if query else ''),
        data=None if body is None else json.dumps(body).encode(),method=method,
        headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=90) as r:return json.load(r)
def fetch(file):
    req=urllib.request.Request(origin+'/'+file+'?imagefit='+str(time.time_ns()),headers={'Accept-Encoding':'identity','Cache-Control':'no-cache'})
    with urllib.request.urlopen(req,timeout=45) as r:
        data=r.read()
        return gzip.decompress(data) if r.headers.get('Content-Encoding')=='gzip' else data
def current():
    v=api(sp+'/releases',pageSize=1)['releases'][0]['version']['name']
    assert re.fullmatch(re.escape(sp)+r'/versions/[A-Za-z0-9_-]+',v),v
    return v
def inventory(version):
    found={};page=''
    while True:
        r=api(version+'/files',**({'pageSize':1000,'pageToken':page} if page else {'pageSize':1000}))
        for f in r.get('files',[]):
            path='/'+f['path'].lstrip('/')
            assert path not in found and re.fullmatch('[a-f0-9]{64}',f['hash']),path
            found[path]=f['hash']
        page=r.get('nextPageToken','')
        if not page:return found
def sha(data):return hashlib.sha256(data).hexdigest()
def run():
    work=Path('image-autofit-build-'+slot);work.mkdir(exist_ok=True)
    old=current(); info=api(old); original=inventory(old)
    assert info['status']=='FINALIZED'
    # Some Firebase CLI-created finalized versions omit fileCount. Preserve a
    # complete, independently repeated paginated inventory instead of guessing a count.
    if info.get('fileCount') is not None:
        assert len(original)==int(info['fileCount'])
    else:
        assert current()==old and inventory(old)==original and api(old)['status']=='FINALIZED'
    assert {'/index.html','/release-version.json','/academic.js','/bootstrap.js','/compact.css'} <= set(original)
    release=fetch('release-version.json');meta=json.loads(release)
    assert meta['schoolId']==slot and meta['edition']==('master' if slot=='MASTER' else 'school')
    baseline=fetch('index.html');(work/'index.html').write_bytes(baseline)
    assert current()==old
    html=baseline.decode('utf-8')
    assert len(OLD_TAG.findall(html))<=1
    after=OLD_TAG.sub('',html).encode('utf-8')
    assert b'id="toss-image-autofit"' not in after
    if after==baseline and '/'+CSS_NAME not in original:
        print('LIVE VERIFIED: image auto-fit already absent',origin,flush=True);return
    (work/'index.html').write_bytes(after)
    wanted=dict(original);wanted.pop('/'+CSS_NAME,None);uploads={};raw={}
    for filename in ('index.html',):
        data=(work/filename).read_bytes();raw[filename]=data
        compressed=gzip.compress(data,compresslevel=9,mtime=0);digest=sha(compressed)
        wanted['/'+filename]=digest;uploads[digest]=compressed
    assert set(wanted)==set(original)-{'/'+CSS_NAME}
    assert {p for p in wanted if wanted[p]!=original[p]}<= {'/index.html'}
    assert current()==old and fetch('index.html')==baseline and fetch('release-version.json')==release
    new=api(sp+'/versions','POST',{'config':info.get('config',{})})['name']
    assert re.fullmatch(re.escape(sp)+r'/versions/[A-Za-z0-9_-]+',new) and new!=old
    rows=list(wanted.items())
    for i in range(0,len(rows),1000):
        r=api(new+':populateFiles','POST',{'files':dict(rows[i:i+1000])})
        for digest in r.get('uploadRequiredHashes',[]):
            assert digest in uploads
            url=r['uploadUrl'];assert url=='https://upload-firebasehosting.googleapis.com/upload/'+new+'/files'
            req=urllib.request.Request(url+'/'+digest,data=uploads[digest],method='POST',headers={'Authorization':'Bearer '+token,'Content-Type':'application/octet-stream'})
            with urllib.request.urlopen(req,timeout=90) as u:assert 200<=u.status<300
    final=api(new,'PATCH',{'status':'FINALIZED'},updateMask='status')
    assert final['status']=='FINALIZED' and inventory(new)==wanted and final.get('config',{})==info.get('config',{})
    assert current()==old, 'Concurrent release; refusing to publish'
    print('Previous rollback version:',old,flush=True)
    api(sp+'/releases','POST',{},versionName=new)
    try:
        for attempt in range(15):
            try:
                assert current()==new and fetch('release-version.json')==release
                for file,data in raw.items():assert fetch(file)==data,file
                break
            except Exception:
                if attempt==14:raise
                time.sleep(3)
    except Exception:
        if current()==new:api(sp+'/releases','POST',{},versionName=old)
        raise
    print('LIVE VERIFIED:',origin,new,'all other asset hashes retained:',len(original)-sum(p in original for p in ('/index.html','/'+CSS_NAME)),flush=True)
    with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as f:
        f.write(f'### Accidental school image-fit removal live verified - {slot}\n\n{origin}\n\nOnly our image-fit link and CSS removed; {len(original)-sum(p in original for p in ('/index.html','/'+CSS_NAME))} other assets untouched; no database or account operations.\n')
if __name__=='__main__':run()
