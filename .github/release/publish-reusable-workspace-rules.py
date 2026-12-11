"""Publish reviewed new save-manifest compatibility only; no database data operations."""
from pathlib import Path
import json,os,urllib.request,runpy
base='https://firebaserules.googleapis.com/v1/'
parent='projects/advance-school-system-zwl-2026'
release=parent+'/releases/cloud.firestore'
def call(path,method='GET',body=None):
    req=urllib.request.Request(base+path,method=method,headers={'Authorization':'Bearer '+os.environ['ACCESS_TOKEN'],'Content-Type':'application/json'},data=None if body is None else json.dumps(body).encode())
    with urllib.request.urlopen(req,timeout=40) as r:return json.load(r)
old=call(release)
live=call(old['rulesetName'])['source']['files']
assert len(live)==1,'Unexpected rules files; no update'
expected=Path('/tmp/previous-teacher.rules').read_text().strip()
desired=Path('/tmp/expected-teacher.rules').read_text().strip()
# A Master-only universal UID release may transition only from the exact reviewed
# predecessor, not from any permissive or unrecognized rule configuration.
universal_prior=Path('/tmp/expected-teacher.rules.pre-universal')
if universal_prior.exists():
    prior=universal_prior.read_text().strip()
    existing=live[0]['content'].strip()
    assert prior!=desired, 'UID rules did not change'
    assert existing in (prior,desired), 'Live rules differ from exact reviewed UID predecessor; no update'
    if existing!=desired:
        new=call(parent+'/rulesets','POST',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})
        assert call(release)['rulesetName']==old['rulesetName'],'Concurrent rules change; no update'
        result=call(release+'?updateMask=rulesetName','PATCH',{'release':{'name':release,'rulesetName':new['name']}})
        assert result['rulesetName']==new['name']
    assert call(call(release)['rulesetName'])['source']['files'][0]['content'].strip()==desired
    print('Verified Master UID rule transition; existing school records untouched')
    raise SystemExit(0)
pre_pay=Path('/tmp/pre-pay.rules').read_text().strip()
directory=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['directory_baseline'](pre_pay).strip()
legacy=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['old_page_baseline'](pre_pay).strip()
motion_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['motion_baseline'](pre_pay).strip()
height_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['height_baseline'](pre_pay).strip()
height_140_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['height_140_baseline'](pre_pay).strip()
theme_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['branding_theme_baseline'](pre_pay).strip()
design_prior=runpy.run_path(str(Path(__file__).with_name('advance-public-school-rules.py')))['branding_design_baseline'](pre_pay).strip()
previous_pay=desired[:desired.index('    // Private teacher agreement attachments')]+desired[desired.index('    // Confidential payroll:'):]
luxe_prior=desired.replace('premium|luxe):','premium):')
assert luxe_prior!=desired
if live[0]['content'].strip()==desired:
    print('Rules already current')
else:
    candidates=(Path('/tmp/pre-role-activities.rules').read_text().strip(),Path('/tmp/pre-role-panels.rules').read_text().strip(),Path('/tmp/pre-student-diary.rules').read_text().strip(),Path('/tmp/pre-class-edit.rules').read_text().strip(),Path('/tmp/pre-class-scope.rules').read_text().strip(),expected,pre_pay,Path('/tmp/pre-annual.rules').read_text().strip(),Path('/tmp/pre-completion.rules').read_text().strip(),Path('/tmp/pre-staff-pay.rules').read_text().strip(),Path('/tmp/pre-full-owner.rules').read_text().strip(),previous_pay.strip(),Path('/tmp/public-school-baseline.rules').read_text().strip(),directory,legacy,motion_prior,height_prior,height_140_prior,theme_prior,design_prior,luxe_prior)
    candidates+=tuple(s.replace('premium|luxe):','premium):') for s in candidates)
    # Exact prior production baseline before owner-only assessments were extended to other employee roles.
    start=desired.index('    match /advanceSalaryAssessments/');end=desired.index('    // Prospective daily payroll policy',start)
    candidates+=(desired[:start]+desired[start:end].replace("employeeId.matches('O1|[ATE][1-9][0-9]{0,8}')","employeeId.matches('T[1-9][0-9]{0,8}')")+desired[end:],)
    # Accept only an exact previous full-owner class baseline, not arbitrary rules.
    role_migration=runpy.run_path(str(Path(__file__).with_name('advance-full-owner-classes-rules.py')))
    pre_modes=Path('/tmp/pre-class-permission-modes.rules').read_text().strip()
    candidates+=(pre_modes,role_migration['prior'](pre_modes).strip(),)
    candidates+=(Path('/tmp/pre-teacher-punch.rules').read_text().strip(),Path('/tmp/pre-teacher-basic-profile.rules').read_text().strip(),Path('/tmp/pre-family-login.rules').read_text().strip(),Path('/tmp/pre-family-dashboard.rules').read_text().strip(),)
    # Exact predecessor after canonical family login but before basic profile rules.
    profile_start=desired.index('    // Teacher self-service profile changes')
    profile_end=desired.index('    match /advanceRolePanels/{id} {',profile_start)
    candidates+=(desired[:profile_start]+desired[profile_end:],)
    candidates+=(Path('/tmp/pre-owner-pay-family.rules').read_text().strip(),)
    candidates+=(Path('/tmp/pre-applicant-portal.rules').read_text().strip(),)
    candidates+=(Path('/tmp/pre-self-applicant-portal.rules').read_text().strip(),Path('/tmp/pre-numbered-visitor.rules').read_text().strip(),Path('/tmp/pre-simple-visitor.rules').read_text().strip(),Path('/tmp/pre-separated-visitor.rules').read_text().strip(),)
    assert live[0]['content'].strip() in candidates,'Live rules differ from exact reviewed baseline; no update'
    # The rules API compiles before the release can be changed.
    new=call(parent+'/rulesets','POST',{'source':{'files':[{'name':'firestore.rules','content':desired}]}})
    assert call(release)['rulesetName']==old['rulesetName'],'Concurrent rules change; no update'
    result=call(release+'?updateMask=rulesetName','PATCH',{'release':{'name':release,'rulesetName':new['name']}})
    assert result['rulesetName']==new['name']
    assert call(release)['rulesetName']==new['name']
assert call(call(release)['rulesetName'])['source']['files'][0]['content'].strip()==desired
print('Verified reusable chunk rules; existing student records untouched')

