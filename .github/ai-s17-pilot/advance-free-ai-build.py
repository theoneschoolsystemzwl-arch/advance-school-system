from pathlib import Path
import sys
root=Path(sys.argv[1]);here=Path(__file__).resolve().parent
def edit(file, pairs):
 p=root/file;s=p.read_text()
 for a,b in pairs:
  assert s.count(a)==1,(file,a[:120],s.count(a))
  s=s.replace(a,b,1)
 p.write_text(s)
edit('app.js', [("+'</div></div>'+'':banner(true)", "+'</div>'+(advanceSchoolOwnerAuthority()&&BOOT.cloud?'<button type=\"button\" class=\"toss-ai-tab\" data-toss-ai-open>✨ AI <small>FREE</small></button>':'')+'</div>'+'':banner(true)")])
edit('academic.js', [('const prevPage=page;', (here/'advance-free-ai.js').read_text()+'\nconst prevPage=page;'), ("return {profile:{displayName:auth?.name||'School Management'},schoolName:", "const aiImport=tossAIImport?.sessionId===x.id?tossAIImport:null;tossAIImport=null;\n return {aiImport,profile:{displayName:auth?.name||'School Management'},schoolName:")])
edit('advance-syllabus.js',[
 ("const [selectedClass, setSelectedClass] = useState(classes[0] || '');","const aiDraft=session.aiImport;\n  const [aiImported,setAIImported]=useState(false);\n  const [selectedClass, setSelectedClass] = useState(classes.includes(aiDraft?.className)?aiDraft.className:classes[0] || '');"),
 ("useState(terms[0]?.id || 'term1');","useState(terms.some(t=>t.id===aiDraft?.term)?aiDraft.term:terms[0]?.id || 'term1');"),
 ("const [selectedBook, setSelectedBook] = useState('');","const [selectedBook, setSelectedBook] = useState(aiDraft?.subject||'');"),
 ("const autoDistributeSelectedBook = () => {","const autoDistributeSelectedBook = (suppliedPlan) => {"),
 ("const plan = normalizeBookChapterPlan(selectedBook);\n    if (!plan.chapters.length)", "const plan = Array.isArray(suppliedPlan?.chapters)?suppliedPlan:normalizeBookChapterPlan(selectedBook);\n    if (!plan.chapters.length)"),
 ("  const clearSelectedBookAutoPlan = () => {", """  const importTossAI = () => {
    if(!session.canEdit()||!aiDraft||aiImported||selectedClass!==aiDraft.className||selectedBook!==aiDraft.subject)return;
    if(!terms.some(t=>t.id===aiDraft.term)||!subjects.includes(aiDraft.subject))return setMessage('AI selection is not available.');
    if(!calendarBoxPlan.some(b=>b.type==='study'&&b.termId===aiDraft.term))return setMessage('No study dates in this term.');
    const existing=normalizeBookChapterPlan(selectedBook).chapters;
    if(existing.length||Object.values(monthlyPlans).some(p=>p?.[selectedBook]?.some(e=>e&&entryHasContent(e)))){
      if(!window.confirm('Import will replace this term’s chapter list and recalculate all monthly boxes for this book. Other books remain unchanged. Continue?'))return;
    }
    const chapters=[...existing.filter(c=>c.termId!==aiDraft.term),...aiDraft.chapters.map((c,i)=>({id:'ai-'+Date.now()+'-'+i,termId:aiDraft.term,name:c.name,lessonPageFrom:c.lessonPageFrom,lessonPageTo:c.lessonPageTo,exercisePageFrom:'',exercisePageTo:'',exerciseTitle:'Exercise',questions:[],notes:''}))].sort((a,b)=>terms.findIndex(t=>t.id===a.termId)-terms.findIndex(t=>t.id===b.termId)).map((c,i)=>({...c,number:i+1}));
    if(chapters.length>200)return setMessage('Too many chapters. Reduce the import.');
    if(chapters.some(c=>!calendarBoxPlan.some(b=>b.type==='study'&&b.termId===c.termId)))return setMessage('A chapter is assigned to a term with no study dates.');
    autoDistributeSelectedBook({totalChapters:chapters.length,chapters});
    setAIImported(true);
  };
  const clearSelectedBookAutoPlan = () => {"""),
 ("    h(\n      'section',\n      { className: 'panel syllabus-v11-flow-panel' },", """    aiDraft&&!aiImported?h('section',{className:'panel'},h('strong',null,'✨ TOSS AI — '+aiDraft.className+' / '+aiDraft.subject),h('p',null,aiDraft.chapters.length+' reviewed topics. Import and review the calendar-linked syllabus, then press its regular Save button.'),h('button',{type:'button',className:'primary',disabled:!session.canEdit()||selectedClass!==aiDraft.className||selectedBook!==aiDraft.subject,onClick:importTossAI},'Import & Auto Divide')):null,
    h(
      'section',
      { className: 'panel syllabus-v11-flow-panel' },""")
])
with (root/'compact.css').open('a') as f:f.write('''
.toss-ai-tab{width:100%;min-height:36px;margin:5px 0 0;border:1px solid #e1c56c;border-radius:9px;background:linear-gradient(110deg,#1c3978,#215f8a);color:white!important;font-weight:900;letter-spacing:.05em}.toss-ai-tab small{color:#c5ffcb;font-size:11px}
.toss-ai,.toss-ai [data-ai-fees],.toss-ai [data-ai-books]{display:grid;gap:8px;min-width:0}.toss-ai [hidden]{display:none!important}.toss-ai label{display:grid;gap:3px}.toss-ai input,.toss-ai select,.toss-ai textarea{box-sizing:border-box;width:100%;min-width:0}.toss-ai-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}.toss-ai button{min-height:42px}.toss-ai [data-ai-status]{font-size:13px;overflow-wrap:anywhere}
''')
