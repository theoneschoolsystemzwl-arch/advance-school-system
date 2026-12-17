const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'advance-admissions-2027.js'),'utf8');
function fixture(host,publicPage=true,hash=''){
 const elements=new Map();let observer,creates=0,hashListener;
 function make(id=''){
  const listeners={},attrs={};let classes=new Set();
  const e={id,className:'',innerHTML:'',hidden:false,textContent:'',children:[],listeners,attrs,prepend(n){register(n)},append(n){this.children.push(n);register(n)},after(n){register(n)},before(n){register(n)},querySelector(s){if(s==='.toss-2027-apply-slot'){if(!this.slot)this.slot=make();return this.slot}return elements.get(s)||null},querySelectorAll(s){return s==='button'?buttons:[]},closest(){return this},removeAttribute(k){if(k==='id'){elements.delete('#'+this.id);this.id=''}else delete attrs[k]},setAttribute(k,v){attrs[k]=v},addEventListener(k,f){listeners[k]=f},cloneNode(){const n=make();n.textContent=this.textContent;n.attrs={...attrs};return n},classList:{add(v){classes.add(v)},toggle(v,on){on?classes.add(v):classes.delete(v)}}};return e;
 }
 function register(n){if(n.id)elements.set('#'+n.id,n)}
 const root=make('root'),jobs=make('jobs'),news=make('news'),heading=make(),nav=make(),calendar=make('public-calendar'),adAnchor=make('admissions'),apply=make(),buttons=Array.from({length:5},()=>make());
 apply.textContent='Apply Now';
 if(publicPage){
  elements.set('.icon-strip',nav);elements.set('#jobs',jobs);elements.set('#admissions',adAnchor);elements.set('#news',news);elements.set('#public-calendar',calendar);elements.set('h2',heading);elements.set('.section-head',heading);elements.set('button',apply)
 }
 const loc={hostname:host,hash};
 const context={location:loc,history:{replaceState(a,b,v){loc.hash=v}},window:{addEventListener(k,f){hashListener=f}},document:{readyState:'complete',getElementById(id){return id==='root'?root:null},createElement(){creates++;return make()}},MutationObserver:class{constructor(f){observer=f}observe(){}}};
 vm.runInNewContext(src,context);
 return {elements,buttons,loc,click(i){buttons[i].listeners.click({preventDefault(){},stopImmediatePropagation(){}})},rerender:()=>observer?.(),count:()=>creates};
}
const master=fixture('advance-school-system-zwl-2026.web.app');
for(const id of ['#toss-public-school','#admissions','#toss-2027-news','#toss-2027-job-copy'])assert(master.elements.has(id),id);
assert(!master.elements.has('#toss-2027-poster'),'No above-tab poster');
assert(!master.elements.get('#toss-public-school').hidden);
for(const id of ['#admissions','#jobs','#news','#public-calendar'])assert(master.elements.get(id).hidden,id);
master.click(3);
assert.equal(master.loc.hash,'#admissions');assert(!master.elements.get('#admissions').hidden);assert(master.elements.get('#toss-public-school').hidden);
assert(master.elements.get('#admissions').innerHTML.includes('50%'));assert(master.elements.get('#admissions').innerHTML.includes('/admissions-2027.webp'));
master.click(4);assert(!master.elements.get('#news').hidden);assert(master.elements.get('#admissions').hidden);
const news=master.elements.get('#toss-2027-news').innerHTML;for(const needle of ['پروگریس رپورٹ','ہوم ورک','CV','03078267787','theoneschoolsystemzwl@gmail.com','Eid Gah Road'])assert(news.includes(needle),needle);
master.click(2);assert(!master.elements.get('#jobs').hidden);assert(master.elements.get('#news').hidden);
const count=master.count();master.rerender();assert.equal(master.count(),count);
assert.equal(fixture('toss-school-one.web.app').count(),0);assert.equal(fixture('advance-school-system-zwl-2026.web.app',false).count(),0);
const filterSource=fs.readFileSync(path.join(__dirname,'public-slide-filter.js'),'utf8');
const filter=vm.runInNewContext(filterSource+';advanceMasterPublicDisplayFilter',{location:{hostname:'advance-school-system-zwl-2026.web.app'}});
const original={gallery:true,slides:[
 {active:true,category:'TODAY FEE COLLECTION',title:'Revenue',text:'123'},
 {active:true,category:'MONTHLY PENDING FEES',title:'Pending'},
 {active:true,category:'OVERDUE ACCOUNTS',title:'Private'},
 {active:true,category:'ADMIN ATTENDANCE',title:'Attendance'},
 {active:true,category:'FRIDAY TEST',title:'Results'},
 {active:true,category:'ADMISSION UPDATE',title:'ADMISSION UPDATE'},
 {active:true,category:'SCHOOL NOTICE',title:'Annual open day',text:'Visitors welcome'},
 {active:true,category:'SCHOOL NOTICE',title:'Fee collection',text:'Private'},
 {active:false,category:'SCHOOL NOTICE',title:'Hidden announcement'}]};
const output=filter(original);assert.equal(output.gallery,false);assert.equal(output.slides.length,1);assert.equal(output.slides[0].title,'Annual open day');assert.equal(original.slides.length,9);assert.equal(original.gallery,true);
const childFilter=vm.runInNewContext(filterSource+';advanceMasterPublicDisplayFilter',{location:{hostname:'toss-school-one.web.app'}});assert.equal(childFilter(original),original);
assert.ok(fs.statSync(path.join(__dirname,'admissions-2027.webp')).size>10000);
console.log('PASS: original tabs select separate panels, no above-tab campaign, poster/news/Jobs, authorized public notices only, fee/internal cards excluded, owner data untouched, master-only');
