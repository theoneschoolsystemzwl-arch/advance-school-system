"""Retire duplicate Fees tab without changing IDs or records; link saved books atomically."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
def rep(s,a,b):
    assert s.count(a)==1,(a[:150],s.count(a))
    return s.replace(a,b,1)
p=root/'app.js';s=p.read_text()
s=rep(s,"function allowed(n,mode='view'){if(n===27)","function allowed(n,mode='view'){if(n===11)return false;if(n===27)")
p.write_text(s)
p=root/'academic.js';s=p.read_text()
s=rep(s,"NAMES[10]='Fee Structure';","NAMES[10]=''; // Retired duplicate; Settings tab 07 is the sole fee structure editor.")
s=rep(s,"const fees=[11,12,13,14,15].filter(visible)","const fees=[12,13,14,15].filter(visible)")
s=rep(s,"if(n===11)return feeStructurePage(current());","if(n===11)return '';")
s=rep(s,'Saving links all class book totals to Fee Structure; existing saved prices are preserved.','Save Books &amp; Prices automatically updates the selected class Books fee in Session Settings. Other class prices and existing student fee records are unchanged.')
s=rep(s,'Save Books &amp; Link All Classes','Save Books &amp; Prices')
# The previous all-class link created default-valued book rows for unrelated classes.
# Save only the selected class and keep other persisted rows/settings intact.
a=s.index('function wizardLinkAllBookTotals(draft,at){');b=s.index('function wizardSaveBooks(draft,id,rows,at){',a)
s=s[:a]+s[b:]
s=rep(s," const next=wizardLinkAllBookTotals(sessionSetupBooksSave(draft,id,clean,at),at),after=sessionSetupFeeState(next);\n next.completed=[...new Set([...next.completed.filter(n=>n!==8),...(after.classes.every(c=>sessionSetupBooksTotal(after,c)!==null)?[8]:[])])];\n return next;",''' const saved=sessionSetupBooksSave(draft,id,clean,at),prior=draft.step6||{};
 const total=sessionSetupBooksTotal(saved.step6,cl);if(total===null)throw Error('Invalid total book price.');
 const step6={...saved.step6,books:{...(prior.books||{}),[id]:saved.step6.books[id]},feeSettingsByClass:{...(prior.feeSettingsByClass||{}),[id]:saved.step6.feeSettingsByClass[id]},feeSettingCompletedByClass:{...(prior.feeSettingCompletedByClass||{}),[id]:saved.step6.feeSettingCompletedByClass[id]}};
 const after=sessionSetupFeeState({...saved,step6});
 const done6=after.classes.every(c=>sessionSetupFeeClassPercent(after,c)===100),done8=after.classes.every(c=>sessionSetupBooksTotal(after,c)!==null);
 return {...saved,step6,completed:[...new Set([...(saved.completed||[]).filter(n=>n!==6&&n!==8),...(done6?[6]:[]),...(done8?[8]:[])])]};''')
# Pass explicit class ID to the existing save transaction. No new write path or extra save click.
s=rep(s,"await wizardCommitDraft(next,kind==='wizardbooks'?'books':kind==='wizardsheets'?'sheets':'classes');","await wizardCommitDraft(next,kind==='wizardbooks'?'books':kind==='wizardsheets'?'sheets':'classes',kind==='wizardbooks'?String(fd.get('classId')):undefined);")
s=rep(s,"sessionSetupOpenAfterSave=kind==='wizardclasses'?7:kind==='wizardbooks'?8:9;render();toast('Saved successfully.');","sessionSetupOpenAfterSave=kind==='wizardclasses'?7:kind==='wizardbooks'?8:9;render();toast(kind==='wizardbooks'?'Book prices saved and Books fee linked automatically.':'Saved successfully.');")
# The live-session path formerly reprojected ALL classes and date sheets on a book save,
# which could be rejected by the historical examination protection. Only update book data and
# the Books fee head for the chosen class, leaving classes, dates and fee ledgers unchanged.
helper='''function wizardApplySavedBookPrices(s,next,id){
 if(!s||wizardSessionReadOnly(s))throw Error('This session is read-only.');
 if(next.step1?.start!==s.start||next.step1?.end!==s.end||Number(next.step3?.termCount||s.count)!==Number(s.count))throw Error('Session changed. Reopen Book Prices.');
 const state=sessionSetupFeeState(next),cl=state.classes.find(c=>c.id===id),rows=next.step6?.books?.[id];
 if(!cl||!Array.isArray(rows)||!rows.length)throw Error('Saved books not found.');
 const total=sessionSetupBooksTotal({books:{[id]:rows}},cl);if(total===null)throw Error('Invalid total book price.');
 const active=(s.classes||[]).filter(c=>c.active!==false),explicit=active.filter(c=>c.masterClassId===id||c.id===id||c.id===s.wizardMasterClassMap?.[id]),byName=active.filter(c=>wizardMasterName(c.name)===wizardMasterName(cl.name));
 const matches=explicit.length?explicit:byName;if(matches.length!==1)throw Error('Save Classes & Subjects first to establish the class link.');
 const target=matches[0],cid=target.id;
 const books=rows.map(b=>{const subjects=(target.subjects||[]).filter(q=>wizardMasterName(q.name)===wizardMasterName(b.name));if(subjects.length!==1)throw Error('Save Classes & Subjects first: '+b.name);return {...b,subject:subjects[0].id};});
 const row={...(s.feeSettingsByClass?.[cid]||{}),booksFee:total};
 return {...s,books:{...(s.books||{}),[cid]:books},feeSettingsByClass:{...(s.feeSettingsByClass||{}),[cid]:row},feeSettingCompletedByClass:{...(s.feeSettingCompletedByClass||{}),[cid]:sessionSetupFeeClassPercent(state,cl,row)}};
}
'''
s=rep(s,'async function wizardCommitDraft(next,mode){',helper+'async function wizardCommitDraft(next,mode,bookClassId){')
s=rep(s,'try{wizardLiveAssign(next);if(!sync())','try{wizardLiveAssign(next,mode,bookClassId);if(!sync())')
s=rep(s,"  if(match&&(mode==='classes'||match.wizardMasterLinked||next.step7?.saved)){",'''  if(match&&mode==='books'){
   let linked=wizardApplySavedBookPrices(match,next,bookClassId);
   // A previously existing snapshot is rebuilt only from this school's saved session,
   // never from another session or the global template.
   linked.wizardSettings=wizardAuditDraft(wizardSnapshotFromSession(linked,match.wizardSettings||next)).draft;
   linked.wizardSettingsMigration=WIZARD_SESSION_MIGRATION;
   A.sessions=sessions.map(x=>x.id===match.id?linked:x);linkedChanged=true;
  }else if(match&&(mode==='classes'||match.wizardMasterLinked||next.step7?.saved)){''')
s=rep(s,"function wizardLiveAssign(next){\n const s=wizardLiveSession();if(!wizardLiveEditable()||!s)throw Error('This session is read-only.');\n const linked=wizardLiveSettings(s,next,s.wizardSettings);",'''function wizardLiveAssign(next,mode,bookClassId){
 const s=wizardLiveSession();if(!wizardLiveEditable()||!s)throw Error('This session is read-only.');
 const linked=mode==='books'?{...wizardApplySavedBookPrices(s,next,bookClassId),wizardSettings:wizardSettingsCopy(next),wizardSettingsMigration:WIZARD_SESSION_MIGRATION}:wizardLiveSettings(s,next,s.wizardSettings);''')
p.write_text(s)
# Help reflects the one-save workflow in both languages.
p=root/'academic.js';s=p.read_text()
s=s.replace('Save Books & Link All Classes سے قیمتیں محفوظ اور جماعت وار فیس کے Books خانے سے منسلک ہوں گی۔','Save Books & Prices سے قیمتیں محفوظ ہوتے ہی اسی جماعت کے Books فیس خانے سے خودکار منسلک ہوں گی۔').replace('Save Books & Link All Classes saves prices and links class totals to the Books fee head.','Save Books & Prices saves the selected class prices and automatically links its total to the Books fee head.')
p.write_text(s)

s=s.replace('["محفوظ کریں اور تمام جماعتیں لنک کریں","Save Books & Link All Classes"]','["کتابیں اور قیمتیں محفوظ کریں","Save Books & Prices"]').replace('Save Books & Link All Classes','Save Books & Prices')
p.write_text(s)
# Retain the backend's existing legacy authorization key. A full teacher save
# explicitly grants every visible module; preserve the retired bit internally
# for that existing contract without showing an obsolete permission checkbox.
p=root/'role-accounts.js';s=p.read_text()
s=rep(s, """.map(([k])=>k).sort().join(',')!==["1","6","7","8","10","11","12","16","17","18","19","20","21","26"]""", """.map(([k])=>k).sort().join(',')!==["1","6","7","8","10","12","16","17","18","19","20","21","26"]""")
p.write_text(s)
p=root/'employee.js';s=p.read_text()
s=rep(s,"if(dashboardToggle)next['25']=dashboardToggle.checked?'read':'none';","if(r.role==='Teacher')next['11']=controls.every(({edit})=>edit.checked)?'write':(current['11']||'none');if(dashboardToggle)next['25']=dashboardToggle.checked?'read':'none';")
p.write_text(s)
