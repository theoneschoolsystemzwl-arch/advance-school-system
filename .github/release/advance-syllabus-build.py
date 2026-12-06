from pathlib import Path
import shutil,sys
root=Path(sys.argv[1] if len(sys.argv)>1 else '.')
source=Path(__file__).resolve().parent
p=root/'academic.js';s=p.read_text()
def rep(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b,1)
# Apply to fully staged Exam, which already includes question paper tabs.
rep("'class-result','friday-paper','exam-paper'].includes(value)","'class-result','friday-paper','exam-paper','syllabus'].includes(value)")
rep("['exam-paper','Exam Paper']].map", "['exam-paper','Exam Paper'],['syllabus','Syllabus Generator']].map")
rep("if(advanceExamStage===0)return out+'</section>';", "if(advanceExamStage===0)return out+'</section>';\n if(advanceExamMode==='syllabus')return out+advanceSyllabusPage(x)+'</section>';")
rep('const prevPage=page;', (source/'advance-syllabus-adapter.js').read_text()+'\nconst prevPage=page;')
p.write_text(s)
for f in ('advance-syllabus.js','advance-syllabus-runtime.js','advance-syllabus.css'):
 shutil.copyfile(source/f,root/f)

# Keep the eight examination modes on one desktop row; mobile retains four per row.
with (root/"compact.css").open("a") as css:
 css.write("\n@media(min-width:680px){html body #root .advance-exam .advance-exam-modes{grid-template-columns:repeat(8,minmax(0,1fr))!important}}\n")

# Install scoped syllabus saves in the already-staged cloud bootstrap.
p=root/'bootstrap.js';s=p.read_text()
rep('async function saveCloud(snapshot){',(source/'advance-syllabus-save.js').read_text()+'''
async function saveCloud(snapshot){
 const local=snapshot;
 if(syllabusLocalBaseline!==null&&syllabusLocalBaseline!==lastSaved){
  snapshot=JSON.stringify(syllabusThreeWay(JSON.parse(syllabusLocalBaseline),JSON.parse(local),JSON.parse(lastSaved)));
 }
 const f=cloud;
 if(!f||!f.authentication.currentUser||(mode==='owner'&&f.authentication.currentUser.uid!==OWNER_UID)||!['owner','admin'].includes(mode))throw Error('Workspace session expired');
 if(snapshot!==lastSaved)await publishWorkspaceSnapshot(f,snapshot,rev);
 if(syllabusLocalBaseline!==null)syllabusLocalBaseline=local;
}
async function publishWorkspaceSnapshot(f,snapshot,expected){''')
rep(""" const f=cloud;
 if(!f||!f.authentication.currentUser||(mode==='owner'&&f.authentication.currentUser.uid!==OWNER_UID)||!['owner','admin'].includes(mode))throw Error('Workspace session expired');
 if(snapshot===lastSaved)return;
 const expected=rev,db=database(f);let payload,nextChunks=new Map();"""," const db=database(f);let payload,nextChunks=new Map();")
rep('function persist(snapshot){if(backupRestoreLock)', 'function persist(snapshot){if(syllabusSaveInFlight)throw Error(\'Syllabus save in progress; retry workspace save after it completes.\');if(backupRestoreLock)')
rep('shouldQueueCloudSave(snapshot,lastSaved,queuedSnapshot,pending,failed)','shouldQueueCloudSave(snapshot,syllabusLocalBaseline??lastSaved,queuedSnapshot,pending,failed)')
rep('adminProfile,persist,flush,cloud:','adminProfile,persist,flush,saveSyllabusChange,syllabusCalendarSignature,cloud:')
p.write_text(s)

import subprocess
subprocess.run(["node","--check",str(p)],check=True)
