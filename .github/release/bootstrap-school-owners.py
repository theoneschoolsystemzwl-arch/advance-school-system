#!/usr/bin/env python3
"""Explicit first-use setup of empty TOSS schools, never master or School One."""
import hashlib, json, os, re, secrets, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path
import importlib.util
HERE = Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('customer_release', HERE/'customer-release.py')
c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
GROUP=os.environ.get('SCHOOL_GROUP','original')
assert GROUP in ('original','second')
EMAIL='tosszwl786@gmail.com' if GROUP=='second' else 'theoneschoolsystemzwl@gmail.com'
ACCOUNT='school-deploy@toss-school-one.iam.gserviceaccount.com'
PROVIDER='projects/175725072379/locations/global/workloadIdentityPools/school-github/providers/github-main'
SLOTS={f'S{i:02}' for i in (range(8,18) if GROUP=='second' else range(2,8))}
RULES='https://firebaserules.googleapis.com/v1/'
AUTH='https://identitytoolkit.googleapis.com/v1/'
HOST='https://firebasehosting.googleapis.com/v1beta1/'
DENY={
"rules_version='2';servicecloud.firestore{match/databases/{database}/documents{match/{document=**}{allowread,write:iffalse;}}}",
"servicecloud.firestore{match/databases/{database}/documents{match/{document=**}{allowread,write:iffalse;}}}"
}
def uid(project):
    # School Two was provisioned in Firebase before this workflow. Preserve its rules-bound identity.
    if project == 'toss-school-two':
        return 'MGAhfMyXRTMTqNxkjYla1pEl21j1'
    return 'toss-primary-'+hashlib.sha256(('toss-owner-v1:'+project+':'+EMAIL).encode()).hexdigest()[:36]
def compact(rule):
    return re.sub(r'\s+','',re.sub(r'//[^\n]*|/\*[\s\S]*?\*/','',rule))
def req(url, body=None, method=None, auth=True):
    headers={'Content-Type':'application/json'}
    if auth: headers['Authorization']='Bearer '+os.environ['ACCESS_TOKEN']
    r=urllib.request.Request(url,data=None if body is None else json.dumps(body).encode(),method=method,headers=headers)
    try:
        with urllib.request.urlopen(r,timeout=35) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as e:
        # Never echo requests, passwords, response bodies, tokens or keys.
        try:
            err=json.load(e).get('error',{})
            reason=err.get('message','').split(' : ')[0]
            if not re.fullmatch(r'[A-Z][A-Z0-9_]{1,70}',reason):
                reason=next((v.get('reason') for v in err.get('details',[]) if re.fullmatch(r'[A-Z][A-Z0-9_]{1,70}',str(v.get('reason','')))), 'UNSPECIFIED')
        except (ValueError, AttributeError):
            reason='UNSPECIFIED'
        raise RuntimeError(f'Google API HTTP {e.code} ({reason})') from None
def get_users(p):
    d=req(AUTH+'projects/'+p+'/accounts:batchGet?maxResults=2')
    assert not d.get('nextPageToken'), 'Unexpected existing users'
    return d.get('users',[])
def existing_owner(users, expected):
    assert len(users)<=1,'Unexpected existing users: manual review required'
    if not users: return False
    u=users[0]
    assert u.get('localId')==expected and u.get('email','').lower()==EMAIL and not u.get('disabled'), 'Unexpected pre-existing owner: no overwrite'
    return True
def current_rules(p):
    rel=req(RULES+'projects/'+p+'/releases/cloud.firestore')
    files=req(RULES+rel['rulesetName'])['source']['files']
    assert len(files)==1 and files[0]['name'].endswith('.rules'),'Unexpected rules format'
    return files[0]['content'],rel['rulesetName']
def check_no_hosting(p):
    s=req(HOST+'projects/'+p+'/sites/'+p)
    assert s['name'].endswith('/sites/'+p)
    rel=req(HOST+'sites/'+p+'/releases?pageSize=1')
    assert not rel.get('releases') and not rel.get('nextPageToken'),'Existing hosting, manual review required'
