from pathlib import Path
import json, subprocess
p=Path('academic.js')
s=p.read_text()
anchor='function wizardLiveTabs(s){'
assert s.count(anchor)==1
s=s.replace(anchor,"\nwindow.AdvanceSettingsNav=function(){\n if(!allowed(1))return '';\n const s=wizardLiveSession()||current()||active(),n=wizardLiveSession()?wizardLiveStep:1;\n const names=['Create a Session','Vacations','Terms','Exams','Date Sheets','School Timing','Fee Structure','Classes','Book Prices','Holidays'];\n return '<div style=\"grid-column:1/-1;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;width:100%\">'+names.map((label,i)=>'<button type=\"button\" data-wizard-settings-tab=\"'+(i+1)+'\" '+(i&&!s?'disabled':'')+' class=\"'+(n===i+1&&academicContentOpen?'active':'')+'\" style=\"min-width:0;padding:5px 2px;font-size:12px;line-height:1.2;min-height:53px\">'+String(i+1).padStart(2,'0')+'<br>'+esc(label)+'</button>').join('')+'</div>';\n};\ndocument.addEventListener('click',async e=>{\n const b=e.target.closest?.('[data-wizard-settings-tab]');if(!b)return;\n e.preventDefault();e.stopImmediatePropagation();\n if(!allowed(1)||wizardLiveLoadBusy)return;\n const n=Number(b.dataset.wizardSettingsTab);if(!Number.isInteger(n)||n<1||n>10)return;\n if(wizardEditingTemplate()&&!confirm('Leave the default settings editor? Saved changes will remain.'))return;\n wizardTemplateEdit=0;wizardManagerOpen=false;wizardManagerUnlocked=0;group=0;tab=1;academicContentOpen=true;ownerSettingsOpen=false;\n if(n===1){wizardLiveEditId='';wizardLiveStep=1;render();return;}\n const s=wizardLiveSession()||current()||active();if(!s){toast('Create a session first.');render();return;}\n if(wizardLiveEditId!==s.id||!s.wizardSettings||s.wizardSettingsMigration!==WIZARD_SESSION_MIGRATION)await wizardOpenLive(s);\n wizardLiveStep=n;sessionSetupOpenAfterSave=[1,2,3,4,9,5,6,7,8,10][n-1];render();\n},true);\n"+'\n'+anchor,1)
old="+wizardLiveTabs(s)+'</section>'"
assert s.count(old)==1
s=s.replace(old,"+(window.AdvanceSettingsNav?'':wizardLiveTabs(s))+'</section>'",1)
p.write_text(s)
p=Path('app.js')
s=p.read_text()
old="'<div class=\"subnav numbered-tabs\">'+tabs+'</div>'"
# The subnav is concatenated to the heading as a single string, so patch the tabs expression itself.
old="const tabs=group<0?'':Array.from"
assert s.count(old)==1
s=s.replace(old,"const tabs=group===0&&window.AdvanceSettingsNav?window.AdvanceSettingsNav():group<0?'':Array.from",1)
old="group=group===g?-1:g;tab=0;academicContentOpen=false;ownerSettingsOpen=false;render()"
assert s.count(old)==1
s=s.replace(old,"group=group===g?-1:g;tab=group===0&&allowed(1)?1:0;academicContentOpen=tab===1;ownerSettingsOpen=false;render()",1)
p.write_text(s)
for f in ['app.js','academic.js']: subprocess.run(['node','--check',f],check=True)
