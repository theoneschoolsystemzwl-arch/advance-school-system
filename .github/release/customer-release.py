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
# School-only branding: master files and semantic status colours remain unchanged.
THEMES={
  "S01": [
    "Royal Sapphire",
    "#153A86",
    "#356FE0",
    "#D7E8FF",
    "#EAF1FF",
    "#94B9FF"
  ],
  "S02": [
    "Ruby Rose",
    "#780D35",
    "#C82D58",
    "#FFD4CF",
    "#FFF0F4",
    "#FFAAA9"
  ],
  "S03": [
    "Imperial Purple",
    "#4D187F",
    "#9148D2",
    "#E8D8FF",
    "#F5EFFF",
    "#D9B4FF"
  ],
  "S04": [
    "Sunset Orange",
    "#AB3807",
    "#F88427",
    "#FFF0AA",
    "#FFF4E8",
    "#FFD084"
  ],
  "S05": [
    "Ocean Diamond",
    "#075875",
    "#00A2C4",
    "#C4F8FF",
    "#E9FBFF",
    "#75DFEF"
  ],
  "S06": [
    "Black Platinum",
    "#171923",
    "#454955",
    "#F7F8FC",
    "#EDEFF4",
    "#CAD1DD"
  ],
  "S07": [
    "Royal Pink",
    "#A01476",
    "#E34DB0",
    "#FFE1F5",
    "#FFF0FA",
    "#FFBCE9"
  ],
  "S08": [
    "Copper Bronze",
    "#60351E",
    "#AB7042",
    "#FCE0BB",
    "#F8EDE1",
    "#EEC08E"
  ],
  "S09": [
    "Electric Indigo",
    "#2B2673",
    "#5751C9",
    "#BDF2FC",
    "#EEF0FF",
    "#8AE5F5"
  ],
  "S10": [
    "Crimson Pearl",
    "#79191C",
    "#C83B39",
    "#FFF5E5",
    "#FFF5EE",
    "#FBC4B3"
  ]
}

THEMES.update({'S11': ['Eleven', '#543051', '#543051', '#FAF4D7', '#FAFAF5', '#CDAE69'], 'S12': ['Twelve', '#304655', '#304655', '#FAF4D7', '#FAFAF5', '#CDAE69'], 'S13': ['Thirteen', '#37502D', '#37502D', '#FAF4D7', '#FAFAF5', '#CDAE69'], 'S14': ['Fourteen', '#62391C', '#62391C', '#FAF4D7', '#FAFAF5', '#CDAE69'], 'S15': ['Fifteen', '#32346A', '#32346A', '#FAF4D7', '#FAFAF5', '#CDAE69'], 'S16': ['Sixteen', '#234746', '#234746', '#FAF4D7', '#FAFAF5', '#CDAE69'], 'S17': ['Seventeen', '#522B38', '#522B38', '#FAF4D7', '#FAFAF5', '#CDAE69']})

