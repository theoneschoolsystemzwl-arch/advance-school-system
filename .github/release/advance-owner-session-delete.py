"""Remove the date restriction only for the explicitly confirmed Owner delete."""
from pathlib import Path
import sys
p=Path(sys.argv[1])
s=p.read_text()
def replace(old,new):
    global s
    assert s.count(old)==1,(old[:100],s.count(old))
    s=s.replace(old,new,1)
replace("if(p.targets.some(s=>wizardSessionProtected(s)))throw Error('Active session cannot be deleted before its end date.');","")
replace("Type DELETE to confirm.","Create a backup first if needed. Type DELETE to confirm.")
# Make direct, individually selected deletion available in the session manager.
# Existing owner-only handler retains cloud save, typed confirmation and shared-record protection.
a=s.index('function wizardManagerPage(')
b=s.index('const cards=all.map',a)
end=s.index(".join('');",b)+len(".join('');")
line=s[b:end]
assert line.count("+'</div>'})")==1,line[:200]
s=s[:b]+line.replace("+'</div>'})","+(editable?ac('permanent-session-delete','Delete','data-id=\"'+esc(s.id)+'\"','danger'):'')+'</div>'})")+s[end:]
# Prevent the deleted session from being recreated by resuming its creation draft.
replace("const before=clone(A),oldSelected=selected,oldMonth=calMonth", "const before=clone(A),oldSelected=selected,oldMonth=calMonth,oldLiveEdit=wizardLiveEditId")
replace("A.sessions.splice(0,A.sessions.length,...p.live);A.archivedSessions=p.arch;", """A.sessions.splice(0,A.sessions.length,...p.live);A.archivedSessions=p.arch;
 if(p.targets.some(s=>s.id===wizardLiveEditId))wizardLiveEditId='';
 const draft=A.sessionSetupDraft?.step1;
 if(draft&&p.targets.some(s=>s.start===draft.start&&s.end===draft.end))delete A.sessionSetupDraft;""")
replace("selected=oldSelected;calMonth=oldMonth;render();throw err","selected=oldSelected;calMonth=oldMonth;wizardLiveEditId=oldLiveEdit;render();throw err")
p.write_text(s)
