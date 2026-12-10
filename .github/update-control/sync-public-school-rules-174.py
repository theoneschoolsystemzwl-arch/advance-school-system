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
# Reproduced byte-for-byte from successful Master artifact 16148916075
# (run 48017724376, SHA256 88b2ae84732827567a11caf7dcb5f6041ba2def3ba84cb2fc2bbdaeeee1e79d7).
# Release 157 was deployed with the same UID substitution and, for S08-S17,
# the exact pinned subscription guard and public-presentation transformation.
RELEASE_157_SHA='ee5c2bcea8c44f8d29f3df98b63ae36c46d8a612'
RELEASE_157_PREDECESSORS={
    False: 'b3d8d22fd60a92577682a8c8198d4d911876d2948f63c4ed361132cde608e856',
    True: 'cd35dc6f958ec4510194040db4656772b3169a771d142930aaa6313e44a0533e',
}
OWNER_PATTERN=re.compile(r"function owner\(\) \{ return request\.auth != null && request\.auth\.uid == '([A-Za-z0-9_-]{10,128})'; \}")
SCHOOLS='one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen'.split()
# Verified live pre-Permanent-Delete rules restored on 2026-12-10.
# Exact per-project release name + raw SHA-256; no blanket rule allowlist.
# Only the retained release 174 -> signed Master release 177 is eligible.
VERIFIED_174 = {'toss-school-thirteen': {'ruleset': 'projects/toss-school-thirteen/rulesets/52b0d74f-e891-4977-b06b-2eb1800ed1c1', 'sha256': '08fd25cf3154f5bd04e15d316b0c76784a01e46da9ff38a5bf7cf670d6e93ed2', 'school': 'S13', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-fifteen': {'ruleset': 'projects/toss-school-fifteen/rulesets/b1d49138-818d-4184-ac2c-d4e5a7779c43', 'sha256': '1bd823151d829ef117d60555ec9db89e7fa1a7a8ab0a680c6d5b0573fec01fe8', 'school': 'S15', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-ten': {'ruleset': 'projects/toss-school-ten/rulesets/2642b3fe-cd66-4632-ba92-0f6bdf05f441', 'sha256': '8ae3e76277d2d0513c6d58513b6ac13d55001358fd3d24f7c3d6f5baffbfab6b', 'school': 'S10', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-nine': {'ruleset': 'projects/toss-school-nine/rulesets/e71b60ff-5c0d-47b3-bcd6-8967694829f6', 'sha256': '1e9bee67b2e297b6361dd7a6ec165797f9816f9fee8bb3e2a168f874ec750b2d', 'school': 'S09', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-twelve': {'ruleset': 'projects/toss-school-twelve/rulesets/6aeb2e5b-55eb-4af8-b4e8-b266a6389266', 'sha256': 'c5c89dcd95d0c4d38927c49132cbcf525ea2582304b9b1c1bd539d3a8c1d17fe', 'school': 'S12', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-eleven': {'ruleset': 'projects/toss-school-eleven/rulesets/667ae274-01ad-48f4-a874-02bc78acfbb4', 'sha256': '1cec16a59c3ec8a65addcaecd15fe478679e6e3dcabc9a9b7b6b61bf3afd47cd', 'school': 'S11', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-sixteen': {'ruleset': 'projects/toss-school-sixteen/rulesets/8d273986-e2e8-4cb2-aa9c-69694f3e460b', 'sha256': '4280c5c0ffe4acb3406c7a207e24ef9d1853159871fea353fca3a28d66a41d68', 'school': 'S16', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-eight': {'ruleset': 'projects/toss-school-eight/rulesets/3fc8562e-45be-46aa-980a-df974223e9c8', 'sha256': 'ed5ffe89da2ca256ae366c2e1aac403b0a0cc5de79b29086c267641f3c516aaf', 'school': 'S08', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-seventeen': {'ruleset': 'projects/toss-school-seventeen/rulesets/ce3941ea-440b-420d-b08e-ce4b3ae45f7a', 'sha256': '376318eb6bf28faa8f45fe818c321d66893f46a287d40449122d9af36b81ac90', 'school': 'S17', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}, 'toss-school-fourteen': {'ruleset': 'projects/toss-school-fourteen/rulesets/a4faa65a-1b29-4c93-b5d0-e2cf7b43d65b', 'sha256': '53e878a3de0fae9e13ecae545bc23a9885b59e233ac9cba5eace065a7fa102d0', 'school': 'S14', 'release': 174, 'version': '596be17f9ab5a9f4028d3094e61ff10940f618cd'}}
MASTER_177='595b2b5880c481953e02d776bc768bedab8e06d3'
def exact_174_predecessor(live,desired,project,ruleset,master_sha):
    expected=VERIFIED_174.get(project)
    if not expected or master_sha!=MASTER_177 or ruleset!=expected['ruleset']:return False
    if hashlib.sha256(live.encode()).hexdigest()!=expected['sha256']:return False
    actual=OWNER_PATTERN.findall(live);target=OWNER_PATTERN.findall(desired)
    if len(actual)!=1 or target!=actual or actual[0]==MASTER_UID:return False
    if not all('function schoolWritable()' in x for x in (live,desired)):return False
    if any(m in x for x in (live,desired) for m in ('advancePermanentDelete','tossPermanentWriteGate','AdvancePermanentUserPanel')):return False
    return expected['version'],expected['release']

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
    if digest==VERIFIED_PREDECESSORS[guarded]: return (INSTALLED_SHA,120)
    if digest==RELEASE_157_PREDECESSORS[guarded]: return (RELEASE_157_SHA,157)
    return False

def verify_installed_manifest(project, predecessor):
    school='S%02d'%(SCHOOLS.index(project.removeprefix('toss-school-'))+1)
    with urllib.request.urlopen('https://'+project+'.web.app/release-version.json',timeout=20) as r:
        m=json.load(r)
    assert m.get('edition')=='school' and m.get('schoolId')==school and m.get('version')==predecessor[0] and m.get('releaseNumber')==predecessor[1], 'School installed release does not match exact reviewed rules; no change'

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
        return name,fs[0]['content']
    old,live=current()
    if live.strip()!=desired.strip():
        if live.strip() not in reviewed:
            # The workflow may explicitly certify 178's master rules are byte-identical to the reviewed 177 artifact.
            pinned_master=MASTER_177 if os.environ.get('RULES_174_IDENTICAL_TO_177')=='1' else os.environ.get('MASTER_SHA')
            predecessor=exact_installed_predecessor(live,desired,p) or exact_174_predecessor(live,desired,p,old,pinned_master)
            assert predecessor,'Unexpected school rules; no change'
            verify_installed_manifest(p,predecessor)
            print(p,'exact reviewed predecessor verified:',predecessor[1])
        new=req('projects/'+p+'/rulesets','POST',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})['name']
        assert current()[0]==old,'Concurrent school rules update; no change'
        req(release+'?updateMask=rulesetName','PATCH',{'release':{'name':release,'rulesetName':new}})
    assert current()[1].strip()==desired.strip()
    print(p,'exact school rules verified (no workspace changes)')

if __name__=='__main__':main()
