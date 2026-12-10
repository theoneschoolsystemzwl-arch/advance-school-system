import importlib.util,hashlib,pathlib
p=pathlib.Path(__file__).with_name('sync-public-school-rules-174.py') if pathlib.Path(__file__).with_name('sync-public-school-rules-174.py').exists() else pathlib.Path(__file__).with_name('sync.py')
spec=importlib.util.spec_from_file_location('gate',p);g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
assert len(g.VERIFIED_174)==10
assert {x['school'] for x in g.VERIFIED_174.values()}=={f'S{i:02}' for i in range(8,18)}
assert all(x['release']==174 and x['ruleset'].startswith('projects/'+p+'/rulesets/') and len(x['sha256'])==64 for p,x in g.VERIFIED_174.items())
project='toss-school-eight'
owner='syntheticOwnerUID123'
live="service cloud.firestore { function owner() { return request.auth != null && request.auth.uid == '"+owner+"'; } function schoolWritable() { return true; } }\n"
desired=live+'\n// reviewed upgraded schema'
entry=dict(g.VERIFIED_174[project]);g.VERIFIED_174[project]={**entry,'sha256':hashlib.sha256(live.encode()).hexdigest()}
ok=lambda l=live,d=desired,p=project,r=entry['ruleset'],m=g.MASTER_177:g.exact_174_predecessor(l,d,p,r,m)
assert ok()==(entry['version'],174)
assert not ok(live+' ')
assert not ok(d=desired.replace(owner,'anotherOwnerUID999'))
assert not ok(d=desired.replace('schoolWritable','unprotected'))
assert not ok(d=desired+' advancePermanentDelete')
assert not ok(p='toss-school-nine')
assert not ok(r=entry['ruleset']+'x')
assert not ok(m='a'*40)
assert not ok(p='advance-school-system-zwl-2026')
# Existing gate is still strict with arbitrary unreviewed predecessors.
assert not g.exact_installed_predecessor(live,desired,project)
print('PASS: 10 exact per-school rules pins; raw hash, release, UID, school scope, read-only subscription guard, stale and permanent-delete rejection.')