def theme_css(school_id):
    name,deep,bright,light,paper,edge=THEMES[school_id]
    root='html[data-toss-school-theme="'+school_id+'"]'
    nav=root+'[data-language] body :is(.navgroups,.subnav,.numbered-tabs,.ac-sub,.ac-subnav,.role-tabs,.auth-tabs,.icon-strip,.module-strip,.bottom,.employee-folder-tabs,.owner-five,.owner-roles,.owner-banner-action,.ad-class-filters)'
    css=f'''/* {name}: exclusive school palette */
{root} {{ --deep:{deep}; --green:{deep}; --gold:{edge}; --ink:{deep}; --paper:{paper}; --line:{edge}; background:{paper}; }}
@media screen {{
{root} body {{ background:{paper}!important; }}
{root}[data-language] body :is(.top,.compact-top,.hero,.hero.smallhero) {{ background:radial-gradient(ellipse at 95% 10%,{bright} 0,transparent 65%),linear-gradient(135deg,{deep},{deep})!important; border-color:{edge}!important; color:white!important; }}
{root}[data-language] body .hero.smallhero h1 {{ color:{light}!important; text-shadow:0 2px 2px #0008!important; }}
{root}[data-language] body .hero.smallhero .owner {{ background:#0003!important; border-color:{edge}!important; }}
{root}[data-language] body .hero.smallhero .owner :is(strong,small,p,h2,h3) {{ color:#fff!important; text-shadow:0 1px 3px #0008!important; }}
{root}[data-language] body .hero.smallhero .owner .avatar {{ background:{light}!important; color:{deep}!important; border-color:{edge}!important; }}
{root}[data-language] body .compact-top .actions button:not(.danger) {{ background:{deep}!important;color:white!important;border-color:{edge}!important; }}
{root}[data-language] body .compact-top .actions button.gold {{ background:{light}!important;color:{deep}!important; }}
{nav} button:not(.danger) {{ --face:{light}!important; --edge:{edge}!important; --glow:{bright}!important; background:linear-gradient(145deg,#fff,{light})!important; color:{deep}!important; border-color:{edge}!important; box-shadow:inset 0 1px 0 white,0 2px 0 {edge},0 4px 8px #0002!important; }}
{nav} button:is(.active,.selected,.primary):not(.danger) {{ background:{deep}!important; color:white!important; border-color:{edge}!important; box-shadow:0 2px 0 {edge},0 0 9px {bright}80!important; }}
{root}[data-language] body button.primary:not(.danger) {{ background:{deep}!important; color:white!important; border-color:{edge}!important; }}
{root}[data-language] body button.gold:not(.danger) {{ background:{light}!important; color:{deep}!important; border-color:{edge}!important; }}
{root}[data-language] body #root>.bottom {{ background:{paper}!important; border-color:{edge}!important; }}
{root}[data-language] body #root>.bottom button:not(.danger) {{ background:linear-gradient(145deg,#fff,{light})!important; color:{deep}!important; border-color:{edge}!important; }}
{root}[data-language] body #root>.bottom button:is(.active,.selected,.primary):not(.danger) {{ background:{deep}!important; color:white!important; }}
{root}[data-language] body :is(.panel,.ad-block,.banner:not(.filled)) {{ border-color:{edge}!important; }}
{root}[data-language] body button:focus-visible {{ outline-color:{deep}!important; }}
}}
'''
    return css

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
    if s.get('sharedDeployment') is True:
        # Only the approved existing TOSS deployment identity may span these isolated projects.
        assert s['id'] in {f'S{i:02}' for i in range(2,18)}
        assert s['projectId']==s['site']==m.slot_name(s['id']).lower()
        assert s['serviceAccount']=='school-deploy@toss-school-one.iam.gserviceaccount.com'
        assert s['identityProvider']=='projects/175725072379/locations/global/workloadIdentityPools/school-github/providers/github-main'
    else:
        assert s.get('sharedDeployment') in (None,False)
        assert re.fullmatch(r'[a-z][a-z0-9-]+@'+re.escape(s['projectId'])+r'\.iam\.gserviceaccount\.com',s['serviceAccount'])
    return s

