/* School birthdays: read-only projection of the active school's records. */
const advanceBirthdayMonths=['January','February','March','April','May','June','July','August','September','October','November','December'];
const advanceBirthdayMonthsUr=['جنوری','فروری','مارچ','اپریل','مئی','جون','جولائی','اگست','ستمبر','اکتوبر','نومبر','دسمبر'];
const advanceBirthdayText=(en,ur)=>document.documentElement.dataset.language==='ur'?ur:en;
const advanceBirthdayMonth=m=>advanceBirthdayText(advanceBirthdayMonths[m-1],advanceBirthdayMonthsUr[m-1]);
const advanceBirthdayRoles={Admin:17,Teacher:18,Employee:19};
const advanceBirthdayValid=r=>r&&!['leave','deleted','inactive','disabled','blocked','archived','withdrawn'].includes(String(r.status||'').toLowerCase());
function advanceBirthdayRecords(x,d){
 const rows=[],seen=new Set();
 const put=(id,p,role,detail)=>{
  const date=p?.dob||p?.birthDate;
  if(!validISO(date)||date>d||seen.has(role+'|'+id))return;
  seen.add(role+'|'+id);
  rows.push({id:String(id),name:p.name||String(id),role,detail,month:Number(date.slice(5,7)),day:Number(date.slice(8,10)),photo:/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.photo||'')?p.photo:''});
 };
 if(x&&allowed(8))for(const [id,r] of Object.entries(x.familyEnrollments||{})){
  if(!advanceBirthdayValid(r)||r.admissionDate>d)continue;
  const c=(x.classes||[]).find(c=>c.id===r.classId&&c.active!==false);
  if(!c)continue;
  put(r.ad||id,{...(registry.students?.[r.ad||id]||{}),...(r.profile||{})},'Student',c.name||'Student');
 }
 for(const [id,r] of Object.entries(S.employeeDirectory?.records||{})){
  if(!advanceBirthdayRoles[r?.role]||!allowed(advanceBirthdayRoles[r.role])||!advanceBirthdayValid(r)||r.joiningDate>d)continue;
  put(r.id||id,r,r.role,r.role);
 }
 return rows.sort((a,b)=>a.month-b.month||a.day-b.day||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
function advanceBirthdayMonthOrder(start){
 const first=Number(String(start||'').slice(5,7));
 return Array.from({length:12},(_,i)=>((i+((first>=1&&first<=12)?first:1)-1)%12)+1);
}
let advanceBirthdaySelection=null;
function advanceBirthdayPage(){
 if(!advanceBirthdayAccess())return '';
 const x=active(),d=taToday(),now=Number(d.slice(5,7)),key=(x?.id||'')+'|'+d.slice(0,7);
 if(advanceBirthdaySelection?.key!==key)advanceBirthdaySelection={key,month:now};
 const m=advanceBirthdaySelection.month,rows=advanceBirthdayRecords(x,d),order=advanceBirthdayMonthOrder(x?.start);
 const counts=order.map(month=>{const list=rows.filter(r=>r.month===month);return {month,staff:list.filter(r=>r.role!=='Student').length,students:list.filter(r=>r.role==='Student').length}});
 const max=Math.max(1,...counts.flatMap(c=>[c.staff,c.students]));
 const tr=advanceBirthdayText, e=esc;
 const selected=rows.filter(r=>r.month===m),staff=selected.filter(r=>r.role!=='Student'),students=selected.filter(r=>r.role==='Student');
 const card=r=>'<article class="advance-bday-card '+(r.month===now&&r.day===Number(d.slice(8,10))?'advance-bday-today':'')+'"><span class="advance-bday-date">'+r.day+' '+e(advanceBirthdayMonth(r.month).slice(0,document.documentElement.dataset.language==='ur'?20:3))+'</span>'+(r.photo?'<img src="'+e(r.photo)+'" alt="" loading="lazy">':'<div class="advance-bday-initial">'+e(r.name.trim().slice(0,1))+'</div>')+'<strong>'+e(r.name)+'</strong><small>'+e(r.id)+' · '+e(r.detail)+'</small>'+(r.month===now&&r.day===Number(d.slice(8,10))?'<b>'+tr('🎉 Today','🎉 آج')+'</b>':'')+'</article>';
 const group=(title,list)=>'<section class="advance-bday-section"><h3>'+title+' <span>'+list.length+'</span></h3>'+(list.length?'<div class="advance-bday-cards">'+list.map(card).join('')+'</div>':'<p>'+tr('No birthdays recorded for this month.','اس مہینے کی کوئی سالگرہ درج نہیں ہے۔')+'</p>')+'</section>';
 const graph=counts.map(c=>'<button type="button" data-birthday-month="'+c.month+'" class="advance-bday-month '+(c.month===m?'selected':'')+'" aria-pressed="'+(c.month===m)+'" aria-label="'+e(advanceBirthdayMonth(c.month)+' · '+c.staff+' Staff · '+c.students+' Students')+'"><b>'+e(advanceBirthdayMonth(c.month))+'</b><div class="advance-bday-bars"><div><span>'+c.staff+'</span><i class="staff" style="height:'+Math.round(c.staff/max*58)+'px"></i></div><div><span>'+c.students+'</span><i class="students" style="height:'+Math.round(c.students/max*58)+'px"></i></div></div>'+(c.month===now?'<small>'+tr('Current','موجودہ')+'</small>':'<small>&nbsp;</small>')+'</button>').join('');
 return '<section class="advance-birthday"><header><span>🎂</span><div><h2>'+tr('School Birthday Event','سکول سالگرہ ایونٹ')+'</h2><p>'+e(x?.name||tr('No active session','کوئی فعال سیشن نہیں'))+'</p></div></header><div class="advance-bday-legend"><span><i></i>'+tr('Staff','سٹاف')+'</span><span><i></i>'+tr('Students','طلبہ')+'</span></div><div class="advance-bday-graph">'+graph+'</div><div class="advance-bday-selected"><strong>'+e(advanceBirthdayMonth(m))+' · '+tr('Birthdays','سالگرہ')+'</strong><b>'+selected.length+'</b><button type="button" data-birthday-month="'+now+'">'+tr('Current month','موجودہ مہینہ')+'</button></div>'+group(tr('Staff Birthdays','سٹاف کی سالگرہ'),staff)+group(tr('Student Birthdays','طلبہ کی سالگرہ'),students)+'</section>';
}
window.AdvanceBirthdayPage=advanceBirthdayPage;
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-birthday-month]');
 if(!b||tab!==27||group!==3||!advanceBirthdayAccess())return;
 const m=Number(b.dataset.birthdayMonth);if(m<1||m>12||!advanceBirthdaySelection)return;
 advanceBirthdaySelection.month=m;const host=b.closest('.advance-birthday');if(host)host.outerHTML=advanceBirthdayPage();
});
