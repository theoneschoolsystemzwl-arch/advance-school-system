"""Migrate only exact, reviewed school-specific predecessors; never touch school data."""
import hashlib,json,os,re,runpy,sys,urllib.request
from pathlib import Path

# Verified successful master artifact 15999259649, release 1.12.9, commit
# 64cb35bb1c3dc7e535bdb092cd1984fa603e41d3 (all 17 installed manifests).
# The second fingerprint is the exact transformation in the then-deployed
# School 8–17 workflow (public presentation + subscription write guard).
MASTER_UID='tP8gZ1zpK4bXmF7b51UaO0U4utB2'
INSTALLED_SHA='64cb35bb1c3dc7e535bdb092cd1984fa603e41d3'
VERIFIED_PREDECESSORS={
    False: '177e35f950826ba46e59ceff1a8893ea4722ce6bed524e7d78d4b271386d3742',
    True: 'd2806cccace1420c46bf71d369ad324852e8d4d37f075137f69aab0a0115382a',
}
OWNER_PATTERN=re.compile(r"function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([A-Za-z0-9_-]{10,128})'; \}")
SCHOOLS='one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen'.split()
def exact_installed_predecessor(live,desired,project):
    """Compare the entire source, allowing only this school's exact UID substitution."""
    actual=OWNER_PATTERN.findall(live)
    target=OWNER_PATTERN.findall(desired)
    if len(actual)!=1 or actual!=target or actual[0]==MASTER_UID:return False
    if not project.startswith('toss-school-'):return False
    name=project.removeprefix('toss-school-')
    if name not in SCHOOLS:return False
    guarded=SCHOOLS.index(name)>=7
    if ('function schoolWritable()' in live)!=guarded or ('function schoolWritable()' in desired)!=guarded:return False
    if MASTER_UID in live or MASTER_UID in desired:return False
    digest=hashlib.sha256(live.replace(actual[0],MASTER_UID).strip().encode()).hexdigest()
    return digest==VERIFIED_PREDECESSORS[guarded]

def verify_installed_manifest(project):
    school='S%02d'%(SCHOOLS.index(project.removeprefix('toss-school-'))+1)
    with urllib.request.urlopen('https://'+project+'.web.app/release-version.json',timeout=20) as r:
        m=json.load(r)
    assert m.get('edition')=='school' and m.get('schoolId')==school and m.get('version')==INSTALLED_SHA and m.get('releaseNumber')==120, 'School installed release is not reviewed 1.12.9; no change'

def main():
    p=os.environ['PROJECT']
    assert __import__('re').fullmatch(r'toss-school-(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)',p)
    desired=Path(sys.argv[1]).read_text()
    migration=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))
    reviewed=migration['reviewed_prior_rules'](desired)
    url='https://firebaserules.googleapis.com/v1/'
    release='projects/'+p+'/releases/cloud.firestore'
    def req(path,method='GET',body=None):
        request=urllib.request.Request(url+path,method=method,headers={'Authorization':'Bearer '+os.environ['ACCESS_TOKEN'],'Content-Type':'application/json'},data=None if body is None else json.dumps(body).encode())
        with urllib.request.urlopen(request,timeout=35) as r:return json.load(r)
    def current():
        name=req(release)['rulesetName']; fs=req(name)['source']['files'];assert len(fs)==1
        return name,fs[0]['content'].strip()
    old,live=current()
    if live!=desired.strip():
        if live not in reviewed:
            assert exact_installed_predecessor(live,desired,p),'Unexpected school rules; no change'
            verify_installed_manifest(p)
            print(p,'exact reviewed 1.12.9 predecessor verified')
        new=req('projects/'+p+'/rulesets','POST',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})['name']
        assert current()[0]==old,'Concurrent school rules update; no change'
        req(release+'?updateMask=rulesetName','PATCH',{'release':{'name':release,'rulesetName':new}})
    assert current()[1]==desired.strip()
    print(p,'exact school rules verified (no workspace changes)')

if __name__=='__main__':main()
