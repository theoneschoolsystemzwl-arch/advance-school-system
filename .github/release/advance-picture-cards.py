"""Install master-only illustrations without changing data, settings or layout."""
from pathlib import Path
import subprocess
HERE=Path(__file__).resolve().parent
def apply(root):
    root=Path(root)
    p=root/'app.js';s=p.read_text()
    old='class="royal-motion advance-public-card" data-tone="gold"'
    assert s.count(old)==1, 'public card anchor changed'
    s=s.replace(old,'''class="royal-motion advance-public-card" data-toss-picture="'+advancePictureCategory(s.category)+'" data-tone="gold"''',1)
    anchor='function advancePublicCard(s){'
    assert s.count(anchor)==1
    s=s.replace(anchor,'''function advancePictureCategory(value){
 const v=String(value||'').toUpperCase();
 if(/FEE|OVERDUE|SERVICES/.test(v))return 'fees';
 if(/TEACHER|STAFF|VISITOR/.test(v))return 'staff';
 if(/ATTENDANCE|LATE ARRIVAL/.test(v))return 'attendance';
 if(/PARENT|ADMISSION|STUDENT COUNTS|CLASS STRENGTH|LEFT FAMILIES/.test(v))return 'students';
 return 'activities';
}
'''+anchor,1)
    s+='''\n/* TOSS master picture cards: never activate in a child school or on an unverified host. */
(function(){
 try{
  const release=JSON.parse(document.getElementById('advance-installed-release')?.textContent||'null');
  if(release?.edition==='master'&&release.schoolId==='MASTER'&&['advance-school-system-zwl-2026.web.app','advance-school-system-zwl-2026.firebaseapp.com'].includes(location.hostname))document.documentElement.dataset.tossPictureMaster='true';
 }catch(_){}
})();
'''
    p.write_text(s)
    css=root/'compact.css';css.write_text(css.read_text()+'\n'+(HERE/'advance-picture-cards.css').read_text()+'\n')
    subprocess.run(['node','--check',str(p)],check=True)
