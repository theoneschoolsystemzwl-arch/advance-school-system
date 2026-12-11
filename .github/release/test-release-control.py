import importlib.util,json,os,tempfile
from pathlib import Path
HERE=Path(__file__).resolve().parent
def load(name):
    spec=importlib.util.spec_from_file_location(name,HERE/(name+'.py'))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
m=load('master-release');c=load('customer-release')
assert [m.version(x) for x in [1,2,11,12,13,21,22]]==['1.0','1.1','1.10','1.2.1','1.2.2','1.2.10','1.3.1']
os.environ.pop('ADVANCE_SCHOOL_REGISTRY',None)
reg=m.registry();assert len(reg['schools'])==7 and not any(c.eligible(s,{'requiredFeatures':[]}) for s in reg['schools'])
configured=m.read(HERE/'release-policy.json')
# Fictional distribution fixture must not inherit the real release's hold list.
# Independently verify the real hold before exercising eligible synthetic targets.
if configured.get('masterOnly'):
    actual=m.make_release({'version':'0'*40},'a'*40,configured,reg)
    actual_gate=load('school-update-gate')
    for i in range(1,18):
        sid=f'S{i:02}'
        assert not actual_gate.release_allows_distribution(actual,sid)
        assert not c.eligible({'id':sid,'state':'active','approved':True,'entitlements':configured['requiredFeatures']},actual)
policy={**configured,'masterOnly':False,'excludedSchoolIds':[]};first=m.make_release({'version':'0'*40},'a'*40,policy,reg);assert first['softwareVersion']=='1.0'
second=m.make_release(first,'b'*40,policy,reg);assert second['softwareVersion']=='1.1'
assert m.make_release(second,'b'*40,policy,reg)['releaseNumber']==2
display=load('advance-version-display')
counts=[0,1,9,10,11,99,100,167,168,999,1000,1995,10000,100000]
expected=['Anjum.V.0','Anjum.V.1','Anjum.V.9','Anjum.V.1.0','Anjum.V.1.1','Anjum.V.9.9','Anjum.V.10.0','Anjum.V.16.7','Anjum.V.16.8','Anjum.V.99.9','Anjum.V.1.00.0','Anjum.V.1.99.5','Anjum.V.10.00.0','Anjum.V.100.00.0']
assert [m.display_version(n) for n in counts]==expected
assert [display.label(n) for n in counts]==expected
assert first['displayVersion']=='Anjum.V.1' and second['displayVersion']=='Anjum.V.2'
assert m.make_release(second,'b'*40,policy,reg)['displayVersion']=='Anjum.V.2'

feature={**policy,'kind':'feature','requiredFeatures':['attendance-plus']}
paid=m.make_release(second,'c'*40,feature,reg)
assert not c.eligible({'state':'active','approved':True,'entitlements':[]},paid)
assert c.eligible({'state':'active','approved':True,'entitlements':['attendance-plus']},paid)
try:m.make_release(paid,'d'*40,policy,reg)
except AssertionError:pass
else:raise AssertionError('Paid feature could leak via later free release')
assert m.slot_name('S01')=='TOSS-SCHOOL-ONE'
assert m.slot_name('S04')=='TOSS-SCHOOL-FOUR'
assert m.slot_name('S10')=='TOSS-SCHOOL-TEN'
assert [s['id'] for s in first['schools']]==[f'S{i:02}' for i in range(1,18)]
assert [s['name'] for s in first['schools']]==[m.slot_name(s['id']) for s in first['schools']]
assert all(s['state']=='verification-required' for s in first['schools'][7:])
assert first['schools'][-1]['projectId']=='toss-school-seventeen'
print('Version ordering, seven isolated inactive slots, and paid feature entitlement gates passed')
gate=load('school-update-gate')
scoped=m.make_release(second,'e'*40,{**policy,'excludedSchoolIds':['S17']},reg)
assert scoped['excludedSchoolIds']==['S17']
for i in range(1,18):
    sid=f'S{i:02}'
    assert gate.release_allows_distribution(scoped,sid)==(i!=17)
    assert c.eligible({'id':sid,'state':'active','approved':True,'entitlements':[]},scoped)==(i!=17)
