const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'advance-admissions-2027.js'),'utf8');
function fixture(host,publicPage=true) {
 const elements=new Map();let observer,creates=0;
 function make(){return {id:'',className:'',innerHTML:'',prepend(e){elements.set('#'+e.id,e)},after(e){elements.set('#'+e.id,e)},before(e){elements.set('#'+e.id,e)},querySelector(s){return elements.get(s)||null},querySelectorAll(){return []}}}
 const root=make(),jobs=make(),news=make(),heading=make();
 if(publicPage){elements.set('.icon-strip',make());elements.set('#jobs',jobs);elements.set('#admissions',make());elements.set('#news',news);elements.set('h2',heading);elements.set('.section-head',heading)}
 const context={location:{hostname:host},document:{readyState:'complete',getElementById(id){return id==='root'?root:null},createElement(){creates++;return make()}},MutationObserver:class{constructor(f){observer=f}observe(){}}};
 vm.runInNewContext(src,context);
 return {elements,rerender:()=>observer?.(),count:()=>creates};
}
const master=fixture('advance-school-system-zwl-2026.web.app');
for(const id of ['#toss-2027-poster','#toss-2027-applications','#toss-2027-news']) assert(master.elements.has(id),id);
const poster=master.elements.get('#toss-2027-poster').innerHTML,news=master.elements.get('#toss-2027-news').innerHTML;
for(const needle of ['100%','50%','Apply for Admission','Apply for Job','/admissions-2027.webp'])assert(poster.includes(needle),needle);
for(const needle of ['پروگریس رپورٹ','ہوم ورک','CV','03078267787','theoneschoolsystemzwl@gmail.com','Eid Gah Road'])assert(news.includes(needle),needle);
const count=master.count();master.rerender();assert.equal(master.count(),count,'Idempotent when root renders');
assert.equal(fixture('toss-school-one.web.app').count(),0);
assert.equal(fixture('advance-school-system-zwl-2026.web.app',false).count(),0);
assert.ok(fs.statSync(path.join(__dirname,'admissions-2027.webp')).size>10000);
console.log('PASS: master public only, three campaign placements, scholarship and contact copy, idempotence, poster asset');
