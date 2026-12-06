"""Session ranges fit available gaps; saved sessions are never resized."""
from pathlib import Path
import sys
p=Path(sys.argv[1]); s=p.read_text()
def replace(old,new):
 global s
 assert s.count(old)==1,(old[:120],s.count(old))
 s=s.replace(old,new,1)

# Date validity stays independent of the school timeline. Persisted shorter
# sessions must remain valid when audited or when future sessions are added.
replace("function sessionSetupStepOne(name,start){","""function sessionSetupStepOne(name,start,savedEnd){
""".rstrip())
replace("return {name,start,end};\n}\nfunction sessionSetupProgress", """if(savedEnd!==undefined&&(!sessionSetupEnd(savedEnd)||savedEnd<start||savedEnd>end))throw Error('Invalid session duration.');
 return {name,start,end:savedEnd??end};
}
function wizardReservedSessions(){
 return [...A.sessions,...(A.archivedSessions||[])].filter(s=>sessionSetupEnd(s.start)&&sessionSetupEnd(s.end)&&s.start<=s.end);
}
function wizardAvailableSession(name,start,sessions=wizardReservedSessions()){
 const one=sessionSetupStepOne(name,start);
 const occupied=sessions.find(s=>s.start<=one.start&&one.start<=s.end);
 if(occupied)throw Error('Start date belongs to '+(occupied.name||occupied.year||'an existing session')+' ('+occupied.start+' — '+occupied.end+'). Choose a free date after '+occupied.end+' or before '+occupied.start+'.');
 const next=sessions.filter(s=>s.start>one.start).sort((a,b)=>a.start.localeCompare(b.start))[0];
 if(next&&next.start<=one.end)one.end=sessionSetupShiftDate(next.start,-1);
 return one;
}
function wizardConfirmAvailableRange(one){
 const actual=wizardAvailableSession(one.name,one.start);
 if(one.end!==actual.end)throw Error('Available session dates have changed. Review the new end date and create again.');
 return actual;
}
function wizardSessionDateInput(form){
 const status=form.querySelector('[data-wizard-manager-status],.error');
 try{
  const one=wizardAvailableSession(form.elements.name.value||form.elements.start.value.slice(0,4),form.elements.start.value);
  form.elements.end.value=one.end;
  if(status)status.textContent='';
  return one;
 }catch(e){form.elements.end.value='';if(status)status.textContent=e.message;return null;}
}
function sessionSetupProgress""")
replace("if(!sessionSetupEnd(one.start)||one.end!==sessionSetupEnd(one.start))throw Error('Invalid session duration.');","sessionSetupStepOne(one.name,one.start,one.end);")
replace("valid=sessionSetupStepOne(current.name,current.start)","valid=sessionSetupStepOne(current.name,current.start,current.end)")
replace("d.step1=sessionSetupStepOne(one.name,one.start);","d.step1=sessionSetupStepOne(one.name,one.start,one.end);")
replace("const currentActive=active(),start=currentActive?.end?sessionSetupShiftDate(currentActive.end,1):today().slice(0,4)+'-01-01';\n return {name:start.slice(0,4),start,end:sessionSetupEnd(start)};","""const last=wizardReservedSessions().sort((a,b)=>b.end.localeCompare(a.end))[0];
 const start=last?sessionSetupShiftDate(last.end,1):today().slice(0,4)+'-01-01';
 return wizardAvailableSession(start.slice(0,4),start);""")
replace("const one=sessionSetupStepOne(form.elements.name.value,form.elements.start.value);wizardManagerInput=one;return one;","""const one=wizardAvailableSession(form.elements.name.value,form.elements.start.value);
 form.elements.end.value=one.end;wizardManagerInput=one;return one;""")
replace("if(e.target.name==='start')form.elements.end.value=sessionSetupEnd(e.target.value);\n try{wizardManagerReadForm(form)}catch(e){}","""if(e.target.name==='start'||e.target.name==='name')wizardSessionDateInput(form);
 try{wizardManagerReadForm(form)}catch(e){}""")
replace("if(form&&e.target.name==='start'){try{wizardManagerReadForm(form)}catch(e){}}","if(form&&e.target.name==='start'){wizardSessionDateInput(form);try{wizardManagerReadForm(form)}catch(e){}}")
replace("if(form&&e.target.name==='start')form.elements.end.value=sessionSetupEnd(e.target.value)","if(form&&e.target.name==='start')wizardSessionDateInput(form)")
replace("const one=sessionSetupStepOne(form.elements.name.value,form.elements.start.value);\n  form.elements.end.value=one.end;form.dataset.busy='1';if(btn)btn.disabled=true;error.textContent='';\n  await BOOT.flush();","""form.dataset.busy='1';if(btn)btn.disabled=true;error.textContent='';
  await BOOT.flush();
  const one=wizardAvailableSession(form.elements.name.value,form.elements.start.value);
  form.elements.end.value=one.end;""")
