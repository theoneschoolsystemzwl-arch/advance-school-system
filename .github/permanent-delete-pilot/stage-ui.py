"""Stage the disabled Owner panel in a COPY of a reviewed TOSS Hosting build.
Explicit project scope and release metadata/config consistency required.
No deploy, IAM modification, or live deletion.
"""
from pathlib import Path
import json, sys, re
root=Path(sys.argv[1])
target=sys.argv[2] if len(sys.argv)>2 else 'S17'
queue='--preview-queue' in sys.argv[3:]
words='one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen'.split()
projects={'MASTER':'advance-school-system-zwl-2026',**{f'S{i+1:02d}':'toss-school-'+w for i,w in enumerate(words)}}
if target not in projects: raise SystemExit('Unknown TOSS school')
project=projects[target]
meta=json.loads((root/'release-version.json').read_text())
if meta.get('schoolId')!=target: raise SystemExit('Release metadata school mismatch')
app=root/'app.js'
boot=root/'bootstrap.js'
a=app.read_text()
b=boot.read_text()
config=re.findall(r'["\']?projectId["\']?\s*:\s*["\']([^"\']+)["\']',b)
if set(config)!={project}: raise SystemExit('Firebase project configuration mismatch: no changes')
anchor="(advanceSchoolOwnerAuthority()&&window.AdvancePermanentSessionPanel?window.AdvancePermanentSessionPanel():'')"
if a.count(anchor)!=1 or b.count("const advanceStartupScripts=[")!=1 or 'AdvancePermanentUserPanel' in a: raise SystemExit('Unexpected build shape; no changes')
a=a.replace(anchor,anchor+"+(owner()&&window.AdvancePermanentUserPanel?window.AdvancePermanentUserPanel():'')")
line=next(x for x in b.splitlines() if x.startswith('const advanceStartupScripts=['))
if not line.endswith('];'): raise SystemExit('Unexpected startup script list')
b=b.replace(line,line[:-2]+(",'/owner-permanent-delete-queue.js?v=preview-"+target.lower()+"-1'" if queue else '')+",'/owner-permanent-delete-pilot.js?v=disabled-pilot-"+target.lower()+"-4'];")
panel=Path(__file__).with_name('owner-panel.js').read_text().replace('__TOSS_BOUND_PROJECT__',project).replace('__TOSS_BOUND_SCHOOL__',target)
app.write_text(a)
boot.write_text(b)
(root/'owner-permanent-delete-pilot.js').write_text(panel)
if queue:
    (root/'owner-permanent-delete-queue.js').write_text(Path(__file__).with_name('queue-client.js').read_text().replace('__TOSS_BOUND_PROJECT__',project))
print(target+': disabled pilot UI staged; no deployment.')
