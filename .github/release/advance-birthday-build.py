from pathlib import Path
import sys
root=Path(sys.argv[1] if len(sys.argv)>1 else 'hosting-public')
source=Path(__file__).parent
def patch(s,a,b):
    assert s.count(a)==1, (a[:120],s.count(a))
    return s.replace(a,b,1)
p=root/'app.js';s=p.read_text()
s=patch(s,"function allowed(n,mode='view'){","""function advanceBirthdayAccess(){return !!auth&&(owner()||advanceFullAdmin()||(advanceFullTeacher()&&[8,17,18,19].some(n=>allowed(n))));}
function allowed(n,mode='view'){if(n===27)return mode==='view'&&advanceBirthdayAccess();""")
s=patch(s,".map(advanceNumberedTab).join('');return head()",".map(advanceNumberedTab).join('')+(group===3&&advanceBirthdayAccess()?'<button type=\"button\" class=\"advance-compact-subtab '+(tab===27?'active':'')+'\" data-action=\"tab\" data-i=\"27\" aria-current=\"'+(tab===27?'page':'false')+'\"><span class=\"advance-tab-number\">🎂</span><span class=\"advance-tab-label\">Birthday</span></button>':'');return head()")
s=patch(s,"function page(n){","function page(n){if(n===27)return advanceBirthdayAccess()&&window.AdvanceBirthdayPage?window.AdvanceBirthdayPage():'';")
# Generic Staff search does not apply to the Birthday page.
s=s.replace("owner()&&group>=2&&group<=3?advanceModuleSearchForm(group)","owner()&&group>=2&&group<=3&&tab!==27?advanceModuleSearchForm(group)")
# Add a private settings control without changing the public settings route.
s=patch(s,"button('role-authority','Admin Role Authority')","button('role-authority','Admin Role Authority')+button('birthday-dashboard-settings','Dashboard Settings')")
s=patch(s,"case 'dashboard-home':","case 'birthday-dashboard-settings':if(owner())advanceBirthdaySettings();break;\ncase 'dashboard-home':")
s=patch(s,"function showDialog(title,content,wide=false){",'''function advanceBirthdaySettings(){
 if(!owner())return;
 showDialog('Dashboard Settings','<form class="form" data-birthday-settings><h3>Birthday Event</h3><label><input type="checkbox" name="enabled" '+(S.birthdayDashboardEnabled!==false?'checked':'')+'> Show Birthday Event in private dashboard gallery</label><p>Current month student and staff birthdays. Only authorized school users can see these cards.</p><button type="submit" class="primary">Save</button><p role="status"></p></form>');
}
document.addEventListener('submit',async e=>{
 const f=e.target.closest?.('[data-birthday-settings]');if(!f)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(!owner()||!BOOT.cloud||f.dataset.busy)return;
 const status=f.querySelector('[role=status]'),b=f.querySelector('button');f.dataset.busy='1';b.disabled=true;
 const old=S.birthdayDashboardEnabled;
 try{S.birthdayDashboardEnabled=f.elements.enabled.checked;if(!save()){if(old===undefined)delete S.birthdayDashboardEnabled;else S.birthdayDashboardEnabled=old;throw Error('Settings could not be saved.');}await BOOT.flush();status.textContent='Saved ✓';}
 catch(err){status.textContent=err.message||'Could not confirm save. Please retry.';}
 finally{delete f.dataset.busy;b.disabled=false;}
},true);
function showDialog(title,content,wide=false){''')
p.write_text(s)
p=root/'academic.js';s=p.read_text()
s=patch(s,'/* TOSS Royal 3D dashboard — read only, local school records. */',(source/'advance-birthday.js').read_text()+'\n/* TOSS Royal 3D dashboard — read only, local school records. */')
s=patch(s,"if(canStudent)for(const p of people.filter(p=>String(p.p.dob||'').slice(5)===d.slice(5)))student(p,'STUDENT BIRTHDAY','HAPPY BIRTHDAY',d,'BEST WISHES','gold');","""if(S.birthdayDashboardEnabled!==false&&advanceBirthdayAccess()){
 const todayMonth=Number(d.slice(5,7)),todayDay=Number(d.slice(8,10));
 const birthdays=advanceBirthdayRecords(x,d).filter(row=>row.month===todayMonth).sort((a,b)=>Number(b.day===todayDay)-Number(a.day===todayDay)||a.day-b.day);
 for(const p of birthdays)add('BIRTHDAY EVENT',p.day===todayDay?'HAPPY BIRTHDAY!':'BIRTHDAY THIS MONTH',p.name,p.detail+' · '+p.id,p.day+' '+advanceBirthdayMonths[p.month-1],p.day===todayDay?'BEST WISHES':'SCHOOL BIRTHDAY','gold',p.photo);
 }""")
p.write_text(s)
p=root/'compact.css';p.write_text(p.read_text()+'\n'+(source/'advance-birthday.css').read_text())
p=root/'language.js'
if p.exists():
 s=p.read_text()
 # existing language observer translates the navigation text; custom card headings use local language directly.
 s=patch(s,'const originals=new WeakMap()',"""Object.assign(dict,{'Birthday':'سالگرہ','Birthday Event':'سالگرہ ایونٹ','Dashboard Settings':'ڈیش بورڈ سیٹنگ','Show Birthday Event in private dashboard gallery':'اندرونی ڈیش بورڈ پر سالگرہ ایونٹ دکھائیں'});const originals=new WeakMap()""")
 p.write_text(s)
