#!/usr/bin/env python3
"""Select approved separate schools and stage a hosting-only customer edition."""
import json, os, re, shutil, sys, importlib.util
from pathlib import Path
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('master_release',HERE/'master-release.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
MASTER='advance-school-system-zwl-2026'
UID='tP8gZ1zpK4bXmF7b51UaO0U4utB2'
APIKEY='AIzaSyCVhfVT0tvmu1UboFqW5FG4rOs82EglWxk'
PROJECT_NUMBER='175725072379'
def eligible(s,release):
    return s['state'] in ('pilot','active') and s.get('approved') is True and set(release['requiredFeatures'])<=set(s['entitlements'])
def validated(s):
    assert s['projectId']!=MASTER and s['site']!=MASTER
    assert re.fullmatch(r'[a-z][a-z0-9-]{4,29}',s['projectId'])
    assert re.fullmatch(r'[a-z0-9-]{3,63}',s['site'])
    assert re.fullmatch(r'[A-Za-z0-9_-]{10,128}',s['ownerUid']) and s['ownerUid']!=UID
    f=s['firebase']
    assert set(f)=={'apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId'}
    assert f['projectId']==s['projectId'] and f['authDomain']==s['projectId']+'.firebaseapp.com'
    assert f['storageBucket'] in (s['projectId']+'.appspot.com',s['projectId']+'.firebasestorage.app')
    assert re.fullmatch(r'AIza[A-Za-z0-9_-]{20,60}',f['apiKey']) and f['apiKey']!=APIKEY
    assert re.fullmatch(r'[0-9]{6,20}',f['messagingSenderId']) and f['messagingSenderId']!=PROJECT_NUMBER
    assert re.fullmatch(r'1:'+f['messagingSenderId']+r':web:[a-f0-9]+',f['appId'])
    for name in (s['name'],s['nameUr']):
        assert 1<=len(name)<=100 and all(c.isalnum() or c in ' -().' or '\u0600'<=c<='\u06ff' for c in name)
    assert re.fullmatch(r'projects/[0-9]+/locations/global/workloadIdentityPools/[a-z0-9-]+/providers/[a-z0-9-]+',s['identityProvider'])
    assert re.fullmatch(r'[a-z][a-z0-9-]+@'+re.escape(s['projectId'])+r'\.iam\.gserviceaccount\.com',s['serviceAccount'])
    return s

def prepare(artifact,school,out):
    release=m.read(artifact/'hosting-public/release-version.json')
    assert eligible(school,release);s=validated(school)
    assert release['version']==os.environ['MASTER_SHA']
    base=artifact/'hosting-public'; out.mkdir(parents=True,exist_ok=False)
    # Explicit allowlist: no master gallery, photo, backup, database export, or credentials.
    for f in base.iterdir():
        if f.is_file() and f.suffix in ('.js','.css','.html','.json','.svg','.webmanifest','.webp') and f.name!='icon.svg':
            shutil.copyfile(f,out/f.name)
    # Use a neutral icon and blank school images until the school uploads its own.
    neutral='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="64" fill="#174d43"/><path fill="#f9db8e" d="M64 196 256 92l192 104-192 104zM136 271l120 65 120-65v75c-72 65-168 65-240 0z"/></svg>'
    (out/'icon.svg').write_text(neutral)
    (out/'school-gallery').mkdir()
    for f in ['main-trio','admin-original']+[f'banner-{i:02}' for i in range(1,11)]:
        (out/'school-gallery'/f'{f}.svg').write_text(neutral)
    for p in out.iterdir():
        if p.suffix not in ('.js','.html','.css','.webmanifest','.json'):continue
        if p.name in ('developer-release.js','release-version.json'):continue
        text=p.read_text()
        if p.name=='bootstrap.js':
            text,n=re.subn(r'const config=\{[^\n]+\};', 'const config='+json.dumps(s['firebase'])+';',text);assert n==1
        text=text.replace(UID,s['ownerUid']).replace(MASTER,s['projectId'])
        text=text.replace('The One School System Zafarwal Center',s['name']).replace('Advance School System Zafarwal',s['name']).replace('ایڈوانس سکول سسٹم ظفروال',s['nameUr'])
        text=text.replace('The One School System',s['name']).replace('THE ONE SCHOOL SYSTEM',s['name']).replace('دی ون سکول سسٹم',s['nameUr'])
        text=text.replace('ADVANCE SCHOOL SYSTEM ZAFARWAL',s['name']).replace('ADVANCE · ZAFARWAL',s['name']).replace('ایڈوانس · ظفروال',s['nameUr'])
        if p.name=='academic.js': text=text.replace('>ZAFARWAL</text>','></text>')
        text=text.replace('/school-gallery/main-trio.jpg','/school-gallery/main-trio.svg').replace('/school-gallery/admin-original.jpg','/school-gallery/admin-original.svg').replace("+'.jpg'", "+'.svg'")
        text=text.replace('/app-icon-baby.jpg','/icon.svg').replace('type="image/jpeg"','type="image/svg+xml"') if p.name in ('index.html','manifest.webmanifest') else text
        for forbidden in (MASTER,UID,APIKEY,PROJECT_NUMBER,'The One School System Zafarwal Center','Advance School System Zafarwal'):
            assert forbidden not in text, f"Master-specific identifier remained in {p.name}"
        p.write_text(text)
    manifest=m.read(out/'manifest.webmanifest')
    manifest.update(name=s['name'],short_name=s['name'][:24],icons=[{'src':'/icon.svg','sizes':'any','type':'image/svg+xml','purpose':'any'}])
    m.write(out/'manifest.webmanifest',manifest)
    release={k:v for k,v in release.items() if k!='schools'}
    release.update(edition='school',schoolId=s['id'],entitlements=s['entitlements'])
    m.write(out/'release-version.json',release)
    index=out/'index.html';html=index.read_text()
    html,n=re.subn(r'<script type="application/json" id="advance-installed-release">.*?</script>','',html,flags=re.S);assert n==1
    index.write_text(m.embed_release(html,release))
    rules=(artifact/'hosting-public-reviewed.rules').read_text().replace(UID,s['ownerUid'])
    assert MASTER not in rules and UID not in rules
    (out.parent/'expected-customer.rules').write_text(rules)
    hosting={'site':s['site'],'public':out.name,'ignore':['**/.*','**/node_modules/**'],'headers':[{'source':'**','headers':[{'key':'Cache-Control','value':'no-cache'},{'key':'X-Robots-Tag','value':'noindex'}]}]}
    m.write(out.parent/'firebase.json',{'hosting':hosting})

def main():
    data=m.registry(); artifact=Path(sys.argv[2]);release=m.read(artifact/'hosting-public/release-version.json')
    assert release['version']==os.environ['MASTER_SHA'] and release['edition']=='master'
    if sys.argv[1]=='matrix':
        targets=[validated(s) for s in data['schools'] if eligible(s,release)]
        # Only explicit approved identities are passed to the deployment job.
        print(json.dumps({'include':[dict(id=s['id'],project=s['projectId'],site=s['site'],identity=s['identityProvider'],account=s['serviceAccount']) for s in targets]}))
    elif sys.argv[1]=='prepare':
        school=next(s for s in data['schools'] if s['id']==sys.argv[3]);prepare(artifact,school,Path(sys.argv[4]))
    else: raise ValueError('Unknown action')
if __name__=='__main__':main()