replace("Session duration: 12 months","Session duration: up to 12 months, ending before the next saved session.")
old="if(A.sessions.some(s=>!(one.end<s.start||one.start>s.end)))throw Error('Session dates overlap an existing session.');"
assert s.count(old)==2
s=s.replace(old,"wizardConfirmAvailableRange(one);")
replace("if(sessions.some(x=>!(one.end<x.start||one.start>x.end)))throw Error('An existing session overlaps these dates. Open that session instead.');","wizardConfirmAvailableRange(one);")
replace("if(!match&&A.sessions.some(x=>!(one.end<x.start||one.start>x.end)))throw Error('A session already overlaps these dates. Open that session instead.');","if(!match)wizardConfirmAvailableRange(one);")
replace("if(!match){next.status=A.sessions.some(x=>x.status==='Active')?'Upcoming':'Active';","if(!match){next.status=next.end<today()?'Historical':next.start>today()||A.sessions.some(x=>x.status==='Active')?'Upcoming':'Active';")
replace("t?.draft?.step1?.start===one.start&&t?.draft?.step1?.name===one.name","t?.draft?.step1?.start===one.start&&t?.draft?.step1?.end===one.end&&t?.draft?.step1?.name===one.name")
replace("templates[n]?.draft?.step1?.start===one.start&&templates[n]?.draft?.step1?.name===one.name","templates[n]?.draft?.step1?.start===one.start&&templates[n]?.draft?.step1?.end===one.end&&templates[n]?.draft?.step1?.name===one.name")
# Vacation dates outside a shortened session are clipped or omitted, not invented.
a=s.index('function wizardManagerDate('); b=s.index('function wizardManagerInputDefault(',a)
s=s[:a]+"""function wizardManagerVacation(one,v){
 if(!v?.start||!v?.end)return {start:'',end:''};
 for(let y=Number(one.start.slice(0,4))-1;y<=Number(one.end.slice(0,4));y++){
  const start=y+v.start.slice(4),end=(y+(v.end.slice(5)<v.start.slice(5)?1:0))+v.end.slice(4);
  if(sessionSetupEnd(start)&&sessionSetupEnd(end)&&start<=one.end&&end>=one.start)return {start:start<one.start?one.start:start,end:end>one.end?one.end:end};
 }
 return {start:'',end:''};
}
"""+s[b:]
replace("d.step2=sessionSetupStepTwo(d.step1,{winterStart:wizardManagerDate(d.step1,v.winter?.start),winterEnd:wizardManagerDate(d.step1,v.winter?.end),summerStart:wizardManagerDate(d.step1,v.summer?.start),summerEnd:wizardManagerDate(d.step1,v.summer?.end)});","""const winter=wizardManagerVacation(d.step1,v.winter),summer=wizardManagerVacation(d.step1,v.summer);
 d.step2=sessionSetupStepTwo(d.step1,{winterStart:winter.start,winterEnd:winter.end,summerStart:summer.start,summerEnd:summer.end});""")
replace("if(!sessionSetupEnd(start)||!sessionSetupEnd(end)||start>end||start<one.start||end>one.end)throw Error('Enter valid '+key+' vacation dates within the session.');","""if(!start&&!end){result[key]={start:'',end:'',days:0};continue;}
  if(!sessionSetupEnd(start)||!sessionSetupEnd(end)||start>end||start<one.start||end>one.end)throw Error('Enter valid '+key+' vacation dates within the session, or leave both empty.');""")
replace("if(result.winter.start<=result.summer.end&&result.summer.start<=result.winter.end)","if(result.winter.start&&result.summer.start&&result.winter.start<=result.summer.end&&result.summer.start<=result.winter.end)")
replace("const limits='required min=\"'+esc(one.start)+'\" max=\"'+esc(one.end)+'\"';","const limits='min=\"'+esc(one.start)+'\" max=\"'+esc(one.end)+'\"';")
replace("const holidays=['winter','summer'].map(k=>({...draft.step2[k],name:k}));","const holidays=['winter','summer'].map(k=>({...draft.step2[k],name:k})).filter(h=>h.start&&h.end);")
replace("const holidays=['winter','summer'].map(k=>draft.step2[k]).sort","const holidays=['winter','summer'].map(k=>draft.step2[k]).filter(h=>h?.start&&h?.end).sort")
replace("wizardManagerCreateOpen=false;wizardManagerOpen=false;wizardManagerUnlocked=0;render();toast('Session created. Existing active session retained.');","wizardManagerInput=null;wizardManagerCreateOpen=false;wizardManagerOpen=false;wizardManagerUnlocked=0;render();toast('Session created. Existing active session retained.');")
replace("wizardManagerCreateOpen=!wizardManagerCreateOpen;transferPanelOpen=false;","wizardManagerCreateOpen=!wizardManagerCreateOpen;if(wizardManagerCreateOpen)wizardManagerInput=null;transferPanelOpen=false;")
replace("End Date (Automatic)','date',one.end,'readonly')+'</div><div style=", "End Date (Automatic)','date',one.end,'readonly')+'</div><p class=\"muted\">Choose the actual start date, including its year. End date is automatically shortened before the next saved session.</p><div style=")
# The delete control remains in the existing Owner Settings permanent-delete panel.
replace("+(editable?ac('permanent-session-delete','Delete','data-id=\"'+esc(s.id)+'\"','danger'):'')+'</div>'}).join('');","+'</div>'}).join('');")
p.write_text(s)