def prepare(artifact,school,out):
    release=m.read(artifact/'hosting-public/release-version.json')
    assert eligible(school,release);s=validated(school)
    display_name = 'School ' + m.slot_name(s['id']).rsplit('-', 1)[-1].title()
    s = {**s, 'name': display_name, 'nameUr': display_name}
    theme=THEMES[s['id']]
    assert re.fullmatch(r'[a-f0-9]{40}',release['version'])
    assert release['version']==os.environ['MASTER_SHA']
    base=artifact/'hosting-public'; out.mkdir(parents=True,exist_ok=False)
    # Explicit allowlist: no master gallery, photo, backup, database export, or credentials.
    for f in base.iterdir():
        if f.is_file() and f.suffix in ('.js','.css','.html','.json','.svg','.webmanifest','.webp') and f.name not in ('icon.svg','advance-owner-onboarding.js','master-school-controls.js','school-release-history.json','release-update.json'):
            shutil.copyfile(f,out/f.name)
    # Use a neutral icon and blank school images until the school uploads its own.
    neutral='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="64" fill="#174d43"/><path fill="#f9db8e" d="M64 196 256 92l192 104-192 104zM136 271l120 65 120-65v75c-72 65-168 65-240 0z"/></svg>'
    neutral=neutral.replace('#174d43',theme[1]).replace('#f9db8e',theme[3])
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
    manifest.update(theme_color=theme[1],background_color=theme[4],name=s['name'],short_name=s['name'][:24],icons=[{'src':'/icon.svg','sizes':'any','type':'image/svg+xml','purpose':'any'}])
    m.write(out/'manifest.webmanifest',manifest)
    release={k:v for k,v in release.items() if k not in ('schools','schoolReleaseHistory','title','notesUr')}
    release.update(title='School software update',notesUr='اسکول سافٹ ویئر اپڈیٹ')
    release.update(edition='school',schoolId=s['id'],schoolName=s['name'],entitlements=s['entitlements'],theme=theme[0])
    m.write(out/'release-version.json',release)
    index=out/'index.html';html=index.read_text()
    approvals=Path('school-approved-features.json')
    if release.get('optionalFeatures') and not approvals.is_file():
        raise ValueError('School-specific feature approvals are required')
    approved=set(json.loads(approvals.read_text())) if approvals.is_file() else set()
    for feature in release.pop('optionalFeatures',[]):
        if feature in approved:
            assert re.fullmatch(r'[a-z][a-z0-9-]{0,59}',feature)
            folder=out/'paid-features'
            folder.mkdir(exist_ok=True)
            shutil.copyfile(base/'paid-features'/(feature+'.js'),folder/(feature+'.js'))
            html=html.replace('</body>',f'<script defer src="/paid-features/{feature}.js?v={release["version"]}"></script></body>')
    m.write(out/'release-version.json',release)
    # Master-only onboarding code and its UI must never be shipped to a school owner.
    html=re.sub(r'<script\s+src="/advance-owner-onboarding\.js(?:\?[^"]*)?"\s+defer></script>','',html)
    html=re.sub(r'<script\s+src="/master-school-controls\.js(?:\?[^"]*)?"\s+defer></script>', '',html)
    assert 'master-school-controls.js' not in html and not (out/'master-school-controls.js').exists()
    inbox=(HERE/'school-owner-inbox.js').read_text().replace('SCHOOL_OWNER_UID',json.dumps(s['ownerUid']))
    (out/'school-owner-inbox.js').write_text(inbox)
    html=html.replace('</body>', '<script src="/school-owner-inbox.js?v='+release['version']+'" defer></script></body>')
    assert 'advance-owner-onboarding.js' not in html
    assert not (out/'advance-owner-onboarding.js').exists()

    html,n=re.subn(r'<script type="application/json" id="advance-installed-release">.*?</script>','',html,flags=re.S);assert n==1
    html,n=re.subn(r'<html(?=\s|>)','<html data-toss-school-theme="'+s['id']+'"',html,count=1);assert n==1
    assert '</head>' in html
    html=html.replace('</head>', '<link rel="stylesheet" href="/school-theme.css?v='+release['version']+'"></head>',1)
    (out/'school-theme.css').write_text(theme_css(s['id']))
    index.write_text(m.embed_release(html,release))
    rules=(artifact/'hosting-public-reviewed.rules').read_text().replace(UID,s['ownerUid'])
    assert MASTER not in rules and UID not in rules
    (out.parent/'previous-customer.rules').write_text(rules)
    import runpy
    guarded=runpy.run_path(str(HERE/'school-control-rules.py'))['apply'](rules)
    (out.parent/'expected-customer.rules').write_text(guarded)
    hosting={'site':s['site'],'public':out.name,'ignore':['**/.*','**/node_modules/**'],'headers':[{'source':'**','headers':[{'key':'Cache-Control','value':'no-cache'},{'key':'X-Robots-Tag','value':'noindex'}]}]}
    import runpy
    runpy.run_path(str(Path(__file__).with_name('startup-brand.py')))['secure_hosting'](hosting)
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