def target(t,release):
    p=t['projectId']; sid=t['id']
    assert sid in SLOTS and p==t['site']==c.m.slot_name(sid).lower()
    row=dict(id=sid,name=t['name'],nameUr=t['name'],state='pilot',approved=True,projectId=p,site=p,
        ownerUid=uid(p),firebase=t['firebase'],identityProvider=PROVIDER,serviceAccount=ACCOUNT,sharedDeployment=True,
        entitlements=[])
    assert not release['requiredFeatures'],'Paid release needs individual entitlement approval'
    return c.validated(row)
def main():
    reviewed=Path(sys.argv[1]); output=Path(sys.argv[2])
    release=c.m.read(reviewed/'hosting-public/release-version.json')
    assert release['edition']=='master' and release['version']==os.environ['MASTER_SHA']
    registry=c.m.registry()
    assert registry['schools'][0]['id']=='S01' and registry['schools'][0].get('approved') is True
    if GROUP=='second':
        targets=[]
        for sid in sorted(SLOTS):
            name=c.m.slot_name(sid)
            project=name.lower()
            base='https://firebase.googleapis.com/v1beta1/projects/'+project
            apps=req(base+'/webApps')
            assert not apps.get('nextPageToken') and len(apps.get('apps',[]))==1, 'Expected one registered web app'
            app=apps['apps'][0]
            config=req(base+'/webApps/'+app['appId']+'/config')
            assert config['projectId']==project and config['appId']==app['appId']
            keys=('apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId')
            targets.append(dict(id=sid,name=name,projectId=project,site=project,firebase={k:config[k] for k in keys}))
    else:
        targets=json.loads((HERE/'school-bootstrap-targets.json').read_text())
    assert {x['id'] for x in targets}==SLOTS and len(targets)==len(SLOTS)
    original=(reviewed/'hosting-public-reviewed.rules').read_text()
    assert c.UID in original
    prepared=[]
    for t in targets:
        row=target(t,release); p=row['projectId']; expected=row['ownerUid']
        prev=next(s for s in registry['schools'] if s['id']==row['id'])
        assert (prev['state']=='unprovisioned' and not prev.get('approved') and not prev.get('projectId') and not prev.get('site')) or prev==row, 'Registry slot already provisioned differently'
        # Check every target before making the first change.
        check_no_hosting(p)
        has=existing_owner(get_users(p),expected)
        rules,old=current_rules(p)
        import runpy
        desired=runpy.run_path(str(HERE/'school-control-rules.py'))['apply'](original.replace(c.UID,expected))
        assert c.UID not in desired and c.MASTER not in desired
        assert compact(rules) in DENY or (has and rules.strip()==desired.strip()), 'Existing non-starter rules: stop'
        prepared.append((row,desired,has))
        print(p,'preflight passed')
    for row,desired,has in prepared:
        p=row['projectId']; expected=row['ownerUid']
        # Repeat critical checks immediately before changes.
        check_no_hosting(p)
        has=existing_owner(get_users(p),expected)
        rules,old=current_rules(p)
        assert compact(rules) in DENY or (has and rules.strip()==desired.strip())
        if not has:
            data=req(AUTH+'projects/'+p+'/accounts',{
                'localId':expected,'email':EMAIL,'displayName':'Dr. Shiraz Anjum Sulahri',
                'password':secrets.token_urlsafe(42)+'Aa1!','emailVerified':False})
            assert data.get('localId')==expected
        assert existing_owner(get_users(p),expected)
        rules,old=current_rules(p)
        if rules.strip()!=desired.strip():
            assert compact(rules) in DENY
            parent='projects/'+p; release_name=parent+'/releases/cloud.firestore'
            new=req(RULES+parent+'/rulesets',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})['name']
            # Ensure the original ruleset was not changed in the meantime.
            assert current_rules(p)[1]==old
            req(RULES+release_name+'?updateMask=rulesetName',{'release':{'name':release_name,'rulesetName':new}},method='PATCH')
        assert current_rules(p)[0].strip()==desired.strip()
        print(p,'owner UID and exact rules verified')
        registry['schools']=[row if s['id']==row['id'] else s for s in registry['schools']]
    # All six verified before preparing the replacement private registry. No password or token is stored.
    output.write_text(json.dumps(registry,indent=2,ensure_ascii=False)+'\n')
    print('Selected isolated primary owners and rules verified; private registry ready.')
if __name__=='__main__': main()
