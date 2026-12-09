"""Stage the authenticated SDK wrapper in a COPY of an exact reviewed build.
Never enable rules or control state here. Complete writer & cache audit required.
"""
from pathlib import Path
import re,sys,json
if len(sys.argv)!=3:raise SystemExit('Usage: stage-epoch-ui.py copied-hosting-root project-id')
root=Path(sys.argv[1])
project=sys.argv[2]
valid={'advance-school-system-zwl-2026'}|{'toss-school-'+w for w in 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen'.split()}
if project not in valid:raise SystemExit('Invalid school')
p=root/'bootstrap.js';s=p.read_text()
if set(re.findall(r'["\']?projectId["\']?\s*:\s*["\']([^"\']+)["\']',s))!={project}:raise SystemExit('Project mismatch')
start="const [app,auth,db]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);"
end="await authentication.authStateReady();return {app,auth,db,authentication,ref:db.doc(db.getFirestore(instance),'advanceOwnerWorkspace',OWNER_UID)}"
if s.count(start)!=1 or s.count(end)!=1 or 'pinClientEpoch' in s:raise SystemExit('Unreviewed Firebase bootstrap shape')
s=s.replace(start,start.replace('[app,auth,db]','[app,auth,rawDb]'),1)
s=s.replace(end,"await authentication.authStateReady();const {pinClientEpoch}=await import('/owner-permanent-delete-client-epoch.mjs?v=atomic-1');const db=await pinClientEpoch(rawDb,auth,instance,config.projectId);return {app,auth,db,authentication,ref:db.doc(db.getFirestore(instance),'advanceOwnerWorkspace',OWNER_UID)}",1)
# A previously exported encrypted school snapshot is another resurrection
# path. Reject pre-epoch or older-epoch restores after the first migration.
scope="function backupScope(){backupOwner();return {projectId:config.projectId,ownerUid:OWNER_UID}}"
restore="if(!candidate||candidate.projectId!==config.projectId||candidate.ownerUid!==OWNER_UID)throw Error('Backup belongs to a different school.');"
if s.count(scope)!=1 or s.count(restore)!=1:raise SystemExit('Unreviewed backup restore path')
s=s.replace(scope,"function backupScope(){const f=backupOwner();return {projectId:config.projectId,ownerUid:OWNER_UID,tossDataEpoch:f.db.tossPinnedEpoch}}",1)
s=s.replace(restore,restore+"\n if((candidate.tossDataEpoch??null)!==(cloud.db.tossPinnedEpoch??null))throw Error('Backup predates a school data generation change. Automatic restore refused; no data changed.');",1)
p.write_text(s)
(root/'owner-permanent-delete-client-epoch.mjs').write_text(Path(__file__).with_name('client-epoch.mjs').read_text())
print('Staged immutable boot epoch facade for '+project+'; no deployed change.')
