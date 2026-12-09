/** TOSS project/account routing. A server is bound to ONE project, never to
 * the account group or an ID chosen by a browser. Email is ownership routing
 * metadata only; it is not authorization and is never treated as a credential.
 */
const words='one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen'.split(' ');
const first='theoneschoolsystemzwl@gmail.com',second='tosszwl786@gmail.com';
const master={schoolId:'MASTER',projectId:'advance-school-system-zwl-2026',ownerAccount:first};
export const projects=Object.freeze([master,...words.map((w,i)=>({schoolId:'S'+String(i+1).padStart(2,'0'),projectId:'toss-school-'+w,ownerAccount:i<7?first:second}))].map(Object.freeze));
export const lookupProject=projectId=>projects.find(p=>p.projectId===projectId);
export const lookupSchool=schoolId=>projects.find(p=>p.schoolId===schoolId);
export function assertProject(projectId){
  const p=lookupProject(projectId);
  if(!p)throw Error('Unknown TOSS project; no operation allowed.');
  return p;
}
export function assertScopedProject(requested,bound){
  assertProject(bound);
  if(requested!==bound)throw Error('Cross-project request rejected.');
  return bound;
}
