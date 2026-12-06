"""Only add the exact reviewed directory block to the existing isolated school rules."""
import json,os,runpy,sys,urllib.request
from pathlib import Path
p=os.environ['PROJECT']
assert __import__('re').fullmatch(r'toss-school-(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)',p)
desired=Path(sys.argv[1]).read_text()
baseline=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['baseline'](desired)
directory=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['directory_baseline'](desired)
legacy=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['old_page_baseline'](desired)
motion_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['motion_baseline'](desired)
height_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['height_baseline'](desired)
height_140_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['height_140_baseline'](desired)
theme_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['branding_theme_baseline'](desired)
design_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['branding_design_baseline'](desired)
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
    assert live in (baseline.strip(),directory.strip(),legacy.strip(),motion_prior.strip(),height_prior.strip(),height_140_prior.strip(),theme_prior.strip(),design_prior.strip()),'Unexpected school rules; no change'
    new=req('projects/'+p+'/rulesets','POST',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})['name']
    assert current()[0]==old,'Concurrent school rules update; no change'
    req(release+'?updateMask=rulesetName','PATCH',{'release':{'name':release,'rulesetName':new}})
assert current()[1]==desired.strip()
print(p,'exact public directory rules verified (no workspace changes)')
