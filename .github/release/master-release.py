#!/usr/bin/env python3
"""Build numbered release metadata from the confirmed preceding live release."""
import json, os, re, sys
from datetime import datetime, timezone
from pathlib import Path
HERE=Path(__file__).resolve().parent

def version(n):
    if type(n) is not int or n<1: raise ValueError("Invalid release sequence")
    if n<=11: return f"1.{n-1}"
    i=n-12
    return f"1.{2+i//10}.{1+i%10}"

def read(p): return json.loads(Path(p).read_text())
def write(p,d): Path(p).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')

SCHOOL_WORDS=('ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE','TEN')
def slot_name(school_id):
    assert re.fullmatch(r'S(?:0[1-9]|10)',school_id)
    n=int(school_id[1:])
    return f'TOSS-SCHOOL-{SCHOOL_WORDS[n-1]}'

def registry():
    data=json.loads(os.environ['ADVANCE_SCHOOL_REGISTRY']) if os.environ.get('ADVANCE_SCHOOL_REGISTRY') else read(HERE/'schools.json')
    slots=data['schools']
    enabled_ids=[f"S{i:02}" for i in range(1,8)]
    legacy_ids=[f"S{i:02}" for i in range(1,11)]
    assert [s['id'] for s in slots] in (enabled_ids,legacy_ids)
    # Existing private registries may still contain the three unused placeholders.
    # Refuse to silently remove any actual or approved project.
    for s in slots[7:]:
        assert s['state']=='unprovisioned' and not s.get('approved') and not s.get('projectId') and not s.get('site'), 'Cannot retire a provisioned school'
    slots=slots[:7]
    data={**data,'schools':slots}
    ids={data['master']['projectId']}; sites={data['master']['site']}
    for s in slots:
        assert s['state'] in ('unprovisioned','pilot','active','paused')
        assert isinstance(s['entitlements'],list) and len(set(s['entitlements']))==len(s['entitlements'])
        if s['state'] in ('pilot','active'):
            assert s.get('approved') is True and s.get('projectId') and s.get('site')
            assert s['projectId'] not in ids and s['site'] not in sites
            ids.add(s['projectId']);sites.add(s['site'])
    return data

def make_release(live,sha,policy,schools):
    assert re.fullmatch('[0-9a-f]{40}',sha)
    assert policy['kind'] in ('development','bugfix','feature')
    required=policy['requiredFeatures']
    assert isinstance(required,list) and len(set(required))==len(required)
    assert all(re.fullmatch(r'[a-z][a-z0-9-]{0,59}',x) for x in required)
    assert set(live.get('requiredFeatures',[])) <= set(required), 'Do not unintentionally remove cumulative paid feature gates'
    optional=policy.get('optionalFeatures',live.get('optionalFeatures',[]))
    assert isinstance(optional,list) and len(set(optional))==len(optional)
    assert all(re.fullmatch(r'[a-z][a-z0-9-]{0,59}',k) for k in optional)
    if policy['kind']=='feature': assert required or optional, 'A paid feature release needs a feature entitlement'
    if live.get('releaseNumber') is not None:
        n=live['releaseNumber']; assert live.get('softwareVersion')==version(n)
        if live['version']!=sha: n+=1
    else: n=1
    return dict(schema=1,version=sha,softwareVersion=version(n),releaseNumber=n,
        previousSoftwareVersion=live.get('softwareVersion'),kind=policy['kind'],
        title=policy['title'],notesUr=policy['notesUr'],requiredFeatures=required,optionalFeatures=optional,
        releasedAt=datetime.now(timezone.utc).isoformat(),edition='master',schoolId='MASTER',
        schools=[dict(id=s['id'],name=slot_name(s['id']),state=s['state'],**({'projectId':s['projectId']} if s.get('projectId') else {})) for s in schools['schools']])

def public_update_feed(data):
    """Public release status contains no school names, projects, registry or notes."""
    return {k:data[k] for k in ('schema','softwareVersion','releaseNumber','requiredFeatures')}

def embed_release(html,data):
    payload=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
    return html.replace('</head>', '<script type="application/json" id="advance-installed-release">'+payload+'</script></head>',1)

