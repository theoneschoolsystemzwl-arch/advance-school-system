"""Apply the School Seventeen-only TOSS Studio presentation pilot."""
import json, re, sys
from pathlib import Path
root=Path(sys.argv[1])
design=Path(__file__).with_name('studio.css')
release=root/'release-version.json'
data=json.loads(release.read_text())
assert data['edition']=='school' and data['schoolId']=='S17'
assert data['dashboardPilot']=='futuristic-led-v1'
assert data.get('designPilot') is None
version=data['version']
data['designPilot']='toss-studio-v1'
data['theme']='TOSS Studio'
def once(s,a,b):
 assert s.count(a)==1, (a[:100],s.count(a))
 return s.replace(a,b,1)
css=root/'school-theme.css'
s=css.read_text()
mark='/* S17-only Futuristic LED executive dashboard, scoped to the home overview. */'
assert s.count(mark)==1 and 'S17-only Dark Navy & Gold' in s
# Remove obsolete hard-coded palettes which overrode Owner-selected themes.
# Keep the existing LED dashboard and all its metrics.
css.write_text(s[s.index(mark):]+'\n'+design.read_text())
p=root/'app.js'; s=p.read_text()
func=r'''
/* TOSS Studio quick-launch presentation only. Existing group permissions and actions. */
function studioGroupIcon(i){
 const paths=[
 '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15h3m3 0h2m-8 3h3"/>',
 '<path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM19 8v6m-3-3h6"/>',
 '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h4m5 0h1"/>',
 '<path d="M2 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m3-6a4 4 0 0 1 5 4v2M8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8 0a4 4 0 0 1 0 8"/>',
 '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 4V2m8 2V2M8 12l3 3 5-6"/>',
 '<path d="M6 3h9l3 3v15H6zM14 3v5h4M9 12h6m-6 4h6"/>'
 ];
 return '<svg class="studio-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(paths[i]||paths[0])+'</svg>';
}
function studioWorkspace(){
 const ur=document.documentElement.dataset.language==='ur';
 const details=ur?['سیشن، کیلنڈر','طلبہ اور والدین','فیس اور کھاتے','اساتذہ اور عملہ','حاضری ریکارڈ','امتحانات اور نتائج']:['Plan & calendar','Students & families','Fees & accounts','Teachers & team','Daily records','Tests & results'];
 const titles=ur?['سیشن','داخلہ','فیس','عملہ','حاضری','امتحانات']:GROUPS;
 const cards=GROUPS.map((g,i)=>Array.from({length:5},(_,j)=>i*5+j+1).some(n=>allowed(n))?'<button type="button" class="studio-launch" data-action="group" data-i="'+i+'"><span class="studio-launch-icon">'+studioGroupIcon(i)+'</span><strong>'+esc(titles[i]||g)+'</strong><small>'+esc(details[i]||'')+'</small></button>':'').join('');
 return cards?'<section class="studio-workspace" aria-label="'+(ur?'ماڈیولز':'Workspace')+'"><div class="studio-workspace-heading"><h2>'+ (ur?'سکول ماڈیولز':'School workspace')+'</h2><small>'+ (ur?'ماڈیول منتخب کریں':'Choose a module')+'</small></div><div class="studio-launch-grid">'+cards+'</div></section>':'';
}
'''
s=once(s,'function dashboard(){',func+'\nfunction dashboard(){')
anchor="+((group<0&&!ownerSettingsOpen&&window.AdvanceRoyalDashboard)?window.AdvanceRoyalDashboard():'')"
s=once(s,anchor,"+((group<0&&!ownerSettingsOpen&&advanceDashboardAccess())?studioWorkspace():'')"+anchor)
s=once(s,"+'><b>'+['⚙','✚','₨','♙','◉','▤'][i]+'</b>'+g+'</button>'", "+'><b>'+studioGroupIcon(i)+'</b><span>'+esc(g)+'</span></button>'")
p.write_text(s)
# Bust cached assets with a local pilot suffix but keep the underlying verified master version number.
p=root/'bootstrap.js'; s=p.read_text()
s=once(s,"/app.js?v="+version,"/app.js?v="+version+"-studio-v1")
p.write_text(s)
p=root/'index.html'; s=p.read_text()
for path in ('school-theme.css','bootstrap.js'):
 s,n=re.subn(r'(/'+re.escape(path)+r'\?v=)[^"]+',r'\g<1>'+version+'-studio-v1',s);assert n==1,(path,n)
pat=r'(<script[^>]+id="advance-installed-release"[^>]*>)([\s\S]*?)(</script>)'
m=re.search(pat,s);assert m and json.loads(m[2])['schoolId']=='S17'
s=s[:m.start(2)]+json.dumps(data,ensure_ascii=False,separators=(',',':'))+s[m.end(2):]
p.write_text(s)
release.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
