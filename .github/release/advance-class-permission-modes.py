"""Class activity permissions: editable, read-only, or hidden; per-class saves."""
from pathlib import Path
import json,re

# Single registration point: every new class activity must include its label,
# projection and teacher-panel dispatch, and server write authorization.
ACTIVITIES = {
    'studentAttendance': 'Student attendance',
    'friday': 'Friday tests',
    'exams': 'Term examinations',
    'diary': 'Student Diary',
    'syllabus': 'Syllabus',
    'calendar': 'Calendar',
}
def apply(root):
    root=Path(root)
    p=root/'role-accounts.js';s=p.read_text()
    def once(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:160],s.count(a))
        s=s.replace(a,b,1)
    # Check the actual source connections before allowing a release.
    academic=(root/'academic.js').read_text()
    projection=academic[academic.index('window.AdvanceClassScopeProjection='):academic.index('// An Owner merges authenticated')]
    keys=set(re.findall(r"has\('([^']+)'\)",projection))
    assert keys==set(ACTIVITIES)|{'selfAttendance','books','feesRead'}, ('Register new class activities in Add Role and connect their source',keys)
    for key in ACTIVITIES:
        assert "has('"+key+"')" in academic, ('Missing class data source',key)
        assert key in s[s.index('async function scopeModule('):s.index('async function scopePortal(')], ('Missing class panel route',key)
    once("const panelClassModules=['studentAttendance','friday','exams','diary','syllabus','calendar'];",
         'const classActivityRegistry='+json.dumps(ACTIVITIES,separators=(',',':'))+';\nconst panelClassModules=Object.keys(classActivityRegistry);')
    once("async function scopeModule(panel,data,key,access){","""function scopeCanEdit(access,key){
 return access?.g?.duty==='Teacher' && !access?.acl?.readOnly?.includes(key);
}
async function scopeModule(panel,data,key,access){""")
    once("access?.g.duty==='Teacher'&&access.acl","scopeCanEdit(access,key)&&access.acl")
    once("access?.g.duty==='Teacher'&&scopeWriteModules.includes(key)","scopeCanEdit(access,key)&&scopeWriteModules.includes(key)")
    once("p,g.duty==='Teacher',data.school);","p,scopeCanEdit(access,'diary'),data.school);")
    once("else if(key==='calendar'||key==='syllabus')scopeTable(panel,['Event','Start','End'],(data.calendar||[]).map(e=>[e.name,e.start,e.end]));",
         """else if(key==='syllabus')scopeTable(panel,['Study slot','Chapter / topic','Page from','Page to','Classwork','Homework','Notes'],(data.syllabus||[]).map(r=>[r.label,...['chapterName','pageFrom','pageTo','classwork','homework','notes'].map(f=>r.fields?.[f])]));
 else if(key==='calendar'){scopeTable(panel,['Event','Start','End'],(data.calendar||[]).map(e=>[e.name,e.start,e.end]));scopeTable(panel,['Date','Class event'],Object.entries(data.classCalendar||{}).sort())}""")
    once("async function publishPanelGrant(f,db,r,source,selection,expectedRevision){",
         "async function publishPanelGrant(f,db,r,source,selection,expectedRevision,readOnlyByClass={}){")
    once("acl:{...data.editAcl,modules:allowed}","acl:{...data.editAcl,modules:allowed,readOnly:allowed.filter(m=>(readOnlyByClass[String(c.id)]||[]).includes(m))}")
    once(" });\n}\n// Class writes are immutable"," });\n return rev;\n}\n// Class writes are immutable")
    once("acl={...data.editAcl,modules};","acl={...data.editAcl,modules,readOnly:(prior.acl?.readOnly||[]).filter(m=>modules.includes(m))};")
    once("if(onlyMissing&&prior.acl?.modules&&","if(onlyMissing&&Array.isArray(prior.acl?.readOnly)&&prior.acl?.modules&&")
    once("source=window.AdvanceClassScopeSource();\n const g=(await f.db.getDocFromServer(f.db.doc(db,'advanceClassGrants',r.id))).data(),selected={};",
         "source=window.AdvanceClassScopeSource();\n const g=(await f.db.getDocFromServer(f.db.doc(db,'advanceClassGrants',r.id))).data(),selected={},readOnlyByClass={};let expectedRevision=g?.revision??null,saving=false;")
    once("selected[v.classId]=d.acl?.modules||v.modules||[]","selected[v.classId]=d.acl?.modules||v.modules||[];readOnlyByClass[v.classId]=d.acl?.readOnly||[]")
    start=s.index(" const values={};",s.index("window.AdvanceClassScopeOwner="))
    end=s.index(" })().catch(e=>status.textContent",start)
    s=s[:start]+""" for(const c of (source.classes||[]).filter(c=>c.active!==false)){
  const section=E('section');section.className='panel class-permission-card';section.append(E('h4',c.name));
  const events=Object.entries(source.advanceClassCalendar?.[c.id]||{}).sort();
  if(events.length){const eventBox=E('div');eventBox.hidden=true;section.append(B('View class calendar entries',()=>{eventBox.hidden=!eventBox.hidden}),eventBox);scopeTable(eventBox,['Date','Class event'],events)}
  const grid=E('div');grid.className='class-permission-grid';grid.append(E('strong','Activity'),E('strong','Permission'),E('strong','Read Only'));
  const checks={};
  for(const k of panelClassModules){
   const input=E('input'),read=E('input');input.type=read.type='checkbox';
   input.checked=(selected[c.id]||[]).includes(k);read.checked=input.checked&&(readOnlyByClass[c.id]||[]).includes(k);read.disabled=!input.checked;
   input.setAttribute('aria-label',c.name+' '+classActivityRegistry[k]+' Permission');read.setAttribute('aria-label',c.name+' '+classActivityRegistry[k]+' Read Only');
   input.onchange=()=>{read.disabled=!input.checked;if(!input.checked)read.checked=false};
   grid.append(E('span',classActivityRegistry[k]),input,read);checks[k]={input,read};
  }
  const note=E('p','');note.setAttribute('role','status');
  const button=B('Save · '+c.name,async()=>{
   if(saving)return;saving=true;button.disabled=true;
   try{
    note.textContent='Saving '+c.name+'…';
    const allowed=panelClassModules.filter(k=>checks[k].input.checked),readOnly=allowed.filter(k=>checks[k].read.checked);
    // Use saved permissions for all other classes, never their unsaved checkboxes.
    const next={...selected,[c.id]:allowed},nextRead={...readOnlyByClass,[c.id]:readOnly};
    expectedRevision=await publishPanelGrant(f,db,r,source,next,expectedRevision,nextRead);
    selected[c.id]=allowed;readOnlyByClass[c.id]=readOnly;
    note.textContent='Saved · '+c.name+' class permissions confirmed.';
   }catch(e){note.textContent='Save failed: '+(e.code||e.message)}finally{saving=false;button.disabled=false}
  });
  section.append(grid,button,note);rows.append(section);
 }
 status.textContent='Permission = open and edit. Read Only = view without editing. Unchecked = hidden. Save each class separately.';
"""+s[end:]
    p.write_text(s)
    p=root/'app.js';s=p.read_text()
    once("+button('admin-appearance',advanceSchoolOwnerAuthority()?'Appearance / Themes':'Check Owner Authority','gold')","")
    # Existing Appearance pane is already authority-gated in Admin Settings.
    assert "advanceSchoolOwnerAuthority()?[['appearance'" in s
    p.write_text(s)
    with (root/'compact.css').open('a') as css:
        css.write("""
.class-permission-grid{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(70px,auto) minmax(70px,auto);align-items:center;gap:7px 8px;min-width:0;margin:8px 0}
.class-permission-grid strong{font-size:12px;text-align:center;white-space:normal}.class-permission-grid strong:first-child{text-align:left}
.class-permission-grid input[type=checkbox]{appearance:auto!important;width:22px!important;height:22px!important;min-width:22px!important;min-height:22px!important;margin:2px auto!important;justify-self:center;accent-color:var(--appearance-detail,#29a66c)}
.class-permission-card>button{margin-top:8px;width:100%;min-height:40px}
""")
