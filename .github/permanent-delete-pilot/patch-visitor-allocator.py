"""Stage visitor TV/PV consumption with same-commit fresh UID-binding.
Only exact separated visitor rules; no live deployment.
"""
from pathlib import Path
import sys
if len(sys.argv)!=3:raise SystemExit('Usage: patch-visitor-allocator.py candidate.rules output.rules')
p,q=map(Path,sys.argv[1:])
if p.resolve()==q.resolve():raise SystemExit('Separate output required')
s=p.read_text()
old="""    function avNumberValid(d,id) {
      let kind=d.job ? 'Teacher' : 'Parent';
      let path=avC(kind);
      return d.job != d.admission &&
        getAfter(path).data.issuedId == id &&
        getAfter(path).data.next == (exists(path) ? get(path).data.next + 1 : 1);
    }"""
new="""    function avSerialPath(prefix) {
      return /databases/$(database)/documents/advancePermanentDeleteSerials/$(prefix);
    }
    function avNumberValid(d,id) {
      let kind=d.job ? 'Teacher' : 'Parent';
      let path=avC(kind);
      let prefix=d.job ? 'TV' : 'PV';
      let pool=avSerialPath(prefix);
      return d.job != d.admission &&
        ((!exists(tossPermanentStatePath()) && getAfter(path).data.issuedId == id &&
          getAfter(path).data.next == (exists(path) ? get(path).data.next + 1 : 1)) ||
         (exists(tossPermanentStatePath()) && getAfter(pool).data.lastIssuedAt == request.time &&
          getAfter(pool).data.epoch == get(tossPermanentStatePath()).data.epoch &&
          id == (d.job ? 'tv' : 'pv') + string(getAfter(pool).data.lastIssued)));
    }
    match /advancePermanentDeleteSerials/{prefix} {
      function visitorPoolActor() {
        return prefix in ['TV','PV'] && avPasswordAuth() &&
          exists(tossPermanentStatePath()) &&
          get(tossPermanentStatePath()).data.migrationReady == true &&
          !exists(avU(request.auth.uid));
      }
      function visitorPoolConsume() {
        let before=resource.data;
        let after=request.resource.data;
        let n=after.lastIssued;
        let id=(prefix == 'TV' ? 'tv' : 'pv') + string(n);
        let profile=getAfter(avP(id)).data;
        return after.keys().hasOnly(['projectId','next','released','epoch','lastIssued','lastIssuedAt']) &&
          after.keys().hasAll(['projectId','next','released','epoch','lastIssued','lastIssuedAt']) &&
          after.projectId == before.projectId &&
          after.projectId == get(tossPermanentStatePath()).data.projectId &&
          after.epoch == get(tossPermanentStatePath()).data.epoch &&
          after.lastIssuedAt == request.time && n is int && n >= 1 && n <= 999999999 &&
          after.next is int && after.released is list &&
          ((before.released.size() == 0 && n == before.next &&
            after.next == before.next + 1 && after.released.size() == 0) ||
           (n in before.released && after.next == before.next &&
            after.released == before.released.removeAll([n]))) &&
          !exists(avP(id)) && profile.uid == request.auth.uid &&
          profile.alias == request.auth.token.email &&
          profile.job == (prefix == 'TV') && profile.admission == (prefix == 'PV') &&
          getAfter(avU(request.auth.uid)).data.id == id &&
          getAfter(avR(id)).data.alias == request.auth.token.email;
      }
      allow get: if visitorPoolActor();
      allow update: if visitorPoolActor() && tossPermanentWriteGate() && visitorPoolConsume();
      allow list, create, delete: if false;
    }"""
if 'function safeConsume()' not in s:raise SystemExit('Exact pool rules required')
if s.count(old)==1:
 s=s.replace(old,new)
 for old in ['allow create: if tossPermanentWriteGate() && (counterValid() && request.resource.data.next == 1);','allow update: if tossPermanentWriteGate() && (counterValid() && request.resource.data.next == resource.data.next + 1);']:
  if s.count(old)!=1:raise SystemExit('Unreviewed visitor counter rule')
  s=s.replace(old,old.replace('if tossPermanentWriteGate()', 'if !exists(tossPermanentStatePath()) && tossPermanentWriteGate()'))
else:
 # Older School 17 uses name-based visitor IDs and no serial counters.
 # Only add the numeric admission condition when active; old account logins
 # and profile validation stay unchanged.
 if 'function avNumberValid(' in s or 'match /advanceVisitorCounters/' in s:raise SystemExit('Unreviewed visitor rule variant')
 alias="function avAliasValid(alias,id) { return alias is string && alias.matches('visitor-'+id+'-[a-f0-9]{16}@[a-z0-9-]+[.]firebaseapp[.]com'); }"
 if s.count(alias)!=1:raise SystemExit('Unreviewed legacy alias rule')
 s=s.replace(alias, "function avAliasValid(alias,id) { return alias is string && (alias.matches('visitor-'+id+'-[a-f0-9]{16}@[a-z0-9-]+[.]firebaseapp[.]com') || (id.matches('(tv|pv)[1-9][0-9]*') && alias.matches('visitor-account-[a-f0-9]{16}@[a-z0-9-]+[.]firebaseapp[.]com'))); }")
 head="    match /advanceVisitorLogins/{id} {"
 if s.count(head)!=1:raise SystemExit('Unreviewed visitor root')
 legacy_number="    function avSerialPath(prefix) {\n      return /databases/$(database)/documents/advancePermanentDeleteSerials/$(prefix);\n    }\n    function avNumberValid(d,id) {\n      let prefix=d.job ? 'TV' : 'PV';\n      let pool=avSerialPath(prefix);\n      return !exists(tossPermanentStatePath()) ||\n        (d.job != d.admission && getAfter(pool).data.lastIssuedAt == request.time &&\n          getAfter(pool).data.epoch == get(tossPermanentStatePath()).data.epoch &&\n          id == (d.job ? 'tv' : 'pv') + string(getAfter(pool).data.lastIssued));\n    }\n"
 s=s.replace(head,legacy_number+new[new.index("    match /advancePermanentDeleteSerials/{prefix} {"):]+ "\n"+head)
 import re
 block=s.index('match /advanceVisitorProfiles/{id} {')
 end=s.index('match /applications/{kind}',block)
 section=s[block:end]
 creates=list(re.finditer(r'allow\s+create\s*:\s*if\s+([^;]+);',section))
 if len(creates)!=1:raise SystemExit('Unreviewed legacy visitor creation rule count')
 clause=creates[0].group(1)
 required=['tossPermanentWriteGate()', 'avPasswordAuth()', 'avProfileValid(request.resource.data,id)', 'request.auth.uid', 'request.auth.token.email', 'request.resource.data.resetRequired == false', 'request.resource.data.createdAt == request.time', 'avLinks(request.resource.data,id)']
 compact=re.sub(r'\s+','',clause)
 if any(re.sub(r'\s+','',x) not in compact for x in required):raise SystemExit('Unreviewed legacy visitor creation rule guards')
 i=block+creates[0].start(1);j=block+creates[0].end(1)
 s=s[:i]+'('+clause+') && avNumberValid(request.resource.data,id)'+s[j:]
q.write_text(s)
print('Staged TV/PV reuse tied to same-commit new UID/profile/login. Legacy counter writes blocked only after activation.')
