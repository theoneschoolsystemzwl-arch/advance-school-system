// Read-only family calendar, based on the exact event projection of the Owner calendar.
const familyCalendarKinds={term:['Term','#dbece2'],sheet:['Date sheet release','#ffe2a9'],exam:['Examination','#ffd6de'],result:['Result day','#c7e3ff'],vacation:['Vacation','#f8d2a7'],holiday:['Public holiday','#f8b9d0'],sunday:['Sunday Holiday','#ffc6c6'],event:['School event','#cceeea'],test:['Test','#f6d365']};
const familyCalendarTermColors=['#bce8cb','#b9d8ff','#ffe5a0','#dec6fa'],familyCalendarExamColors=['#237a4b','#245caa','#a15c08','#7642ad'];
const familyCalendarRank=['vacation','holiday','sunday','result','exam','sheet','test','event'];
function familyCalendarInk(hex){const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));return (r*299+g*587+b*114)/1000>145?'#172b36':'#ffffff'}
function familyCalendarEvents(d){
 let term=0;
 const kindOf=e=>{const s=String(e.name||'');return /vacation/i.test(s)?'vacation':/date sheet/i.test(s)?'sheet':/result/i.test(s)?'result':/exam/i.test(s)?'exam':/test/i.test(s)?'test':/holiday|eid|muharram|ashura|ramadan|milad/i.test(s)?'holiday':/^term\s+\d+$/i.test(s)?'term':'event'};
 return (d?.calendar||[]).filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.start||'')&&/^\d{4}-\d{2}-\d{2}$/.test(e.end||e.start||'')&&e.start<=(e.end||e.start)).map(e=>{
  const kind=Object.hasOwn(familyCalendarKinds,e.kind)?e.kind:kindOf(e);
  const idx=kind==='term'?term++:Math.max(0,Number(String(e.name||'').match(/term\s+(\d+)/i)?.[1]||1)-1);
  const fallback=kind==='term'?familyCalendarTermColors[idx%4]:kind==='exam'?familyCalendarExamColors[idx%4]:kind==='sheet'?'#ffe5ac':kind==='result'?'#a9e9e5':familyCalendarKinds[kind][1];
  return {name:String(e.name||familyCalendarKinds[kind][0]),start:e.start,end:e.end||e.start,kind,color:/^#[0-9a-f]{6}$/i.test(e.color||'')?e.color:fallback,detail:String(e.detail||'')};
 });
}
function familyCalendarMonths(d){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d?.start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(d?.end||'')||d.start>d.end)return [];
 const months=[];
 for(let cursor=d.start.slice(0,7),limit=0;cursor<=d.end.slice(0,7)&&limit<37;limit++){
  months.push(cursor);const [y,m]=cursor.split('-').map(Number);cursor=new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);
 }return months;
}
function familyCalendarDay(all,date){
 const items=all.filter(e=>e.start<=date&&date<=e.end),term=items.find(e=>e.kind==='term'),events=items.filter(e=>e.kind!=='term');
 if(new Date(date+'T12:00:00Z').getUTCDay()===0)events.push({name:'Sunday Holiday',kind:'sunday',start:date,end:date,color:familyCalendarKinds.sunday[1],detail:''});
 events.sort((a,b)=>familyCalendarRank.indexOf(a.kind)-familyCalendarRank.indexOf(b.kind));
 return {term,events,fill:events[0]?.color||term?.color||'#e7ecef',termColor:term?.color||'#e7ecef'};
}
function familyCalendarPaint(n,key,color){n.style.setProperty('--'+key+'-fill',color);n.style.setProperty('--'+key+'-ink',familyCalendarInk(color))}
function familyCalendarRender(host,d,day,state={}){
 host.replaceChildren();const head=E('div');head.className='family-cal-heading';head.append(E('h3','Academic Calendar'),E('small','Session · '+(d?.sessionName||'—')));host.append(head);
 const months=familyCalendarMonths(d);if(!months.length){host.append(E('p','School calendar is not synchronized yet.'));return}
 const all=familyCalendarEvents(d),terms=all.filter(e=>e.kind==='term'),monthLabel=m=>new Date(m+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}),shortDate=v=>new Date(v+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 if(!months.includes(state.month))state.month=months.includes(day.slice(0,7))?day.slice(0,7):months[0];
 const controls=E('div'),period=E('select'),body=E('div');controls.className='family-cal-controls';body.className='family-cal-months advance-year-calendar';
 period.setAttribute('aria-label','Calendar month');for(const m of months){const o=E('option',monthLabel(m));o.value=m;period.append(o)}
 const previous=B('‹',()=>{const i=months.indexOf(state.month);if(i>0){state.month=months[i-1];state.all=false;render()}}),next=B('›',()=>{const i=months.indexOf(state.month);if(i<months.length-1){state.month=months[i+1];state.all=false;render()}});
 previous.setAttribute('aria-label','Previous month');next.setAttribute('aria-label','Next month');
 const toggle=B('Full session',()=>{state.all=!state.all;render()});period.onchange=()=>{state.month=period.value;state.all=false;render()};controls.append(previous,period,next,toggle);host.append(controls);
 const legend=E('div');legend.className='family-cal-legend';for(const [kind,[label,color]] of Object.entries(familyCalendarKinds)){if(kind==='term')continue;const item=E('span',label);familyCalendarPaint(item,'legend',color);legend.append(item)}host.append(legend,E('small','Tap any date to see all events. Islamic dates are estimates unless officially confirmed.'),body);
 function openDay(date,model,button){
  const popup=E('dialog');popup.className='family-cal-popup';const label=E('h3',shortDate(date));popup.append(label);
  for(const e of [...(model.term?[model.term]:[]),...model.events]){const row=E('article');row.className='family-cal-popup-event';familyCalendarPaint(row,'legend',e.color);row.append(E('strong',e.name),E('small',shortDate(e.start)+(e.end!==e.start?' – '+shortDate(e.end):'')));if(e.detail)row.append(E('p',e.detail));popup.append(row)}
  if(!model.term&&!model.events.length)popup.append(E('p','No events scheduled for this date.'));
  popup.append(B('Close',()=>popup.close()));popup.addEventListener('close',()=>{popup.remove();button.focus?.()},{once:true});host.append(popup);popup.showModal();
 }
 function drawMonth(m){
  const card=E('section');card.className='family-cal-month advance-cal-month';const title=E('header');title.append(E('h3',monthLabel(m)));card.append(title);
  const [year,month]=m.split('-').map(Number),first=new Date(Date.UTC(year,month-1,1)),last=new Date(Date.UTC(year,month,0)).getUTCDate(),end=m+'-'+String(last).padStart(2,'0');
  const pills=E('div');pills.className='family-cal-term-pills';for(const t of terms.filter(t=>t.start<=end&&t.end>=m+'-01')){const pill=E('span','T'+(terms.indexOf(t)+1)+' · '+shortDate(t.start)+' – '+shortDate(t.end));familyCalendarPaint(pill,'legend',t.color);pills.append(pill)}card.append(pills);
  const grid=E('div');grid.className='family-cal-grid advance-cal-grid';for(const name of ['SUN','MON','TUE','WED','THU','FRI','SAT']){const n=E('b',name);n.className='family-cal-weekday';grid.append(n)}
  function blank(){const b=E('div');b.className='family-cal-blank';b.setAttribute('aria-hidden','true');grid.append(b)}
  for(let i=0;i<first.getUTCDay();i++)blank();
  for(let i=1;i<=last;i++){
   const date=m+'-'+String(i).padStart(2,'0');if(date<d.start||date>d.end){blank();continue}
   const model=familyCalendarDay(all,date),tile=B('',()=>openDay(date,model,tile));tile.className='family-cal-day'+(date===day?' family-cal-today':'');tile.setAttribute('aria-label',date+(model.events.length?' · '+model.events.map(e=>e.name).join(', '):''));tile.title=date;familyCalendarPaint(tile,'day',model.fill);familyCalendarPaint(tile,'term',model.termColor);
   const dateHead=E('div');dateHead.className='family-cal-date-head';dateHead.append(E('b',String(i)));if(model.term)dateHead.append(E('small','T'+(terms.indexOf(model.term)+1)));tile.append(dateHead);
   if(model.events.length){const e=model.events[0],badge=E('span',e.name);badge.className='family-cal-event';familyCalendarPaint(badge,'legend',e.color);tile.append(badge);if(model.events.length>1)tile.append(E('small','+'+(model.events.length-1)+' more'))}
   grid.append(tile)
  }
  card.append(grid);return card;
 }
 function render(){period.value=state.month;previous.disabled=state.all||months.indexOf(state.month)===0;next.disabled=state.all||months.indexOf(state.month)===months.length-1;toggle.textContent=state.all?'One month':'Full session';toggle.setAttribute('aria-pressed',String(!!state.all));body.replaceChildren(...(state.all?months:[state.month]).map(drawMonth))}
 render();
}