def apply_master_branding(root):
    # Static product branding only. Never touch stored school records or project IDs.
    replacements=(
        ('Advance School System Zafarwal','The One School System'),
        ('ADVANCE SCHOOL SYSTEM ZAFARWAL','THE ONE SCHOOL SYSTEM'),
        ('Advance School System','The One School System'),
        ('ADVANCE SCHOOL SYSTEM','THE ONE SCHOOL SYSTEM'),
        ('ایڈوانس سکول سسٹم ظفروال','دی ون سکول سسٹم'),
        ('ایڈوانس سکول سسٹم','دی ون سکول سسٹم'),
        ('Dr. Sheraz Anjum Sulahri','Dr. Shiraz Anjum Sulahri'),
        ('ڈاکٹر شراز انجم سلہری','ڈاکٹر شیراز انجم سلہری'),
    )
    for name in ('index.html','app.js','academic.js','role-accounts.js','language.js','manifest.webmanifest'):
        p=root/name
        if not p.exists():continue
        content=p.read_text()
        for old,new in replacements:content=content.replace(old,new)
        p.write_text(content)
    manifest_path=root/'manifest.webmanifest'
    if manifest_path.exists():
        manifest=read(manifest_path);manifest.update(name='The One School System',short_name='TOSS');write(manifest_path,manifest)

def main():
    root=Path(sys.argv[1]); live=read(sys.argv[2]); sha=os.environ['GITHUB_SHA']
    policy=read(HERE/'release-policy.json'); data=make_release(live,sha,policy,registry())
    import runpy
    startup = runpy.run_path(str(HERE/"startup-brand.py"))
    apply_master_branding(root)
    startup["apply"](root)
    for feature in data.get('optionalFeatures',[]):
        module = HERE/'paid-features'/(feature+'.js')
        destination = root/'paid-features'/module.name
        destination.parent.mkdir(exist_ok=True)
        destination.write_bytes(module.read_bytes())

    history = list(live.get('schoolReleaseHistory', []))
    item = dict(number=data['releaseNumber'], version=data['softwareVersion'], at=data['releasedAt'],
                paid=bool(data['kind']=='feature'))
    if not history or history[-1]['number'] != item['number']:
        history.append(item)
    data['schoolReleaseHistory'] = history
    write(root/'school-release-history.json',history)
    (root/'master-school-controls.js').write_text((HERE/'master-school-controls.js').read_text())
    write(root/'release-version.json',data)
    write(root/'release-update.json',public_update_feed(data))
    # School editions may check only the registry-free version endpoint.
    hosting_config=root.parent/'firebase.json'
    config=read(hosting_config)
    startup['secure_hosting'](config['hosting'])
    config['hosting']['headers'].append({'source':'/release-update.json','headers':[{'key':'Access-Control-Allow-Origin','value':'*'},{'key':'Cache-Control','value':'no-store'}]})
    config['hosting']['headers'].append({'source':'/school-release-history.json','headers':[{'key':'Access-Control-Allow-Origin','value':'*'},{'key':'Cache-Control','value':'no-store'}]})
    write(hosting_config,config)
    # Add self-only password controls to every edition; no account changes at build time.
    import runpy,subprocess
    runpy.run_path(str(HERE/'advance-password-build.py'))['apply'](root)
    (root/'advance-owner-onboarding.js').write_text((HERE/'advance-owner-onboarding.js').read_text())
    p=root/'index.html'; p.write_text(p.read_text().replace('</body>',f'<script src="/advance-owner-onboarding.js?v={sha}" defer></script><script src="/master-school-controls.js?v={sha}" defer></script></body>'))
    for name in ('bootstrap.js','role-accounts.js','advance-password-ui.js','advance-owner-onboarding.js'):
        subprocess.run(['node','--check',str(root/name)],check=True)
    # Install release metadata.
    (root/'developer-release.js').write_text((HERE/'developer-release.js').read_text())
    p=root/'index.html'; s=p.read_text()
    assert '</body>' in s and 'developer-release.js' not in s
    p.write_text(embed_release(s,data).replace('</body>',f'<script src="/developer-release.js?v={sha}" defer></script></body>'))
    print(f"Release {data['softwareVersion']} ({data['releaseNumber']})")

if __name__=='__main__': main()

