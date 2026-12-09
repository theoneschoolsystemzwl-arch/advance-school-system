const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=process.argv[2];const read=n=>fs.readFileSync(root+'/'+n,'utf8');
const entry=epoch=>new Response('private synthetic pdf',{headers:{'X-TOSS-Paper-Expires':String(Date.now()+300000),'X-TOSS-Data-Epoch':epoch,'Content-Type':'application/pdf'}});
let active=1,locked=false,missing=false,result=entry('1'),deleted=0;
const context={URL,Response,Headers,Date,Number,Error,self:{location:{origin:'https://toss-school-seventeen.web.app'},addEventListener(){}},caches:{open:async()=>({match:async()=>result,delete:async()=>{deleted++}})},fetch:async url=>{
 assert.match(url,/toss-school-seventeen.+advancePermanentDeleteEpoch\/state$/);
 if(missing)return new Response('',{status:404});
 return Response.json({fields:{projectId:{stringValue:'toss-school-seventeen'},epoch:{integerValue:String(active)},locked:{booleanValue:locked}}});
}};
vm.createContext(context);vm.runInContext(read('service-worker.js'),context);
const req={url:'https://toss-school-seventeen.web.app/__toss-paper-download/12345678-1234-1234-1234-123456789abc/demo.pdf',method:'GET'};
(async()=>{
 assert.equal((await context.tossPaperResponse(req)).status,200);
 active=2;assert.equal((await context.tossPaperResponse(req)).status,410);assert.equal(deleted,1);
 result=entry('2');assert.equal((await context.tossPaperResponse(req)).status,200);
 locked=true;assert.equal((await context.tossPaperResponse(req)).status,410);
 missing=true;locked=false;result=entry('legacy');assert.equal((await context.tossPaperResponse(req)).status,200);
 assert.match(read('academic.js'),/X-TOSS-Data-Epoch/);assert.match(read('academic.js'),/advancePermanentDataEpoch/);
 assert.match(read('advance-syllabus.js'),/session\.dataEpoch/);
 console.log('PASS: old paper epoch denied, current PDF works, locked school denies, dormant behavior preserved, fee and syllabus keys generation-scoped.');
})().catch(e=>{console.error(e);process.exitCode=1});
