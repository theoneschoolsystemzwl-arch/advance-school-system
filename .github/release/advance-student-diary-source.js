// Classroom membership projection for Diary. Never publish student names, parent names or contact details.
window.AdvanceDiaryContext=function(){
 const x=active();if(!x)return {id:'',name:'',start:'',end:'',school:'',classes:[],members:{}};
 const classes=(x.classes||[]).filter(c=>c.active!==false).map(c=>({id:String(c.id),name:String(c.name)})),members={};
 for(const [id,e] of Object.entries(x.familyEnrollments||{})){
  if(['leave','inactive','deleted'].includes(String(e.status||'').toLowerCase())||!classes.some(c=>c.id===String(e.classId)))continue;
  const student=registry.students[id],account=e.account||student?.account;
  for(const key of [student?.ad||id,account,account&&account+'-F',account&&account+'-M']){
   if(!key||!(/^(?:ST[1-9][0-9]*|AC[1-9][0-9]*(?:-[FM])?)$/.test(key)))continue;
   const list=members[key]??=[];if(!list.includes(String(e.classId)))list.push(String(e.classId));
  }
 }
 return {id:String(x.id),name:String(x.name||x.year),start:x.start,end:x.end,school:String(S.school?.name||'The One School System').slice(0,160),classes,members};
};
