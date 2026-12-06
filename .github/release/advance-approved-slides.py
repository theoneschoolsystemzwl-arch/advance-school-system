"""Master-only approved live dashboard slide layouts; read-only projections."""
from pathlib import Path
import subprocess
HELPER = r"""
const tossSlidesMaster=()=>document.documentElement.dataset.tossPictureMaster==='true';
const tossSlideLabel=(en,ur)=>document.documentElement.dataset.language==='ur'?ur:en;
function tossApprovedSlidesCard(s,style,i){
 const v=s.visual,l=lanes[i],tr=tossSlideLabel;
 const tile=(a)=>'<div class="toss-approved-tile" data-kpi-tone="'+E(a[2]||'blue')+'"><small>'+E(a[0])+'</small><strong>'+E(a[1])+'</strong></div>';
 const names=(a)=>a.length?a.map(r=>'<div class="toss-approved-fee-row"><span>'+E(r.name)+'</span><strong>'+E(r.result)+'</strong></div>').join(''):'<small>'+E(tr('No recorded data','کوئی ریکارڈ نہیں'))+'</small>';
 let body='';
 if(v.kind==='tiles')body='<div class="toss-approved-tiles" data-count="'+v.rows.length+'">'+v.rows.map(tile).join('')+'</div>';
 if(v.kind==='attendance')body='<div class="toss-approved-attendance">'+v.rows.map(a=>'<div data-kpi-tone="'+E(a[3])+'"><div class="toss-approved-bar-label"><span>'+E(a[0])+'</span><strong>'+E(a[1])+' · '+E(a[2])+'</strong></div><div class="toss-approved-track"><i style="width:'+Math.max(0,Math.min(100,parseFloat(a[2])||0))+'%"></i></div></div>').join('')+'</div>';
 if(v.kind==='accounts')body='<div class="toss-approved-fees"><div class="toss-approved-tile" data-kpi-tone="green"><small>'+E(tr('Today received','آج وصول شدہ'))+'</small>'+names(v.paid)+'</div><div class="toss-approved-tile" data-kpi-tone="red"><small>'+E(tr('This month due','اس ماہ بقایا'))+'</small>'+names(v.pending)+'</div></div>';
 if(v.kind==='friday')body='<div class="toss-approved-results"><div class="toss-approved-result-row"><b>'+E(tr('Class','کلاس'))+'</b><b>🥇</b><b>🥈</b><b>🥉</b></div>'+v.rows.map(r=>'<div class="toss-approved-result-row"><b>'+E(r[0])+'</b>'+r.slice(1).map(n=>'<span>'+E(n||'—')+'</span>').join('')+'</div>').join('')+'</div>';
 if(v.kind==='podium')body='<div class="toss-approved-podium">'+v.rows.map((r,j)=>'<div class="toss-approved-tile" data-kpi-tone="'+['gold','blue','green'][j]+'"><small>'+['🥇','🥈','🥉'][j]+' '+E(tr(['First','Second','Third'][j],['اول','دوم','سوم'][j]))+'</small>'+(r?'<div class="toss-approved-avatar">'+portrait(r.photo,r.name)+'</div><b>'+E(r.name)+'</b><strong>'+E(r.result)+'</strong><small>'+E(r.detail)+'</small>':'<strong>—</strong>')+'</div>').join('')+'</div>';
 return '<div class="royal-motion five-royal-card toss-approved-slide five-'+E(style)+'" data-motion="'+E(style)+'" data-slide-format="'+E(v.kind)+'"'+fiveHeightAttr(l?.height)+' style="--motion-seconds:'+fiveDuration(l?.seconds)+'s'+fiveHeightStyle(l?.height)+'" role="button" tabindex="0" data-five-jump="'+E(category(s))+'"><div class="toss-approved-heading"><b>'+E(s.title)+'</b><small>'+E(s.sub||'')+'</small></div><div class="toss-approved-body">'+body+'</div><div class="royal-progress" style="animation-duration:'+fiveDuration(l?.seconds)+'s"></div></div>';
}
"""
# Within existing permission-filtered dashboard closure; never modify data or public projection.
PROJECTION = r"""
 const approved={};
 if(tossSlidesMaster()){
  const tr=tossSlideLabel,put=(key,title,sub,visual)=>(approved[key]??=[]).push({category:key,cat:title,title,sub,visual,tone:'gold'});
  const tiles=(k,title,sub,rows)=>put(k,title,sub,{kind:'tiles',rows});
  const monthLabel=month;
  if(feeOk){
   tiles('fees',tr('Monthly fee overview','ماہانہ فیس کا جائزہ'),monthLabel,[[tr('Monthly total','کل واجب الادا'),money(fee.total),'blue'],[tr('Received','وصول شدہ'),money(fee.received),'green'],[tr('Monthly due','بقایا فیس'),money(Math.max(0,fee.total-fee.received)),'red'],[tr('Today received','آج کی وصولی'),money(fee.today),'gold']]);
   const paid=(grouped.paid||[]).filter(r=>r.title==='FEE RECEIVED'),pending=(grouped.pending||[]).filter(r=>r.title==='PAYMENT DUE');
   const safeRows=rows=>rows.map(r=>({name:canParents?[r.name,r.sub].filter(Boolean).join(' · '):r.sub,result:r.result}));
   // Both categories lead to their existing detail section; never publish account details.
   const n=Math.max(1,Math.ceil(Math.max(paid.length,pending.length)/3));
   for(let j=0;j<n;j++){const visual={kind:'accounts',paid:safeRows(paid.slice(j*3,j*3+3)),pending:safeRows(pending.slice(j*3,j*3+3))};put('paid',tr('Parent fee accounts','والدین کے فیس اکاؤنٹس'),monthLabel,visual);put('pending',tr('Parent fee accounts','والدین کے فیس اکاؤنٹس'),monthLabel,visual)}
  }
  if(canStudent){
   tiles('students',tr('Total students','طلبہ کی مجموعی تعداد'),x?.name||'',[[tr('Total','کل طلبہ'),people.length,'blue'],[tr('Boys','لڑکے'),groups[0].length,'blue'],[tr('Girls','لڑکیاں'),groups[1].length,'pink'],...(people.length!==groups[0].length+groups[1].length?[[tr('Not recorded','جنس درج نہیں'),people.length-groups[0].length-groups[1].length,'gold']]:[])]);
   if(canAttend){const ar=attendanceRows(people),a=[['Present','حاضر',ar[1],'green'],['Absent','غیر حاضر',ar[2],'red'],['Leave','رخصت',ar[3],'gold']];if(working&&ar[4]>0)a.push(['Unmarked','غیر درج',ar[4],'blue']);put('attendance',tr('Today student attendance','آج کی طلبہ حاضری'),working?d:tr('No working school day','آج سکول کا دن نہیں'),{kind:'attendance',rows:a.map(r=>[tr(r[0],r[1]),r[2],working?pct(r[2],ar[0]):'—',r[3]])})}
  }
  if(canAttend){
   const teachers=staff.filter(p=>p.r.role==='Teacher'),a=attendanceRows(teachers);
   tiles('teachersummary',tr('Teacher attendance','اساتذہ کی تعداد اور حاضری'),working?d:tr('No working school day','آج سکول کا دن نہیں'),[[tr('Teachers','کل اساتذہ'),teachers.length,'blue'],[tr('Present','حاضر'),a[1],'green'],[tr('Absent','غیر حاضر'),a[2],'red'],[tr('Leave','رخصت پر'),a[3],'gold'],...(working&&a[4]>0?[[tr('Unmarked','غیر درج'),a[4],'blue']]:[])]);
   const roleCounts=[['Teacher','Teachers','تدریسی عملہ','green'],['Admin','Admins','انتظامی عملہ','blue'],['Employee','Employees','ملازمین','gold']].filter(r=>r[0]==='Teacher'||allowed(r[0]==='Admin'?17:19));
   tiles('staffsummary',tr('School management & staff','سکول ایڈمن اور تدریسی عملہ'),x?.name||'',roleCounts.map(r=>[tr(r[1],r[2]),staff.filter(p=>p.r.role===r[0]).length,r[3]]));
  }
  if(canExam&&canStudent&&x){
   const positions=['FIRST POSITION','SECOND POSITION','THIRD POSITION'];
   const groupRanks=rows=>{const map=new Map();for(const r of rows){const p=positions.indexOf(r.title);if(p<0)continue;const cls=String(r.sub||'').split(' · Roll ')[0]||'—';const key=r.cat+'|'+cls,entry=map.get(key)||{cls,label:r.cat,positions:[[],[],[]]};entry.positions[p].push(r);map.set(key,entry)}return [...map.values()]};
   const fr=groupRanks(grouped.friday||[]),frRows=fr.map(r=>[r.cls,...r.positions.map(a=>a.map(v=>v.name).join(' / '))]);
   // A single class per compact slide keeps names readable at the owner's minimum height.
   if(frRows.length)for(let j=0;j<frRows.length;j++)put('friday',tr('Friday test position holders','فرائیڈے ٹیسٹ پوزیشن ہولڈرز'),fr[j].label.replace('FRIDAY TEST · ',''),{kind:'friday',rows:[frRows[j]]});
   else put('friday',tr('Friday test position holders','فرائیڈے ٹیسٹ پوزیشن ہولڈرز'),tr('No completed results','مکمل نتائج دستیاب نہیں'),{kind:'friday',rows:[]});
   const ex=groupRanks(grouped.exam||[]);
   if(ex.length)for(const r of ex)put('exam',tr('Term position holders','امتحانات کے پوزیشن ہولڈرز'),r.cls+' · '+r.label.replace('EXAM RESULT · ',''),{kind:'podium',rows:r.positions.map(a=>a.length?{...a[0],name:a.map(v=>v.name).join(' / '),photo:a.length===1?a[0].photo:''}:null)});
   else put('exam',tr('Term position holders','امتحانات کے پوزیشن ہولڈرز'),tr('No completed results','مکمل نتائج دستیاب نہیں'),{kind:'podium',rows:[null,null,null]});
  }
 }
"""
SCOPE='html[data-toss-picture-master="true"][data-language] body #root#root#root#root#root .royal-dashboard .toss-approved-slide'
CSS=r"""
@media screen {
SCOPE {display:grid!important;grid-template-rows:auto minmax(0,1fr) 3px!important;gap:3px!important;padding:5px!important;min-width:0!important;min-height:0;box-sizing:border-box;overflow:hidden;background:var(--appearance-surface,var(--dashboard-surface))!important;color:var(--appearance-ink,var(--dashboard-ink))!important;border:1px solid var(--appearance-edge,var(--dashboard-edge));border-radius:12px}
SCOPE:not([data-custom-slide-height]) {min-height:126px!important}
SCOPE .toss-approved-heading {display:flex;justify-content:space-between;align-items:center;gap:5px;padding:2px 3px;min-width:0}
SCOPE .toss-approved-heading b {font-size:clamp(12px,3.5vw,16px)!important;line-height:1.1;overflow-wrap:anywhere}
SCOPE .toss-approved-heading small {font-size:10px!important;line-height:1.1;text-align:end;min-width:0;overflow-wrap:anywhere}
SCOPE .toss-approved-body {min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain}
SCOPE :is(.toss-approved-tiles,.toss-approved-fees,.toss-approved-podium) {display:grid;gap:4px;grid-template-columns:repeat(2,minmax(0,1fr));min-width:0;height:100%;align-content:stretch}
SCOPE .toss-approved-tiles[data-count="3"], SCOPE .toss-approved-podium {grid-template-columns:repeat(3,minmax(0,1fr))}
SCOPE .toss-approved-tiles[data-count="5"] {grid-template-columns:repeat(3,minmax(0,1fr))}
SCOPE .toss-approved-tile {--toss-visual-tone:#277bc0;background:color-mix(in srgb,var(--appearance-raised,var(--dashboard-raised)) 78%,var(--toss-visual-tone) 22%)!important;border:1px solid color-mix(in srgb,var(--appearance-edge,var(--dashboard-edge)) 70%,var(--toss-visual-tone) 30%);border-radius:8px;display:grid;justify-items:center;align-content:center;gap:2px;text-align:center;padding:3px;min-width:0;line-height:1.12;color:var(--appearance-ink,var(--dashboard-ink))!important}
SCOPE [data-kpi-tone="green"]{--toss-visual-tone:#079b65}
SCOPE [data-kpi-tone="red"]{--toss-visual-tone:#e24444}
SCOPE [data-kpi-tone="gold"]{--toss-visual-tone:#e6a21c}
SCOPE [data-kpi-tone="pink"]{--toss-visual-tone:#dd4592}
SCOPE [data-kpi-tone="blue"]{--toss-visual-tone:#277bc0}
SCOPE .toss-approved-tile small {font-size:11px!important;line-height:1.15;overflow-wrap:anywhere}
SCOPE .toss-approved-tile strong {font-size:clamp(13px,3.7vw,20px)!important;line-height:1.1;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
SCOPE .toss-approved-tile b {font-size:12px!important;overflow-wrap:anywhere}
SCOPE .toss-approved-attendance {display:grid;gap:5px;align-content:space-evenly;height:100%;min-width:0}
SCOPE .toss-approved-bar-label {display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:12px!important;line-height:1.1}
SCOPE .toss-approved-track {height:8px;background:var(--appearance-raised,var(--dashboard-raised));border:1px solid var(--appearance-edge,var(--dashboard-edge));border-radius:99px;overflow:hidden}
SCOPE .toss-approved-track i {display:block;height:100%;background:var(--toss-visual-tone);border-radius:99px}
SCOPE .toss-approved-fees .toss-approved-tile {justify-items:stretch;align-content:start;text-align:start;gap:3px}
SCOPE .toss-approved-fee-row {display:flex;gap:3px;justify-content:space-between;align-items:start;min-width:0;font-size:10px!important;border-top:1px solid var(--appearance-edge,var(--dashboard-edge));padding-top:2px;overflow-wrap:anywhere}
SCOPE .toss-approved-fee-row strong {font-size:10px!important;text-align:end;white-space:nowrap}
SCOPE .toss-approved-results {display:grid;gap:4px;height:100%;align-content:center}
SCOPE .toss-approved-result-row {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;align-items:center;text-align:center;background:var(--appearance-raised,var(--dashboard-raised));border-radius:5px;padding:4px;line-height:1.1;font-size:11px!important;overflow-wrap:anywhere}
SCOPE .toss-approved-result-row:first-child {background:var(--appearance-ribbon,var(--dashboard-raised))}
SCOPE .toss-approved-avatar {width:35px;height:35px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:var(--appearance-surface,var(--dashboard-surface));border:1px solid var(--appearance-edge,var(--dashboard-edge))}
SCOPE .toss-approved-avatar img {width:100%;height:100%;object-fit:cover}
SCOPE .toss-approved-podium .toss-approved-tile strong {font-size:11px!important}
SCOPE[data-compact-slide-height] {padding:3px!important;gap:2px!important}
SCOPE[data-compact-slide-height] .toss-approved-heading {padding:0 2px}
SCOPE[data-compact-slide-height] .toss-approved-heading b {font-size:11px!important}
SCOPE[data-compact-slide-height] .toss-approved-tile {padding:1px;gap:1px}
SCOPE[data-compact-slide-height] .toss-approved-tile small, SCOPE[data-compact-slide-height] .toss-approved-fee-row {font-size:9px!important}
SCOPE[data-compact-slide-height] .toss-approved-tile strong {font-size:11px!important}
SCOPE[data-compact-slide-height] .toss-approved-avatar {width:20px;height:20px}
SCOPE[data-compact-slide-height] .toss-approved-attendance {gap:2px}
SCOPE[data-compact-slide-height] .toss-approved-track {height:4px}
SCOPE[data-compact-slide-height] .toss-approved-bar-label {font-size:9px!important}
SCOPE[data-compact-slide-height] .toss-approved-result-row {padding:2px;font-size:9px!important}
}
""".replace('SCOPE',SCOPE)
def apply(root):
    root=Path(root)
    p=root/'academic.js';s=p.read_text()
    def rep(a,b):
        nonlocal s
        assert s.count(a)==1,(a[:100],s.count(a))
        s=s.replace(a,b,1)
    a='const card=(s,style,i)=>'
    rep(a,HELPER+'\n'+a+'s.visual&&tossSlidesMaster()?tossApprovedSlidesCard(s,style,i):')
    a=" lanes=laneConfig().map((l,i)=>{const items=l.categories.flatMap(k=>grouped[k]||[]);"
    rep(a,PROJECTION+"""
 lanes=laneConfig().map((l,i)=>{const keys=l.categories.filter(k=>!tossSlidesMaster()||k!=='pending'||!l.categories.includes('paid'));
 const items=tossSlidesMaster()?keys.flatMap(k=>approved[k]||[]).concat(keys.filter(k=>!approved[k]).flatMap(k=>grouped[k]||[])):l.categories.flatMap(k=>grouped[k]||[]);
""")
    p.write_text(s)
    p=root/'compact.css';p.write_text(p.read_text()+'\n'+CSS+'\n')
    subprocess.run(['node','--check',str(root/'academic.js')],check=True)