assert not gate.release_allows_distribution({**scoped,'masterOnly':True},'S01')
print('Desktop release scope permits S01–S16 and excludes S17')

# Validate a realistic, fictional independent deployment identity; reject master reuse.
school = dict(id='S01', name='TOSS-SCHOOL-ONE', nameUr='ٹاس سکول ون', state='pilot', approved=True,
    projectId='fictional-school-one', site='fictional-school-one', ownerUid='fictionalOwnerUid123456789', entitlements=[],
    firebase=dict(apiKey='AIza'+'X'*35, authDomain='fictional-school-one.firebaseapp.com',projectId='fictional-school-one',
                  storageBucket='fictional-school-one.firebasestorage.app',messagingSenderId='123456789012',appId='1:123456789012:web:abcdef123456'),
    identityProvider='projects/123456789012/locations/global/workloadIdentityPools/school-github/providers/github-main',
    serviceAccount='school-deploy@fictional-school-one.iam.gserviceaccount.com')
assert c.validated(school)==school
for changed in ({'ownerUid':c.UID},{'serviceAccount':'school-deploy@'+c.MASTER+'.iam.gserviceaccount.com'}, {'projectId':c.MASTER}):
    try:c.validated({**school,**changed})
    except AssertionError:pass
    else:raise AssertionError('Cross-project identity accepted')
print('Independent customer deployment identity accepted; master identity reuse rejected')
# The shared account is accepted only for the exact designated schools, with an explicit grant.
shared={**school,'id':'S02','projectId':'toss-school-two','site':'toss-school-two',
    'sharedDeployment':True,'serviceAccount':'school-deploy@toss-school-one.iam.gserviceaccount.com',
    'identityProvider':'projects/175725072379/locations/global/workloadIdentityPools/school-github/providers/github-main',
    'firebase':{**school['firebase'],'projectId':'toss-school-two',
        'authDomain':'toss-school-two.firebaseapp.com','storageBucket':'toss-school-two.firebasestorage.app'}}
assert c.validated(shared)==shared
for change in ({'sharedDeployment':False},{'id':'S01'},{'id':'S08'},{'site':'toss-school-three'},
               {'identityProvider':school['identityProvider']},{'serviceAccount':school['serviceAccount']},
               {'ownerUid':c.UID}):
    try:c.validated({**shared,**change})
    except AssertionError:pass
    else:raise AssertionError('Unauthorized shared deployment identity accepted')
print('Explicit shared deploy grant remains restricted to matching schools Two through Seven')


# Static branding is isolated from the school identity and release metadata.
with tempfile.TemporaryDirectory() as d:
    root=Path(d)
    (root/'index.html').write_text('<title>Advance School System Zafarwal</title>Dr. Sheraz Anjum Sulahri The One School System Zafarwal Center')
    (root/'manifest.webmanifest').write_text('{"name":"Advance School System Zafarwal","short_name":"Advance School","start_url":"/"}')
    (root/'bootstrap.js').write_text(c.MASTER+' '+c.UID)
    m.apply_master_branding(root)
    assert (root/'index.html').read_text()=='<title>The One School System</title>Dr. Shiraz Anjum Sulahri The One School System Zafarwal Center'
    assert m.read(root/'manifest.webmanifest')['short_name']=='TOSS'
    assert (root/'bootstrap.js').read_text()==c.MASTER+' '+c.UID
print('TOSS branding and developer name changed without touching the master project or school identity')

# Distinct themes are generated for customer builds only, never the master.
assert set(c.THEMES)=={f'S{i:02}' for i in range(1,11)}
assert len({theme[1] for theme in c.THEMES.values()})==10
for slot,theme in c.THEMES.items():
    css=c.theme_css(slot)
    assert theme[0] in css and theme[1] in css and f'data-toss-school-theme="{slot}"' in css
    assert css.count('{')==css.count('}')
