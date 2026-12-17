/* Published academic schedule — shared, school-local read-only view. */
let advancePublicCalendarRaw,advanceCalendarRequest=null,advanceCalendarChecked=0,advanceCalendarError=false;
const advancePublishedKinds={term:'Academic term',sheet:'Date sheet',exam:'Term exam',result:'Exam result',holiday:'Public holiday',vacation:'School vacation',test:'School test',event:'School activity'};
function advancePublishedSchoolRows(raw=advancePublicCalendarRaw??BOOT.publicPage?.calendar){
 try{
  const rows=JSON.parse(raw||'[]');
  return Array.isArray(rows)?rows.filter(e=>e&&Object.hasOwn(advancePublishedKinds,e.kind)&&typeof e.name==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.start)&&/^\d{4}-\d{2}-\d{2}$/.test(e.end)&&e.start<=e.end).slice(0,180):[];
 }catch{return []}
}
function advancePublishedSchoolCalendarMarkup(requested='',refresh=true){
 if(refresh)queueMicrotask(advanceRefreshPublishedSchoolCalendar);
 const rows=advancePublishedSchoolRows();
 if(!rows.length)return '<div data-published-school-calendar data-calendar-month=""><p class="empty">'+(advanceCalendarError?'Calendar temporarily unavailable. Please retry.':'No published academic calendar.')+'</p><button type="button" data-school-calendar-retry>Refresh calendar</button></div>';
 const start=rows.reduce((a,b)=>a<b.start?a:b.start,rows[0].start),end=rows.reduce((a,b)=>a>b.end?a:b.end,rows[0].end);
 const months=[];for(let m=start.slice(0,7),i=0;m<=end.slice(0,7)&&i<37;i++){months.push(m);const [y,n]=m.split('-').map(Number);m=new Date(Date.UTC(y,n,1)).toISOString().slice(0,7)}
 const current=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit'}).format(new Date());
 const now=current.match(/^\d{4}-\d{2}$/)?current:new Date().toISOString().slice(0,7);
 const month=months.includes(requested)?requested:months.includes(now)?now:months[0],index=months.indexOf(month);
 const label=m=>new Date(m+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
 const [year,n]=month.split('-').map(Number),last=new Date(Date.UTC(year,n,0)).getUTCDate(),first=month+'-01',until=month+'-'+String(last).padStart(2,'0');
 const order=['vacation','holiday','result','exam','sheet','test','event','term'];
 const colors={vacation:'#fae3b8',holiday:'#f9d7de',result:'#c7e3ff',exam:'#ffddb9',sheet:'#ffeab4',test:'#f6d365',event:'#cceeea',term:'#e0f1e8'};
 let tiles=Array.from({length:new Date(first+'T12:00:00Z').getUTCDay()},()=>'<div class="day blank"></div>');
 for(let i=1;i<=last;i++){
  const date=month+'-'+String(i).padStart(2,'0'),events=rows.filter(e=>e.start<=date&&date<=e.end).sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)),sunday=new Date(date+'T12:00:00Z').getUTCDay()===0;
  const bg=date<start||date>end?'#eee':sunday?'#f9d7de':colors[events[0]?.kind]||'#fff';
  tiles.push('<div class="day" style="background:'+bg+';color:#173a33"><strong>'+i+'</strong>'+(sunday?'<small>Sunday</small>':'')+events.filter(e=>e.kind!=='term').slice(0,2).map(e=>'<small>'+esc(e.name)+'</small>').join('')+'</div>');
 }
 const events=rows.filter(e=>e.start<=until&&e.end>=first);
 return '<div data-published-school-calendar data-calendar-month="'+month+'"><div class="calhead"><button type="button" data-school-calendar-month="'+(months[index-1]||'')+'" '+(index===0?'disabled':'')+' aria-label="Previous month">‹</button><select aria-label="Academic calendar month" data-school-calendar-select>'+months.map(m=>'<option value="'+m+'" '+(m===month?'selected':'')+'>'+esc(label(m))+'</option>').join('')+'</select><button type="button" data-school-calendar-month="'+(months[index+1]||'')+'" '+(index===months.length-1?'disabled':'')+' aria-label="Next month">›</button></div><p><strong>Academic calendar · '+esc(start.slice(0,4)+(start.slice(0,4)===end.slice(0,4)?'':' – '+end.slice(0,4)))+'</strong></p><div class="cal section published-school-cal-grid">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=>'<div class="dow">'+d+'</div>').join('')+tiles.join('')+'</div><div class="section">'+(events.length?events.map(e=>'<div class="row"><span>'+esc(e.name)+'</span><small>'+esc(e.start)+(e.end!==e.start?' → '+esc(e.end):'')+'</small></div>').join(''):'<p>No events scheduled for this month.</p>')+'</div></div>';
}
function advanceReplacePublishedCalendar(el,month){const wrap=document.createElement('div');wrap.innerHTML=advancePublishedSchoolCalendarMarkup(month,false);el.replaceWith(wrap.firstElementChild)}
async function advanceRefreshPublishedSchoolCalendar(force=false){
 if(advanceCalendarRequest||(!force&&Date.now()-advanceCalendarChecked<60000)||typeof window.AdvanceReadPublishedSchoolCalendar!=='function')return;
 advanceCalendarChecked=Date.now();
 advanceCalendarRequest=(async()=>{try{const raw=await window.AdvanceReadPublishedSchoolCalendar();advancePublicCalendarRaw=raw;advanceCalendarError=false}catch{advanceCalendarError=true}finally{advanceCalendarRequest=null;for(const node of document.querySelectorAll('[data-published-school-calendar]'))advanceReplacePublishedCalendar(node,node.dataset.calendarMonth)}})();
 await advanceCalendarRequest;
}
window.AdvanceSchoolPublishedCalendarModel=function(){
 const calendar=advancePublishedSchoolRows();if(!calendar.length)return null;
 const start=calendar.reduce((a,b)=>a<b.start?a:b.start,calendar[0].start),end=calendar.reduce((a,b)=>a>b.end?a:b.end,calendar[0].end);
 return {start,end,sessionName:start.slice(0,4)+(start.slice(0,4)===end.slice(0,4)?'':' – '+end.slice(0,4)),calendar};
};
window.AdvanceSchoolPublishedCalendarRender=function(host){host.innerHTML=advancePublishedSchoolCalendarMarkup()};
document.addEventListener('click',e=>{const button=e.target.closest?.('[data-school-calendar-month],[data-school-calendar-retry]');if(!button)return;e.preventDefault();if(button.hasAttribute('data-school-calendar-retry')){void advanceRefreshPublishedSchoolCalendar(true);return}const host=button.closest('[data-published-school-calendar]');if(host&&button.dataset.schoolCalendarMonth)advanceReplacePublishedCalendar(host,button.dataset.schoolCalendarMonth)});
document.addEventListener('change',e=>{const select=e.target.closest?.('[data-school-calendar-select]');if(!select)return;const host=select.closest('[data-published-school-calendar]');if(host)advanceReplacePublishedCalendar(host,select.value)});
