from pathlib import Path
import sys
HERE=Path(__file__).parent

def one(s,a,b):
 assert s.count(a)==1, f'Live sync anchor missing: {a[:100]}'
 return s.replace(a,b,1)

def apply(root):
 p=root/'bootstrap.js';s=p.read_text()
 start=s.index('async function saveCloud(snapshot){');end=s.index('async function publishWorkspaceSnapshot',start)
 s=s[:start]+(HERE/'advance-live-workspace.js').read_text()+'''
async function saveCloud(snapshot){
 const local=snapshot,f=cloud;
 if(!f||!f.authentication.currentUser||(mode==='owner'&&f.authentication.currentUser.uid!==OWNER_UID)||!['owner','admin'].includes(mode))throw Error('Workspace session expired');
 // Fix the original editing baseline while the server version advances.
 const base=syllabusLocalBaseline??lastSaved??'{}';
 for(let attempt=0;attempt<8;attempt++){
  const merged=base===lastSaved?local:advanceWorkspaceTextMerge(base,local,lastSaved);
  try{
   if(merged!==lastSaved)await publishWorkspaceSnapshot(f,merged,rev);
   syllabusLocalBaseline=local;return;
  }catch(e){
   if(e.code!=='workspace-revision-conflict')throw e;
   await advanceWorkspaceAccept(f,await countedWorkspaceRead(f,f.ref));
   if(attempt===7)throw Error('School is busy saving. Your edits are preserved; retry shortly.');
   await new Promise(resolve=>setTimeout(resolve,25+Math.random()*75*(attempt+1)));
  }
 }
}
'''+s[end:]
 s=one(s,"if(actual!==expected)throw Error('Workspace changed on another device. Preserve your unsaved changes and reload.');","if(actual!==expected){const e=Error('Workspace changed on another device. Retrying with the newest version.');e.code='workspace-revision-conflict';throw e;}")
 # Previously verified immutable chunks can be reused on a live update.
 s=one(s,"const unique=[...new Set(d.chunkIds)],contents=new Map();\n for(let start=0;start<unique.length;start+=12)await Promise.all(unique.slice(start,start+12).map(async id=>{","const unique=[...new Set(d.chunkIds)],contents=new Map();\n for(const id of unique)if(confirmedChunkContents.has(id))contents.set(id,confirmedChunkContents.get(id));\n const missing=unique.filter(id=>!contents.has(id));\n for(let start=0;start<missing.length;start+=12)await Promise.all(missing.slice(start,start+12).map(async id=>{")
 # Restore is deliberately strict; never merge another user's intervening edit into a destructive restore.
 s=one(s,'  await saveCloud(candidate.snapshot);','  await publishWorkspaceSnapshot(cloud,candidate.snapshot,expectedRevision);')
 # Scoped syllabus save and ordinary saves share one queue, without an artificial lock.
 s=one(s,"if(syllabusSaveInFlight)throw Error('Syllabus save in progress; retry workspace save after it completes.');",'')
 s=one(s,'.finally(()=>{pending--;if(!pending)queuedSnapshot=null});return true}', '.finally(()=>{pending--;if(!pending){queuedSnapshot=null;advanceWorkspaceNotify()}});return true}')
 s=one(s,'saveSyllabusChange,syllabusCalendarSignature,cloud:', 'saveSyllabusChange,syllabusCalendarSignature,startLive:advanceWorkspaceStart,applyLive:advanceWorkspaceView,liveChanges:advanceWorkspaceChanges,cloud:')
 s=one(s,"for(const src of advanceStartupScripts)await script(src);","for(const src of advanceStartupScripts)await script(src);\nif(typeof window.AdvanceStartLiveWorkspace==='function')window.AdvanceStartLiveWorkspace();")
 # Scoped syllabus uses same revision guard. On completion notify the other local views.
 s=one(s,'syllabusSaveInFlight=false;pending--;if(!pending)queuedSnapshot=null','syllabusSaveInFlight=false;pending--;if(!pending){queuedSnapshot=null;advanceWorkspaceNotify()}')
 # Distinguish genuine same-record collision from an ordinary revision retry.
 s=one(s,"msg.textContent='Cloud save failed: '+(error.code||error.message)+'. Existing cloud data is unchanged by failed transactions. Retry before closing.';","msg.textContent=error.code==='workspace-conflict'?error.message+(error.recordPath?' ('+error.recordPath+')':''):'Cloud save failed: '+(error.code||error.message)+'. Existing cloud data is unchanged by failed transactions. Retry before closing.';")
 # Stop live reads with logout.
 s=one(s,"logout:async()=>{if(cloud)","logout:async()=>{advanceWorkspaceWatch?.();advanceWorkspaceWatch=null;if(cloud)")
 p.write_text(s)
 p=root/'app.js';s=p.read_text()
 start=s.index('function render(){')
 snippet=(HERE/'advance-live-view.js').read_text()
 s=s[:start]+snippet+s[start:]
 s=one(s,'function render(){advanceThemeRefresh();','function render(){advanceLiveBeforeRender();advanceThemeRefresh();')
 p.write_text(s)
if __name__=='__main__':apply(Path(sys.argv[1]))
