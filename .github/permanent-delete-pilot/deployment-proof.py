"""Read-only exact School 17 release attestation. Never receives deletion
worker service credentials; normal release principal reads metadata only.
Verify every resource plus reviewed source compatibility markers. """
import importlib.util,os,sys,re,json,hashlib,time,urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
spec=importlib.util.spec_from_file_location('hosting',Path(__file__).with_name('preview-hosting-deploy.py'))
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)
PROJECT='toss-school-seventeen'
PREFIX='projects/'+PROJECT+'/'
TOKEN=os.environ['RULES_ACCESS_TOKEN']
def get(path):
 if not path.startswith(PREFIX):raise RuntimeError('Wrong project rule path')
 req=urllib.request.Request('https://firebaserules.googleapis.com/v1/'+path,headers={'Authorization':'Bearer '+TOKEN})
 with urllib.request.urlopen(req,timeout=30) as r:return json.load(r)
def digest(v):return hashlib.sha256(v).hexdigest()
def canonical(v):return json.dumps(v,sort_keys=True,separators=(',',':')).encode()
def main():
 if len(sys.argv)!=3:raise SystemExit('Usage: deployment-proof.py output.json expected-rules-sha256')
 old=get(PREFIX+'releases/cloud.firestore')['rulesetName'];files=get(old)['source']['files']
 if len(files)!=1:raise RuntimeError('Unexpected rules source')
 full=files[0]['content'];rulesHash=digest(full.encode())
 if rulesHash!=sys.argv[2] or not re.fullmatch('[a-f0-9]{64}',sys.argv[2]):raise RuntimeError('Reviewed rules changed')
 version=h.current();inv=h.inventory(version);meta=h.api(version)
 if meta.get('status')!='FINALIZED' or len(inv)!=int(meta['fileCount']):raise RuntimeError('Incomplete release inventory')
 wanted=sorted(p.lstrip('/') for p in inv if p.endswith(('.js','.mjs','.html')))
 expected=sorted(['__/firebase/init.js','academic.js','advance-password-ui.js','advance-syllabus-runtime.js','advance-syllabus.js','app.js','bootstrap.js','developer-release.js','employee.js','index.html','install-app.js','language.js','owner-permanent-delete-client-allocator.mjs','owner-permanent-delete-client-epoch.mjs','owner-permanent-delete-pilot.js','owner-permanent-delete-queue.js','profile-pdf.js','role-accounts.js','school-owner-inbox.js','service-worker.js'])
 if wanted!=expected:raise RuntimeError('Public code asset set changed')
 with ThreadPoolExecutor(max_workers=5) as pool:blobs=dict(zip(wanted,pool.map(h.fetch,wanted)))
 src={k:v.decode() for k,v in blobs.items()}
 b=src['bootstrap.js'];a=src['academic.js'];e=src['employee.js'];sw=src['service-worker.js'];sy=src['advance-syllabus.js'];role=src['role-accounts.js']
 if not re.search(r'"projectId"\s*:\s*"toss-school-seventeen"',b):raise RuntimeError('School project mismatch')
 owners=re.findall(r"const OWNER_UID='([A-Za-z0-9_-]{10,128})';",b)
 if len(owners)!=1 or not re.search(r'function\s+owner\s*\(\)\s*\{[^}]*'+re.escape(owners[0]),full):raise RuntimeError('Actual Owner mismatch')
 checks={
  'boot':['pinClientEpoch','advanceReservePermanentSerials','advancePermanentAllocatorActive','advancePermanentDataEpoch','candidate.tossDataEpoch','tossPinnedEpoch'],
  'academic':['advanceReservePermanentSerials','BOOT.saveSyllabusChange','AdvanceSyllabusMount','X-TOSS-Data-Epoch','advancePermanentDataEpoch'],
  'employee':['tossPinnedEpoch','advancePermanentDeleteSerials','AdvanceFirebase.employeeContext'],
  'worker':['tossPaperEpoch','X-TOSS-Data-Epoch','advancePermanentDeleteEpoch/state'],
  'syllabus':['session.stores','session.dataEpoch','AdvanceSyllabusMount'],
  'role':['window.AdvanceFirebase.employeeContext'],
  'rules':['tossPermanentWriteGate','advancePermanentDeleteConfirmations/','advancePermanentDeleteReceipts/','return workspaceAccess();'],
 }
 for name,value in zip(checks,[b,a,e,sw,sy,role,full]):
  if any(marker not in value for marker in checks[name]):raise RuntimeError('Reviewed source feature missing: '+name)
 if 'firestore.googleapis.com' in sy or 'getFirestore' in sy:raise RuntimeError('Embedded syllabus must not independently access Firestore')
 if re.search(r'\b(?:setDoc|updateDoc|deleteDoc|addDoc|writeBatch|runTransaction)\s*\(',src['school-owner-inbox.js']):raise RuntimeError('Unreviewed inbox writer')
 if h.current()!=version or get(PREFIX+'releases/cloud.firestore')['rulesetName']!=old:raise RuntimeError('Release changed during audit')
 # Include the complete static asset manifest/config, and every exact source hash.
 hostingHash=digest(canonical({'files':inv,'config':meta.get('config',{})}))
 writerAuditHash=digest(json.dumps([(p,digest(blobs[p])) for p in wanted]).encode())
 proof={'projectId':PROJECT,'ownerUid':owners[0],'rulesHash':rulesHash,'hostingHash':hostingHash,'writerAuditHash':writerAuditHash,'checkedAt':int(time.time()*1000)}
 Path(sys.argv[1]).write_text(json.dumps(proof))
 print('Verified current School 17 deployment:',json.dumps({k:proof[k] for k in ['rulesHash','hostingHash','writerAuditHash']}))
if __name__=='__main__':main()
