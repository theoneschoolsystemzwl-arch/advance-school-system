"""Isolate profile changes and diary permissions by account incarnation."""
import argparse
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('rules',type=Path);p.add_argument('output',type=Path);a=p.parse_args()
a.output.mkdir(parents=True,exist_ok=False)
s=a.source.read_text();r=a.rules.read_text()
def once(t,o,n):
 assert t.count(o)==1,(o[:120],t.count(o));return t.replace(o,n,1)
s=once(s,"const diary={sessionId:d.sessionId,sessionName:d.sessionName,start:d.start,end:d.end,school:d.school,classes,classIds:classes.map(c=>c.id)};",
"const diary={sessionId:d.sessionId,sessionName:d.sessionName,start:d.start,end:d.end,school:d.school,classes,classIds:classes.map(c=>c.id),...(identityKey===undefined?{}:{identityKey})};")
s=once(s,"const signature=JSON.stringify([source.id,source.school,source.classes,source.members]);",
"const signature=JSON.stringify([source.id,source.school,source.classes,source.members,Object.keys(source.members).map(id=>[id,familyProjectionKey(id)])]);")
s=once(s,"if(familyProjectionKey(id)!==undefined){const account=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',id))).data();if(!familyProjectionMatches(id,account))continue;}const classes=",
"const account=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',id))).data();if(!account||!familyProjectionMatches(id,account)||!['active','pending'].includes(account.status)){previous.delete(id);continue;}const identityKey=account.profile?.identityKey;const classes=")
s=once(s,"classes,classIds:classes.map(c=>c.id)};if(diaryCanonical(previous.get(id))",
"classes,classIds:classes.map(c=>c.id),...(identityKey===undefined?{}:{identityKey})};if(diaryCanonical(previous.get(id))")
s=once(s,"for(const [id,d] of previous){if(d.classes?.length)updates.push([id,{...d,classes:[],classIds:[]}] )}",
"for(const [id,d] of previous){if(d.classes?.length){const account=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',id))).data();if(account&&account.profile?.identityKey===d.identityKey)updates.push([id,{...d,classes:[],classIds:[]}]);}}")
s=once(s,"if(old?.classes?.length)await f.db.setDoc(ref,{...old,classes:[],classIds:[]});",
"if(old?.classes?.length){const a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',s.id))).data();if(a&&a.profile?.identityKey===old.identityKey)await f.db.setDoc(ref,{...old,classes:[],classIds:[]});}")
s=once(s,"const snaps=await f.db.getDocsFromServer(f.db.query(f.db.collection(db,familyEditCollection),f.db.where('status','==','pending')));\n for(const snap of snaps.docs){\n  const v=snap.data(),a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',snap.id))).data();let reason='';",
"""const snaps=await f.db.getDocsFromServer(f.db.query(f.db.collection(db,familyEditCollection),f.db.where('status','==','pending')));
 const candidates=snaps.docs.map(snap=>({snap,id:snap.id,key:undefined}));
 for(const id of Object.keys(window.AdvanceFamilyDashboardRecords(source))){
  const key=familyProjectionKey(id);if(!familyId(id)||!employeeIncarnation(key))continue;
  const a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',id))).data();
  if(!familyProjectionMatches(id,a))continue;
  const snap=await f.db.getDocFromServer(f.db.doc(db,familyEditCollection,id,'generations',key));
  if(snap.data()?.status==='pending')candidates.push({snap,id,key});
 }
 for(const {snap,id,key} of candidates){
  const v=snap.data(),a=(await f.db.getDocFromServer(f.db.doc(db,'advanceSparkAccounts',id))).data();let reason='';""")
s=once(s,"!familyProjectionMatches(snap.id,a))reason=", "!familyProjectionMatches(id,a)||a?.profile?.identityKey!==key)reason=")
s=once(s,"window.AdvanceFamilyApplyProfile(source,snap.id,v.expected,v.fields)","window.AdvanceFamilyApplyProfile(source,id,v.expected,v.fields)")
s=once(s,"const f=x.f.db,ref=familyRef(x,familyEditCollection,p.id),base=d?.editable;",
"""const f=x.f.db,account=(await f.getDocFromServer(f.doc(familyDb(x),'advanceSparkAccounts',p.id))).data(),key=account?.profile?.identityKey;
 if(!host.contains(h)||account?.uid!==x.auth.currentUser?.uid||account?.status!=='active'||(key!==undefined&&!employeeIncarnation(key)))return;
 const ref=key===undefined?familyRef(x,familyEditCollection,p.id):f.doc(familyDb(x),familyEditCollection,p.id,'generations',key),base=d?.editable;""")
r=once(r,"allow get: if familyManager() || activeMember(id);\n      allow list: if familyManager();\n      allow create, update: if familyManager() && id.matches('ST",
"allow get: if familyManager() || (activeMember(id) && (!exists(/databases/$(database)/documents/advanceDiaryFamilies/$(id)) || roleProjectionIdentity(id,resource.data)));\n      allow list: if familyManager();\n      allow create, update: if familyManager() && roleProjectionIdentity(id,request.resource.data) && id.matches('ST")
r=once(r,"['sessionId','sessionName','start','end','school','classes','classIds'])","['sessionId','sessionName','start','end','school','classes','classIds','identityKey'])")
r=once(r,"d.sessionId == sessionId && classId in d.classIds;","roleProjectionIdentity(id,d) && d.sessionId == sessionId && classId in d.classIds;")
start=r.index('    match /advanceFamilyProfileEdits/{id} {');end=r.index('    match /advanceRolePanels/{id} {',start)
old=r[start:end]
legacy=old.replace("familyManager() || familyMember(id)","familyManager() || (familyLegacyThread(id) && familyMember(id))").replace("allow create, update: if familyMember(id)","allow create, update: if familyLegacyThread(id) && familyMember(id)")
keyed=old.replace("match /advanceFamilyProfileEdits/{id}","match /advanceFamilyProfileEdits/{id}/generations/{generation}").replace("familyManager() || familyMember(id)","owner() || (familyCurrentThread(id,generation) && (familyManager() || familyMember(id)))").replace("allow list: if familyManager();","allow list: if false;").replace("allow create, update: if familyMember(id)","allow create, update: if familyCurrentThread(id,generation) && familyMember(id)").replace("advanceFamilyProfileEdits/$(id))","advanceFamilyProfileEdits/$(id)/generations/$(generation))").replace("allow update: if familyManager() &&","allow update: if familyManager() && familyCurrentThread(id,generation) &&")
r=r[:start]+legacy+keyed+r[end:]
(a.output/'role-accounts.js').write_text(s);(a.output/'firestore.rules').write_text(r)
