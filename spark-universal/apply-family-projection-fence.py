"""Prevent a keyed new family from publishing data to a stale public-number login."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
assert not a.output.exists()
s=a.source.read_text()
def once(old,new):
 global s
 assert s.count(old)==1,('Reviewed anchor changed',old[:100],s.count(old))
 s=s.replace(old,new,1)
once("function canonicalResetIdentity(id){", """function familyProjectionKey(id){
 const registry=S.academic?.familyRegistry;
 const student=/^ST[1-9][0-9]{0,8}$/.test(id)?registry?.students?.[id]:null;
 if(student?.identityKey!==undefined)return student.identityKey;
 const account=familyId(id)?id:/^AC[1-9][0-9]{0,8}-[FM]$/.test(id)?id.slice(0,-2):/^ST[1-9][0-9]{0,8}$/.test(id)?registry?.students?.[id]?.account:null;
 return account?registry?.parents?.[account]?.identityKey:undefined;
}
function familyProjectionMatches(id,a){
 const key=familyProjectionKey(id);
 if(key===undefined)return true; // Preserve existing unkeyed legacy families.
 return familyId(id)&&employeeIncarnation(key)&&a?.role==='Parent'&&a?.profile?.identityKey===key;
}
function canonicalResetIdentity(id){""")
once("if(a?.role!=='Parent'||!['active','pending'].includes(a.status))continue;",
     "if(a?.role!=='Parent'||!['active','pending'].includes(a.status)||!familyProjectionMatches(id,a))continue;")
once("if(a?.uid!==v.uid||a?.status!=='active'||a?.role!=='Parent')reason=",
     "if(a?.uid!==v.uid||a?.status!=='active'||a?.role!=='Parent'||!familyProjectionMatches(snap.id,a))reason=")
once("!['Teacher','Parent','Student'].includes(a.role))continue;",
     "!['Teacher','Parent','Student'].includes(a.role)||!familyProjectionMatches(id,a))continue;")
once("for(const [id,ids] of Object.entries(source.members)){const classes=",
     "for(const [id,ids] of Object.entries(source.members)){if(familyProjectionKey(id)!==undefined){const account=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',id))).data();if(!familyProjectionMatches(id,account))continue;}const classes=")
a.output.write_text(s)
