/** Project-bound ADC runtime smoke test. No actual data values, IDs, document
 * paths, or personal information are emitted. No writes. Logs fixed schema
 * field names and aggregate counts only.
 */
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {loadWorkspace} from './firebase-inspector.mjs';
import {assertProject} from './project-scope.mjs';
const projectId=process.env.GOOGLE_CLOUD_PROJECT,ownerUid=process.env.TOSS_OWNER_UID;
assertProject(projectId);
if(!ownerUid||ownerUid.includes('/'))throw Error('School-local Owner UID configuration required.');
const app=initializeApp({projectId,credential:applicationDefault()});
const count=v=>v&&typeof v==='object'?Object.keys(v).length:0;
const knownRoot=['school','academic','employeeDirectory','staff','settings','theme','owner','accounts','teachers','admins','employees','attendance','visitor','visitors','roleAccounts','users','versions','version','revision','notices','messages','diary','sessions','selectedSession','calendar','fee','fees'];
const knownAcademic=['familyRegistry','sessions','archivedSessions','selectedSessionId','activeSessionId','templates','defaultTemplates','sessionTemplates','schoolYears','currentSession','activeSession','settings','nextSession','nextSessionId','currentSessionId','version','updatedAt'];
const knownSession=['id','name','start','end','status','classes','familyAccounts','familyEnrollments','yearResults','students','teacherMembership','fridayExamResults','tossAttendance','advanceAttendance','openingLedger','rollSequences','feeStructure','feeHeads','fees','calendar','holidays','terms','subjects','books','settings','exams','syllabus','diary','bookPrices','examResults','payments','feePayments','feeLedger','attendance'];
function summarize(v,keys){const ks=Object.keys(v||{});return {known:keys.filter(k=>ks.includes(k)),unknownFieldCount:ks.filter(k=>!keys.includes(k)).length}}
try{
 const db=getFirestore(app),auth=getAuth(app);
 const loaded=await loadWorkspace(db,ownerUid),w=loaded.workspace,a=w.academic||{},r=a.familyRegistry||{};
 const sessions=[...(Array.isArray(a.sessions)?a.sessions:[]),...(Array.isArray(a.archivedSessions)?a.archivedSessions:[])];
 const sessionKeys=new Set(sessions.flatMap(x=>Object.keys(x||{})));
 const sessionSchema=summarize(Object.fromEntries([...sessionKeys].map(k=>[k,true])),knownSession);
 // A real SDK read verifies the configured owner Auth UID exists, but does not
 // return or log user metadata. Missing, disabled or mismatched owner blocks.
 const owner=await auth.getUser(ownerUid);
 if(owner.uid!==ownerUid||owner.disabled)throw Error('Owner authentication not verified.');
 console.log('Runtime smoke: real Admin SDK Auth and Firestore read succeeded.');
 console.log('Reviewed structure:',JSON.stringify({root:summarize(w,knownRoot),academic:summarize(a,knownAcademic),session:sessionSchema,sessionCount:sessions.length,parentCount:count(r.parents),studentCount:count(r.students),staffCount:count(w.employeeDirectory?.records),activeChunkCount:loaded.activeChunks.length}));
 const q=await db.doc('advancePermanentDeleteQueue/state').get();
 console.log('Preview queue provisioned:',q.exists?'yes':'no','; live execution is not enabled by this probe.');
}catch{console.error('Runtime smoke test failed closed; no writes.');process.exitCode=1}
finally{await deleteApp(app)}
