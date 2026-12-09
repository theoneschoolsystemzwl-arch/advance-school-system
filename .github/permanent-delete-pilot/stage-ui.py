"""Explicitly stage the disabled Owner panel in a COPY of S17 reviewed hosting.
Does not deploy, change IAM, or enable the backend.
"""
from pathlib import Path
import json, sys, shutil
root=Path(sys.argv[1])
meta=json.loads((root/'release-version.json').read_text())
assert meta['schoolId']=='S17', 'School 17 only'
app=root/'app.js'
boot=root/'bootstrap.js'
a=app.read_text()
b=boot.read_text()
anchor="(advanceSchoolOwnerAuthority()&&window.AdvancePermanentSessionPanel?window.AdvancePermanentSessionPanel():'')"
assert a.count(anchor)==1
assert b.count("const advanceStartupScripts=[")==1
a=a.replace(anchor,anchor+"+(owner()&&window.AdvancePermanentUserPanel?window.AdvancePermanentUserPanel():'')")
b=b.replace("const advanceStartupScripts=[","const advanceStartupScripts=['/owner-permanent-delete-pilot.js?v=s17-disabled-pilot-1',")
# Script is evaluated after imports are loaded; owner() is invoked by render only.
# Insert after the normal startup list instead of before app.js.
b=b.replace("const advanceStartupScripts=['/owner-permanent-delete-pilot.js?v=s17-disabled-pilot-1',","const advanceStartupScripts=[")
line=next(x for x in b.splitlines() if x.startswith('const advanceStartupScripts=['))
assert line.endswith('];')
b=b.replace(line,line[:-2]+",'/owner-permanent-delete-pilot.js?v=s17-disabled-pilot-1'];")
app.write_text(a)
boot.write_text(b)
shutil.copyfile(Path(__file__).with_name('owner-panel.js'),root/'owner-permanent-delete-pilot.js')
print('S17 disabled pilot UI staged; no deployment.')
