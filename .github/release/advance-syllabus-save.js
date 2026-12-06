/* Scoped syllabus writes: never replace another class or another device's changes. */
let syllabusLocalBaseline=null,syllabusSaveInFlight=false;
function syllabusEqual(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const ak=Object.keys(a),bk=Object.keys(b);
 return ak.length===bk.length&&ak.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&syllabusEqual(a[k],b[k]));
}
function syllabusCalendarSignature(s,cid){
 const w=s.wizardSettings||{},c=(s.classes||[]).find(c=>String(c.id)===String(cid));
 return {start:s.start,end:s.end,status:s.status,terms:w.step4?.terms?.length?w.step4.terms:s.terms||[],exams:w.step4?.exams?.length?w.step4.exams:s.exams||[],vacations:w.step2||{},holidays:w.step10?.holidays??s.holidays??[],legacyVacations:(s.holidays||[]).filter(h=>/vacation/i.test(h.name||'')),events:s.events||[],tests:Object.keys(s.fridayExamResults||{}).sort(),className:c?.name,active:c?.active!==false,subjects:c?.subjects||[],books:s.books?.[cid]||[]};
}
function syllabusPatch(snapshot,change,check){
 const data=JSON.parse(snapshot),s=data.academic?.sessions?.find(s=>String(s.id)===String(change.sessionId));
 if(!s)throw Error('Academic session is not saved in the cloud yet. Save Session Settings first.');
 const c=(s.classes||[]).find(c=>String(c.id)===String(change.classId));
 if(check&&(!c||c.active===false||s.status==='Closed'||!syllabusEqual(JSON.parse(JSON.stringify(syllabusCalendarSignature(s,change.classId))),change.calendar)))throw Error('Calendar, class or session changed on another device. Your draft is still open; reload the latest Calendar before saving.');
 const rows=Array.isArray(s.syllabusPlans)?s.syllabusPlans:[];
 const matches=r=>String(r.classId||'')===String(change.classId)||(!r.classId&&r.className===change.className);
 const found=rows.filter(matches),prior=found[0]||null;
 if(check&&(found.length>1||(!syllabusEqual(prior,change.expected)&&!syllabusEqual(prior,change.next))))throw Error('This class syllabus changed on another device. Your draft is still open; do not overwrite the other version.');
 s.syllabusPlans=[...rows.filter(r=>!matches(r)),...(change.next?[change.next]:[])];
 return JSON.stringify(data);
}
// Preserve cloud-only changes on later ordinary saves from the still-open local workspace.
function syllabusThreeWay(base,local,remote){
 if(syllabusEqual(local,base))return remote;
 if(syllabusEqual(remote,base)||syllabusEqual(local,remote))return local;
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 if([base,local,remote].every(obj)){
  const out={};
  for(const k of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])){
   const v=syllabusThreeWay(base[k],local[k],remote[k]);
   if(v!==undefined)Object.defineProperty(out,k,{value:v,enumerable:true,writable:true,configurable:true});
  }
  return out;
 }
 if([base,local,remote].every(Array.isArray)){
  const ids=a=>a.map(v=>obj(v)?v.id:undefined),b=ids(base),l=ids(local),r=ids(remote);
  if(b.every(v=>typeof v==='string'&&v)&&new Set(b).size===b.length&&syllabusEqual(b,l)&&syllabusEqual(b,r))return base.map((v,i)=>syllabusThreeWay(v,local[i],remote[i]));
 }
 throw Error('Workspace has conflicting changes on another device. Preserve your draft and reload before editing the same record.');
}
async function saveSyllabusChange(change){
 if(syllabusSaveInFlight)throw Error("A syllabus save is already running.");
 if(backupRestoreLock)throw Error('Recovery in progress; reload after recovery.');
 const f=cloud;
 if(!f||!f.authentication.currentUser||!['owner','admin'].includes(mode)||(mode==='owner'&&f.authentication.currentUser.uid!==OWNER_UID))throw Error('Workspace session expired');
 const before=syllabusLocalBaseline??lastSaved;
 if(!before)throw Error('Save Academic Session Settings before saving a syllabus.');
 syllabusSaveInFlight=true;pending++;
 const task=queue.catch(()=>{}).then(async()=>{
  const localNext=syllabusPatch(syllabusLocalBaseline??lastSaved,change,false);
  for(let attempt=0;attempt<3;attempt++){
   const root=await countedWorkspaceRead(f,f.ref);
   if(!root.exists())throw Error('No saved school workspace. Save Session Settings first.');
   const d=root.data(),snapshot=typeof d.snapshot==='string'?d.snapshot:await readWorkspaceChunks(f,d);
   const revision=d.revision;
   if(!Number.isSafeInteger(revision))throw Error('Invalid workspace revision.');
   const next=syllabusPatch(snapshot,change,true);
   try{await publishWorkspaceSnapshot(f,next,revision);}
   catch(e){if(attempt<2&&String(e.message).includes('Workspace changed on another device'))continue;throw e;}
   syllabusLocalBaseline=localNext;
   // Do not mask an unrelated failed ordinary save. A successful scoped save is independent.
   if(failed&&queuedSnapshot&&syllabusEqual(JSON.parse(queuedSnapshot),JSON.parse(before))){failed=false;lastFailure=null;saveStatus(null);}
   // An older global stale-revision error must not permanently cover the syllabus editor.
   // Its local edits remain in memory and ordinary Retry Save will perform the safe three-way merge.
   if(failed&&String(lastFailure?.message).includes('Workspace changed on another device'))saveStatus(null);
   return true;
  }
 });
 queue=task.then(()=>{},()=>{}).finally(()=>{syllabusSaveInFlight=false;pending--;if(!pending)queuedSnapshot=null});
 return task;
}
