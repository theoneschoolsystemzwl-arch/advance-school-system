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
if s.count(old)!=1 or 'function safeConsume()' not in s:raise SystemExit('Exact separated visitor + pool rules required')
s=s.replace(old,new)
for old in ['allow create: if tossPermanentWriteGate() && (counterValid() && request.resource.data.next == 1);','allow update: if tossPermanentWriteGate() && (counterValid() && request.resource.data.next == resource.data.next + 1);']:
 if s.count(old)!=1:raise SystemExit('Unreviewed visitor counter rule')
 s=s.replace(old,old.replace('if tossPermanentWriteGate()', 'if !exists(tossPermanentStatePath()) && tossPermanentWriteGate()'))
q.write_text(s)
print('Staged TV/PV reuse tied to same-commit new UID/profile/login. Legacy counter writes blocked only after activation.')
