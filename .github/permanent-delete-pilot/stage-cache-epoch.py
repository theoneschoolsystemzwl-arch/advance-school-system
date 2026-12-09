"""Epoch-bind existing on-device paper cache, fee drafts and syllabus print markers.
Only copied, exact School 17 staged assets; preserve dormant behavior.
"""
from pathlib import Path
import sys
root=Path(sys.argv[1]);project='toss-school-seventeen'
def patch(name,items):
 p=root/name;s=p.read_text()
 for old,new in items:
  if s.count(old)!=1:raise SystemExit('Unknown cache source '+name+' '+old[:60])
  s=s.replace(old,new,1)
 p.write_text(s)
patch('bootstrap.js',[('window.__advanceBoot={advanceReservePermanentSerials,','window.__advanceBoot={advancePermanentDataEpoch:()=>cloud?.db?.tossPinnedEpoch??null,advanceReservePermanentSerials,')])
patch('academic.js',[
 ("return 'advance-fee-bulk-v1:'+String(auth?.id||'')+':'+x.id","return 'advance-fee-bulk-v1:'+(BOOT.advancePermanentDataEpoch?.()==null?'':String(BOOT.advancePermanentDataEpoch())+':')+String(auth?.id||'')+':'+x.id"),
 ("const cache=await caches.open(ppDownloadCache),now=Date.now();","const cache=await caches.open(ppDownloadCache),now=Date.now(),epoch=BOOT.advancePermanentDataEpoch?.()??null;"),
 ("Number(prior.headers.get('X-TOSS-Paper-Expires')||0)<=now","Number(prior.headers.get('X-TOSS-Paper-Expires')||0)<=now||(epoch!==null&&prior.headers.get('X-TOSS-Data-Epoch')!==String(epoch))"),
 ("'X-TOSS-Paper-Expires':String(expiry)","'X-TOSS-Paper-Expires':String(expiry),'X-TOSS-Data-Epoch':String(epoch??'legacy')"),
 ("return {profile:{displayName:auth?.name||'School Management'},schoolName:","return {dataEpoch:BOOT.advancePermanentDataEpoch?.()??null,profile:{displayName:auth?.name||'School Management'},schoolName:"),
])
patch('advance-syllabus.js',[
 ('const printTrackingKey = `toss:syllabus-printed:${academicSession.id || academicSession.name}:${selectedClass}`;','const printTrackingKey = `toss:syllabus-printed:${session.dataEpoch==null?"":session.dataEpoch+":"}${academicSession.id || academicSession.name}:${selectedClass}`;'),
])
patch('service-worker.js',[
 ("async function tossPaperResponse(request){",'''async function tossPaperEpoch(){
 const url='https://firestore.googleapis.com/v1/projects/toss-school-seventeen/databases/(default)/documents/advancePermanentDeleteEpoch/state';
 try{
  const r=await fetch(url,{cache:'no-store',credentials:'omit'});
  if(r.status===404)return {epoch:null,locked:false};
  if(!r.ok)throw Error('Epoch unavailable');
  const f=(await r.json()).fields,epoch=Number(f?.epoch?.integerValue),locked=f?.locked?.booleanValue;
  if(f?.projectId?.stringValue!=='toss-school-seventeen'||!Number.isSafeInteger(epoch)||epoch<1||typeof locked!=='boolean')throw Error('Invalid generation');
  return {epoch,locked};
 }catch{return {epoch:null,locked:true};}
}
async function tossPaperResponse(request){'''),
 ("if(!entry||Number(entry.headers.get('X-TOSS-Paper-Expires')||0)<=Date.now()){","const state=await tossPaperEpoch();\n if(state.locked||!entry||Number(entry.headers.get('X-TOSS-Paper-Expires')||0)<=Date.now()||(state.epoch!==null&&entry.headers.get('X-TOSS-Data-Epoch')!==String(state.epoch))){"),
])
print('Staged generation-aware paper downloads, fees draft keys and syllabus printed markers.')