print('Ten independent school themes validated')

# A legacy ten-slot secret is accepted only when its last three are unused.
legacy={**reg,'schools':reg['schools']+[dict(id=f'S{i:02}',name=m.slot_name(f'S{i:02}'),state='unprovisioned',entitlements=[]) for i in range(8,11)]}
os.environ['ADVANCE_SCHOOL_REGISTRY']=json.dumps(legacy)
assert m.registry()==reg
legacy['schools'][-1]['projectId']='existing-project'
os.environ['ADVANCE_SCHOOL_REGISTRY']=json.dumps(legacy)
try:m.registry()
except AssertionError:pass
else:raise AssertionError('Refusing to hide an existing project')
os.environ.pop('ADVANCE_SCHOOL_REGISTRY',None)
print('Seven live registry slots, legacy compatibility, and safe retirement passed')


# Customer settings must not expose the master registry, cross-school notes or owner setup panel.
feed=m.public_update_feed(first)
assert set(feed)=={'schema','softwareVersion','displayVersion','releaseNumber','requiredFeatures','masterOnly'}
held=m.make_release(second,'e'*40,{**policy,'masterOnly':True},reg)
assert held['masterOnly'] is True and m.public_update_feed(held)['masterOnly'] is True
assert not c.eligible({'state':'active','approved':True,'entitlements':[]},held)
gate=load('school-update-gate')
assert not gate.release_allows_distribution(held)
assert gate.release_allows_distribution(second)
assert 'schools' not in feed and 'TOSS-SCHOOL-' not in json.dumps(feed)
with tempfile.TemporaryDirectory() as d:
    root=Path(d); artifact=root/'reviewed'; base=artifact/'hosting-public'; base.mkdir(parents=True)
    master={**first,'title':'MASTER PRIVATE SCHOOL NAME','notesUr':'TOSS-SCHOOL-THREE'}
    m.write(base/'release-version.json',master)
    m.write(base/'release-update.json',feed)
    m.write(base/'manifest.webmanifest',{'name':'TOSS','start_url':'/'})
    (base/'bootstrap.js').write_text('const config={dummy:1};\nconst OWNER_UID="'+c.UID+'";')
    (base/'advance-owner-onboarding.js').write_text('/* master-only school directory */')
    (base/'developer-release.js').write_text((HERE/'developer-release.js').read_text())
    html='<html><head></head><body><script src="/advance-owner-onboarding.js?v=abc" defer></script></body></html>'
    (base/'index.html').write_text(m.embed_release(html,master))
    (artifact/'hosting-public-reviewed.rules').write_text('owner '+c.UID)
    os.environ['MASTER_SHA']=first['version']
    for target in (school,shared):
        build=root/target['id'];c.prepare(artifact,target,build)
        ver=m.read(build/'release-version.json')
        expected_name = 'School ' + m.slot_name(target['id']).rsplit('-', 1)[-1].title()
        assert ver['schoolName']==expected_name and ver['schoolId']==target['id'] and ver['edition']=='school'
        assert m.read(build/'manifest.webmanifest')['name']==expected_name
        assert 'schools' not in ver
        assert ver['title']=='School software update' and ver['notesUr']=='اسکول سافٹ ویئر اپڈیٹ'
        page=(build/'index.html').read_text()
        assert 'advance-owner-onboarding.js' not in page and 'MASTER PRIVATE SCHOOL NAME' not in page
        assert 'TOSS-SCHOOL-THREE' not in page
        assert not (build/'advance-owner-onboarding.js').exists() and not (build/'release-update.json').exists()
        assert (root/'expected-customer.rules').read_text()=='owner '+target['ownerUid']
    del os.environ['MASTER_SHA']
print('Customer owner settings retain only the local school; master directory and notes are excluded')

import subprocess
subprocess.run(["node",str(HERE/"test-school-settings.cjs")],check=True)
