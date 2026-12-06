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
